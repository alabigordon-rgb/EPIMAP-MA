import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import SuiviPage from './SuiviPage'
import { chargerSimulationsSuivies, chargerSuivi } from '../api/suivi'

vi.mock('../api/suivi', () => ({ chargerSuivi: vi.fn(), chargerSimulationsSuivies: vi.fn() }))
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

const simulation = (id: number) => ({
  id,
  created_at: '2026-10-11T10:00:00Z',
  scope: 'viral' as const,
  contact_set_label: 'Réponse Hill-type',
  context_label: 'Exposition constante',
  peak_infectious: null,
  user_name: 'Aïcha Benali',
  user_email: 'aicha@example.ma',
})

it('montre la file, la répartition par modèle et pagine l’historique sans doublon', async () => {
  vi.mocked(chargerSuivi).mockResolvedValue({
    jobs: [
      {
        job_id: 'a',
        status: 'refusee',
        scope: 'national',
        user_email: 'aicha@example.ma',
        submitted_at: '2026-10-11T10:00:00Z',
      },
      {
        job_id: 'b',
        status: 'en_cours',
        scope: 'foule',
        user_email: null,
        submitted_at: '2026-10-11T10:01:00Z',
      },
    ],
    total: 3,
    last_7_days: 2,
    accounts: 1,
    by_scope: { viral: 2, national: 1 },
  })
  vi.mocked(chargerSimulationsSuivies)
    .mockResolvedValueOnce({ items: [simulation(2)], next_offset: 50 })
    .mockResolvedValueOnce({ items: [simulation(2), simulation(1)], next_offset: null })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <SuiviPage />
    </MemoryRouter>,
  )

  const file = (await screen.findByRole('heading', { name: 'File de calcul' })).closest('section')!
  const lignes = within(file).getAllByRole('row').slice(1)
  // La plus récente d'abord, avec le nom public du modèle.
  expect(within(lignes[0]).getByText('Mouvements de foule et contacts à risque')).toBeVisible()
  expect(within(lignes[0]).getByText('En cours')).toBeVisible()
  expect(within(lignes[1]).getByText('Paramètres refusés')).toBeVisible()
  expect(screen.getByText(/3 simulations enregistrées par 1 compte\./)).toBeVisible()

  const historique = screen
    .getByRole('heading', { name: 'Dernières simulations' })
    .closest('section')!
  await user.click(within(historique).getByRole('button', { name: /simulations précédentes/ }))
  expect(chargerSimulationsSuivies).toHaveBeenLastCalledWith(50)
  expect(await within(historique).findAllByRole('row')).toHaveLength(3)
})
