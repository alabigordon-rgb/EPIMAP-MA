import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import PublicationsAdminPage from './PublicationsAdminPage'
import { ajouterPublication, chargerPublications, supprimerPublication } from '../api/publications'

vi.mock('../api/publications', () => ({
  chargerPublications: vi.fn(),
  ajouterPublication: vi.fn(),
  modifierPublication: vi.fn(),
  supprimerPublication: vi.fn(),
}))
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

const existante = {
  id: 1,
  title: 'Matrices de contacts de la population marocaine',
  authors: 'Kanté D.S.I.',
  venue: 'PLOS ONE',
  year: 2024,
  url: 'https://doi.org/10.1371/journal.pone.0296740',
}

it('ajoute une publication puis repart d’un formulaire vide', async () => {
  vi.mocked(chargerPublications).mockResolvedValue([existante])
  vi.mocked(ajouterPublication).mockResolvedValue({ ...existante, id: 2 })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <PublicationsAdminPage />
    </MemoryRouter>,
  )
  const formulaire = (
    await screen.findByRole('heading', { name: 'Ajouter une publication' })
  ).closest('section')!
  await user.type(within(formulaire).getByLabelText('Titre'), 'Nouvel article')
  await user.type(within(formulaire).getByLabelText('Auteurs'), 'Benali A.')
  await user.type(within(formulaire).getByLabelText('Revue ou conférence'), 'PLOS ONE')
  await user.clear(within(formulaire).getByLabelText('Année'))
  await user.type(within(formulaire).getByLabelText('Année'), '2025')
  await user.type(within(formulaire).getByLabelText('Lien'), 'https://doi.org/10.1/x')
  await user.click(within(formulaire).getByRole('button', { name: 'Ajouter' }))

  expect(ajouterPublication).toHaveBeenCalledExactlyOnceWith({
    title: 'Nouvel article',
    authors: 'Benali A.',
    venue: 'PLOS ONE',
    year: 2025,
    url: 'https://doi.org/10.1/x',
  })
  expect(await within(formulaire).findByLabelText('Titre')).toHaveValue('')
})

it('ne supprime qu’après confirmation', async () => {
  vi.mocked(chargerPublications).mockResolvedValueOnce([existante]).mockResolvedValueOnce([])
  vi.mocked(supprimerPublication).mockResolvedValue(undefined)
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <PublicationsAdminPage />
    </MemoryRouter>,
  )
  await user.click(await screen.findByRole('button', { name: /Supprimer « Matrices/ }))
  expect(supprimerPublication).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Confirmer la suppression' }))
  expect(supprimerPublication).toHaveBeenCalledExactlyOnceWith(1)
  expect(await screen.findByText('Aucune publication pour le moment.')).toBeInTheDocument()
})
