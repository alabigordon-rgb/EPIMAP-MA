import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import PageSite from './PageSite'

const { session } = vi.hoisted(() => ({
  session: { compte: null as null | { nom: string; email: string; role: string } },
}))
vi.mock('../../auth/useAuth', () => ({
  useAuth: () => ({ compte: session.compte, deconnexion: vi.fn() }),
}))

afterEach(() => {
  cleanup()
  session.compte = null
})

function ouvrir(chemin = '/') {
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <PageSite>contenu</PageSite>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

it('propose au visiteur de demander un accès ou de se connecter', () => {
  ouvrir()
  expect(screen.getByRole('link', { name: 'Demander un accès' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Se connecter' })).toBeInTheDocument()
})

it('ne propose pas la page où l’on se trouve déjà', () => {
  ouvrir('/connexion')
  expect(screen.queryByRole('link', { name: 'Se connecter' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Demander un accès' })).toBeInTheDocument()
})

it('remplace les boutons d’accès par le menu du compte une fois connecté', async () => {
  session.compte = { nom: 'Aïcha Benali', email: 'aicha@example.ma', role: 'user' }
  const user = ouvrir()
  expect(screen.queryByRole('link', { name: 'Demander un accès' })).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Compte de Aïcha Benali' }))
  expect(screen.getByRole('link', { name: 'Tableau de bord' })).toHaveAttribute(
    'href',
    '/tableau-de-bord',
  )
})

it('ouvre et referme la navigation mobile après le choix d’un lien', async () => {
  const user = ouvrir()
  const ouvrirMenu = screen.getByRole('button', { name: 'Ouvrir le menu' })
  expect(ouvrirMenu).toHaveAttribute('aria-expanded', 'false')
  await user.click(ouvrirMenu)
  expect(screen.getByRole('navigation', { name: 'Navigation mobile' })).toBeInTheDocument()
  await user.click(
    screen.getByRole('navigation', { name: 'Navigation mobile' }).querySelector('a')!,
  )
  expect(screen.queryByRole('navigation', { name: 'Navigation mobile' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Ouvrir le menu' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
})
