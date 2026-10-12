import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthProvider'
import { ecrireSession, lireSession, type Compte } from '../auth/contexte'
import { poserJeton, lireJeton } from '../auth/jeton'
import ComptePage from './ComptePage'

vi.mock('../state/useSimulation', () => ({
  useSimulation: () => ({ statutApi: 'connecte', erreurMetadonnees: null, reessayer: vi.fn() }),
}))
const compte: Compte = { id: 42, nom: 'Admin', email: 'admin@example.ma', role: 'admin' }
const compteApi = { id: 42, name: 'Admin', email: compte.email, role: 'admin' }
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status })

afterEach(() => {
  cleanup()
  poserJeton(null)
  localStorage.clear()
  vi.unstubAllGlobals()
})

function afficher(role: 'user' | 'admin' = 'admin') {
  poserJeton('session-initiale')
  ecrireSession({ ...compte, role })
  render(
    <MemoryRouter initialEntries={['/compte']}>
      <AuthProvider>
        <ComptePage />
      </AuthProvider>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

it('réserve le formulaire à l’administration', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ ...compteApi, role: 'user' })))
  afficher('user')
  await waitFor(() => expect(lireSession()?.role).toBe('user'))
  expect(
    screen.queryByRole('heading', { name: 'Modifier mes identifiants' }),
  ).not.toBeInTheDocument()
  expect(screen.getByText(/demandez-lui de vous générer/)).toBeInTheDocument()
})

it('change les identifiants, renouvelle la session et efface les mots de passe du formulaire', async () => {
  let repondre!: (response: Response) => void
  const fetch = vi.fn((_url: string, options?: RequestInit) =>
    options?.method === 'PATCH'
      ? new Promise<Response>((resolve) => {
          repondre = resolve
        })
      : Promise.resolve(json(compteApi)),
  )
  vi.stubGlobal('fetch', fetch)
  const user = afficher()
  const enregistrer = screen.getByRole('button', { name: 'Enregistrer les modifications' })
  expect(enregistrer).toBeDisabled()
  await user.clear(screen.getByLabelText('Nom affiché'))
  await user.type(screen.getByLabelText('Nom affiché'), 'Aïcha')
  await user.clear(screen.getByLabelText('Adresse e-mail de connexion'))
  await user.type(screen.getByLabelText('Adresse e-mail de connexion'), 'Nouvelle@example.ma')
  await user.type(screen.getByLabelText('Mot de passe actuel'), 'mot-de-passe-actuel')
  await user.type(screen.getByLabelText(/^Nouveau mot de passe/), 'nouveau-mot-de-passe')
  await user.type(
    screen.getByLabelText('Confirmer le nouveau mot de passe'),
    'nouveau-mot-de-passe',
  )
  await user.click(enregistrer)
  expect(screen.getByRole('button', { name: 'Enregistrement…' })).toBeDisabled()
  expect(screen.getByLabelText('Nom affiché')).toBeDisabled()
  const appel = fetch.mock.calls.find(([, options]) => options?.method === 'PATCH')!
  expect(appel[0]).toBe('/api/v1/auth/me')
  expect(appel[1]?.headers).toMatchObject({ Authorization: 'Bearer session-initiale' })
  expect(JSON.parse(appel[1]?.body as string)).toEqual({
    name: 'Aïcha',
    email: 'nouvelle@example.ma',
    current_password: 'mot-de-passe-actuel',
    new_password: 'nouveau-mot-de-passe',
  })
  await act(async () =>
    repondre(
      json({
        access_token: 'session-renouvelee',
        account: { ...compteApi, name: 'Aïcha', email: 'nouvelle@example.ma' },
      }),
    ),
  )
  expect(await screen.findByRole('status')).toHaveTextContent('Informations enregistrées')
  expect(lireJeton()).toBe('session-renouvelee')
  expect(lireSession()).toEqual({ ...compte, nom: 'Aïcha', email: 'nouvelle@example.ma' })
  expect(screen.getByRole('button', { name: 'Compte de Aïcha' })).toBeInTheDocument()
  for (const label of [
    'Mot de passe actuel',
    /^Nouveau mot de passe/,
    'Confirmer le nouveau mot de passe',
  ])
    expect(screen.getByLabelText(label)).toHaveValue('')
  expect(JSON.stringify(localStorage)).not.toContain('mot-de-passe')
})

it('vérifie la confirmation avant tout appel et conserve la saisie en cas de refus du serveur', async () => {
  const fetch = vi.fn((_url: string, options?: RequestInit) =>
    Promise.resolve(
      options?.method === 'PATCH'
        ? json({ detail: 'Le mot de passe actuel est incorrect.' }, 403)
        : json(compteApi),
    ),
  )
  vi.stubGlobal('fetch', fetch)
  const user = afficher()
  await user.type(screen.getByLabelText('Mot de passe actuel'), 'incorrect')
  await user.type(screen.getByLabelText(/^Nouveau mot de passe/), 'nouveau-mot-de-passe')
  await user.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), 'different')
  await user.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))
  expect(screen.getByRole('alert')).toHaveTextContent('ne correspondent pas')
  expect(fetch.mock.calls.filter(([, options]) => options?.method === 'PATCH')).toHaveLength(0)
  await user.clear(screen.getByLabelText('Confirmer le nouveau mot de passe'))
  await user.type(
    screen.getByLabelText('Confirmer le nouveau mot de passe'),
    'nouveau-mot-de-passe',
  )
  await user.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('actuel est incorrect')
  expect(lireJeton()).toBe('session-initiale')
  expect(screen.getByLabelText(/^Nouveau mot de passe/)).toHaveValue('nouveau-mot-de-passe')
  expect(screen.getByRole('button', { name: 'Enregistrer les modifications' })).toBeEnabled()
})

it('une vérification initiale tardive ne restaure pas les anciennes informations', async () => {
  let repondreVerification!: (response: Response) => void
  const fetch = vi.fn((_url: string, options?: RequestInit) =>
    options?.method === 'PATCH'
      ? Promise.resolve(
          json({
            access_token: 'session-renouvelee',
            account: { ...compteApi, name: 'Nouveau nom' },
          }),
        )
      : new Promise<Response>((resolve) => {
          repondreVerification = resolve
        }),
  )
  vi.stubGlobal('fetch', fetch)
  const user = afficher()
  await user.clear(screen.getByLabelText('Nom affiché'))
  await user.type(screen.getByLabelText('Nom affiché'), 'Nouveau nom')
  await user.type(screen.getByLabelText('Mot de passe actuel'), 'mot-de-passe-actuel')
  await user.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Informations enregistrées')
  const body = JSON.parse(
    fetch.mock.calls.find(([, options]) => options?.method === 'PATCH')![1]?.body as string,
  )
  expect(body).not.toHaveProperty('new_password')
  await act(async () => repondreVerification(json(compteApi)))
  expect(lireSession()?.nom).toBe('Nouveau nom')
  expect(screen.getByRole('button', { name: 'Compte de Nouveau nom' })).toBeInTheDocument()
})
