import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import ModelesAdminPage from './ModelesAdminPage'
import { changerDisponibilite, chargerDisponibilite } from '../api/modeles'

vi.mock('../api/modeles', () => ({ chargerDisponibilite: vi.fn(), changerDisponibilite: vi.fn() }))
vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({ compte: { nom: 'Admin', role: 'admin' }, deconnexion: vi.fn() }),
}))
vi.mock('../state/useSimulation', () => ({
  useSimulation: () => ({ statutApi: 'connecte', erreurMetadonnees: null, reessayer: vi.fn() }),
}))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('désactive un modèle et affiche l’état renvoyé par le serveur', async () => {
  vi.mocked(chargerDisponibilite).mockResolvedValue({ viral: true, foule: false })
  vi.mocked(changerDisponibilite).mockResolvedValue({ viral: false, foule: false })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <ModelesAdminPage />
    </MemoryRouter>,
  )
  const viral = (
    await screen.findByRole('heading', { name: 'Dynamique virale et réponse immunitaire' })
  ).closest('li')!
  const foule = screen
    .getByRole('heading', { name: 'Mouvements de foule et contacts à risque' })
    .closest('li')!
  expect(within(foule).getByText('Désactivé')).toBeVisible()
  expect(within(foule).getByRole('button', { name: 'Réactiver' })).toBeVisible()

  await user.click(within(viral).getByRole('button', { name: 'Désactiver' }))
  expect(changerDisponibilite).toHaveBeenCalledExactlyOnceWith('viral', false)
  expect(await within(viral).findByText('Désactivé')).toBeVisible()
})
