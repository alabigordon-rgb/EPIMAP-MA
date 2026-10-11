from __future__ import annotations

from collections.abc import Callable
from typing import Any
from uuid import uuid4

from pydantic import BaseModel

from app.auth.models import User
from app.jobs.queue import File
from app.jobs.schemas import TacheAcceptee
from app.jobs.tasks import PORTEE_DES_TACHES


def deposer(
    tache: Callable[[dict[str, Any], int], dict[str, Any]],
    payload: BaseModel,
    user: User,
    file: File,
) -> TacheAcceptee:
    """Mettre une simulation en file et rendre aussitôt la main.

    Deux choses passent à la tâche, et deux seulement : le corps de la requête
    ramené à un dictionnaire, et l'identifiant du compte. Pas de ``User`` —
    la tâche ouvre sa propre session de base de données, et un objet SQLAlchemy
    attaché à une session fermée n'y survivrait pas.

    Les quotas sont vérifiés par la file au moment du dépôt ; un refus remonte
    en ``HTTPException`` et n'entame pas le quota de l'utilisateur.
    """
    job_id = str(uuid4())
    rang = file.deposer(
        job_id, tache, payload.model_dump(), user.id, PORTEE_DES_TACHES.get(tache, "")
    )
    return TacheAcceptee(
        job_id=job_id,
        status="en_attente",
        # Rang dans la file, cette tâche comprise. Le plancher à 1 couvre le cas
        # où un thread l'a déjà prise entre le dépôt et cette lecture : dire
        # « position 0 » serait déroutant là où « 1re » est exact.
        position=max(1, rang),
    )
