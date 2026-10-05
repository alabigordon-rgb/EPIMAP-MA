from __future__ import annotations

from collections.abc import Callable
from uuid import uuid4

from fastapi import HTTPException
from pydantic import BaseModel
from redis.exceptions import RedisError
from rq import Queue

from app.auth.models import User
from app.config import QUEUE_TTL_SECONDS, RESULT_TTL_SECONDS
from app.jobs.admission import release_failed_deposit, reserve
from app.jobs.queue import workers_available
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
    try:
        if not workers_available(file):
            raise HTTPException(503, "Le service de calcul est momentanément indisponible.")
        job_id = str(uuid4())
        member, rate_key = reserve(file, user.id, job_id)
        try:
            job = file.enqueue(
                tache,
                payload.model_dump(),
                user.id,
                job_id=job_id,
                meta={"user_id": user.id},
                result_ttl=RESULT_TTL_SECONDS,
                failure_ttl=86400,
                ttl=QUEUE_TTL_SECONDS,
            )
        except Exception:
            release_failed_deposit(file, member, rate_key)
            raise
    except RedisError as exc:
        raise HTTPException(503, "Le service de calcul est momentanément indisponible.") from exc
    return TacheAcceptee(
        job_id=job.id,
        status="en_attente",
        # Rang dans la file, cette tâche comprise. Le plancher à 1 couvre le cas
        # où le worker l'a déjà prise entre l'enqueue et cette lecture : dire
        # « position 0 » serait déroutant là où « 1re » est exact.
        position=max(1, len(file)),
    )
