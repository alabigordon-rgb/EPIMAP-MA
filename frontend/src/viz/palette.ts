/**
 * Couleurs des graphiques. Les séries disposent aussi de légendes, de tracés
 * différenciés et de tableaux : la couleur ne suffit pas à les distinguer.
 * L'ocre des exposés et les axes ont été assombris lors de l'audit d'octobre 2026.
 */

/** Surface sur laquelle les graphiques sont tracés. */
export const SURFACE = '#ffffff'

/** Compartiments du modèle — identité, donc catégoriel. */
export const SERIE = {
  S: '#2a78d6', // bleu
  E: '#946200', // jaune
  I: '#e34948', // rouge
  R: '#008300', // vert
} as const

export const LIBELLE_SERIE = {
  S: 'Susceptibles',
  E: 'Exposés',
  I: 'Infectieux',
  R: 'Rétablis',
} as const

/** Rampe séquentielle à teinte unique, pour la matrice de contacts. */
export const RAMPE = [
  '#feeee6',
  '#f7d2be',
  '#eeb697',
  '#e19b74',
  '#d28152',
  '#c06932',
  '#aa5212',
  '#8d3e00',
] as const

/** Gris de mise en retrait — le « reste » dans un graphique en emphase. */
export const RETRAIT = '#c8c2ba'

/** Chrome du graphique : jamais de tirets, toujours en retrait. */
export const AXE = '#6b6259'
export const GRILLE = '#eae5dd'
export const REPERE = '#57534e'

/** Encres de texte. Un libellé ne porte jamais la couleur d'une série. */
export const TEXTE = '#1c1917'
export const TEXTE_2 = '#57534e'
export const TEXTE_3 = '#6b6259'
