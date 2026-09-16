import { createContext } from 'react'
import type { ModelMetadata, SimulationRequest, SimulationResult } from '../api/types'

export type EtatCalcul = 'inactif' | 'calcul' | 'pret' | 'erreur'
export type StatutApi = 'verification' | 'connecte' | 'injoignable'

/** Une exécution conservée pour le compte courant. */
export interface Execution {
  id: string
  date: Date
  requete: SimulationRequest
  resultat: SimulationResult
}

export interface ContexteSimulation {
  metadonnees: ModelMetadata | null
  erreurMetadonnees: string | null
  statutApi: StatutApi
  etat: EtatCalcul
  erreur: string | null
  /** Exécution actuellement affichée par la page de résultats. */
  courante: Execution | null
  historique: Execution[]
  lancer: (payload: SimulationRequest) => Promise<SimulationResult | null>
  selectionner: (id: string) => void
  reinitialiser: () => void
}

export const Contexte = createContext<ContexteSimulation | null>(null)

/** L'historique est propre à chaque compte. */
export const cleHistorique = (email: string) => `epimap.historique.${email}`

/** Quelques exécutions suffisent : un résultat pèse ~22 ko en JSON. */
export const MAX_HISTORIQUE = 6

export function lireHistorique(email: string | null): Execution[] {
  if (!email) return []
  try {
    const brut = localStorage.getItem(cleHistorique(email))
    if (!brut) return []
    const liste = JSON.parse(brut) as Array<Omit<Execution, 'date'> & { date: string }>
    return liste.map((e) => ({ ...e, date: new Date(e.date) }))
  } catch {
    return []
  }
}

export function ecrireHistorique(email: string, historique: Execution[]) {
  try {
    localStorage.setItem(cleHistorique(email), JSON.stringify(historique))
  } catch {
    /* quota dépassé ou navigation privée : l'historique reste en mémoire */
  }
}
