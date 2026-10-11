"""File de tâches en mémoire, dans le processus de l'API.

Il n'y a plus ni Redis ni worker séparé : les calculs partent dans un pool de
threads et leur état vit dans un dictionnaire gardé par un verrou. Ce que l'on
perd par rapport à RQ, et qu'il faut savoir :

* **les tâches ne survivent pas au processus.** Un redémarrage perd ce qui
  attendait ou calculait ; l'interface verra un 404 et affichera un échec. Le
  résultat des tâches déjà terminées est en base, lui, et n'est pas concerné.
* **une seule instance.** Deux processus uvicorn auraient deux registres
  distincts, et un sondage tombant sur le mauvais ne trouverait pas sa tâche.
  L'API doit donc tourner en un seul processus (plusieurs threads, oui).

En échange, la pile se déploie partout où tourne Python, sans service annexe —
ce qui est la raison de ce choix.
"""

from __future__ import annotations

import logging
import time
from collections import deque
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field, replace
from functools import lru_cache
from threading import Lock
from typing import Any

from fastapi import HTTPException

from app.config import (
    MAX_ACCOUNT_JOBS,
    MAX_ACTIVE_JOBS,
    RESULT_TTL_SECONDS,
    SUBMISSIONS_PER_HOUR,
    WORKERS,
)
from app.jobs.schemas import EtatTache

logger = logging.getLogger("epimap")

#: Les états qui occupent une place : ceux que les quotas comptent.
VIVANTS: tuple[EtatTache, ...] = ("en_attente", "en_cours")

FENETRE_QUOTA_SECONDES = 3600


@dataclass
class Tache:
    """Ce que la file retient d'un calcul. Pas le résultat : son identifiant."""

    user_id: int
    statut: EtatTache = "en_attente"
    resultat: dict[str, Any] | None = None
    #: Instant de fin, pour la purge. ``None`` tant que la tâche tourne.
    fini_a: float | None = None
    #: Pour le suivi des calculs par l'administration : quel modèle, et depuis quand.
    portee: str = ""
    depose_a: float = field(default_factory=time.time)


