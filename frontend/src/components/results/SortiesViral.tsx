import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  MetriquesVirales,
  SortiesViral as Donnees,
  ViralDynamicsRequest,
} from '../../api/types'
import {
  AXE,
  GRILLE,
  REGIME,
  REPERE,
  REPONSE_IMMUNITAIRE,
  SURFACE,
  TEXTE_2,
} from '../../viz/palette'
import { Formule } from '../Infographie'
import { PanneauGraphique } from './Graphiques'

/**
 * Les quatre figures retenues avec l'auteur pour le modèle viral, puis toutes
 * ses métriques. Tout est calculé par le serveur ; seul le tracé se fait ici.
 */

/** Trois chiffres significatifs ; notation scientifique pour les très petites valeurs. */
function chiffre(v: number | null | undefined): string {
  if (v == null) return '—'
  if (v !== 0 && Math.abs(v) < 1e-3) return v.toExponential(2).replace('.', ',')
  return v.toLocaleString('fr-FR', { maximumSignificantDigits: 3 })
}

const axe = { stroke: AXE, fontSize: 12, tick: { fill: AXE } }

/** Un régime qui converge porte un équilibre C* : la figure 1 le trace. */
const converge = (regime: string) => regime === 'stable' || regime === 'equilibrium'

function Bulle({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ name?: string; value?: number; color?: string }>
  label?: number
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-trait bg-surface px-3 py-2 shadow-lg">
      <div className="mb-1 font-mono text-[12px] text-encre-3">Jour {chiffre(label)}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2.5 text-[13px]">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
          <span className="text-encre-2">{p.name}</span>
          <strong className="ml-auto tabular-nums">{chiffre(p.value)}</strong>
        </div>
      ))}
    </div>
  )
}

// Sans hauteur imposée : sur un écran étroit, la légende passe sur deux lignes
// et le graphique se décale d'autant au lieu d'être recouvert.
const legende = {
  verticalAlign: 'top',
  align: 'left',
  iconType: 'plainline',
  wrapperStyle: { fontSize: 13, color: TEXTE_2, paddingBottom: 12 },
} as const

