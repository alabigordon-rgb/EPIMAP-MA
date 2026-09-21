import { describe, expect, it } from 'vitest'
import { CATALOGUE, porteeUtilisable } from '../catalogue'

/**
 * Le bouton « Continuer » est grisé quand `porteeUtilisable` répond faux.
 * Cette règle vivait en double, et la copie n'avait pas suivi l'arrivée des
 * trois dernières options : on pouvait sélectionner une option offerte sans
 * pouvoir continuer.
 */

describe('accès à l’étape des paramètres', () => {
  it('suit exactement ce que le catalogue annonce', () => {
    for (const fiche of CATALOGUE) {
      expect(porteeUtilisable(fiche.id), fiche.nom).toBe(fiche.disponible)
    }
  })

  it('laisse continuer sur toute option marquée disponible', () => {
    const offertes = CATALOGUE.filter((f) => f.disponible).map((f) => f.id)
    // Quatre aujourd'hui : l'échelle régionale est la seule désactivée.
    expect(offertes).toEqual(['national', 'network', 'contacts', 'lambda'])
    for (const id of offertes) expect(porteeUtilisable(id), id).toBe(true)
  })

  it('ne laisse pas continuer sur une option indisponible', () => {
    for (const fiche of CATALOGUE.filter((f) => !f.disponible)) {
      expect(porteeUtilisable(fiche.id), fiche.nom).toBe(false)
    }
  })
})
