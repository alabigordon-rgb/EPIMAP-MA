"""Plafond sur les tentatives d'authentification.

Argon2id rend chaque essai coûteux, ce qui ralentit une attaque par force brute
sans la borner : avec assez de temps, un attaquant essaie autant de mots de
passe qu'il veut. Ce module pose la borne.

Le comptage est en mémoire du processus. C'est suffisant pour un déploiement à
un conteneur, et c'est dit plutôt que sous-entendu : avec plusieurs répliques,
chacune compterait de son côté et le plafond réel serait multiplié par leur
nombre. Il faudrait alors un compteur partagé (Redis), pas un module plus malin.
"""

from __future__ import annotations

import threading
import time
from collections import deque


class SlidingWindow:
    """Compte les événements d'une clef sur une fenêtre glissante.

    Une fenêtre glissante plutôt qu'un compteur remis à zéro périodiquement :
    ce dernier autorise deux fois le plafond à cheval sur la remise à zéro.
    """

    #: Au-delà, on purge les clefs expirées. Sans cela, un attaquant qui varie
    #: son adresse ferait grossir la table indéfiniment.
    NETTOYAGE_TOUS_LES = 512

    def __init__(self, limite: int, fenetre_s: float) -> None:
        self.limite = limite
        self.fenetre_s = fenetre_s
        self._evenements: dict[str, deque[float]] = {}
        self._verrou = threading.Lock()
        self._depuis_nettoyage = 0

    def _purger(self, maintenant: float) -> None:
        expirees = [
            clef
            for clef, horodatages in self._evenements.items()
            if not horodatages or maintenant - horodatages[-1] > self.fenetre_s
        ]
        for clef in expirees:
            del self._evenements[clef]

    def verifier(self, clef: str) -> float | None:
        """Enregistre une tentative. Renvoie le délai d'attente si le plafond est atteint.

        ``None`` signifie « autorisé ». Un nombre de secondes signifie refusé, et
        c'est la valeur à renvoyer dans l'en-tête ``Retry-After``.
        """
        maintenant = time.monotonic()
        with self._verrou:
            self._depuis_nettoyage += 1
            if self._depuis_nettoyage >= self.NETTOYAGE_TOUS_LES:
                self._depuis_nettoyage = 0
                self._purger(maintenant)

            horodatages = self._evenements.setdefault(clef, deque())
            while horodatages and maintenant - horodatages[0] > self.fenetre_s:
                horodatages.popleft()

            if len(horodatages) >= self.limite:
                # La plus ancienne tentative encore comptée dit quand une place
                # se libère.
                return max(1.0, self.fenetre_s - (maintenant - horodatages[0]))

            horodatages.append(maintenant)
            return None

    def __len__(self) -> int:
        """Nombre de clefs actuellement suivies."""
        with self._verrou:
            return len(self._evenements)

    def oublier(self, clef: str) -> None:
        """Efface le compteur d'une clef.

        Appelé après une connexion réussie : quelqu'un qui retrouve son mot de
        passe après trois essais n'a pas à rester pénalisé.
        """
        with self._verrou:
            self._evenements.pop(clef, None)

    def reinitialiser(self) -> None:
        with self._verrou:
            self._evenements.clear()
            self._depuis_nettoyage = 0
