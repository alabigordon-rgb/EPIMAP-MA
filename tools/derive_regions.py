"""Dérive `model/data/regions_morocco.json` à partir des sources du dépôt.

Le fichier produit ne contient aucune donnée inventée :

  - les identifiants, noms et chefs-lieux viennent de
    `frontend/src/data/regionsMeta.ts` ;
  - les populations viennent du RGPH 2014 (HCP), telles que déjà présentes dans
    ce même fichier, puis remises à l'échelle du total porté par le paquet
    scientifique (36 910 000) — voir la note ci-dessous ;
  - les centroïdes sont calculés depuis la géométrie réelle de
    `frontend/src/data/regions.json`.

Remise à l'échelle des populations
----------------------------------
Le paquet scientifique travaille sur 36 910 000 habitants, le RGPH 2014 en
dénombre 33 848 242 : neuf pour cent d'écart, qui est l'accroissement entre le
recensement et la projection utilisée par l'article. Conserver les deux chiffres
tels quels ferait qu'une simulation régionale et une simulation nationale ne
porteraient pas sur la même population, et que leurs KPI ne seraient pas
comparables. On conserve donc les **parts** régionales du recensement, qui sont
la vraie information, et on les applique au total national du modèle.

Relancer :  python tools/derive_regions.py
"""

from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parents[1]
META_TS = RACINE / "frontend" / "src" / "data" / "regionsMeta.ts"
GEOJSON = RACINE / "frontend" / "src" / "data" / "regions.json"
SORTIE = RACINE / "model" / "data" / "regions_morocco.json"

RAYON_TERRE_KM = 6371.0


def lire_meta() -> list[dict]:
    """Extrait les lignes du tableau REGIONS de regionsMeta.ts."""
    texte = META_TS.read_text(encoding="utf-8")
    lignes = re.findall(r"\{\s*id:\s*'([^']+)'.*?\}", texte, flags=re.S)
    champs = re.findall(
        r"\{\s*id:\s*'(?P<id>[^']+)',\s*"
        r"nom:\s*(?P<nom>\"[^\"]+\"|'[^']+'),\s*"
        r"chefLieu:\s*'(?P<chef>[^']+)',\s*"
        r"population:\s*(?P<pop>\d+),\s*"
        r"densite:\s*(?P<densite>\d+),\s*"
        r"urbanisation:\s*(?P<urb>[\d.]+)",
        texte,
    )
    if len(champs) != 12 or len(lignes) != 12:
        raise SystemExit(f"12 régions attendues, {len(champs)} lues dans {META_TS}")
    return [
        {
            "id": c[0],
            "nom": c[1][1:-1],
            "chef_lieu": c[2],
            "population_rgph_2014": int(c[3]),
            "densite_hab_km2": int(c[4]),
            "urbanisation": float(c[5]),
        }
        for c in champs
    ]


def anneaux(geometrie: dict) -> list[list[list[float]]]:
    """Anneaux extérieurs, quelle que soit la forme Polygon / MultiPolygon."""
    if geometrie["type"] == "Polygon":
        return [geometrie["coordinates"][0]]
    return [polygone[0] for polygone in geometrie["coordinates"]]


def centroide(geometrie: dict) -> tuple[float, float]:
    """Centroïde pondéré par les aires des anneaux.

    Les longitudes sont comprimées par cos(latitude) avant le calcul : sans
    cela, l'aire d'un anneau est surestimée vers le nord et le centroïde d'une
    région étirée en latitude part trop haut. À l'échelle du Maroc, cette
    correction suffit — il ne s'agit que de placer un point représentatif pour
    un modèle de gravité, pas de mesurer une superficie.
    """
    lat_moyenne = sum(p[1] for a in anneaux(geometrie) for p in a) / sum(
        len(a) for a in anneaux(geometrie)
    )
    k = math.cos(math.radians(lat_moyenne))

    aire_totale = 0.0
    somme_x = 0.0
    somme_y = 0.0

    for anneau in anneaux(geometrie):
        points = [(p[0] * k, p[1]) for p in anneau]
        aire2 = 0.0
        cx = 0.0
        cy = 0.0
        # Les deux suites ont la même longueur par construction : chaque point est
        # apparié au suivant, le dernier au premier.
        for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1], strict=True):
            croix = x0 * y1 - x1 * y0
            aire2 += croix
            cx += (x0 + x1) * croix
            cy += (y0 + y1) * croix
        if abs(aire2) < 1e-12:
            continue
        aire = abs(aire2 / 2.0)
        aire_totale += aire
        somme_x += aire * cx / (3.0 * aire2)
        somme_y += aire * cy / (3.0 * aire2)

    if aire_totale <= 0:
        raise ValueError("Géométrie sans aire exploitable.")
    return somme_x / aire_totale / k, somme_y / aire_totale


def distance_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Distance orthodromique entre deux points (lon, lat)."""
    lon1, lat1 = math.radians(a[0]), math.radians(a[1])
    lon2, lat2 = math.radians(b[0]), math.radians(b[1])
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * RAYON_TERRE_KM * math.asin(math.sqrt(h))


def main() -> int:
    meta = lire_meta()
    geo = json.loads(GEOJSON.read_text(encoding="utf-8"))
    geometries = {f["properties"]["id"]: f["geometry"] for f in geo["features"]}

    manquantes = {r["id"] for r in meta} - geometries.keys()
    if manquantes:
        raise SystemExit(f"Géométrie absente pour : {sorted(manquantes)}")

    total_rgph = sum(r["population_rgph_2014"] for r in meta)
    total_modele = 36_910_000

    regions = []
    for r in meta:
        lon, lat = centroide(geometries[r["id"]])
        part = r["population_rgph_2014"] / total_rgph
        regions.append(
            {
                **r,
                "part_population": round(part, 9),
                "population": round(part * total_modele),
                "centroide": [round(lon, 5), round(lat, 5)],
            }
        )

    # L'arrondi de chaque région disperse quelques habitants ; on les rend à la
    # plus peuplée pour que la somme tombe juste sur le total du modèle.
    ecart = total_modele - sum(r["population"] for r in regions)
    if ecart:
        plus_peuplee = max(regions, key=lambda r: r["population"])
        plus_peuplee["population"] += ecart

    charge = {
        "source_populations": (
            "RGPH 2014 (HCP), parts remises à l'échelle du total du paquet scientifique"
        ),
        "population_totale": total_modele,
        "population_rgph_2014": total_rgph,
        "source_geometrie": "frontend/src/data/regions.json (centroïdes pondérés par les aires)",
        "genere_par": "tools/derive_regions.py",
        "regions": regions,
    }

    SORTIE.write_text(json.dumps(charge, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"{len(regions)} régions écrites dans {SORTIE.relative_to(RACINE)}")
    print(f"population totale : {sum(r['population'] for r in regions):,}")
    print()
    print(f"{'région':<28}{'population':>12}{'centroïde':>22}")
    for r in regions:
        lon, lat = r["centroide"]
        print(f"  {r['id']:<26}{r['population']:>12,}   {lat:7.3f} N {lon:8.3f} E")

    print()
    print("Quelques distances de contrôle (km) :")
    par_id = {r["id"]: tuple(r["centroide"]) for r in regions}
    for a, b in [
        ("casablanca-settat", "rabat-sale-kenitra"),
        ("casablanca-settat", "marrakech-safi"),
        ("tanger-tetouan-al-hoceima", "dakhla-oued-ed-dahab"),
        ("oriental", "souss-massa"),
    ]:
        print(f"  {a} ↔ {b} : {distance_km(par_id[a], par_id[b]):.0f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
