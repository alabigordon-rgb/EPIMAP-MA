import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CATALOGUE, porteeUtilisable } from '../catalogue'
import SimulationModal from './SimulationModal'

const { lancer } = vi.hoisted(() => ({ lancer: vi.fn(async () => null) }))
vi.mock('../state/useSimulation', () => ({
  useSimulation: () => ({
    etat: 'inactif',
    lancer,
    metadonnees: {
      defaults: {
        t_end: 100,
        output_step_days: 1,
        beta: 0.05,
        gammaE: 0.2,
        gammaI: 0.1,
        initial_exposed_per_age: 1,
        initial_infectious_per_age: 1,
        initial_recovered_per_age: 0,
        contact_set: 'polymod',
        context: 'all',
        solver: 'BDF',
      },
      contexts_by_contact_set: { polymod: [{ value: 'all', label: 'Tous' }] },
      contact_sets: [{ value: 'polymod', label: 'POLYMOD' }],
      solvers: ['BDF'],
      age_labels: ['0–4'],
      population_by_age: [10000],
    },
  }),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('attend le lancement explicite après la saisie des paramètres, même après un retour', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <SimulationModal onClose={vi.fn()} />
    </MemoryRouter>,
  )

  const continuer = screen.getByRole('button', { name: 'Continuer' })
  await user.click(continuer)
  // Le bouton cliqué ne doit pas devenir submit pendant son activation native.
  expect(continuer).toHaveAttribute('type', 'button')
  expect(lancer).not.toHaveBeenCalled()
  const horizon = screen.getByRole('spinbutton', { name: /Horizon de projection/ })
  await user.clear(horizon)
  await user.type(horizon, '42')
  await user.click(screen.getByRole('button', { name: 'Portée' }))
  await user.click(screen.getByRole('button', { name: 'Continuer' }))
  expect(lancer).not.toHaveBeenCalled()
  expect(screen.getByRole('spinbutton', { name: /Horizon de projection/ })).toHaveValue(42)

  await user.click(screen.getByRole('button', { name: 'Lancer la simulation' }))
  expect(lancer).toHaveBeenCalledExactlyOnceWith({
    portee: 'national',
    payload: expect.objectContaining({ t_end: 42 }),
  })
})

/**
 * Le bouton « Continuer » est grisé quand `porteeUtilisable` répond faux.
 * Cette règle vivait en double, et la copie n'avait pas suivi l'arrivée des
 * trois dernières options : on pouvait sélectionner une option offerte sans
 * pouvoir continuer.
 */

describe('accès à l’étape des paramètres', () => {
  it('suit exactement ce que le catalogue annonce', () => {
    for (const fiche of CATALOGUE) {
      expect(porteeUtilisable(fiche.id), fiche.nom).toBe(fiche.disponible)
    }
  })

  it('laisse continuer sur toute option marquée disponible', () => {
    const offertes = CATALOGUE.filter((f) => f.disponible).map((f) => f.id)
    // Quatre aujourd'hui : l'échelle régionale est la seule désactivée.
    expect(offertes).toEqual(['national', 'network', 'contacts', 'lambda'])
    for (const id of offertes) expect(porteeUtilisable(id), id).toBe(true)
  })

  it('ne laisse pas continuer sur une option indisponible', () => {
    for (const fiche of CATALOGUE.filter((f) => !f.disponible)) {
      expect(porteeUtilisable(fiche.id), fiche.nom).toBe(false)
    }
  })
})
