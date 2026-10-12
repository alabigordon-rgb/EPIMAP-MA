"""Transmission aérienne : les résultats de Kanté et al. (2023) retrouvés dans les données."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="module")
def resultats(client: TestClient) -> dict:
    # Publics, sans compte : ce sont des résultats d'article, pas un calcul.
    reponse = client.get("/api/v1/airborne-transmission/results")
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


@pytest.mark.parametrize(
    ("lieu", "plus_exposees"),
    [
        # Section 3.1.2 de l'article.
        ("house", {"15-19", "35-39", "55-59"}),
        ("public", {"10-14", "50-54", "65-69"}),
        ("work", {"15-19", "30-34", "60-64"}),
    ],
)
def test_figure_4_finds_the_most_exposed_age_groups_of_the_paper(
    resultats: dict, lieu: str, plus_exposees: set
):
    ages = resultats["age_labels"]
    valeurs = next(l for l in resultats["lieux"] if l["id"] == lieu)["moyenne"]
    classees = sorted((v, age) for v, age in zip(valeurs, ages, strict=True) if v is not None)
    assert {age for _, age in classees[-3:]} == plus_exposees


def test_an_age_group_absent_from_a_place_has_no_bar(resultats: dict):
    ecoles = next(l for l in resultats["lieux"] if l["id"] == "schools")
    assert ecoles["moyenne"][0] is None and ecoles["erreur"][0] is None
    assert ecoles["moyenne"][1] is not None


def test_figure_6_finds_the_mask_reductions_of_the_paper(resultats: dict):
    masques = resultats["masques"]
    assert masques["parts_percent"] == [25, 50, 75]
    reductions = {t["id"]: t["reduction_percent"] for t in masques["types"]}
    # Tableau 3 et figure 6 : 15/32/49 % (chirurgical), 5/8/13 % (tissu), 45/68 % (N95).
    attendu = {"n95": [22.6, 45, 68], "chirurgical": [15, 32, 49], "tissu": [5, 8, 13]}
    for masque, valeurs in attendu.items():
        assert reductions[masque] == pytest.approx(valeurs, abs=1)
