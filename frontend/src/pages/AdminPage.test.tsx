import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import AdminPage from './AdminPage'
import {
  chargerDemandes,
  creerCompte,
  renouvelerMotDePasse,
  supprimerDemande,
  chargerComptes,
  modifierStatutCompte,
  supprimerCompte,
} from '../api/access'

vi.mock('../api/access', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/access')>()),
  chargerDemandes: vi.fn(),
  creerCompte: vi.fn(),
  renouvelerMotDePasse: vi.fn(),
  supprimerDemande: vi.fn(),
  chargerComptes: vi.fn(),
  modifierStatutCompte: vi.fn(),
  supprimerCompte: vi.fn(),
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
  account_active: null,
}
const acces = { user_id: 7, email: demande.email, password: 'secret&+?=test' }
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const compteUtilisateur = {
  id: 7,
  name: 'Aïcha Benali',
  email: demande.email,
  is_active: true,
  created_at: demande.created_at,
}

function afficherAdministration() {
  render(
    <MemoryRouter>
      <AdminPage />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

it('confirme le refus, autorise son annulation et retire seulement la demande supprimée', async () => {
  vi.mocked(chargerDemandes).mockResolvedValue({ items: [demande], next_offset: null })
  vi.mocked(supprimerDemande).mockResolvedValue(undefined)
  const user = afficherAdministration()
  await user.click(await screen.findByRole('button', { name: 'Refuser et supprimer la demande' }))
  expect(supprimerDemande).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Annuler' }))
  expect(supprimerDemande).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Refuser et supprimer la demande' }))
  expect(screen.getByText(/pourra déposer une nouvelle demande/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Confirmer le refus et supprimer' }))
  expect(await screen.findByText('Aucune demande d’accès pour le moment.')).toBeInTheDocument()
  expect(supprimerDemande).toHaveBeenCalledExactlyOnceWith(demande.id)
  expect(creerCompte).not.toHaveBeenCalled()
})

it('conserve une demande quand le serveur refuse sa suppression', async () => {
  vi.mocked(chargerDemandes).mockResolvedValue({ items: [demande], next_offset: null })
  vi.mocked(supprimerDemande).mockRejectedValue(
    new Error('Un compte existe déjà. Actualisez la liste.'),
  )
  const user = afficherAdministration()
  await user.click(await screen.findByRole('button', { name: 'Refuser et supprimer la demande' }))
  await user.click(screen.getByRole('button', { name: 'Confirmer le refus et supprimer' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Un compte existe déjà.')
  expect(screen.getByRole('heading', { name: 'Aïcha Benali' })).toBeInTheDocument()
})

it('désactive puis réactive un compte après confirmation et bloque les doubles actions', async () => {
  vi.mocked(chargerDemandes).mockResolvedValue({ items: [], next_offset: null })
  vi.mocked(chargerComptes).mockResolvedValue({ items: [compteUtilisateur], next_offset: null })
  let terminer!: (value: typeof compteUtilisateur) => void
  vi.mocked(modifierStatutCompte).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        terminer = resolve
      }),
  )
  const user = afficherAdministration()
  await user.click(screen.getByRole('button', { name: 'Comptes' }))
  await user.click(await screen.findByRole('button', { name: 'Désactiver' }))
  expect(modifierStatutCompte).not.toHaveBeenCalled()
  expect(screen.getByText(/simulations seront conservées/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Confirmer la désactivation' }))
  expect(screen.getByRole('button', { name: 'Traitement…' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Actualiser' })).toBeDisabled()
  terminer({ ...compteUtilisateur, is_active: false })
  expect(await screen.findByText('Désactivé', { exact: true })).toBeInTheDocument()
  expect(modifierStatutCompte).toHaveBeenCalledExactlyOnceWith(7, false)
  vi.mocked(modifierStatutCompte).mockResolvedValueOnce(compteUtilisateur)
  await user.click(screen.getByRole('button', { name: 'Réactiver' }))
  await user.click(screen.getByRole('button', { name: 'Confirmer la réactivation' }))
  expect(await screen.findByText('Actif', { exact: true })).toBeInTheDocument()
  expect(modifierStatutCompte).toHaveBeenLastCalledWith(7, true)
  expect(supprimerCompte).not.toHaveBeenCalled()
})

it('annule la suppression d’un compte puis confirme son effacement définitif', async () => {
  vi.mocked(chargerDemandes).mockResolvedValue({ items: [], next_offset: null })
  vi.mocked(chargerComptes).mockResolvedValue({ items: [compteUtilisateur], next_offset: null })
  vi.mocked(supprimerCompte).mockResolvedValue(undefined)
  const user = afficherAdministration()
  await user.click(screen.getByRole('button', { name: 'Comptes' }))
  await user.click(await screen.findByRole('button', { name: 'Supprimer le compte' }))
  expect(
    screen.getByText(/Ses simulations et sa demande d’accès seront également supprimées/),
  ).toBeInTheDocument()
  expect(supprimerCompte).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Annuler' }))
  expect(supprimerCompte).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Supprimer le compte' }))
  await user.click(screen.getByRole('button', { name: 'Supprimer définitivement' }))
  expect(await screen.findByText('Aucun compte utilisateur pour le moment.')).toBeInTheDocument()
  expect(supprimerCompte).toHaveBeenCalledExactlyOnceWith(7)
})

it('conserve un compte et son statut si la désactivation ou la suppression échoue', async () => {
  vi.mocked(chargerDemandes).mockResolvedValue({ items: [], next_offset: null })
  vi.mocked(chargerComptes).mockResolvedValue({ items: [compteUtilisateur], next_offset: null })
  vi.mocked(modifierStatutCompte).mockRejectedValue(new Error('Service indisponible.'))
  vi.mocked(supprimerCompte).mockRejectedValue(new Error('Suppression impossible.'))
  const user = afficherAdministration()
  await user.click(screen.getByRole('button', { name: 'Comptes' }))
  await user.click(await screen.findByRole('button', { name: 'Désactiver' }))
  await user.click(screen.getByRole('button', { name: 'Confirmer la désactivation' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Service indisponible.')
  expect(screen.getByText('Actif', { exact: true })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Annuler' }))
  await user.click(screen.getByRole('button', { name: 'Supprimer le compte' }))
  await user.click(screen.getByRole('button', { name: 'Supprimer définitivement' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Suppression impossible.')
  expect(screen.getByRole('heading', { name: 'Aïcha Benali' })).toBeInTheDocument()
})

it('oriente un compte désactivé vers sa gestion et recharge les demandes au retour', async () => {
  vi.mocked(chargerDemandes).mockResolvedValue({
    items: [{ ...demande, user_id: 7, account_active: false }],
    next_offset: null,
  })
  vi.mocked(chargerComptes).mockResolvedValue({
    items: [{ ...compteUtilisateur, is_active: false }],
    next_offset: null,
  })
  const user = afficherAdministration()
  await screen.findByText('Compte désactivé')
  expect(
    screen.queryByRole('button', { name: 'Refuser et supprimer la demande' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Préparer de nouveaux identifiants' }),
  ).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Gérer ce compte' }))
  expect(await screen.findByRole('button', { name: 'Réactiver' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Demandes d’accès' }))
  await waitFor(() => expect(chargerDemandes).toHaveBeenCalledTimes(2))
})

it('ajuste la pagination après une suppression de compte', async () => {
  vi.mocked(chargerDemandes).mockResolvedValue({ items: [], next_offset: null })
  vi.mocked(chargerComptes)
    .mockResolvedValueOnce({ items: [compteUtilisateur], next_offset: 50 })
    .mockResolvedValueOnce({ items: [], next_offset: null })
  vi.mocked(supprimerCompte).mockResolvedValue(undefined)
  const user = afficherAdministration()
  await user.click(screen.getByRole('button', { name: 'Comptes' }))
  await user.click(await screen.findByRole('button', { name: 'Supprimer le compte' }))
  await user.click(screen.getByRole('button', { name: 'Supprimer définitivement' }))
  await user.click(screen.getByRole('button', { name: 'Afficher les comptes précédents' }))
  expect(chargerComptes).toHaveBeenLastCalledWith(49)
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
  expect(url.searchParams.get('subject')).toBe('Votre accès à m2covid')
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
