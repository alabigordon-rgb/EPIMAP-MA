import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attendreLaTache } from './taches'
import type { EtatTacheReponse } from './types'

/**
 * Le sondage est ce qui remplace l'attente dans la requête. Trois propriétés
 * comptent : il s'arrête quand la tâche aboutit, il s'arrête quand elle
 * échoue, et il s'arrête quand on le lui demande — sans quoi une modale fermée
 * continuerait d'interroger le serveur indéfiniment.
 */

function etat(statut: EtatTacheReponse['status'], extra: Partial<EtatTacheReponse> = {}) {
  return {
    job_id: 'j1',
    status: statut,
    position: null,
    simulation_id: null,
    error: null,
    ...extra,
  } as EtatTacheReponse
}

let reponses: EtatTacheReponse[]

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => reponses.shift() ?? etat('terminee'),
    })),
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Laisse la boucle avancer : chaque tour attend un `setTimeout`. */
async function laisserTourner(tours: number) {
  for (let i = 0; i < tours; i++) {
    await vi.advanceTimersByTimeAsync(1000)
  }
}

describe('attendreLaTache', () => {
  it('cesse le suivi après le délai maximal', async () => {
    reponses = Array.from({ length: 10 }, () => etat('en_attente'))
    const promise = attendreLaTache('j1', () => {}, undefined, 1600)
    const assertion = expect(promise).rejects.toThrow('délai de suivi')
    await laisserTourner(3)
    await assertion
  })
  it('rend la main quand la tâche aboutit', async () => {
    reponses = [etat('en_attente'), etat('en_cours'), etat('terminee', { simulation_id: 7 })]

    const promesse = attendreLaTache('j1', () => {})
    await laisserTourner(4)

    expect((await promesse).simulation_id).toBe(7)
  })

  it('rend la main sur un échec, sans boucler indéfiniment', async () => {
    reponses = [etat('en_cours'), etat('echouee', { error: 'paramètres refusés' })]

    const promesse = attendreLaTache('j1', () => {})
    await laisserTourner(3)

    const final = await promesse
    expect(final.status).toBe('echouee')
    expect(final.error).toBe('paramètres refusés')
  })

  it('rapporte chaque état, pour que l’interface puisse le dire', async () => {
    reponses = [etat('en_attente', { position: 3 }), etat('en_cours'), etat('terminee')]
    const vus: string[] = []

    const promesse = attendreLaTache('j1', (e) => vus.push(e.status))
    await laisserTourner(4)
    await promesse

    expect(vus).toEqual(['en_attente', 'en_cours', 'terminee'])
  })

  it('s’arrête quand on l’interrompt', async () => {
    // Une modale fermée ne doit pas continuer d'interroger le serveur.
    reponses = [etat('en_cours'), etat('en_cours'), etat('en_cours')]
    const controle = new AbortController()

    const promesse = attendreLaTache('j1', () => controle.abort(), controle.signal)
    await laisserTourner(3)

    expect((await promesse).status).toBe('en_cours')
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1)
  })
})
