import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import App from '../App'

const { session } = vi.hoisted(() => ({
  session: { compte: null as null | { nom: string; email: string; role: string } },
}))
vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({
    compte: session.compte,
    deconnexion: vi.fn(),
    connexion: vi.fn(),
    enCours: false,
  }),
}))
vi.mock('../auth/AuthProvider', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('../state/SimulationProvider', () => ({
  SimulationProvider: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('../state/useSimulation', () => ({
  useSimulation: () => ({ statutApi: 'connecte', erreurMetadonnees: null, reessayer: vi.fn() }),
}))
vi.mock('../api/publications', () => ({
  chargerPublications: () =>
    Promise.resolve([
      {
        id: 1,
        title: 'Matrices de contacts de la population marocaine',
        authors: 'Kanté D.S.I., Jebrane A.',
        venue: 'PLOS ONE',
        year: 2024,
        url: 'https://doi.org/10.1371/journal.pone.0296740',
      },
    ]),
}))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  chargerResultatsAeriens: () =>
    Promise.resolve({
      age_labels: ['0-4', '5-9'],
      lieux: [
        ['shop', 'Centres commerciaux'],
        ['house', 'Zones résidentielles'],
        ['schools', 'Écoles'],
        ['public', 'Espaces publics'],
        ['work', 'Lieux de travail'],
      ].map(([id, nom]) => ({ id, nom, moyenne: [null, 6000], erreur: [null, 150] })),
      masques: {
        parts_percent: [25, 50, 75],
        types: [
          {
            id: 'n95',
            nom: 'Respirateur N95',
            reduction_percent: [23, 45, 68],
            erreur_percent: [1, 1, 1],
          },
        ],
      },
    }),
}))
// Les calculs ne sont pas concernés : on vérifie les gardes et la destination de navigation.
vi.mock('./ParametresPage', () => ({ default: () => <h1>Paramètres de la simulation</h1> }))

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  window.history.replaceState(null, '', '/')
})
afterEach(() => {
  cleanup()
  session.compte = null
  vi.restoreAllMocks()
})

it('présente les quatre axes, sans les sections barrées, et signale le modèle à venir', async () => {
  render(<App />)
  await screen.findByRole('heading', { level: 1, name: /Simuler pour comprendre/ })
  const cartes = screen.getAllByRole('article')
  expect(cartes).toHaveLength(4)
  const aerien = screen.getByRole('article', { name: /Transmission aérienne/ })
  // Pas de simulateur, mais les résultats de l'étude se lisent sur sa page.
  expect(within(aerien).getByText('Résultats publiés', { exact: true })).toBeInTheDocument()
  expect(within(aerien).getByRole('button', { name: 'Simulation à venir' })).toBeDisabled()
  expect(
    within(aerien).queryByRole('link', { name: /Lancer une simulation/ }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('heading', { name: /Quelques résultats scientifiques/ }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('link', {
      name: /Créer un compte|Résultats scientifiques|Le projet|Équipe/,
    }),
  ).not.toBeInTheDocument()
  for (const lien of screen.getAllByRole('link', { name: 'Demander un accès' })) {
    expect(lien).toHaveAttribute('href', '/demander-acces')
  }
  // Le titre est posé par un effet : il peut arriver après le premier rendu.
  await waitFor(() => expect(document.title).toContain('m2covid'))
})

it('permet de découvrir un modèle sans compte, puis conserve la connexion obligatoire pour simuler', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(
    await screen.findByRole('link', {
      name: /Découvrir le modèle.*Dynamique virale et réponse immunitaire/,
    }),
  )
  expect(
    await screen.findByRole('figure', { name: /Infographie du modèle Dynamique virale/ }),
  ).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Se connecter pour simuler' }))
  expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
  expect(screen.getByLabelText('Mot de passe')).toBeInTheDocument()
})

it('protège toujours un accès direct aux paramètres de simulation', async () => {
  window.history.replaceState(null, '', '/nouvelle-simulation/viral')
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
  expect(
    screen.queryByRole('heading', { name: 'Paramètres de la simulation' }),
  ).not.toBeInTheDocument()
})

it('mène le compte connecté au modèle choisi, sans redemander un accès', async () => {
  session.compte = { nom: 'Aïcha Benali', email: 'aicha@example.ma', role: 'user' }
  const user = userEvent.setup()
  render(<App />)
  await screen.findByRole('heading', { level: 1, name: /Simuler pour comprendre/ })
  expect(screen.queryByRole('link', { name: 'Demander un accès' })).not.toBeInTheDocument()
  await user.click(
    screen.getByRole('link', {
      name: /Lancer une simulation.*Dynamique virale et réponse immunitaire/,
    }),
  )
  expect(
    await screen.findByRole('heading', { name: 'Paramètres de la simulation' }),
  ).toBeInTheDocument()
  expect(window.location.pathname).toBe('/nouvelle-simulation/viral')
})

it('montre les résultats publiés du modèle aérien sans proposer de lancement', async () => {
  window.history.replaceState(null, '', '/modeles/aerien')
  render(<App />)
  await screen.findByRole('heading', { name: /Transmission aérienne/ })
  expect(screen.getByText('Résultats publiés', { exact: true })).toBeInTheDocument()
  expect(
    await screen.findByRole('heading', { name: /Figure 1 — Virus inhalé par classe d’âge/ }),
  ).toBeInTheDocument()
  for (const lieu of ['Centres commerciaux', 'Écoles', 'Lieux de travail']) {
    expect(screen.getByRole('heading', { name: lieu })).toBeInTheDocument()
  }
  expect(
    screen.getByRole('heading', { name: /Figure 2 — Réduction du risque d’infection/ }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: /Configurer une simulation|Se connecter pour simuler/ }),
  ).not.toBeInTheDocument()
})

