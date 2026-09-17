from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from redis import Redis
from rq import Queue
from rq.exceptions import NoSuchJobError
from rq.job import Job

from app.auth.dependencies import current_user
from app.auth.models import User
from app.jobs.queue import get_queue, get_redis
from app.jobs.schemas import EtatTache, EtatTacheReponse

router = APIRouter(prefix="/api/v1/jobs", tags=["jobs"])


#: Traduction des états de RQ vers les quatre qui intéressent l'interface.
_ETATS: dict[str, EtatTache] = {
    "queued": "en_attente",
    "deferred": "en_attente",
    "scheduled": "en_attente",
    "started": "en_cours",
    "finished": "terminee",
    "failed": "echouee",
    "canceled": "echouee",
    "stopped": "echouee",
}

_PANNE = (
    "La simulation n'a pas abouti. L'incident est enregistré côté serveur ; "
    "réessayez, et signalez-le si cela se reproduit."
)


def _position(job: Job, file: Queue) -> int | None:
    """Rang dans la file, ou ``None`` si la tâche n'y est plus.

    RQ n'expose pas de compteur : on demande la liste des identifiants en
    attente et on y cherche le nôtre. À une poignée de tâches c'est immédiat ;
    sur une file de milliers d'éléments, il faudrait s'en passer.
    """
    try:
        identifiants = file.get_job_ids()
        return identifiants.index(job.id) + 1
    except ValueError:
        return None


def _charger(job_id: str, user: User, redis: Redis) -> Job:
    """La tâche, à condition qu'elle appartienne à l'appelant.

    Un identifiant de tâche est un UUID, donc difficile à deviner — mais
    « difficile à deviner » n'est pas un contrôle d'accès. Le propriétaire est
    inscrit dans les métadonnées au dépôt, et vérifié ici.

    Inconnue et « pas à vous » répondent la même chose, comme pour les
    simulations : les distinguer dirait quelles tâches existent.
    """
    try:
        job = Job.fetch(job_id, connection=redis)
    except NoSuchJobError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Tâche introuvable.") from exc

    if job.meta.get("user_id") != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Tâche introuvable.")
    return job


@router.get("/{job_id}", response_model=EtatTacheReponse)
def suivre_tache(
    job_id: str,
    user: User = Depends(current_user),
    redis: Redis = Depends(get_redis),
    file: Queue = Depends(get_queue),
) -> EtatTacheReponse:
    """Où en est la simulation déposée sous cet identifiant.

    C'est l'endpoint que l'interface interroge en boucle. Il doit donc rester
    très bon marché : il lit Redis, jamais la base, et ne calcule rien.
    """
    job = _charger(job_id, user, redis)
    etat = _ETATS.get(job.get_status(), "en_attente")

    reponse = EtatTacheReponse(job_id=job.id, status=etat)

    if etat == "en_attente":
        reponse.position = _position(job, file)
        return reponse

    if etat == "echouee":
        # La tâche a levé : c'est un bug, pas un refus. On ne renvoie pas la
        # trace, qui n'aiderait pas l'utilisateur et en dirait trop.
        reponse.error = _PANNE
        return reponse

    if etat == "terminee":
        resultat = job.return_value() or {}
        if resultat.get("ok"):
            reponse.simulation_id = resultat["simulation_id"]
        else:
            # Refus attendu : la raison vient du modèle et s'adresse à
            # l'utilisateur, qui peut corriger ses paramètres.
            reponse.status = "echouee"
            reponse.error = resultat.get("reason", _PANNE)

    return reponse
