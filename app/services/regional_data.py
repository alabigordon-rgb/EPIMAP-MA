from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np

from model.seir_regional import Region, build_distance_matrix

REGIONS_FILE = Path(__file__).resolve().parents[2] / "model" / "data" / "regions_morocco.json"


@lru_cache(maxsize=1)
def _payload() -> dict[str, Any]:
    return json.loads(REGIONS_FILE.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def get_regions() -> tuple[Region, ...]:
    """The 12 administrative regions, in the order used by every matrix."""
    return tuple(
        Region(
            id=r["id"],
            name=r["nom"],
            population=float(r["population"]),
            centroid=(float(r["centroide"][0]), float(r["centroide"][1])),
        )
        for r in _payload()["regions"]
    )


@lru_cache(maxsize=1)
def get_distances() -> np.ndarray:
    return build_distance_matrix(get_regions())


def region_ids() -> list[str]:
    return [r.id for r in get_regions()]


def regions_payload() -> dict[str, Any]:
    """Reference data for the interface: what a simulation will be run on.

    Public like the contact matrices: these are the inputs a user must be able
    to inspect before trusting a result, not a result themselves.
    """
    charge = _payload()
    regions = get_regions()
    distances = get_distances()
    meta = {r["id"]: r for r in charge["regions"]}

    return {
        "population_total": charge["population_totale"],
        "sources": {
            "populations": charge["source_populations"],
            "population_rgph_2014": charge["population_rgph_2014"],
            "geometry": charge["source_geometrie"],
            "generated_by": charge["genere_par"],
        },
        "regions": [
            {
                "id": r.id,
                "nom": r.name,
                "chef_lieu": meta[r.id]["chef_lieu"],
                "population": r.population,
                "part_population": meta[r.id]["part_population"],
                "population_rgph_2014": meta[r.id]["population_rgph_2014"],
                "densite_hab_km2": meta[r.id]["densite_hab_km2"],
                "urbanisation": meta[r.id]["urbanisation"],
                "centroide": list(r.centroid),
            }
            for r in regions
        ],
        "distances_km": np.round(distances, 1).tolist(),
        "notes": [
            "Les populations sont les parts du RGPH 2014 (HCP) appliquées au total du paquet "
            "scientifique, pour que les échelles nationale et régionale portent sur la même "
            "population.",
            "Chaque région reçoit la pyramide des âges nationale : le paquet scientifique ne "
            "fournit pas de pyramide régionale.",
            "Les distances sont calculées entre centroïdes de régions, pas entre chefs-lieux.",
        ],
    }
