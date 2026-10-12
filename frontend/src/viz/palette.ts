/**
 * Couleurs des graphiques. Les séries disposent aussi de légendes, de tracés
 * différenciés et de tableaux : la couleur ne suffit pas à les distinguer.
 * L'ocre des exposés a été assombri lors de l'audit d'octobre 2026 ; le chrome
 * et la rampe suivent le thème bleu de l'interface (`index.css`).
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

/** Scénarios comparés, quatre au plus : distingués par la couleur et par le tracé. */
export const SCENARIOS = [
  { couleur: SERIE.S, tirets: undefined },
  { couleur: SERIE.I, tirets: '6 3' },
  { couleur: SERIE.R, tirets: '2 3' },
  { couleur: '#7c3aed', tirets: '10 3 2 3' },
] as const

/** Types de masque, dans l'ordre de la figure 6 de Kanté et al. (2023). */
export const MASQUES = { n95: SERIE.S, chirurgical: SERIE.I, tissu: SERIE.E } as const

/** Rampe séquentielle à teinte unique, pour les matrices de contacts. */
export const RAMPE = [
  '#eef5fd',
  '#d5e7f9',
  '#b2d3f3',
  '#86b9ea',
  '#5a9cdc',
  '#337ec9',
  '#155fae',
  '#073f85',
] as const

/** Premier palier de la rampe assez sombre pour porter un texte blanc. */
export const RAMPE_SOMBRE_DES = 5

/** Gris de mise en retrait — le « reste » dans un graphique en emphase. */
export const RETRAIT = '#c3d0e0'

/** Chrome du graphique : jamais de tirets, toujours en retrait. */
export const AXE = '#59718c'
export const GRILLE = '#e1eaf5'
export const REPERE = '#425777'

/** Encres de texte. Un libellé ne porte jamais la couleur d'une série. */
export const TEXTE = '#09285b'
export const TEXTE_2 = '#425777'
export const TEXTE_3 = '#59718c'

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
