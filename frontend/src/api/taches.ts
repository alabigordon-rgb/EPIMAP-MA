import { requete } from './http'
import type { EtatTacheReponse, RegionalSimulationRequest, SimulationRequest } from './types'
import type { Portee } from './types'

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
  payload: SimulationRequest | RegionalSimulationRequest,
): Promise<EtatTacheReponse> {
  return requete<EtatTacheReponse>(`/api/v1/${portee}/simulate`, {
    method: 'POST',
    headers: enTetesJson,
    body: JSON.stringify(payload),
    authentifie: true,
  })
}

export function suivreTache(jobId: string): Promise<EtatTacheReponse> {
  return requete<EtatTacheReponse>(`/api/v1/jobs/${jobId}`, { authentifie: true })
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
): Promise<EtatTacheReponse> {
  for (;;) {
    const etat = await suivreTache(jobId)
    onEtat(etat)

    if (etat.status === 'terminee' || etat.status === 'echouee') return etat
    if (signal?.aborted) return etat

    await new Promise<void>((resoudre) => setTimeout(resoudre, CADENCE_MS))
    if (signal?.aborted) return etat
  }
}
