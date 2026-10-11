import { requete } from './http'
import type {
  ContactMatrixRequest,
  CrowdContactsRequest,
  EtatTacheReponse,
  ForceOfInfectionRequest,
  NetworkSimulationRequest,
  Portee,
  RegionalSimulationRequest,
  SimulationRequest,
  ViralDynamicsRequest,
} from './types'
import { CHEMIN_API } from '../catalogue'

/** Le corps attendu, quelle que soit l'option choisie. */
export type CorpsDeCalcul =
  | SimulationRequest
  | RegionalSimulationRequest
  | NetworkSimulationRequest
  | ContactMatrixRequest
  | ForceOfInfectionRequest
  | CrowdContactsRequest
  | ViralDynamicsRequest

/**
 * Dépôt d'une simulation et suivi de son avancement.
 *
 * Le serveur ne calcule plus dans la requête : il inscrit la simulation dans
 * une file et rend un identifiant. L'interface interroge ensuite l'état, et
 * va chercher le résultat en base une fois la tâche aboutie — le résultat ne
 * transite pas par la file, il y ferait 70 à 250 ko pour rien.
 */

const enTetesJson = { 'Content-Type': 'application/json' }

export function deposerSimulation(
  portee: Portee,
  payload: CorpsDeCalcul,
  signal?: AbortSignal,
): Promise<EtatTacheReponse> {
  // Toutes les options ne s'appellent pas « simulate » : deux d'entre elles
  // n'en sont pas. Le chemin vient du catalogue plutôt que d'une concaténation.
  return requete<EtatTacheReponse>(CHEMIN_API[portee], {
    method: 'POST',
    headers: enTetesJson,
    body: JSON.stringify(payload),
    authentifie: true,
    signal,
  })
}

export function suivreTache(jobId: string, signal?: AbortSignal): Promise<EtatTacheReponse> {
  return requete<EtatTacheReponse>(`/api/v1/jobs/${jobId}`, { authentifie: true, signal })
}

/** Intervalle entre deux interrogations, en millisecondes. */
const CADENCE_MS = 800

/**
 * Interroge la tâche jusqu'à son terme.
 *
 * `onEtat` est appelé à chaque réponse, pour que l'interface puisse dire
 * « 2e dans la file » plutôt qu'afficher un sablier muet.
 *
 * `signal` permet d'arrêter le sondage quand le composant disparaît : sans
 * lui, une modale fermée continuerait d'interroger le serveur indéfiniment.
 */
export async function attendreLaTache(
  jobId: string,
  onEtat: (etat: EtatTacheReponse) => void,
  signal?: AbortSignal,
  maxWaitMs = 16 * 60 * 1000,
): Promise<EtatTacheReponse> {
  const started = Date.now()
  for (;;) {
    signal?.throwIfAborted()
    if (Date.now() - started >= maxWaitMs) {
      throw new Error(
        'Le délai de suivi est dépassé. Consultez votre historique pour retrouver le résultat.',
      )
    }
    const etat = await suivreTache(jobId, signal)
    onEtat(etat)

    if (etat.status === 'terminee' || etat.status === 'echouee') return etat
    if (signal?.aborted) return etat

    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer)
        signal?.removeEventListener('abort', done)
        resolve()
      }
      const timer = setTimeout(done, CADENCE_MS)
      signal?.addEventListener('abort', done, { once: true })
    })
    if (signal?.aborted) return etat
  }
}
