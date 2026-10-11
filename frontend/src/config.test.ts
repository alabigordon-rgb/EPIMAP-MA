import { describe, expect, it } from 'vitest'
import { ECHELLE_REGIONALE_DISPONIBLE } from './config'
import { porteeUtilisable } from './catalogue'

/**
 * L'échelle régionale est désactivée, pas retirée. Ces tests fixent les deux
 * moitiés de cette phrase : elle n'est pas lançable, et tout ce qui la fait
 * tourner reste en place.
 */

describe('portées lançables', () => {
  it("n'offre pas l'échelle régionale tant qu'elle est désactivée", () => {
    expect(ECHELLE_REGIONALE_DISPONIBLE).toBe(false)
    expect(porteeUtilisable('regional')).toBe(false)
  })

  it("laisse toujours l'échelle nationale", () => {
    expect(porteeUtilisable('national')).toBe(true)
  })

  it('laisse les options qui ne sont pas des échelles', () => {
    // La règle vivait en double et la copie n'avait pas suivi leur arrivée :
    // le bouton « Continuer » restait grisé sur une option pourtant offerte.
    expect(porteeUtilisable('network')).toBe(true)
    expect(porteeUtilisable('lambda')).toBe(true)
    expect(porteeUtilisable('foule')).toBe(true)
    expect(porteeUtilisable('viral')).toBe(true)
  })

  it('retire la matrice seule, remplacée par les figures de son article', () => {
    expect(porteeUtilisable('contacts')).toBe(false)
  })
})

describe('le travail régional reste en place', () => {
  it('le moteur de lecture de la carte est toujours là', async () => {
    // Une exécution régionale déjà enregistrée doit rester consultable : ne
    // plus en proposer de nouvelles n'efface pas les anciennes.
    const module = await import('./components/results/mesuresRegionales')
    expect(typeof module.palier).toBe('function')
    expect(Object.keys(module.MESURES)).toEqual(['attaque', 'pic', 'arrivee'])
  })

  it('la carte et le tableau régionaux sont toujours exportés', async () => {
    const module = await import('./components/results/Regions')
    expect(typeof module.CarteRegions).toBe('function')
    expect(typeof module.TableauRegions).toBe('function')
  })
})
