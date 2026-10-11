import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import AdminPage from './AdminPage'
import { chargerDemandes, creerCompte, renouvelerMotDePasse } from '../api/access'

vi.mock('../api/access', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/access')>()),
  chargerDemandes: vi.fn(),
  creerCompte: vi.fn(),
  renouvelerMotDePasse: vi.fn(),
}))
vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({ compte: { nom: 'Admin', role: 'admin' }, deconnexion: vi.fn() }),
}))
// L'en-tête de l'application signale une panne du service de calcul.
vi.mock('../state/useSimulation', () => ({
  useSimulation: () => ({ statutApi: 'connecte', erreurMetadonnees: null, reessayer: vi.fn() }),
}))
const demande = {
  id: 12,
  first_name: 'Aïcha',
  last_name: 'Benali',
  email: 'aicha+test@example.ma',
  created_at: '2026-10-08T12:00:00Z',
  user_id: null,
}
const acces = { user_id: 7, email: demande.email, password: 'secret&+?=test' }
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('crée le compte puis propose un mailto encodé, sans envoi automatique', async () => {
  vi.mocked(chargerDemandes).mockResolvedValue({ items: [demande], next_offset: null })
  vi.mocked(creerCompte).mockResolvedValue(acces)
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <AdminPage />
    </MemoryRouter>,
  )
  expect(screen.queryByRole('link', { name: /Envoyer les informations/ })).not.toBeInTheDocument()
  await user.click(await screen.findByRole('button', { name: 'Créer le compte' }))
  const lien = await screen.findByRole('link', { name: /Envoyer les informations par e-mail/ })
  const url = new URL(lien.getAttribute('href')!)
  expect(url.protocol).toBe('mailto:')
  expect(decodeURIComponent(url.pathname)).toBe(demande.email)
  expect(url.searchParams.get('subject')).toBe('Votre accès à EPIMAP·MA')
  expect(url.searchParams.get('body')).toContain('Bonjour Aïcha Benali,')
  expect(url.searchParams.get('body')).toContain(acces.password)
  expect(url.searchParams.get('body')).toContain(`${window.location.origin}/connexion`)
  expect(creerCompte).toHaveBeenCalledExactlyOnceWith(12)
  expect(screen.getByText('Compte créé')).toBeInTheDocument()
  expect(renouvelerMotDePasse).not.toHaveBeenCalled()
})

it('demande confirmation avant de remplacer un mot de passe après rechargement', async () => {
  vi.mocked(chargerDemandes).mockResolvedValue({
    items: [{ ...demande, user_id: 7 }],
    next_offset: null,
  })
  vi.mocked(renouvelerMotDePasse).mockResolvedValue(acces)
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <AdminPage />
    </MemoryRouter>,
  )
  await user.click(await screen.findByRole('button', { name: 'Préparer de nouveaux identifiants' }))
  expect(renouvelerMotDePasse).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Annuler' }))
  expect(renouvelerMotDePasse).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Préparer de nouveaux identifiants' }))
  await user.click(screen.getByRole('button', { name: 'Confirmer et préparer les identifiants' }))
  expect(await screen.findByRole('link', { name: /Envoyer les informations/ })).toBeInTheDocument()
  expect(renouvelerMotDePasse).toHaveBeenCalledExactlyOnceWith(12)
})
