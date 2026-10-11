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

const nfDecimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 })
export const decimal = (v: number | null | undefined): string =>
  v == null || !Number.isFinite(v)
    ? '—'
    : v !== 0 && Math.abs(v) < 0.001
      ? v.toExponential(2).replace('.', ',')
      : nfDecimal.format(v)

export const horodatage = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})
