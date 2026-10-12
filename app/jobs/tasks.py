from __future__ import annotations

from collections.abc import Callable
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
from typing import Any

from app.auth.models import User
from app.db import SessionLocal
from app.schemas import (
    ContactMatrixRequest,
    CrowdContactsRequest,
    ForceOfInfectionRequest,
    NationalSimulationRequest,
    NetworkSimulationRequest,
    RegionalSimulationRequest,
    ViralDynamicsRequest,
)
from app.services.contacts_adapter import (
    run_contact_matrix,
    run_crowd_contacts,
    run_force_of_infection,
)
from app.services.model_adapter import contact_matrix_payload, run_national_simulation
from app.services.network_adapter import run_network_simulation
from app.services.regional_adapter import run_regional_simulation
from app.services.viral_adapter import run_viral_dynamics
from app.simulations import service as historique

#: Ce que la tâche renvoie. Le résultat lui-même n'y figure pas : il pèse de
#: 20 à 250 ko et il est déjà écrit en base. Le garder aussi dans le registre de
#: la file reviendrait à le stocker deux fois, avec le risque qu'ils divergent.
Resultat = dict[str, Any]

#: Chaque portée : comment valider son corps de requête, et quoi appeler.
#: Une seule table plutôt qu'une cascade de `if` — ajouter une option se voit
#: alors d'un coup d'œil, et rien ne peut être oublié en chemin.
CALCULS: dict[str, tuple[type, Callable[[Any], Resultat]]] = {
    "national": (NationalSimulationRequest, run_national_simulation),
    "regional": (RegionalSimulationRequest, run_regional_simulation),
    "network": (NetworkSimulationRequest, run_network_simulation),
    "contacts": (ContactMatrixRequest, run_contact_matrix),
    "lambda": (ForceOfInfectionRequest, run_force_of_infection),
    "foule": (CrowdContactsRequest, run_crowd_contacts),
    "viral": (ViralDynamicsRequest, run_viral_dynamics),
}


@lru_cache(maxsize=1)
def provenance() -> dict[str, str]:
    root = Path(__file__).resolve().parents[2]
    engine = sha256()
    data = sha256()
    for path in sorted((root / "model").rglob("*.py")) + sorted(
        (root / "app" / "services").glob("*.py")
    ):
        engine.update(str(path.relative_to(root)).encode())
        engine.update(path.read_bytes())
    for path in sorted((root / "model" / "data").rglob("*")):
        if path.is_file():
            data.update(str(path.relative_to(root)).encode())
            data.update(path.read_bytes())
    return {"engine_sha256": engine.hexdigest(), "data_sha256": data.hexdigest()}


def _executer(portee: str, payload: dict[str, Any], user_id: int) -> Resultat:
    """Corps commun à toutes les portées.

    La tâche ne partage pas la session de base de données de la requête qui l'a
    déposée : celle-ci est refermée bien avant. On reçoit donc un identifiant de
    compte, pas un ``User`` — un objet SQLAlchemy attaché à une session fermée
    serait inutilisable — et on ouvre ici notre propre session, refermée avant
    de rendre la main.
    """
    schema, calculer = CALCULS[portee]

    with SessionLocal() as session:
        user = session.get(User, user_id)
        if user is None or not user.is_active:
            return {"ok": False, "reason": "Ce compte n'est plus actif."}

    try:
        resultat = calculer(schema(**payload))
    except (KeyError, ValueError) as exc:
        # Un refus attendu — des paramètres que le modèle n'accepte pas — est
        # un *résultat*, pas une panne. Le distinguer d'un bug permet
        # d'afficher la vraie raison à l'utilisateur plutôt qu'un message
        # générique, et de ne pas polluer la file des tâches en échec.
        return {"ok": False, "reason": str(exc)}

    resultat["provenance"] = provenance()
    if portee in {"national", "regional"}:
        resultat["contact_matrix"] = contact_matrix_payload(
            payload["contact_set"], payload["context"]
        )

    with SessionLocal() as session:
        user = session.get(User, user_id)
        if user is None or not user.is_active:
            # Le compte peut avoir été révoqué pendant le calcul.
            return {"ok": False, "reason": "Ce compte n'est plus actif."}
        enregistree = historique.record(session, user, portee, payload, resultat)
        return {"ok": True, "simulation_id": enregistree.id}


def executer_simulation_nationale(payload: dict[str, Any], user_id: int) -> Resultat:
    return _executer("national", payload, user_id)


def executer_simulation_regionale(payload: dict[str, Any], user_id: int) -> Resultat:
    return _executer("regional", payload, user_id)


def executer_simulation_reseau(payload: dict[str, Any], user_id: int) -> Resultat:
    return _executer("network", payload, user_id)


def executer_matrice_de_contact(payload: dict[str, Any], user_id: int) -> Resultat:
    return _executer("contacts", payload, user_id)


def executer_force_infection(payload: dict[str, Any], user_id: int) -> Resultat:
    return _executer("lambda", payload, user_id)


def executer_contacts_de_foule(payload: dict[str, Any], user_id: int) -> Resultat:
    return _executer("foule", payload, user_id)


def executer_dynamique_virale(payload: dict[str, Any], user_id: int) -> Resultat:
    return _executer("viral", payload, user_id)


#: La portée de chaque tâche, que la file retient pour le suivi des calculs.
PORTEE_DES_TACHES: dict[Callable[[dict[str, Any], int], Resultat], str] = {
    executer_simulation_nationale: "national",
    executer_simulation_regionale: "regional",
    executer_simulation_reseau: "network",
    executer_matrice_de_contact: "contacts",
    executer_force_infection: "lambda",
    executer_contacts_de_foule: "foule",
    executer_dynamique_virale: "viral",
}
