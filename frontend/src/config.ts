import type { Portee } from './api/types'

/**
 * L'échelle régionale est-elle proposée à l'utilisateur ?
 *
 * Elle est **désactivée**, et rien de ce qui la fait tourner n'a été retiré :
 * le moteur métapopulation, ses endpoints, ses 97 tests et l'affichage de ses
 * résultats sont intacts. Seul le choix disparaît de la modale.
 *
 * Pourquoi : le modèle régional repose sur deux hypothèses que le paquet
 * scientifique ne permet pas encore de lever — la pyramide des âges nationale
 * appliquée à chaque région, et l'absence d'estimation régionale de la
 * transmission. Les présenter comme un résultat régional serait prématuré.
 *
 * Pour la rétablir : passer cette constante à `true`. Rien d'autre.
 *
 * Les simulations régionales **déjà enregistrées** restent consultables, avec
 * leur carte et leur tableau : une exécution passée ne se réécrit pas parce
 * qu'on a cessé d'en proposer de nouvelles.
 */
export const ECHELLE_REGIONALE_DISPONIBLE: boolean = false

/** Une portée que l'utilisateur peut effectivement lancer aujourd'hui. */
export function porteeUtilisable(portee: Portee): boolean {
  return portee === 'national' || ECHELLE_REGIONALE_DISPONIBLE
}
