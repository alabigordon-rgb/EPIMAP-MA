/**
 * Jetons de couleur des graphiques.
 *
 * Ces valeurs ne sont pas choisies à l'œil : elles sont sorties du validateur de
 * palette (distance OKLab ×100, simulation protanopie/deutéranopie
 * Machado-Oliveira-Fernandes 2009, sévérité 1,0).
 *
 * ── Série catégorielle S / E / I / R — surface blanche, mode clair ──────────
 *   bande de clarté ........ PASS   (les 4 dans L 0,43–0,77)
 *   plancher de chroma ..... PASS   (les 4 ≥ 0,10)
 *   séparation daltonisme .. WARN   pire paire vert↔rouge ΔE 7,2 (protanopie)
 *   plancher vision normale  PASS   pire paire rouge↔jaune ΔE 20,8 (≥ 15)
 *   contraste sur surface .. WARN   jaune #eda100 à 2,17:1
 *
 * Les deux avertissements imposent un encodage secondaire et un canal de
 * secours : chaque graphique concerné embarque donc une légende permanente,
 * un repère direct sur l'extremum, et une vue tableau. Sans eux, la palette
 * serait illégale.
 *
 * L'ancienne palette échouait : rouge #dc2626 et ambre #d97706 étaient à
 * ΔE 14,4 en vision normale, sous le plancher de 15.
 *
 * ── Rampe séquentielle (matrice de contacts) ───────────────────────────────
 *   monotonie de clarté .... PASS
 *   écarts de clarté ....... PASS   (tous ≥ 0,06)
 *   teinte unique .......... PASS   (2° d'écart, ocre OKLCH h ≈ 50°)
 * L'extrémité claire descend sous 2:1 : normal et voulu pour une échelle
 * continue, où la valeur nulle doit se fondre dans la surface.
 */

/** Surface sur laquelle les graphiques sont tracés. */
export const SURFACE = '#ffffff'

/** Compartiments du modèle — identité, donc catégoriel. */
export const SERIE = {
  S: '#2a78d6', // bleu
  E: '#eda100', // jaune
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
export const AXE = '#8b847d'
export const GRILLE = '#eae5dd'
export const REPERE = '#57534e'

/** Encres de texte. Un libellé ne porte jamais la couleur d'une série. */
export const TEXTE = '#1c1917'
export const TEXTE_2 = '#57534e'
export const TEXTE_3 = '#8b847d'