class File:
    """Admission, exécution et suivi, derrière un seul verrou.

    Le verrou remplace les transactions Redis de l'ancienne admission : tout
    l'état tenant dans ce processus, vérifier un quota et réserver la place se
    font sans fenêtre de course, et sans boucle de réessai.

    ``synchrone`` exécute la tâche dans le thread appelant au lieu de la confier
    au pool. C'est le mode des tests : la chaîne complète — dépôt, exécution,
    enregistrement, suivi — est éprouvée sans thread ni service extérieur.
    """

    def __init__(self, workers: int = WORKERS, synchrone: bool = False) -> None:
        self.synchrone = synchrone
        self._pool = (
            None
            if synchrone
            else ThreadPoolExecutor(max_workers=workers, thread_name_prefix="calcul")
        )
        self._verrou = Lock()
        self._taches: dict[str, Tache] = {}
        #: Horodatages de dépôt par compte, pour le quota horaire.
        self._depots: dict[int, deque[float]] = {}

    # ── Dépôt ───────────────────────────────────────────────────────────────

    def deposer(
        self,
        job_id: str,
        tache: Callable[[dict[str, Any], int], dict[str, Any]],
        payload: dict[str, Any],
        user_id: int,
        portee: str = "",
    ) -> int:
        """Admettre un calcul et le lancer. Rend son rang dans la file.

        L'exécution démarre **après** la libération du verrou : la tenir pendant
        les vingt secondes d'une simulation bloquerait tous les sondages.
        """
        with self._verrou:
            maintenant = time.monotonic()
            self._purger(maintenant)
            self._verifier_quotas(user_id, maintenant)
            self._taches[job_id] = Tache(user_id=user_id, portee=portee)
            self._depots.setdefault(user_id, deque()).append(maintenant)
            rang = sum(t.statut == "en_attente" for t in self._taches.values())

        if self.synchrone:
            self._executer(job_id, tache, payload, user_id)
        else:
            assert self._pool is not None
            self._pool.submit(self._executer, job_id, tache, payload, user_id)
        return rang

    def _verifier_quotas(self, user_id: int, maintenant: float) -> None:
        """Lève si le calcul ne peut pas être admis. Appelé sous le verrou.

        Un refus ne consomme rien : l'horodatage n'est inscrit qu'après, donc une
        soumission rejetée n'entame pas le quota horaire de l'utilisateur.
        """
        vivants = [t for t in self._taches.values() if t.statut in VIVANTS]
        if len(vivants) >= MAX_ACTIVE_JOBS:
            raise HTTPException(
                503,
                "La file de calcul est pleine. Réessayez plus tard.",
                headers={"Retry-After": "30"},
            )
        if sum(t.user_id == user_id for t in vivants) >= MAX_ACCOUNT_JOBS:
            raise HTTPException(
                429,
                "Vous avez déjà plusieurs calculs en attente ou en cours.",
                headers={"Retry-After": "30"},
            )
        recents = self._depots.get(user_id)
        if recents and len(recents) >= SUBMISSIONS_PER_HOUR:
            delai = max(1, int(recents[0] + FENETRE_QUOTA_SECONDES - maintenant) + 1)
            raise HTTPException(
                429,
                "Votre quota de calculs pour cette heure est atteint.",
                headers={"Retry-After": str(delai)},
            )

    def _purger(self, maintenant: float) -> None:
        """Oublier les tâches dont le résultat a expiré, et les vieux dépôts.

        Sans cela, les deux dictionnaires grossiraient tant que le processus vit.
        Appelé à chaque dépôt, sous le verrou.
        """
        for job_id, tache in list(self._taches.items()):
            if tache.fini_a is not None and maintenant - tache.fini_a > RESULT_TTL_SECONDS:
                del self._taches[job_id]
        for user_id, horodatages in list(self._depots.items()):
            while horodatages and maintenant - horodatages[0] > FENETRE_QUOTA_SECONDES:
                horodatages.popleft()
            if not horodatages:
                del self._depots[user_id]

    # ── Exécution ───────────────────────────────────────────────────────────

    def _executer(
        self,
        job_id: str,
        tache: Callable[[dict[str, Any], int], dict[str, Any]],
        payload: dict[str, Any],
        user_id: int,
    ) -> None:
        # ponytail: un calcul parti en vrille occupe son thread indéfiniment —
        # on ne peut pas tuer un thread Python. L'ancien RQ le tuait au bout de
        # cinq minutes. À reprendre avec un pool de processus si le cas se
        # présente vraiment.
        with self._verrou:
            entree = self._taches.get(job_id)
            if entree is None:
                return
            entree.statut = "en_cours"

        resultat: dict[str, Any] | None
        try:
            resultat = tache(payload, user_id)
            statut: EtatTache = "terminee"
        except Exception:
            # Une exception ici est un bug, pas un refus : les paramètres que le
            # modèle rejette remontent en « ok: False » dans le résultat.
            logger.exception("La tâche %s a échoué.", job_id)
            resultat, statut = None, "echouee"

        with self._verrou:
            entree = self._taches.get(job_id)
            if entree is None:
                return
            entree.resultat = resultat
            entree.statut = statut
            entree.fini_a = time.monotonic()

    # ── Suivi ───────────────────────────────────────────────────────────────

    def etat(self, job_id: str, user_id: int) -> tuple[Tache, int | None] | None:
        """La tâche et son rang, à condition qu'elle appartienne à l'appelant.

        Un identifiant de tâche est un UUID, donc difficile à deviner — mais
        « difficile à deviner » n'est pas un contrôle d'accès. Inconnue et
        « pas à vous » rendent la même chose : les distinguer dirait quelles
        tâches existent.

        Une copie est rendue, pas l'entrée vivante, pour que l'appelant lise un
        état cohérent même si la tâche se termine entre-temps.
        """
        with self._verrou:
            tache = self._taches.get(job_id)
            if tache is None or tache.user_id != user_id:
                return None
            rang = None
            if tache.statut == "en_attente":
                attente = [i for i, t in self._taches.items() if t.statut == "en_attente"]
                rang = attente.index(job_id) + 1
            return replace(tache), rang

    def instantane(self) -> list[tuple[str, Tache]]:
        """Toutes les tâches du registre, dans l'ordre de dépôt, pour le suivi.

        Des copies, comme ``etat`` : le suivi lit un état figé. Les tâches
        finies y restent le temps de leur conservation, échecs compris.
        """
        with self._verrou:
            self._purger(time.monotonic())
            return [(job_id, replace(t)) for job_id, t in self._taches.items()]

    def vider(self) -> None:
        """Repartir d'un registre vierge. Pour les tests."""
        with self._verrou:
            self._taches.clear()
            self._depots.clear()


# ── Injection ───────────────────────────────────────────────────────────────
# Les endpoints ne vont pas chercher la file eux-mêmes : ils la reçoivent, ce
# qui permet aux tests de la remplacer par une file synchrone.


@lru_cache(maxsize=1)
def get_queue() -> File:
    return File()
