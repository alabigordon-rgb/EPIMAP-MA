from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.dependencies import admin_user
from app.db import get_session
from app.publications.models import Publication

router = APIRouter(prefix="/api/v1", tags=["publications"])

Texte = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class PublicationSaisie(BaseModel):
    title: Annotated[Texte, StringConstraints(max_length=300)]
    authors: Annotated[Texte, StringConstraints(max_length=300)]
    venue: Annotated[Texte, StringConstraints(max_length=200)]
    year: int = Field(ge=1900)
    url: Annotated[Texte, StringConstraints(max_length=500)]

    @field_validator("year")
    @classmethod
    def pas_dans_le_futur(cls, year: int) -> int:
        if year > datetime.now(UTC).year + 1:
            raise ValueError("L'année ne peut pas dépasser l'an prochain.")
        return year

    @field_validator("url")
    @classmethod
    def lien_web(cls, url: str) -> str:
        # Le lien finit dans un href de la page d'accueil : seul le web y a sa place,
        # pas un « javascript: » qui s'exécuterait chez chaque visiteur.
        morceaux = urlsplit(url)
        if morceaux.scheme not in {"http", "https"} or not morceaux.netloc:
            raise ValueError("Le lien doit être une adresse web complète (https://…).")
        return url


class PublicationVue(PublicationSaisie):
    model_config = ConfigDict(from_attributes=True)

    id: int


def _trouver(session: Session, publication_id: int) -> Publication:
    publication = session.get(Publication, publication_id)
    if publication is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Publication introuvable.")
    return publication


@router.get("/publications", response_model=list[PublicationVue])
def publications(session: Session = Depends(get_session)) -> list[Publication]:
    """Publiques, comme l'accueil qui les affiche : les plus récentes d'abord."""
    return list(
        session.scalars(select(Publication).order_by(Publication.year.desc(), Publication.id))
    )


@router.post(
    "/admin/publications",
    response_model=PublicationVue,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(admin_user)],
)
def ajouter(saisie: PublicationSaisie, session: Session = Depends(get_session)) -> Publication:
    publication = Publication(**saisie.model_dump())
    session.add(publication)
    session.commit()
    return publication


@router.put(
    "/admin/publications/{publication_id}",
    response_model=PublicationVue,
    dependencies=[Depends(admin_user)],
)
def modifier(
    publication_id: int, saisie: PublicationSaisie, session: Session = Depends(get_session)
) -> Publication:
    publication = _trouver(session, publication_id)
    for champ, valeur in saisie.model_dump().items():
        setattr(publication, champ, valeur)
    session.commit()
    return publication


@router.delete(
    "/admin/publications/{publication_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(admin_user)],
)
def supprimer(publication_id: int, session: Session = Depends(get_session)) -> Response:
    session.delete(_trouver(session, publication_id))
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
