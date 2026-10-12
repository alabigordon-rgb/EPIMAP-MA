import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SimulationProvider } from './SimulationProvider'
import { useSimulation } from './useSimulation'
import { chargerPageSimulations, chargerSimulation } from '../api/simulations'
import type { Execution } from './contexte'

vi.mock('../api/client', () => ({
  chargerMetadonnees: vi.fn(async () => ({})),
  chargerRegions: vi.fn(async () => ({})),
  ApiError: class extends Error {},
}))
vi.mock('../api/simulations', () => ({
  chargerPageSimulations: vi.fn(),
  chargerSimulation: vi.fn(),
  supprimerSimulation: vi.fn(),
}))

function Consumer() {
  const state = useSimulation()
  return (
    <>
      <p data-testid="resultat">{state.courante?.id ?? 'aucun'}</p>
      <p data-testid="detail">
        {state.detail?.id}:{state.detail?.statut}
      </p>
      <p data-testid="historique">{state.statutHistorique}</p>
      <p data-testid="taille">{state.historique.length}</p>
      <p data-testid="erreur">{state.erreurHistorique}</p>
      <p data-testid="api">{state.statutApi}</p>
      <button onClick={() => state.selectionner(1)}>Premier</button>
      <button onClick={() => state.selectionner(2)}>Deuxième</button>
      <button onClick={() => void state.chargerSuite()}>Suite</button>
      <button onClick={state.reessayer}>Réessayer</button>
    </>
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ status: 'ok' }) })),
  )
  vi.mocked(chargerPageSimulations).mockResolvedValue({ items: [], nextCursor: null })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('disponibilité du service de calcul', () => {
  it('interroge la sonde sous /api sans utiliser le cache', async () => {
    render(
      <SimulationProvider email={null}>
        <Consumer />
      </SimulationProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('api')).toHaveTextContent('connecte'))
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/health',
      expect.objectContaining({ cache: 'no-store' }),
    )
  })

  it('signale un 200 HTML puis reprend lorsque la sonde répond en JSON', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response('<html>Interface React</html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
    )
    render(
      <SimulationProvider email={null}>
        <Consumer />
      </SimulationProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('api')).toHaveTextContent('injoignable'))
    fireEvent.click(screen.getByText('Réessayer'))
    await waitFor(() => expect(screen.getByTestId('api')).toHaveTextContent('connecte'))
  })
})

describe('résultats et historique', () => {
  it('ignore une ancienne réponse arrivée après la dernière sélection', async () => {
    let first!: (value: Execution) => void
    let second!: (value: Execution) => void
    vi.mocked(chargerSimulation).mockImplementation(
      (id) =>
        new Promise((resolve) => {
          if (id === 1) first = resolve
          else second = resolve
        }),
    )
    render(
      <SimulationProvider email="test@epimap.test">
        <Consumer />
      </SimulationProvider>,
    )
    fireEvent.click(screen.getByText('Premier'))
    fireEvent.click(screen.getByText('Deuxième'))
    expect(screen.getByTestId('detail')).toHaveTextContent('2:chargement')
    await act(async () => {
      second({ id: 2 } as Execution)
    })
    await act(async () => {
      first({ id: 1 } as Execution)
    })
    expect(screen.getByTestId('resultat')).toHaveTextContent('2')
    expect(screen.getByTestId('detail')).toHaveTextContent('2:pret')
  })

  it('reprend un historique en panne même si les référentiels fonctionnent', async () => {
    vi.mocked(chargerPageSimulations).mockRejectedValueOnce(new Error('Historique indisponible'))
    render(
      <SimulationProvider email="test@epimap.test">
        <Consumer />
      </SimulationProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('historique')).toHaveTextContent('echec'))
    fireEvent.click(screen.getByText('Réessayer'))
    await waitFor(() => expect(screen.getByTestId('historique')).toHaveTextContent('pret'))
    expect(screen.getByTestId('erreur')).toBeEmptyDOMElement()
  })

  it('charge la page suivante sans dupliquer une simulation déjà visible', async () => {
    vi.mocked(chargerPageSimulations)
      .mockResolvedValueOnce({ items: [{ id: 2 } as Execution], nextCursor: 'cursor' })
      .mockResolvedValueOnce({
        items: [{ id: 2 } as Execution, { id: 1 } as Execution],
        nextCursor: null,
      })
    render(
      <SimulationProvider email="test@epimap.test">
        <Consumer />
      </SimulationProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('taille')).toHaveTextContent('1'))
    fireEvent.click(screen.getByText('Suite'))
    await waitFor(() => expect(screen.getByTestId('taille')).toHaveTextContent('2'))
    expect(chargerPageSimulations).toHaveBeenLastCalledWith('cursor', expect.any(AbortSignal))
  })
})
