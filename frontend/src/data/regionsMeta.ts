/**
 * Métadonnées des 12 régions administratives du Maroc (découpage 2015).
 *
 * ⚠️ SOURCES / STATUT DES DONNÉES
 * - population    : RGPH 2014 (HCP). À remplacer par les projections 2024 si disponibles.
 * - densite       : hab/km², calculée à partir des superficies officielles.
 * - litsRea       : PLACEHOLDER. Estimation à 8 lits de réanimation / 100 000 hab.
 *                   À remplacer par les données réelles du Ministère de la Santé.
 * - r0Local       : PLACEHOLDER calibratoire. Modulé par l'urbanisation ; sera
 *                   remplacé par les β/γ estimés par le PINN (problème inverse).
 */

export interface Region {
  /** slug, sert de clé partout (carte, contrôles, résultats) */
  id: string
  nom: string
  chefLieu: string
  population: number
  /** hab/km² */
  densite: number
  /** fraction de population urbaine, ∈ [0,1] */
  urbanisation: number
  /** R₀ local, placeholder calibratoire */
  r0Local: number
}

// prettier-ignore
export const REGIONS: Region[] = [
  { id: 'tanger-tetouan-al-hoceima', nom: 'Tanger-Tétouan-Al Hoceïma', chefLieu: 'Tanger',      population: 3556729, densite: 174, urbanisation: 0.61, r0Local: 2.8 },
  { id: 'oriental',                  nom: "L'Oriental",                chefLieu: 'Oujda',       population: 2314346, densite:  25, urbanisation: 0.66, r0Local: 2.4 },
  { id: 'fes-meknes',                nom: 'Fès-Meknès',                chefLieu: 'Fès',         population: 4236892, densite:  95, urbanisation: 0.62, r0Local: 2.7 },
  { id: 'rabat-sale-kenitra',        nom: 'Rabat-Salé-Kénitra',        chefLieu: 'Rabat',       population: 4580866, densite: 249, urbanisation: 0.70, r0Local: 2.9 },
  { id: 'beni-mellal-khenifra',      nom: 'Béni Mellal-Khénifra',      chefLieu: 'Béni Mellal', population: 2520776, densite:  85, urbanisation: 0.50, r0Local: 2.3 },
  { id: 'casablanca-settat',         nom: 'Casablanca-Settat',         chefLieu: 'Casablanca',  population: 6861739, densite: 353, urbanisation: 0.74, r0Local: 3.1 },
  { id: 'marrakech-safi',            nom: 'Marrakech-Safi',            chefLieu: 'Marrakech',   population: 4520569, densite: 110, urbanisation: 0.54, r0Local: 2.6 },
  { id: 'draa-tafilalet',            nom: 'Drâa-Tafilalet',            chefLieu: 'Errachidia',  population: 1635008, densite:  13, urbanisation: 0.36, r0Local: 2.0 },
  { id: 'souss-massa',               nom: 'Souss-Massa',               chefLieu: 'Agadir',      population: 2676847, densite:  50, urbanisation: 0.58, r0Local: 2.5 },
  { id: 'guelmim-oued-noun',         nom: 'Guelmim-Oued Noun',         chefLieu: 'Guelmim',     population:  433757, densite:   6, urbanisation: 0.65, r0Local: 2.2 },
  { id: 'laayoune-sakia-el-hamra',   nom: 'Laâyoune-Sakia El Hamra',   chefLieu: 'Laâyoune',    population:  367758, densite:   3, urbanisation: 0.93, r0Local: 2.3 },
  { id: 'dakhla-oued-ed-dahab',      nom: 'Dakhla-Oued Ed-Dahab',      chefLieu: 'Dakhla',      population:  142955, densite:   1, urbanisation: 0.73, r0Local: 2.1 },
]

export const REGION_BY_ID: Record<string, Region> = Object.fromEntries(
  REGIONS.map((r) => [r.id, r]),
)

/** Lits de réanimation estimés (placeholder : 8 / 100 000 hab). */
export const LITS_REA_PAR_100K = 8
export function litsRea(region: Region): number {
  return Math.round((region.population / 100000) * LITS_REA_PAR_100K)
}

/** Foyer épidémique initial par défaut. */
export const FOYER_DEFAUT = 'casablanca-settat'
