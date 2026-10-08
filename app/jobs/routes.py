from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth.dependencies import current_user
from app.auth.models import User
from app.jobs.queue import File, get_queue
from app.jobs.schemas import EtatTacheReponse

router = APIRouter(prefix="/api/v1/jobs", tags=["jobs"])

_PANNE = (
    "La simulation n'a pas abouti. L'incident est enregistré côté serveur ; "
    "réessayez, et signalez-le si cela se reproduit."
)


@router.get("/{job_id}", response_model=EtatTacheReponse)
def suivre_tache(
    job_id: str,
    user: User = Depends(current_user),
    file: File = Depends(get_queue),
) -> EtatTacheReponse:
    """Où en est la simulation déposée sous cet identifiant.

    C'est l'endpoint que l'interface interroge en boucle. Il doit donc rester
    très bon marché : il lit le registre en mémoire, jamais la base, et ne
    calcule rien.
    """
    trouve = file.etat(job_id, user.id)
    if trouve is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Tâche introuvable.")
    tache, rang = trouve

    reponse = EtatTacheReponse(job_id=job_id, status=tache.statut)

    if tache.statut == "en_attente":
        reponse.position = rang
        return reponse

    if tache.statut == "echouee":
        # La tâche a levé : c'est un bug, pas un refus. On ne renvoie pas la
        # trace, qui n'aiderait pas l'utilisateur et en dirait trop.
        reponse.error = _PANNE
        return reponse

    if tache.statut == "terminee":
        resultat = tache.resultat or {}
        if resultat.get("ok"):
            reponse.simulation_id = resultat["simulation_id"]
        else:
            # Refus attendu : la raison vient du modèle et s'adresse à
            # l'utilisateur, qui peut corriger ses paramètres.
            reponse.status = "echouee"
            reponse.error = resultat.get("reason", _PANNE)

    return reponse
