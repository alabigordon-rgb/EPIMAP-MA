import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import AppShell from './AppShell'
import { useAuth } from '../../auth/useAuth'

vi.mock('../../auth/useAuth', () => ({ useAuth: vi.fn() }))
vi.mock('../../state/useSimulation', () => ({
  useSimulation: () => ({ statutApi: 'connecte', erreurMetadonnees: null, reessayer: vi.fn() }),
}))
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

function afficher(role: 'user' | 'admin', chemin = '/simulations') {
  vi.mocked(useAuth).mockReturnValue({
    compte: { nom: 'Test', email: 't@e.ma', role },
    deconnexion: vi.fn(),
  } as unknown as ReturnType<typeof useAuth>)
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <AppShell titre="Mes simulations">contenu</AppShell>
    </MemoryRouter>,
  )
  return screen.getByRole('navigation', { name: 'Espace connecté' })
}

it("montre l'espace utilisateur, sans l'administration ni de lien vers ce qui n'existe pas", () => {
  const menu = afficher('user')
  expect(
    within(menu)
      .getAllByRole('link')
      .map((l) => [l.textContent, l.getAttribute('href')]),
  ).toEqual([
    ['Tableau de bord', '/tableau-de-bord'],
    ['Nouvelle simulation', '/nouvelle-simulation'],
    ['Mes simulations', '/simulations'],
    ['Mes résultats', '/resultats'],
    ['Mon compte', '/compte'],
  ])
  expect(within(menu).getByRole('link', { name: 'Mes simulations' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  // Prévue mais pas construite : annoncée, pas cliquable.
  expect(within(menu).getByText('Comparer les scénarios').closest('[aria-disabled]')).toBeTruthy()
  expect(within(menu).queryByText('Administration')).not.toBeInTheDocument()
})

it("ajoute l'administration pour un administrateur", () => {
  const menu = afficher('admin', '/admin/simulations')
  expect(within(menu).getByText('Administration')).toBeInTheDocument()
  expect(within(menu).getByRole('link', { name: 'Utilisateurs' })).toHaveAttribute('href', '/admin')
  expect(within(menu).getByRole('link', { name: 'Suivi des simulations' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  // Utilisateurs n'est pas allumé sur les pages d'administration qu'il préfixe.
  expect(within(menu).getByRole('link', { name: 'Utilisateurs' })).not.toHaveAttribute(
    'aria-current',
  )
  expect(within(menu).getByRole('link', { name: 'Modèles et paramètres' })).toHaveAttribute(
    'href',
    '/admin/modeles',
  )
  expect(within(menu).getByRole('link', { name: 'Publications et contenus' })).toHaveAttribute(
    'href',
    '/admin/publications',
  )
})

it('replie le menu et retient ce choix', async () => {
  const user = userEvent.setup()
  afficher('user')
  await user.click(screen.getByRole('button', { name: 'Replier le menu' }))
  expect(screen.getByRole('button', { name: 'Déplier le menu' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  expect(localStorage.getItem('m2covid.menu-replie')).toBe('1')
  cleanup()
  // Les libellés restent lus par les lecteurs d'écran, menu replié.
  const menu = afficher('user')
  expect(screen.getByRole('button', { name: 'Déplier le menu' })).toBeInTheDocument()
  expect(within(menu).getByRole('link', { name: 'Mon compte' })).toBeInTheDocument()
})

it("démarre replié sous 1280 px, tant que l'utilisateur n'a rien choisi", () => {
  vi.stubGlobal('matchMedia', (requete: string) => ({ matches: requete.includes('1279') }))
  afficher('user')
  expect(screen.getByRole('button', { name: 'Déplier le menu' })).toBeInTheDocument()
  cleanup()
  localStorage.setItem('m2covid.menu-replie', '0')
  afficher('user')
  expect(screen.getByRole('button', { name: 'Replier le menu' })).toBeInTheDocument()
})
