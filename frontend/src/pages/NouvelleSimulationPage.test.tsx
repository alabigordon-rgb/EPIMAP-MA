import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import NouvelleSimulationPage from './NouvelleSimulationPage'

vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({ compte: { nom: 'Test', email: 't@e.ma', role: 'user' }, deconnexion: vi.fn() }),
}))
const disponibilite = vi.hoisted(() => ({ valeur: {} as Record<string, boolean> }))
vi.mock('../api/modeles', () => ({ useDisponibilite: () => disponibilite.valeur }))
vi.mock('../state/useSimulation', () => ({
  useSimulation: () => ({ statutApi: 'connecte', erreurMetadonnees: null, reessayer: vi.fn() }),
}))
afterEach(cleanup)

it('montre les axes de l’accueil d’abord, avec leur illustration', () => {
  render(
    <MemoryRouter>
      <NouvelleSimulationPage />
    </MemoryRouter>,
  )
  const cartes = screen.getAllByRole('link', { name: /Voir le modèle/ })
  expect(cartes.map((c) => c.getAttribute('href'))).toEqual([
    '/nouvelle-simulation/viral',
    '/nouvelle-simulation/foule',
    '/nouvelle-simulation/network',
    '/nouvelle-simulation/national',
    '/nouvelle-simulation/lambda',
  ])
  expect(within(cartes[0]).getByRole('img', { name: /charge virale/ })).toBeInTheDocument()
  // Les noms sont ceux de /modeles : la carte d'accueil, sinon le catalogue.
  expect(within(cartes[0]).getByText('Dynamique virale et réponse immunitaire')).toBeInTheDocument()
  expect(within(cartes[3]).getByText('SEIR structuré par âge')).toBeInTheDocument()
  // Sans illustration fournie, les équations du modèle prennent sa place.
  expect(within(cartes[3]).queryByRole('img')).not.toBeInTheDocument()
  expect(within(cartes[3]).getByText('Équations du modèle')).toBeInTheDocument()
})

it('grise un modèle désactivé par l’administration, sans lien', () => {
  disponibilite.valeur = { lambda: false }
  render(
    <MemoryRouter>
      <NouvelleSimulationPage />
    </MemoryRouter>,
  )
  const ferme = screen.getByText('Momentanément indisponible').closest('[aria-disabled]')!
  expect(within(ferme as HTMLElement).getByText('Force d’infection')).toBeInTheDocument()
  expect(ferme.closest('a')).toBeNull()
})
