import { createContext } from 'react'
import type {
  ModelMetadata,
  Portee,
  ReferenceRegions,
  RegionalSimulationRequest,
  SimulationRequest,
  SimulationResult,
} from '../api/types'

export type EtatCalcul = 'inactif' | 'calcul' | 'pret' | 'erreur'
export type StatutApi = 'verification' | 'connecte' | 'injoignable'

/** Ce qu'on envoie au serveur, selon l'échelle demandée. */
export type RequeteSimulation =
  | { portee: 'national'; payload: SimulationRequest }
  | { portee: 'regional'; payload: RegionalSimulationRequest }

/** Une exécution conservée pour le compte courant. */
export interface Execution {
  id: string
  date: Date
  portee: Portee
  requete: SimulationRequest | RegionalSimulationRequest
  resultat: SimulationResult
}

export interface ContexteSimulation {
  metadonnees: ModelMetadata | null
  /** Référentiel des 12 régions ; `null` tant qu'il n'est pas chargé. */
  regions: ReferenceRegions | null
  erreurMetadonnees: string | null
  statutApi: StatutApi
  etat: EtatCalcul
  erreur: string | null
  /** Exécution actuellement affichée par la page de résultats. */
  courante: Execution | null
  historique: Execution[]
  lancer: (requete: RequeteSimulation) => Promise<SimulationResult | null>
  /** Relance le chargement des référentiels après une panne de l'API. */
  reessayer: () => void
  selectionner: (id: string) => void
  reinitialiser: () => void
}

export const Contexte = createContext<ContexteSimulation | null>(null)

/** L'historique est propre à chaque compte. */
export const cleHistorique = (email: string) => `epimap.historique.${email}`

/** Quelques exécutions suffisent : un résultat pèse ~22 ko en JSON, ~60 ko
 *  pour une exécution régionale qui porte en plus une courbe par région. */
export const MAX_HISTORIQUE = 6

export function lireHistorique(email: string | null): Execution[] {
  if (!email) return []
  try {
    const brut = localStorage.getItem(cleHistorique(email))
    if (!brut) return []
    const liste = JSON.parse(brut) as Array<
      Omit<Execution, 'date' | 'portee'> & { date: string; portee?: Portee }
    >
    // `portee` est arrivée après les premiers historiques enregistrés : une
    // exécution sans ce champ est forcément nationale.
    return liste.map((e) => ({ ...e, portee: e.portee ?? 'national', date: new Date(e.date) }))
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
