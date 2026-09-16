const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const nf1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

export const nombre = (v: number | null | undefined): string => nf0.format(Math.round(v ?? 0))

export const pourcent = (v: number | null | undefined, d = 1): string =>
  `${(100 * (v ?? 0)).toFixed(d).replace('.', ',')} %`

export function compact(v: number | null | undefined): string {
  const x = Math.abs(v ?? 0)
  if (x >= 1e6) return `${nf1.format((v ?? 0) / 1e6)} M`
  if (x >= 1e3) return `${nf0.format((v ?? 0) / 1e3)} k`
  return nf0.format(v ?? 0)
}

/**
 * Échelle de couleur séquentielle (prévalence) adaptée au thème clair moderne.
 * Prévalence 0 = fond gris clair très doux, puis bleu ciel, teal, ambre et rouge.
 */
type Palier = readonly [number, readonly [number, number, number]]

const STOPS: readonly Palier[] = [
  [0.0, [241, 245, 249]],
  [0.15, [186, 230, 253]],
  [0.4, [45, 212, 191]],
  [0.6, [251, 191, 36]],
  [0.8, [249, 115, 22]],
  [1.0, [239, 68, 68]],
]

export function couleurPrevalence(t: number): string {
  const x = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0))
  for (let i = 1; i < STOPS.length; i++) {
    if (x <= STOPS[i][0]) {
      const [t0, c0] = STOPS[i - 1]
      const [t1, c1] = STOPS[i]
      const f = (x - t0) / (t1 - t0 || 1)
      const c = c0.map((v, k) => Math.round(v + f * (c1[k] - v)))
      return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
    }
  }
  return 'rgb(239, 68, 68)'
}

/**
 * Jetons de couleur pour Recharts, alignés sur le thème clair moderne.
 */
export const TOKENS = {
  axe: '#64748b',
  grille: '#e2e8f0',
  curseur: '#0f172a',
  scenario: '#dc2626',
  sansAction: '#94a3b8',
  r: '#0284c7',
  seuil: '#d97706',
  capacite: '#d97706',
  declenchement: '#0284c7',
  S: '#0284c7',
  E: '#d97706',
  I: '#dc2626',
  R: '#059669',
  aines: '#dc2626',
  autres: '#94a3b8',
} as const
