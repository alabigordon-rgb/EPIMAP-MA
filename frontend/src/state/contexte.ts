import { createContext } from 'react'
import type {
  ContactMatrixRequest,
  CrowdContactsRequest,
  EtatTacheReponse,
  ForceOfInfectionRequest,
  ModelMetadata,
  NetworkSimulationRequest,
  Portee,
  ReferenceRegions,
  RegionalSimulationRequest,
  SimulationRequest,
  ResultatSansTrajectoire,
  SimulationResult,
  ViralDynamicsRequest,
} from '../api/types'

export type EtatCalcul = 'inactif' | 'calcul' | 'pret' | 'erreur'
export type StatutApi = 'verification' | 'connecte' | 'injoignable'

/**
 * État du chargement de l'historique.
 *
 * Trois états, pas deux : un historique qui n'a pas répondu et un historique
 * vide mènent à des écrans opposés, et afficher « bienvenue, lancez votre
 * première simulation » à quelqu'un qui en a douze lui ferait croire qu'il
 * les a perdues.
 */
export type StatutHistorique = 'chargement' | 'pret' | 'echec'

/** Ce qu'on envoie au serveur, selon l'échelle demandée. */
export type RequeteSimulation =
  | { portee: 'national'; payload: SimulationRequest }
  | { portee: 'regional'; payload: RegionalSimulationRequest }
  | { portee: 'network'; payload: NetworkSimulationRequest }
  | { portee: 'contacts'; payload: ContactMatrixRequest }
  | { portee: 'lambda'; payload: ForceOfInfectionRequest }
  | { portee: 'foule'; payload: CrowdContactsRequest }
  | { portee: 'viral'; payload: ViralDynamicsRequest }

/**
 * Une ligne d'historique.
 *
 * Volontairement dépourvue de courbes : le serveur ne les envoie qu'au détail,
 * pour qu'afficher une liste de six lignes ne coûte pas six résultats complets.
 */
export interface ResumeExecution {
  id: number
  date: Date
  portee: Portee
  contactSetLabel: string
  contexteLabel: string
  horizonJours: number | null
  picInfectieux: number | null
}

/** Une exécution complète, telle qu'elle a été lancée et telle qu'elle a été vue. */
export interface Execution extends ResumeExecution {
  requete: unknown
  /**
   * `SimulationResult` pour les simulations SEIR ; `ResultatSansTrajectoire`
   * pour les options qui se lisent par leurs sorties, sans courbes S, E, I, R.
   */
  resultat: SimulationResult | ResultatSansTrajectoire
}

export interface ContexteSimulation {
  metadonnees: ModelMetadata | null
  /** Référentiel des 12 régions ; `null` tant qu'il n'est pas chargé. */
  regions: ReferenceRegions | null
  erreurMetadonnees: string | null
  statutApi: StatutApi
  etat: EtatCalcul
  /**
   * Avancement de la tâche en cours, tel que le serveur le rapporte. Permet
   * d'écrire « 2e dans la file » plutôt que d'afficher un sablier muet.
   */
  avancement: EtatTacheReponse | null
  erreur: string | null
  /** Exécution actuellement affichée par la page de résultats. */
  courante: Execution | null
  historique: ResumeExecution[]
  statutHistorique: StatutHistorique
  detail: { id: number; statut: StatutHistorique; erreur?: string } | null
  suiteHistorique: string | null
  chargementSuite: boolean
  erreurHistorique: string | null
  chargerSuite: () => Promise<void>
  lancer: (requete: RequeteSimulation) => Promise<SimulationResult | ResultatSansTrajectoire | null>
  /** Relance le chargement des référentiels après une panne de l'API. */
  reessayer: () => void
  selectionner: (id: number) => void
  supprimer: (id: number) => Promise<void>
  reinitialiser: () => void
}

export const Contexte = createContext<ContexteSimulation | null>(null)