it('écarte une option inconnue du catalogue public', async () => {
  window.history.replaceState(null, '', '/modeles/inconnu')
  render(<App />)
  expect(
    await screen.findByRole('heading', { name: 'Nos modèles scientifiques' }),
  ).toBeInTheDocument()
  expect(window.location.pathname).toBe('/modeles')
})

it('reprend sur /modeles les noms et les illustrations des cartes de l’accueil', async () => {
  window.history.replaceState(null, '', '/modeles')
  render(<App />)
  await screen.findByRole('heading', { level: 1, name: 'Nos modèles scientifiques' })
  const cartes = screen.getAllByRole('article')
  expect(cartes.map((c) => within(c).getByRole('heading', { level: 3 }).textContent)).toEqual([
    'Dynamique virale et réponse immunitaire',
    'Transmission aérienne dans différents environnements',
    'Mouvements de foule et contacts à risque',
    'Propagation épidémique et stratégies de distanciation',
  ])
  for (const carte of cartes) expect(within(carte).getByRole('img')).toBeInTheDocument()
  // Les modèles hors des quatre axes restent accessibles, sous leur propre nom.
  expect(
    screen.getByRole('heading', { name: 'Autres modèles de la plateforme' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'SEIR structuré par âge' })).toBeInTheDocument()
})

it('donne à la fiche le nom de l’accueil, sans encart avant l’infographie', async () => {
  window.history.replaceState(null, '', '/modeles/foule')
  render(<App />)
  expect(
    await screen.findByRole('heading', {
      level: 1,
      name: 'Mouvements de foule et contacts à risque',
    }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('img', { name: /déplacements de foule/ })).not.toBeInTheDocument()
  expect(screen.getByRole('figure', { name: /Infographie du modèle/ })).toBeInTheDocument()
  await waitFor(() =>
    expect(document.title).toBe('Mouvements de foule et contacts à risque — m2covid'),
  )
})

it('liste les publications tenues par l’administration', async () => {
  render(<App />)
  const lien = await screen.findByRole('link', {
    name: /Matrices de contacts de la population marocaine/,
  })
  expect(lien).toHaveAttribute('href', 'https://doi.org/10.1371/journal.pone.0296740')
  expect(screen.getByText('Kanté D.S.I., Jebrane A. — PLOS ONE · 2024')).toBeInTheDocument()
})
