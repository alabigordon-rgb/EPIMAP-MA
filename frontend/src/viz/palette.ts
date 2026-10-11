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

/** Formes de réponse immunitaire : la figure 1 du modèle viral colore C(t) selon elle. */
export const REPONSE_IMMUNITAIRE = {
  Linéaire: SERIE.S,
  'Michaelis-Menten': SERIE.R,
  'Hill-type': '#7c3aed',
  'Switch-like': SERIE.I,
} as const

/**
 * Régimes asymptotiques, aux teintes de simulate_model.py. Le texte passe en
 * encre sombre sur le jaune et l'orange, où le blanc de l'auteur était illisible.
 */
export const REGIME = {
  stable: { fond: '#2e7d32', texte: '#ffffff' },
  equilibrium: { fond: '#1565c0', texte: '#ffffff' },
  limit_cycle: { fond: '#f9a825', texte: TEXTE },
  non_convergent: { fond: '#ef6c00', texte: TEXTE },
  unstable: { fond: '#c62828', texte: '#ffffff' },
} as const
