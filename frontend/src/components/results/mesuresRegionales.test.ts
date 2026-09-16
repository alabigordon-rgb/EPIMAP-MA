import { describe, expect, it } from 'vitest'
import { MESURES, palier } from './mesuresRegionales'
import { RAMPE } from '../../viz/palette'

/**
 * `palier` porte la seule vraie décision de la choroplèthe : à quelle teinte
 * correspond une valeur, et dans quel sens va l'échelle. Une inversion de sens
 * ne plante rien — elle dessine simplement la carte à l'envers.
 */

const DERNIER = RAMPE.length - 1

describe('échelle croissante', () => {
  it('place le minimum au clair et le maximum au foncé', () => {
    expect(palier(0, 0, 100, true)).toBe(0)
    expect(palier(100, 0, 100, true)).toBe(DERNIER)
  })

  it('place une valeur médiane au milieu de la rampe', () => {
    expect(palier(50, 0, 100, true)).toBe(Math.round(DERNIER / 2))
  })
})

describe('échelle décroissante', () => {
  it("inverse la rampe : c'est le tôt qui doit être foncé", () => {
    // Pour un jour d'arrivée, arriver tôt est grave. Le minimum doit donc
    // recevoir la teinte la plus soutenue.
    expect(palier(0, 0, 100, false)).toBe(DERNIER)
    expect(palier(100, 0, 100, false)).toBe(0)
  })
})

describe('cas limites', () => {
  it('rend null pour une valeur absente', () => {
    expect(palier(null, 0, 100, true)).toBeNull()
    expect(palier(Number.NaN, 0, 100, true)).toBeNull()
  })

  it('ne sort jamais de la rampe, même hors bornes', () => {
    expect(palier(-50, 0, 100, true)).toBe(0)
    expect(palier(150, 0, 100, true)).toBe(DERNIER)
  })

  it('choisit une teinte définie quand toutes les régions sont à égalité', () => {
    // Division par zéro possible si min et max coïncident.
    expect(palier(42, 42, 42, true)).toBe(DERNIER)
  })
})

describe('mesures proposées', () => {
  it("n'inverse la rampe que pour le jour d'arrivée", () => {
    expect(MESURES.attaque.croissant).toBe(true)
    expect(MESURES.pic.croissant).toBe(true)
    expect(MESURES.arrivee.croissant).toBe(false)
  })

  it('sait lire une région jamais atteinte sans planter', () => {
    const jamaisAtteinte = { arrival_day: null } as Parameters<typeof MESURES.arrivee.lire>[0]
    expect(MESURES.arrivee.lire(jamaisAtteinte)).toBeNull()
  })
})
