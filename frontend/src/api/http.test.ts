import { afterEach, expect, it, vi } from 'vitest'
import { poserJeton, lireJeton } from '../auth/jeton'
import { requete } from './http'

afterEach(() => {
  poserJeton(null)
  vi.unstubAllGlobals()
})

it('un 401 tardif ne déconnecte pas le compte après renouvellement de son jeton', async () => {
  let repondre!: (response: Response) => void
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          repondre = resolve
        }),
    ),
  )
  poserJeton('ancien')
  const appel = requete('/api/v1/auth/me', { authentifie: true })
  const rejet = expect(appel).rejects.toMatchObject({ status: 401 })
  poserJeton('renouvele')
  repondre(new Response(JSON.stringify({ detail: 'Session révoquée' }), { status: 401 }))
  await rejet
  expect(lireJeton()).toBe('renouvele')
})

it('un 401 concernant le jeton courant ferme toujours la session', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })))
  poserJeton('courant')
  await expect(requete('/api/v1/auth/me', { authentifie: true })).rejects.toMatchObject({
    status: 401,
  })
  expect(lireJeton()).toBeNull()
})
