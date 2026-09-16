from __future__ import annotations

from collections.abc import Callable

from pydantic import BaseModel
from rq import Queue

from app.auth.models import User
from app.jobs.schemas import TacheAcceptee


def deposer(tache: Callable, payload: BaseModel, user: User, file: Queue) -> TacheAcceptee:
    """Mettre une simulation en file et rendre aussitôt la main.

    Deux choses passent au worker, et deux seulement : le corps de la requête
    ramené à un dictionnaire, et l'identifiant du compte. Ni l'un ni l'autre
    n'est un objet vivant — le worker est un autre processus, il ne pourrait
    rien en faire.

    ``meta`` porte le propriétaire. Un identifiant de tâche est un UUID, donc
    difficile à deviner, mais « difficile à deviner » n'est pas un contrôle
    d'accès : c'est cette métadonnée que l'endpoint de suivi vérifie.
    """
    job = file.enqueue(
        tache,
        payload.model_dump(),
        user.id,
        meta={"user_id": user.id},
    )
    return TacheAcceptee(
        job_id=job.id,
        status="en_attente",
        # Rang dans la file, cette tâche comprise. Le plancher à 1 couvre le cas
        # où le worker l'a déjà prise entre l'enqueue et cette lecture : dire
        # « position 0 » serait déroutant là où « 1re » est exact.
        position=max(1, len(file)),
    )
