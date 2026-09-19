/**
 * L'échelle régionale est-elle proposée à l'utilisateur ?
 *
 * **Non**, et la raison n'est plus provisoire. Le projet ne travaille que sur
 * les modèles reçus du laboratoire : la métapopulation régionale est une
 * adaptation maison, et une adaptation ne se cite pas dans un article. Elle
 * disparaît donc du choix.
 *
 * Rien de ce qui la fait tourner n'a été retiré — moteur, endpoints, tests,
 * carte et tableau par région sont intacts, et sa fiche reste au catalogue
 * pour que les simulations régionales **déjà enregistrées** gardent leur nom
 * et restent consultables. Une exécution passée ne se réécrit pas parce qu'on
 * a cessé d'en proposer de nouvelles.
 *
 * Pour la rétablir : passer cette constante à `true`. Rien d'autre.
 */
export const ECHELLE_REGIONALE_DISPONIBLE: boolean = false
