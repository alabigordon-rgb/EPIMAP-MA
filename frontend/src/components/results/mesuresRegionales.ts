import type { LigneRegion } from '../../api/types'
import { RAMPE } from '../../viz/palette'

/**
 * La logique de lecture de la carte régionale, à part du composant.
 *
 * Séparée parce qu'un fichier qui exporte autre chose que des composants
 * casse le rechargement à chaud — et parce que c'est ici que se trouve la
 * seule vraie décision de la choroplèthe, donc ce qui mérite d'être testé.
 */

/**
 * Ce qu'on peut lire sur la carte.
 *
 * Trois questions, trois mesures. `croissant` dit dans quel sens va la rampe :
 * pour un jour d'arrivée, c'est *tôt* qui doit être foncé, puisque c'est tôt
 * qui est grave.
 */
export const MESURES = {
  attaque: {
    label: "Taux d'attaque",
    unite: '%',
    lire: (r: LigneRegion) => r.attack_rate_percent,
    format: (v: number) => `${v.toFixed(1).replace('.', ',')} %`,
    croissant: true,
    aide: "Part de la population régionale ayant quitté l'état susceptible.",
  },
  pic: {
    label: 'Prévalence au pic',
    unite: '%',
    lire: (r: LigneRegion) => r.peak_prevalence_percent,
    format: (v: number) => `${v.toFixed(1).replace('.', ',')} %`,
    croissant: true,
    aide: 'Part de la population régionale infectieuse au moment le plus fort.',
  },
  arrivee: {
    label: "Jour d'arrivée",
    unite: 'j',
    lire: (r: LigneRegion) => r.arrival_day,
    format: (v: number) => `jour ${Math.round(v)}`,
    croissant: false,
    aide: 'Premier jour où la région compte au moins un cas infectieux. Le foncé marque les régions atteintes le plus tôt.',
  },
} as const

export type CleMesure = keyof typeof MESURES

/**
 * Index dans la rampe, ou `null` pour une valeur absente.
 *
 * Exportée parce qu'elle porte la seule vraie décision de la carte : à quelle
 * teinte correspond une valeur, et dans quel sens va l'échelle.
 */
export function palier(
  valeur: number | null,
  min: number,
  max: number,
  croissant: boolean,
): number | null {
  if (valeur === null || !Number.isFinite(valeur)) return null
  if (max <= min) return RAMPE.length - 1
  const t = (valeur - min) / (max - min)
  const oriente = croissant ? t : 1 - t
  return Math.min(RAMPE.length - 1, Math.max(0, Math.round(oriente * (RAMPE.length - 1))))
}
