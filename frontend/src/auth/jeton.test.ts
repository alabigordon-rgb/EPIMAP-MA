import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Le jeton est ce qui donne accès aux simulations. Trois propriétés comptent :
 * il survit à un rechargement, il disparaît vraiment quand on le jette, et son
 * stockage ne fait jamais tomber l'application — en navigation privée,
 * `localStorage` peut lever à l'écriture comme à la lecture.
 */

async function moduleNeuf() {
  // Le module garde une copie en mémoire, lue à l'import : il faut le
  // réimporter pour éprouver la relecture du stockage.
  vi.resetModules()
  return import('./jeton')
}

beforeEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

afterEach(() => {
  localStorage.clear()
})

describe('conservation', () => {
  it('relit le jeton écrit lors d’une session précédente', async () => {
    localStorage.setItem('epimap.jeton', 'jeton-persistant')
    const { lireJeton } = await moduleNeuf()
    expect(lireJeton()).toBe('jeton-persistant')
  })

  it('efface le stockage quand on jette le jeton', async () => {
    const { poserJeton, lireJeton } = await moduleNeuf()
    poserJeton('abc')
    expect(localStorage.getItem('epimap.jeton')).toBe('abc')

    poserJeton(null)
    expect(lireJeton()).toBeNull()
    expect(localStorage.getItem('epimap.jeton')).toBeNull()
  })
})

describe('en-tête d’autorisation', () => {
  it('porte le jeton quand il y en a un', async () => {
    const { poserJeton, enTeteAuth } = await moduleNeuf()
    poserJeton('abc')
    expect(enTeteAuth()).toEqual({ Authorization: 'Bearer abc' })
  })

  it('est vide sans session, plutôt que « Bearer null »', async () => {
    const { enTeteAuth } = await moduleNeuf()
    expect(enTeteAuth()).toEqual({})
  })
})

describe('session expirée', () => {
  it('prévient les abonnés et jette le jeton', async () => {
    const { poserJeton, lireJeton, surSessionExpiree, signalerSessionExpiree } = await moduleNeuf()
    poserJeton('abc')

    const prevenu = vi.fn()
    surSessionExpiree(prevenu)
    signalerSessionExpiree()

    expect(prevenu).toHaveBeenCalledOnce()
    expect(lireJeton()).toBeNull()
  })

  it('ne prévient plus après désabonnement', async () => {
    const { surSessionExpiree, signalerSessionExpiree } = await moduleNeuf()
    const prevenu = vi.fn()
    surSessionExpiree(prevenu)()
    signalerSessionExpiree()
    expect(prevenu).not.toHaveBeenCalled()
  })
})

describe('stockage indisponible', () => {
  it('garde la session en mémoire quand l’écriture échoue', async () => {
    const { poserJeton, lireJeton } = await moduleNeuf()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota dépassé')
    })

    // La session ne survivra pas au rechargement, mais l'onglet courant doit
    // rester utilisable : c'est le cas de la navigation privée.
    expect(() => poserJeton('abc')).not.toThrow()
    expect(lireJeton()).toBe('abc')
  })

  it('démarre sans session quand la lecture échoue', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('accès refusé')
    })
    const { lireJeton } = await moduleNeuf()
    expect(lireJeton()).toBeNull()
  })
})
