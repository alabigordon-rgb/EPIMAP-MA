import { requete } from './http'
import type { Portee } from './types'

/** « refusee » : le modèle a écarté les paramètres ; « echouee » : une panne. */
export type StatutSuivi = 'en_attente' | 'en_cours' | 'terminee' | 'refusee' | 'echouee'

export interface TacheSuivie {
  job_id: string
  status: StatutSuivi
  scope: Portee
  user_email: string | null
  submitted_at: string
}

export interface Suivi {
  /** La file en mémoire : les calculs vivants, et les finis tant qu'ils y restent. */
  jobs: TacheSuivie[]
  total: number
  last_7_days: number
  accounts: number
  by_scope: Partial<Record<Portee, number>>
}

export interface SimulationSuivie {
  id: number
  created_at: string
  scope: Portee
  contact_set_label: string
  context_label: string
  peak_infectious: number | null
  user_name: string
  user_email: string
}

export interface PageSimulationsSuivies {
  items: SimulationSuivie[]
  next_offset: number | null
}

export function chargerSuivi() {
  return requete<Suivi>('/api/v1/admin/monitoring', { authentifie: true })
}

export function chargerSimulationsSuivies(offset = 0) {
  return requete<PageSimulationsSuivies>(`/api/v1/admin/simulations?offset=${offset}`, {
    authentifie: true,
  })
}
