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
