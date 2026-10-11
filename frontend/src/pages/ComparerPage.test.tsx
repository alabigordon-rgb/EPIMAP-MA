import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import ComparerPage from './ComparerPage'
import { chargerSimulation } from '../api/simulations'
import type { Execution, ResumeExecution } from '../state/contexte'

const resume = (id: number, portee: ResumeExecution['portee'], contexte: string) => ({
  id,
  date: new Date(`2026-10-0${id}T10:00:00Z`),
  portee,
  contactSetLabel: 'Normal (SFM)',
  contexteLabel: contexte,
  horizonJours: 30,
  picInfectieux: 1000 * id,
})
const historique = [
  resume(3, 'national', 'Écoles'),
  resume(2, 'national', 'Travail'),
  resume(1, 'viral', '—'),
]

vi.mock('../api/simulations', () => ({ chargerSimulation: vi.fn() }))
vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({ compte: { nom: 'Test', role: 'user' }, deconnexion: vi.fn() }),
}))
vi.mock('../state/useSimulation', () => ({
  useSimulation: () => ({
    statutApi: 'connecte',
    erreurMetadonnees: null,
    reessayer: vi.fn(),
    historique,
    statutHistorique: 'pret',
    suiteHistorique: null,
    chargementSuite: false,
    chargerSuite: vi.fn(),
  }),
}))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function execution(id: number, beta: number, pic: number): Execution {
  return {
    ...historique.find((e) => e.id === id)!,
    requete: { t_end: 30, beta, contact_set: 'normal', context: id === 3 ? 'school' : 'work' },
    resultat: {
      kpis: {
        peak_infectious: pic,
        peak_day: 12,
        cumulative_incidence: 5000,
        attack_rate_percent: 12.5,
        r_effective_initial_derived: 1.4,
      },
      curves: { time_days: [0, 1, 2], I: [1, pic, 2] },
    },
  } as unknown as Execution
}

it('compare deux simulations d’un même modèle : différences, indicateurs, courbes', async () => {
  vi.mocked(chargerSimulation).mockImplementation(async (id: number) =>
    id === 3 ? execution(3, 0.08, 3000) : execution(2, 0.1, 2000),
  )
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <ComparerPage />
    </MemoryRouter>,
  )
  // Le modèle viral n'a qu'une simulation : rien à comparer.
  expect(screen.getByRole('button', { name: /Dynamique virale/ })).toBeDisabled()
  expect(screen.getByRole('button', { name: /SEIR structuré par âge/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await user.click(screen.getByRole('checkbox', { name: /Écoles/ }))
  expect(screen.getByText('Choisissez au moins une autre simulation.')).toBeInTheDocument()
  await user.click(screen.getByRole('checkbox', { name: /Travail/ }))

  const parametres = (await screen.findByText('Paramètres')).closest('table')!
  // Seuls ceux qui diffèrent, le contexte par son nom.
  const lignes = within(parametres).getAllByRole('row').slice(1)
  expect(lignes.map((l) => within(l).getByRole('rowheader').textContent)).toEqual([
    'β — transmission par contact',
    'Contexte social',
  ])
  expect(within(lignes[1]).getByText('Écoles')).toBeInTheDocument()

  const indicateurs = screen.getByText('Indicateurs').closest('table')!
  expect(within(indicateurs).getByText('3 k')).toBeInTheDocument()
  expect(within(indicateurs).getByText('2 k')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Infectieux au fil du temps' })).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: /Afficher aussi les 2 paramètres/ }))
  expect(within(parametres).getAllByRole('row')).toHaveLength(5)
})
