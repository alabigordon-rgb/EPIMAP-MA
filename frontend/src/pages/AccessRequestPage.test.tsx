import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import AccessRequestPage from './AccessRequestPage'
import { demanderAcces } from '../api/access'

vi.mock('../api/access', () => ({ demanderAcces: vi.fn() }))
vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ compte: null }) }))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('soumet nom, prénom et adresse sans créer de compte ni demander de mot de passe', async () => {
  vi.mocked(demanderAcces).mockResolvedValue({ message: 'Votre demande a été prise en compte.' })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <AccessRequestPage />
    </MemoryRouter>,
  )
  expect(screen.queryByLabelText('Mot de passe')).not.toBeInTheDocument()
  await user.type(screen.getByLabelText('Nom'), 'Benali')
  await user.type(screen.getByLabelText('Prénom'), 'Aïcha')
  await user.type(screen.getByLabelText('Adresse e-mail'), 'aicha@example.ma')
  await user.click(screen.getByRole('button', { name: 'Soumettre ma demande' }))
  expect(demanderAcces).toHaveBeenCalledExactlyOnceWith('Aïcha', 'Benali', 'aicha@example.ma')
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Votre demande a été prise en compte.',
  )
})

it('conserve la saisie et permet de réessayer après une erreur réseau', async () => {
  vi.mocked(demanderAcces)
    .mockRejectedValueOnce(new Error('Connexion indisponible'))
    .mockResolvedValue({ message: 'Demande reçue' })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <AccessRequestPage />
    </MemoryRouter>,
  )
  await user.type(screen.getByLabelText('Nom'), 'Benali')
  await user.type(screen.getByLabelText('Prénom'), 'Aïcha')
  await user.type(screen.getByLabelText('Adresse e-mail'), 'aicha@example.ma')
  await user.click(screen.getByRole('button', { name: 'Soumettre ma demande' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Connexion indisponible')
  expect(screen.getByLabelText('Adresse e-mail')).toHaveValue('aicha@example.ma')
  await user.click(screen.getByRole('button', { name: 'Soumettre ma demande' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Demande reçue')
})
