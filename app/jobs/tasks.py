from __future__ import annotations

from typing import Any

from app.auth.models import User
from app.db import SessionLocal
from app.schemas import NationalSimulationRequest, RegionalSimulationRequest
from app.services.model_adapter import run_national_simulation
from app.services.regional_adapter import run_regional_simulation
from app.simulations import service as historique

#: Ce que la tâche renvoie. Le résultat de la simulation lui-même n'y figure
#: pas : il fait 60 à 250 ko et il est déjà écrit en base. Le faire aussi
#: transiter par Redis reviendrait à le stocker deux fois, avec le risque que
#: les deux copies divergent.
Resultat = dict[str, Any]


def _executer(
    portee: str,
    payload: dict[str, Any],
    user_id: int,
) -> Resultat:
    """Corps commun aux deux échelles.

    Le worker est un processus séparé : il ne partage ni la session de base de
    données de l'API, ni ses objets. On reçoit donc un identifiant de compte,
    pas un ``User`` — un objet SQLAlchemy attaché à une session fermée ne
    survivrait pas à la sérialisation — et on ouvre ici notre propre session,
    refermée avant de rendre la main.
    """
    if portee == "regional":
        requete = RegionalSimulationRequest(**payload)
        calculer = run_regional_simulation
    else:
        requete = NationalSimulationRequest(**payload)
        calculer = run_national_simulation

    try:
        resultat = calculer(requete)
    except (KeyError, ValueError) as exc:
        # Un refus attendu — des paramètres que le modèle n'accepte pas — est
        # un *résultat*, pas une panne. Le distinguer d'un bug permet
        # d'afficher la vraie raison à l'utilisateur plutôt qu'un message
        # générique, et de ne pas polluer la file des tâches en échec.
        return {"ok": False, "reason": str(exc)}

    with SessionLocal() as session:
        user = session.get(User, user_id)
        if user is None:
            # Le compte a disparu pendant que la tâche attendait son tour.
            return {"ok": False, "reason": "Ce compte n'existe plus."}
        enregistree = historique.record(session, user, portee, payload, resultat)
        return {"ok": True, "simulation_id": enregistree.id}


def executer_simulation_nationale(payload: dict[str, Any], user_id: int) -> Resultat:
    return _executer("national", payload, user_id)


def executer_simulation_regionale(payload: dict[str, Any], user_id: int) -> Resultat:
    return _executer("regional", payload, user_id)