/** La position d'une valeur entre le minimum et le maximum des seize scénarios. */
function Curseur({ valeur, reference }: { valeur: number | null; reference: (number | null)[] }) {
  const connues = reference.filter((v): v is number => v != null)
  if (valeur == null || connues.length < 2) return null
  const min = Math.min(...connues)
  const max = Math.max(...connues)
  const position = max > min ? Math.min(1, Math.max(0, (valeur - min) / (max - min))) : 0.5
  return (
    <div className="mt-3">
      <div className="relative h-1.5 rounded-full bg-fond-creux">
        <span
          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent shadow"
          style={{ left: `${position * 100}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[11px] text-encre-3">
        <span>min {chiffre(min)}</span>
        <span>max {chiffre(max)}</span>
      </div>
    </div>
  )
}

const CARTES = [
  { cle: 'C_max', symbole: 'C_{max}', libelle: 'pic' },
  { cle: 't_max', symbole: 't_{max}', libelle: 'temps au pic (jours)' },
  { cle: 'AUC', symbole: 'AUC', libelle: 'charge cumulée' },
  { cle: 'lambda', symbole: 'λ_{decay}', libelle: 'décroissance post-pic (jour⁻¹)' },
] as const

const METRIQUES: [symbole: string, libelle: string, lire: (m: MetriquesVirales) => string][] = [
  ['C_{max}', 'Pic viral', (m) => chiffre(m.C_max)],
  ['t_{max}', 'Temps au pic (jours)', (m) => chiffre(m.t_max)],
  ['L', 'Retard de réponse à l’exposition (jours)', (m) => chiffre(m.Lag)],
  ['T_{rel}', 'Temps de clairance, 10 % du pic (jours)', (m) => chiffre(m.T_rel)],
  ['AUC', 'Charge virale cumulée', (m) => chiffre(m.AUC)],
  ['Amp', 'Amplitude des oscillations, 20 derniers %', (m) => chiffre(m.Amp)],
  ['C(T)', 'Charge finale', (m) => chiffre(m.C_final)],
  ['N_{peaks}', 'Nombre de pics', (m) => String(m.N_peaks)],
  ['λ_{decay}', 'Taux de décroissance post-pic (jour⁻¹)', (m) => chiffre(m.lambda)],
  ['R^{2}', 'Qualité de l’ajustement de λ_{decay}', (m) => chiffre(m.R2)],
  ['', 'Régime asymptotique', (m) => m.regime_label],
]

export default function SortiesViral({
  o,
  entrees,
}: {
  o: Donnees
  entrees: ViralDynamicsRequest
}) {
  const m = o.metriques
  const couleur = REPONSE_IMMUNITAIRE[entrees.reponse_immunitaire]
  const points = o.trajectoire.t.map((t, i) => ({
    t,
    C: o.trajectoire.C[i],
    Ca: o.trajectoire.Ca[i],
  }))
  const ajustement = m.regime === 'stable' ? o.ajustement : null
  // L'ajustement de l'auteur décrit |C − C*| : on le trace de part et d'autre de C*.
  const zoom = points
    .filter((p) => p.t >= o.zoom_debut)
    .map((p) => {
      if (!ajustement) return p
      const ecart = Math.exp(ajustement.origine + ajustement.pente * p.t)
      return { ...p, haut: ajustement.c_etoile + ecart, bas: ajustement.c_etoile - ecart }
    })
  const oscille = o.enveloppes.maxima.length >= 2 && o.enveloppes.minima.length >= 2
  // Une courbe plate (régime atteint) : laissée à recharts, elle recevait un
  // axe de −1 à 3. On pose cinq graduations rondes autour de sa valeur.
  const valeursZoom = zoom.flatMap((p) => ('haut' in p ? [p.C, p.haut, p.bas] : [p.C]))
  const minZoom = Math.min(...valeursZoom)
  const maxZoom = Math.max(...valeursZoom)
  let graduationsZoom: number[] | undefined
  if (maxZoom - minZoom < 1e-3 * Math.max(1, Math.abs(maxZoom))) {
    const pas = 10 ** Math.floor(Math.log10(Math.max(Math.abs(maxZoom) * 0.02, 1e-3)))
    // Une charge virale n'est pas négative : à zéro, l'axe part de zéro.
    const premier = Math.max(minZoom >= 0 ? 0 : -Infinity, Math.round(maxZoom / pas) - 2)
    graduationsZoom = [0, 1, 2, 3, 4].map((k) => Number(((premier + k) * pas).toFixed(12)))
  }
  const echelleZoom: [number, number] | ['auto', 'auto'] = graduationsZoom
    ? [graduationsZoom[0], graduationsZoom[4]]
    : ['auto', 'auto']
  const enveloppe = (extrema: [number, number][]) => extrema.map(([t, C]) => ({ t, C }))
  const cellules = o.grille.cellules.flat()
  const regime = REGIME[m.regime]

  const colonnes = [
    { cle: 't', entete: 'Jour', format: chiffre },
    { cle: 'C', entete: 'C(t)', format: chiffre },
    { cle: 'Ca', entete: 'Cₐ(t)', format: chiffre },
  ]

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="min-w-0 lg:col-span-3">
          <PanneauGraphique
            titre="Figure 1 — Trajectoire virale"
            sous={`C(t) sur l’axe de gauche, l’exposition Cₐ(t) en pointillés sur celui de droite. Réponse ${entrees.reponse_immunitaire}, exposition ${entrees.profil_exposition.toLowerCase()}. Le point marque le pic : t = ${chiffre(m.t_max)} j, C = ${chiffre(m.C_max)}.`}
            lignes={points}
            colonnes={colonnes}
            remplir
          >
            <ResponsiveContainer width="100%" height={320}>
              <ComposedChart data={points} margin={{ top: 26, right: 4, left: 4, bottom: 8 }}>
                <CartesianGrid stroke={GRILLE} vertical={false} />
                <XAxis
                  dataKey="t"
                  type="number"
                  domain={[0, 'dataMax']}
                  {...axe}
                  tickMargin={8}
                  tickLine={false}
                  axisLine={{ stroke: GRILLE }}
                  tickFormatter={chiffre}
                />
                <YAxis
                  yAxisId="C"
                  domain={[0, 'auto']}
                  {...axe}
                  tickLine={false}
                  axisLine={false}
                  width={46}
                  tickFormatter={chiffre}
                />
                <YAxis
                  yAxisId="Ca"
                  orientation="right"
                  {...axe}
                  tickLine={false}
                  axisLine={false}
                  width={46}
                  tickFormatter={chiffre}
                />
                <Tooltip content={<Bulle />} cursor={{ stroke: REPERE, strokeWidth: 1 }} />
                <Legend {...legende} />
                <Line
                  yAxisId="C"
                  dataKey="C"
                  name="C(t) — charge virale"
                  stroke={couleur}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="Ca"
                  dataKey="Ca"
                  name="Cₐ(t) — exposition"
                  stroke={AXE}
                  strokeDasharray="4 3"
                  strokeWidth={1.25}
                  dot={false}
                  isAnimationActive={false}
                />
                <ReferenceDot
                  yAxisId="C"
                  x={m.t_max}
                  y={m.C_max}
                  r={4}
                  fill={couleur}
                  stroke={SURFACE}
                  strokeWidth={2}
                />
                {converge(m.regime) && o.ajustement && (
                  <ReferenceLine
                    yAxisId="C"
                    y={o.ajustement.c_etoile}
                    stroke={REPERE}
                    strokeDasharray="4 3"
                    label={{
                      value: `équilibre C* = ${chiffre(o.ajustement.c_etoile)}`,
                      position: 'insideBottomRight',
                      fill: REPERE,
                      fontSize: 12,
                    }}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </PanneauGraphique>
        </div>

        <div className="min-w-0 lg:col-span-2">
          <PanneauGraphique
            titre="Figure 2 — Régime asymptotique"
            sous={`Les 30 derniers % de l’horizon, à partir du jour ${chiffre(o.zoom_debut)}.${
              oscille ? ' En pointillés : les enveloppes maximum et minimum.' : ''
            }${ajustement ? ' En tirets : l’ajustement exponentiel, de pente −λ_decay.' : ''}`}
            lignes={zoom}
            colonnes={colonnes}
            remplir
          >
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-encre-2">
              <span
                className="inline-flex items-center rounded-md px-2 py-0.5 font-semibold"
                style={{ background: regime.fond, color: regime.texte }}
              >
                {m.regime_label}
              </span>
              <span>amplitude {chiffre(m.Amp)}</span>
              <span>
                <Formule texte="λ_{decay}" /> {chiffre(m.lambda)}
              </span>
              <span>R² {chiffre(m.R2)}</span>
              <span>
                {m.N_peaks} pic{m.N_peaks > 1 ? 's' : ''}
              </span>
            </div>
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart data={zoom} margin={{ top: 8, right: 8, left: 4, bottom: 8 }}>
                <CartesianGrid stroke={GRILLE} vertical={false} />
                <XAxis
                  dataKey="t"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  {...axe}
                  tickMargin={8}
                  tickLine={false}
                  axisLine={{ stroke: GRILLE }}
                  tickFormatter={chiffre}
                />
                <YAxis
                  domain={echelleZoom}
                  ticks={graduationsZoom}
                  {...axe}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  tickFormatter={(v: number) =>
                    v.toLocaleString('fr-FR', { maximumSignificantDigits: 4 })
                  }
                />
                <Tooltip content={<Bulle />} cursor={{ stroke: REPERE, strokeWidth: 1 }} />
                <Line
                  dataKey="C"
                  name="C(t)"
                  stroke={couleur}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                {oscille && (
                  <Line
                    data={enveloppe(o.enveloppes.maxima)}
                    dataKey="C"
                    name="enveloppe maximum"
                    stroke={REPERE}
                    strokeDasharray="2 3"
                    dot={{ r: 2.5, fill: REPERE }}
                    isAnimationActive={false}
                  />
                )}
                {oscille && (
                  <Line
                    data={enveloppe(o.enveloppes.minima)}
                    dataKey="C"
                    name="enveloppe minimum"
                    stroke={REPERE}
                    strokeDasharray="2 3"
                    dot={{ r: 2.5, fill: REPERE }}
                    isAnimationActive={false}
                  />
                )}
                {ajustement && (
                  <Line
                    dataKey="haut"
                    name="ajustement exponentiel"
                    stroke={REPERE}
                    strokeDasharray="6 4"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
                {ajustement && (
                  <Line
                    dataKey="bas"
                    name="ajustement (bas)"
                    stroke={REPERE}
                    strokeDasharray="6 4"
                    dot={false}
                    legendType="none"
                    isAnimationActive={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </PanneauGraphique>
        </div>
      </div>

      <section className="mt-5 rounded-xl border border-trait bg-surface p-5">
        <h2 className="text-[16.5px] font-semibold tracking-tight">
          Figure 3 — Carte de métriques du scénario
        </h2>
        <p className="mt-0.5 text-[13.5px] text-encre-3">
          Chaque curseur situe la valeur entre le minimum et le maximum des 16 configurations
          (réponse immunitaire × profil d’exposition).
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {CARTES.map(({ cle, symbole, libelle }) => (
            <div key={cle} className="rounded-lg border border-trait bg-fond p-4">
              <div className="text-[13px] text-encre-2">
                <span className="font-serif text-[15px] text-encre italic">
                  <Formule texte={symbole} />
                </span>{' '}
                · {libelle}
              </div>
              <div className="mt-1 text-[24px] font-semibold tabular-nums">{chiffre(m[cle])}</div>
              <Curseur valeur={m[cle]} reference={cellules.map((c) => c[cle])} />
            </div>
          ))}
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-xl border border-trait bg-surface p-5">
          <h2 className="text-[16.5px] font-semibold tracking-tight">
            Figure 4 — Position dans la grille de classification
          </h2>
          <p className="mt-0.5 text-[13.5px] text-encre-3">
            Le régime des 16 scénarios, avec vos paramètres communs et les expositions de référence
            de l’article (équivalent de sa figure 11). Votre scénario est encadré.
          </p>
          <div
            className="relative mt-4 overflow-x-auto"
            tabIndex={0}
            aria-label="Grille défilant horizontalement"
          >
            <table className="w-full min-w-[480px] border-separate border-spacing-1 text-[12.5px]">
              <thead>
                <tr>
                  <td />
                  {o.grille.profils.map((profil) => (
                    <th key={profil} scope="col" className="pb-1 font-medium text-encre-2">
                      {profil}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {o.grille.reponses.map((reponse, i) => (
                  <tr key={reponse}>
                    <th scope="row" className="pr-2 text-right font-medium text-encre-2">
                      {reponse}
                    </th>
                    {o.grille.cellules[i].map((cellule, j) => {
                      const choisie =
                        reponse === entrees.reponse_immunitaire &&
                        o.grille.profils[j] === entrees.profil_exposition
                      const { fond, texte } = REGIME[cellule.regime]
                      return (
                        <td
                          key={o.grille.profils[j]}
                          className={`h-14 rounded-md px-1 text-center font-medium ${
                            choisie
                              ? 'outline-[3px] outline-offset-2 outline-encre outline-solid'
                              : ''
                          }`}
                          style={{ background: fond, color: texte }}
                        >
                          {cellule.regime_label}
                          {choisie && <span className="sr-only"> — votre scénario</span>}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-encre-2">
            {(
              [
                ['stable', 'Stable (λ > 0)'],
                ['equilibrium', 'Équilibre'],
                ['limit_cycle', 'Cycle limite (λ ≈ 0)'],
                ['non_convergent', 'Non convergent'],
                ['unstable', 'Instable'],
              ] as const
            ).map(([cle, libelle]) => (
              <li key={cle} className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm" style={{ background: REGIME[cle].fond }} />
                {libelle}
              </li>
            ))}
          </ul>
        </section>

        <section className="min-w-0 rounded-xl border border-trait bg-surface p-5">
          <h2 className="text-[16.5px] font-semibold tracking-tight">Toutes les métriques</h2>
          <p className="mt-0.5 text-[13.5px] text-encre-3">
            Calculées par le code de l’auteur sur la trajectoire complète.
          </p>
          <table className="mt-3 w-full border-collapse text-[14px]">
            <tbody>
              {METRIQUES.map(([symbole, libelle, lire]) => (
                <tr key={libelle} className="border-t border-trait first:border-t-0">
                  <td className="w-20 py-1.5 pr-2 font-serif text-encre-2 italic">
                    <Formule texte={symbole} />
                  </td>
                  <td className="py-1.5 pr-3 text-encre-2">
                    <Formule texte={libelle} />
                  </td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{lire(m)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  )
}
