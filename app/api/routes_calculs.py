from __future__ import annotations

from fastapi import APIRouter, Depends, status

from app.api.deposer import deposer
from app.auth.dependencies import current_user
from app.auth.models import User
from app.jobs.queue import File, get_queue
from app.jobs.schemas import TacheAcceptee
from app.jobs.tasks import (
    executer_contacts_de_foule,
    executer_dynamique_virale,
    executer_force_infection,
    executer_matrice_de_contact,
    executer_simulation_reseau,
)
from app.modeles.routes import modele_ouvert
from app.schemas import (
    ContactMatrixRequest,
    CrowdContactsRequest,
    ForceOfInfectionRequest,
    NetworkSimulationRequest,
    ViralDynamicsRequest,
)
from app.services.aerien_adapter import resultats_aeriens

router = APIRouter(prefix="/api/v1", tags=["calculs"])


@router.post(
    "/contact-matrix/run",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(modele_ouvert("contacts"))],
    response_model=TacheAcceptee,
)
def lancer_matrice_de_contact(
    payload: ContactMatrixRequest,
    user: User = Depends(current_user),
    file: File = Depends(get_queue),
) -> TacheAcceptee:
    """La matrice de contacts choisie, et ce qu'on en lit directement.

    Passe par la file comme le reste, bien que le calcul soit instantané : une
    seule voie de dépôt et de suivi vaut mieux que deux, et l'interface n'a
    ainsi qu'un cas à traiter. La tâche est terminée dès le premier sondage.
    """
    return deposer(executer_matrice_de_contact, payload, user, file)


@router.post(
    "/force-of-infection/run",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(modele_ouvert("lambda"))],
    response_model=TacheAcceptee,
)
def lancer_force_infection(
    payload: ForceOfInfectionRequest,
    user: User = Depends(current_user),
    file: File = Depends(get_queue),
) -> TacheAcceptee:
    """λᵢ = β · Σⱼ Cᵢⱼ · (Iⱼ/Nⱼ), pour la prévalence fournie."""
    return deposer(executer_force_infection, payload, user, file)


@router.post(
    "/network/simulate",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(modele_ouvert("network"))],
    response_model=TacheAcceptee,
)
def lancer_simulation_reseau(
    payload: NetworkSimulationRequest,
    user: User = Depends(current_user),
    file: File = Depends(get_queue),
) -> TacheAcceptee:
    """Compare huit scénarios d'intervention sur les cinq contextes sociaux.

    Le seul des trois à être une vraie simulation, et le plus lourd : environ
    vingt secondes pour les huit scénarios.
    """
    return deposer(executer_simulation_reseau, payload, user, file)


@router.post(
    "/crowd-contacts/run",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(modele_ouvert("foule"))],
    response_model=TacheAcceptee,
)
def lancer_contacts_de_foule(
    payload: CrowdContactsRequest,
    user: User = Depends(current_user),
    file: File = Depends(get_queue),
) -> TacheAcceptee:
    """Les matrices de contacts de Kanté et al. (2024), lieu par lieu."""
    return deposer(executer_contacts_de_foule, payload, user, file)


@router.post(
    "/viral-dynamics/run",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(modele_ouvert("viral"))],
    response_model=TacheAcceptee,
)
def lancer_dynamique_virale(
    payload: ViralDynamicsRequest,
    user: User = Depends(current_user),
    file: File = Depends(get_queue),
) -> TacheAcceptee:
    """Dynamique virale intra-hôte (Lamghari & Jebrane 2026).

    Seize simulations en plus de celle demandée, pour situer le scénario :
    deux à trois secondes aux valeurs de l'article.
    """
    return deposer(executer_dynamique_virale, payload, user, file)


@router.get("/airborne-transmission/results")
def resultats_transmission_aerienne():
    """Les figures 4 et 6 de Kanté et al. (2023), tirées des sorties de leur simulateur.

    Pas de dépôt en file : le simulateur n'est pas intégré, ces résultats sont
    fixes. Publics, comme les matrices de contacts.
    """
    return resultats_aeriens()
