import { requete } from './http'
import type { DetailSimulationApi, ResumeSimulationApi } from './types'
import type { Execution, ResumeExecution } from '../state/contexte'

/**
 * L'historique vit côté serveur, rattaché au compte.
 *
 * La liste et le détail sont deux appels distincts à dessein : un résultat
 * pèse une soixantaine de kilo-octets, et le tableau de bord n'a besoin que de
 * quelques chiffres par ligne pour dessiner son historique.
 */

function versResume(r: ResumeSimulationApi): ResumeExecution {
  return {
    id: r.id,
    date: new Date(r.created_at),
    portee: r.scope,
    contactSetLabel: r.contact_set_label,
    contexteLabel: r.context_label,
    horizonJours: r.horizon_days,
    picInfectieux: r.peak_infectious,
  }
}

export function versExecution(d: DetailSimulationApi): Execution {
  return { ...versResume(d), requete: d.request, resultat: d.result }
}

export async function listerSimulations(limite = 20): Promise<ResumeExecution[]> {
  const liste = await requete<ResumeSimulationApi[]>(`/api/v1/simulations?limit=${limite}`, {
    authentifie: true,
  })
  return liste.map(versResume)
}

export async function chargerSimulation(id: number, signal?: AbortSignal): Promise<Execution> {
  const detail = await requete<DetailSimulationApi>(`/api/v1/simulations/${id}`, {
    authentifie: true,
    signal,
  })
  return versExecution(detail)
}

export async function chargerPageSimulations(
  cursor?: string,
  signal?: AbortSignal,
): Promise<{ items: ResumeExecution[]; nextCursor: string | null }> {
  const params = new URLSearchParams({ limit: '20' })
  if (cursor) params.set('cursor', cursor)
  const page = await requete<{ items: ResumeSimulationApi[]; next_cursor: string | null }>(
    `/api/v1/simulations/page?${params}`,
    { authentifie: true, signal },
  )
  return { items: page.items.map(versResume), nextCursor: page.next_cursor }
}

export function supprimerSimulation(id: number): Promise<void> {
  return requete<void>(`/api/v1/simulations/${id}`, { method: 'DELETE', authentifie: true })
}
