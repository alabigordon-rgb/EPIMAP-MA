import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CATALOGUE, porteeUtilisable } from '../catalogue'
import ParametresPage from './ParametresPage'

const { lancer } = vi.hoisted(() => ({
  lancer: vi.fn<(requete: unknown) => Promise<unknown>>(async () => null),
}))
vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({ compte: { nom: 'Test', email: 't@e.ma', role: 'user' }, deconnexion: vi.fn() }),
}))
vi.mock('../state/useSimulation', () => ({
  useSimulation: () => ({
    etat: 'inactif',
    statutApi: 'connecte',
    avancement: null,
    erreur: null,
    erreurMetadonnees: null,
    regions: null,
    lancer,
    reinitialiser: vi.fn(),
    reessayer: vi.fn(),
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
      viral_defaults: {
        reponse_immunitaire: 'Hill-type',
        profil_exposition: 'Périodique',
        r: 2.8,
        gamma: 0.25,
        tau: 2,
        rho: 0.35,
        C0: 0.01,
        K: 0.5,
        n: 4,
        kappa: 10,
        C_etoile: 0.5,
        C0_exp: 1,
        T: 10,
        niveau_moy: 0.75,
        amp: 0.25,
        t_e: [10, 30],
        sigma: 1,
        alpha: 0.5,
        T_sim: 100,
        dt: 0.01,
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

// Une page entière — en-tête, infographie, formulaire — plutôt qu'une modale :
// le premier rendu dépasse les 5 s par défaut quand toute la suite tourne en
// parallèle sur une machine chargée.
vi.setConfig({ testTimeout: 20_000 })

function ouvrir(option: string) {
  render(
    <MemoryRouter initialEntries={[`/nouvelle-simulation/${option}`]}>
      <Routes>
        <Route path="/nouvelle-simulation" element={<p>Catalogue</p>} />
        <Route path="/nouvelle-simulation/:option" element={<ParametresPage />} />
        <Route path="/resultats" element={<p>Page de résultats</p>} />
      </Routes>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

it('attend le lancement explicite après la saisie des paramètres', async () => {
  const user = ouvrir('national')
  const horizon = screen.getByRole('spinbutton', { name: /Horizon de projection/ })
  await user.clear(horizon)
  await user.type(horizon, '42')
  expect(lancer).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: 'Lancer la simulation' }))
  expect(lancer).toHaveBeenCalledExactlyOnceWith({
    portee: 'national',
    payload: expect.objectContaining({ t_end: 42 }),
  })
  // Un calcul refusé laisse sur la page, avec ses saisies.
  expect(screen.getByRole('spinbutton', { name: /Horizon de projection/ })).toHaveValue(42)
})

it('mène aux résultats une fois le calcul abouti', async () => {
  lancer.mockResolvedValueOnce({ outputs: {} })
  const user = ouvrir('foule')
  await user.click(screen.getByRole('button', { name: 'Lancer la simulation' }))
  expect(lancer).toHaveBeenCalledExactlyOnceWith({
    portee: 'foule',
    payload: { distancing_contact_set: 'sd_200m' },
  })
  expect(await screen.findByText('Page de résultats')).toBeInTheDocument()
})

it('présente le modèle par son infographie avant ses paramètres', () => {
  ouvrir('viral')
  expect(
    screen.getByRole('figure', { name: /Infographie du modèle Dynamique virale/ }),
  ).toBeInTheDocument()
  for (const colonne of ['Entrées', 'Modèle', 'Sorties']) {
    expect(screen.getByRole('heading', { name: colonne })).toBeInTheDocument()
  }
})

describe('dynamique virale', () => {
  it('ne montre que les constantes de la réponse et du profil choisis', async () => {
    const user = ouvrir('viral')
    // Hill-type, périodique : K et n, la période — pas le switch ni les dates.
    expect(screen.getByRole('spinbutton', { name: /n — coopérativité/ })).toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: /Période du cycle/ })).toBeInTheDocument()
    expect(screen.queryByRole('spinbutton', { name: /κ — pente/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /Dates des événements/ })).not.toBeInTheDocument()

    await user.selectOptions(screen.getByRole('combobox', { name: /Réponse immunitaire/ }), [
      'Switch-like',
    ])
    expect(screen.getByRole('spinbutton', { name: /κ — pente/ })).toBeInTheDocument()
    expect(screen.queryByRole('spinbutton', { name: /n — coopérativité/ })).not.toBeInTheDocument()
  })

  it('lit les dates comme le fichier de l’auteur : séparées par « ; »', async () => {
    const user = ouvrir('viral')
    await user.selectOptions(screen.getByRole('combobox', { name: /Profil d'exposition/ }), [
      'Événementielle',
    ])
    const dates = screen.getByRole('textbox', { name: /Dates des événements/ })
    expect(dates).toHaveValue('10 ; 30')
    await user.clear(dates)
    await user.type(dates, '5 ; 12,5')
    await user.click(screen.getByRole('button', { name: 'Lancer la simulation' }))

    expect(lancer).toHaveBeenCalledExactlyOnceWith({
      portee: 'viral',
      payload: expect.objectContaining({ profil_exposition: 'Événementielle', t_e: [5, 12.5] }),
    })
  })

  it('refuse un pas plus long que le retard immunitaire, sans appeler le serveur', async () => {
    const user = ouvrir('viral')
    const pas = screen.getByRole('spinbutton', { name: /Pas de temps/ })
    await user.clear(pas)
    await user.type(pas, '0.5')
    const retard = screen.getByRole('spinbutton', { name: /τ — retard/ })
    await user.clear(retard)
    await user.type(retard, '0.1')
    await user.click(screen.getByRole('button', { name: 'Lancer la simulation' }))

    expect(lancer).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/au moins un pas de temps/)
  })
})

describe('accès aux pages de paramètres', () => {
  it('suit exactement ce que le catalogue annonce', () => {
    for (const fiche of CATALOGUE) {
      expect(porteeUtilisable(fiche.id), fiche.nom).toBe(fiche.disponible)
    }
  })

  it.each(['contacts', 'regional', 'inconnue'])('renvoie au catalogue pour « %s »', (option) => {
    ouvrir(option)
    expect(screen.getByText('Catalogue')).toBeInTheDocument()
  })
})
