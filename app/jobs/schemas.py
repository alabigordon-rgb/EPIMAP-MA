from __future__ import annotations

from typing import Literal

from pydantic import BaseModel

#: États possibles d'une tâche, tels que l'interface a besoin de les connaître.
#:
#: RQ en distingue davantage (``deferred``, ``scheduled``, ``canceled``…), mais
#: les exposer tous obligerait l'interface à savoir ce qu'ils signifient. On
#: les ramène à ce qui change quelque chose pour l'utilisateur : ça attend, ça
#: calcule, c'est prêt, ou ça a échoué.
EtatTache = Literal["en_attente", "en_cours", "terminee", "echouee"]


class TacheAcceptee(BaseModel):
    """Réponse à un dépôt en file. La simulation n'est pas encore faite."""

    job_id: str
    status: EtatTache
    #: Nombre de tâches devant celle-ci. Sert à écrire « 2e dans la file »
    #: plutôt qu'un sablier muet.
    position: int | None = None


class EtatTacheReponse(BaseModel):
    job_id: str
    status: EtatTache
    position: int | None = None

    #: Renseigné quand la simulation a abouti : l'interface va alors chercher
    #: le résultat complet sur /api/v1/simulations/{id}. Le résultat ne
    #: transite pas par la file — il est déjà en base, le faire passer deux
    #: fois le stockerait deux fois.
    simulation_id: int | None = None

    #: Renseigné en cas d'échec. Pour un refus attendu — des paramètres que le
    #: modèle n'accepte pas — c'est la vraie raison ; pour une panne, un
    #: message générique, car une trace d'exécution n'aide pas l'utilisateur et
    #: renseigne qui ne devrait pas l'être.
    error: str | None = None
