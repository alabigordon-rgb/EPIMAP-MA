import { useState } from 'react'
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  ErrorBar,
  Legend,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Table2, TrendingUp } from 'lucide-react'
import { compact, decimal, nombre } from '../../utils/format'
import {
  AXE,
  GRILLE,
  LIBELLE_SERIE,
  RAMPE,
  REPERE,
  RETRAIT,
  SCENARIOS,
  SERIE,
  SURFACE,
  TEXTE_2,
} from '../../viz/palette'
import type { Courbes, MatriceContacts, RisqueParAge } from '../../api/types'
import { lignesComparees } from '../../utils/comparaison'
import type { SerieComparee } from '../../utils/comparaison'

const axe = { stroke: AXE, fontSize: 12, tick: { fill: AXE } }

/* ─── infobulle commune ─────────────────────────────────────────────────── */

function Bulle({
  active,
  payload,
  label,
  prefixeLabel = 'Jour',
  suffixe = '',
  decimales = 0,
}: {
  active?: boolean
  payload?: Array<{ name?: string; value?: number; color?: string }>
  label?: string | number
  prefixeLabel?: string
  suffixe?: string
  decimales?: number
}) {
  // Une série sans valeur à ce point (classe absente, horizon plus court) n'a rien à dire.
  const valeurs = payload?.filter((p) => p.value != null)
  if (!active || !valeurs?.length) return null
  return (
    <div className="rounded-lg border border-trait bg-surface px-3 py-2 shadow-lg">
      <div className="mb-1.5 font-mono text-[12px] text-encre-3">
        {prefixeLabel} {label}
      </div>
      {valeurs.map((p) => (
        <div key={p.name} className="flex items-center gap-2.5 text-[13.5px]">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
          <span className="text-encre-2">{p.name}</span>
          <strong className="ml-auto text-encre tabular-nums">
            {decimales ? (p.value ?? 0).toFixed(decimales) : nombre(p.value)}
            {suffixe}
          </strong>
        </div>
      ))}
    </div>
  )
}

/* ─── panneau : graphique ⇄ tableau ─────────────────────────────────────── */

interface Colonne {
  cle: string
  entete: string
  format?: (v: number) => string
}

/**
 * Tout graphique embarque sa vue tableau. Ce n'est pas un supplément : deux
 * contrôles de la palette sont en avertissement (contraste du jaune,
 * séparation vert↔rouge sous daltonisme), et le tableau est le canal de
 * secours qui les rend acceptables.
 */
export function PanneauGraphique({
  titre,
  sous,
  lignes,
  colonnes,
  remplir = false,
  children,
}: {
  titre: string
  sous?: string
  lignes?: Array<Record<string, number | string>>
  colonnes?: Colonne[]
  /**
   * Occupe toute la hauteur de sa cellule de grille, graphique calé en bas :
   * deux panneaux côte à côte finissent alors au même niveau, axes alignés.
   */
  remplir?: boolean
  children: React.ReactNode
}) {
  const [vueTableau, setVueTableau] = useState(false)
  const tableauDisponible = Boolean(lignes?.length && colonnes?.length)

  return (
    <section
      className={`min-w-0 rounded-xl border border-trait bg-surface p-5 ${remplir ? 'flex h-full flex-col' : ''}`}
    >
      <header className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[16.5px] font-semibold tracking-tight">{titre}</h2>
          {sous && <p className="mt-0.5 text-[13.5px] text-encre-3">{sous}</p>}
        </div>

        {tableauDisponible && (
          <button
            onClick={() => setVueTableau((v) => !v)}
            className="btn-secondaire inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px]"
            aria-pressed={vueTableau}
          >
            {vueTableau ? <TrendingUp size={13} /> : <Table2 size={13} />}
            {vueTableau ? 'Graphique' : 'Tableau'}
          </button>
        )}
      </header>

      {vueTableau && tableauDisponible ? (
        <div className="max-h-[320px] overflow-auto rounded-lg border border-trait">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-fond">
              <tr>
                {colonnes!.map((c) => (
                  <th
                    key={c.cle}
                    className="px-3 py-2 text-left font-mono text-[11.5px] tracking-wide text-encre-3 uppercase"
                  >
                    {c.entete}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lignes!.map((l, i) => (
                <tr key={i} className="border-t border-trait">
                  {colonnes!.map((c) => {
                    const v = l[c.cle]
                    return (
                      <td key={c.cle} className="px-3 py-1.5 text-encre-2 tabular-nums">
                        {typeof v === 'number' && c.format ? c.format(v) : v}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : remplir ? (
        <div className="mt-auto">{children}</div>
      ) : (
        children
      )}
    </section>
  )
}

/* ─── trajectoire S / E / I / R ─────────────────────────────────────────── */

export function CourbeSEIR({ courbes }: { courbes: Courbes }) {
  const data = courbes.time_days.map((j, i) => ({
    jour: j,
    [LIBELLE_SERIE.S]: courbes.S[i],
    [LIBELLE_SERIE.E]: courbes.E[i],
    [LIBELLE_SERIE.I]: courbes.I[i],
    [LIBELLE_SERIE.R]: courbes.R[i],
  }))

  // Le pic d'infectieux est ce que le lecteur cherche : c'est le seul point
  // porteur d'un repère direct. Étiqueter chaque point serait illisible.
  let iPic = 0
  courbes.I.forEach((v, i) => {
    if (v > courbes.I[iPic]) iPic = i
  })
  // Près d'un bord, l'étiquette centrée sur le pic mordrait sur les graduations.
  const part = iPic / Math.max(1, courbes.I.length - 1)
  const cotePic = part < 0.15 ? 'right' : part > 0.85 ? 'left' : 'top'

  return (
    <ResponsiveContainer width="100%" height={340}>
      <ComposedChart data={data} margin={{ top: 26, right: 22, left: 8, bottom: 8 }}>
        <defs>
          <linearGradient id="voileI" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={SERIE.I} stopOpacity={0.14} />
            <stop offset="100%" stopColor={SERIE.I} stopOpacity={0} />
          </linearGradient>
        </defs>

        <CartesianGrid stroke={GRILLE} strokeWidth={1} vertical={false} />
        <XAxis
          dataKey="jour"
          {...axe}
          tickLine={false}
          axisLine={{ stroke: GRILLE }}
          minTickGap={34}
        />
        <YAxis {...axe} tickLine={false} axisLine={false} width={58} tickFormatter={compact} />
        <Tooltip content={<Bulle />} cursor={{ stroke: REPERE, strokeWidth: 1 }} />
        {/* Sans hauteur imposée : repliée sur deux lignes, la légende recouvrait
            la graduation du haut. */}
        <Legend
          verticalAlign="top"
          align="left"
          iconType="plainline"
          iconSize={14}
          // La graduation du haut déborde de ~8 px au-dessus du tracé : la marge
          // l'éloigne de la dernière ligne de légende.
          wrapperStyle={{ fontSize: 13, color: TEXTE_2, paddingBottom: 12 }}
        />

        {/* Voile à ~14 % sous la courbe des infectieux : un lavis, jamais un aplat. */}
        <Area
          type="monotone"
          dataKey={LIBELLE_SERIE.I}
          stroke="none"
          fill="url(#voileI)"
          legendType="none"
          isAnimationActive={false}
          activeDot={false}
        />

        {(['S', 'E', 'I', 'R'] as const).map((cle) => (
          <Line
            key={cle}
            type="monotone"
            dataKey={LIBELLE_SERIE[cle]}
            stroke={SERIE[cle]}
            strokeDasharray={cle === 'E' ? '6 3' : cle === 'R' ? '2 3' : undefined}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: SURFACE }}
          />
        ))}

        <ReferenceDot
          x={courbes.time_days[iPic]}
          y={courbes.I[iPic]}
          r={4}
          fill={SERIE.I}
          stroke={SURFACE}
          strokeWidth={2}
          label={{
            value: `pic ${compact(courbes.I[iPic])} · J${Math.round(courbes.time_days[iPic])}`,
            position: cotePic,
            fill: REPERE,
            fontSize: 12,
            offset: 10,
          }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

/* ─── scénarios comparés ────────────────────────────────────────────────── */

export function CourbesComparees({ series }: { series: SerieComparee[] }) {
  return (
    <ResponsiveContainer width="100%" height={340}>
      <ComposedChart
        data={lignesComparees(series)}
        margin={{ top: 10, right: 22, left: 8, bottom: 8 }}
      >
        <CartesianGrid stroke={GRILLE} strokeWidth={1} vertical={false} />
        <XAxis
          dataKey="jour"
          {...axe}
          tickLine={false}
          axisLine={{ stroke: GRILLE }}
          minTickGap={34}
        />
        <YAxis {...axe} tickLine={false} axisLine={false} width={58} tickFormatter={compact} />
        <Tooltip content={<Bulle />} cursor={{ stroke: REPERE, strokeWidth: 1 }} />
        <Legend
          verticalAlign="top"
          align="left"
          iconType="plainline"
          iconSize={14}
          wrapperStyle={{ fontSize: 13, color: TEXTE_2, paddingBottom: 12 }}
        />
        {series.map((serie, i) => (
          <Line
            key={serie.nom}
            type="monotone"
            dataKey={serie.nom}
            stroke={SCENARIOS[i].couleur}
            strokeDasharray={SCENARIOS[i].tirets}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            // Des horizons différents laissent des trous : la courbe s'arrête où son calcul s'arrête.
            connectNulls={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: SURFACE }}
          />
        ))}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

/* ─── moyennes et erreurs standard ──────────────────────────────────────── */

/**
 * Une barre par série et par catégorie, l'erreur standard en trait fin. Une
 * valeur `null` ne dessine ni barre ni erreur : la catégorie reste vide.
 */
export function BarresErreur({
  lignes,
  series,
  categorie,
  format,
  plafond,
  graduations,
  inclinees = false,
  prefixe,
  suffixe,
  decimales,
}: {
  lignes: Array<Record<string, string | number | null>>
  /** `cle` désigne la valeur ; son erreur est lue sous `${cle}_erreur`. */
  series: { cle: string; nom: string; couleur: string }[]
  categorie: string
  format: (v: number) => string
  /** Haut de l'axe, commun à plusieurs panneaux pour qu'ils se comparent. */
  plafond?: number
  graduations?: number[]
  inclinees?: boolean
  prefixe: string
  suffixe?: string
  decimales?: number
}) {
  return (
    <ResponsiveContainer width="100%" height={inclinees ? 250 : 280}>
      <BarChart
        data={lignes}
        margin={{ top: 8, right: 16, left: 0, bottom: inclinees ? 28 : 8 }}
        barCategoryGap="18%"
      >
        <CartesianGrid stroke={GRILLE} strokeWidth={1} vertical={false} />
        <XAxis
          dataKey={categorie}
          {...axe}
          tickLine={false}
          axisLine={{ stroke: GRILLE }}
          interval={0}
          {...(inclinees ? { angle: -45, textAnchor: 'end', height: 54 } : {})}
        />
        <YAxis
          {...axe}
          tickLine={false}
          axisLine={false}
          width={58}
          domain={[0, plafond ?? 'auto']}
          ticks={graduations}
          tickFormatter={format}
        />
        <Tooltip
          content={<Bulle prefixeLabel={prefixe} suffixe={suffixe} decimales={decimales} />}
          cursor={{ fill: 'rgba(28,25,23,.05)' }}
        />
        {series.length > 1 && (
          <Legend
            verticalAlign="top"
            align="left"
            iconType="square"
            iconSize={10}
            // Dans l'ordre des barres, et à l'encre du texte : la couleur reste à la série.
            itemSorter={null}
            formatter={(nom) => <span style={{ color: TEXTE_2 }}>{nom}</span>}
            wrapperStyle={{ fontSize: 13, paddingBottom: 12 }}
          />
        )}
        {series.map((serie) => (
          <Bar
            key={serie.cle}
            dataKey={serie.cle}
            name={serie.nom}
            fill={serie.couleur}
            radius={[3, 3, 0, 0]}
            maxBarSize={28}
            isAnimationActive={false}
          >
            <ErrorBar dataKey={`${serie.cle}_erreur`} width={4} strokeWidth={1.5} stroke={REPERE} />
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

/* ─── R effectif ────────────────────────────────────────────────────────── */

export function CourbeR({ courbes }: { courbes: Courbes }) {
  const serie = courbes.R_effective_derived
  if (!serie?.length) return null

  const data = courbes.time_days.map((j, i) => ({ jour: j, 'R effectif': serie[i] }))

  // Le jour où R passe sous 1 : le seul seuil qui ait un sens ici.
  let jourSeuil: number | null = null
  let iSeuil = 0
  for (let i = 1; i < serie.length; i++) {
    if (serie[i - 1] >= 1 && serie[i] < 1) {
      jourSeuil = courbes.time_days[i]
      iSeuil = i
      break
    }
  }
  // L'étiquette s'écrit du côté où il y a de la place : vers la droite dans la
  // première moitié, sinon elle recouvrirait les graduations de l'axe.
  const coteSeuil = iSeuil < serie.length / 2 ? 'insideTopLeft' : 'insideTopRight'

  return (
    <ResponsiveContainer width="100%" height={220}>
      <ComposedChart data={data} margin={{ top: 22, right: 22, left: 8, bottom: 8 }}>
        <CartesianGrid stroke={GRILLE} strokeWidth={1} vertical={false} />
        <XAxis
          dataKey="jour"
          {...axe}
          tickLine={false}
          axisLine={{ stroke: GRILLE }}
          minTickGap={34}
        />
        {/* Pas `compact` : il arrondit à l'unité, et 0,75 / 1,5 / 2,25 devenaient 1 / 2 / 2. */}
        <YAxis {...axe} tickLine={false} axisLine={false} width={58} tickFormatter={decimal} />
        <Tooltip content={<Bulle decimales={2} />} cursor={{ stroke: REPERE, strokeWidth: 1 }} />

        {/* Série unique : pas de boîte de légende, le titre du panneau la nomme. */}
        <Line
          type="monotone"
          dataKey="R effectif"
          stroke={SERIE.S}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: SURFACE }}
        />

        {jourSeuil !== null && (
          <ReferenceLine
            x={jourSeuil}
            stroke={REPERE}
            strokeDasharray="4 3"
            label={{
              value: `R = 1 au jour ${Math.round(jourSeuil)}`,
              position: coteSeuil,
              fill: REPERE,
              fontSize: 12,
            }}
          />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

/* ─── risque par âge ────────────────────────────────────────────────────── */

/**
 * Forme en **emphase** : les 65 ans et plus portent la couleur, tout le reste
 * passe en gris de retrait. L'histoire de ce graphique est la concentration du
 * risque sur les aînés, pas l'identité de seize catégories.
 */
export function BarresRisqueParAge({ risque }: { risque: RisqueParAge }) {
  const data = risque.age_labels.map((age, i) => ({
    age,
    taux: risque.attack_rate_percent[i],
    aine: i >= 13,
  }))

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-[12.5px] text-encre-2">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm" style={{ background: SERIE.I }} /> 65 ans et plus
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm" style={{ background: RETRAIT }} /> autres classes
        </span>
      </div>

      <ResponsiveContainer width="100%" height={250}>
        <BarChart
          data={data}
          margin={{ top: 8, right: 16, left: 0, bottom: 28 }}
          barCategoryGap="18%"
        >
          <CartesianGrid stroke={GRILLE} strokeWidth={1} vertical={false} />
          <XAxis
            dataKey="age"
            {...axe}
            tickLine={false}
            axisLine={{ stroke: GRILLE }}
            interval={0}
            angle={-45}
            textAnchor="end"
            height={54}
          />
          <YAxis
            {...axe}
            tickLine={false}
            axisLine={false}
            width={52}
            tickFormatter={(v: number) => `${Math.round(v)} %`}
          />
          <Tooltip
            content={<Bulle prefixeLabel="Classe" suffixe=" %" decimales={1} />}
            cursor={{ fill: 'rgba(28,25,23,.05)' }}
          />
          <Bar dataKey="taux" name="Taux d’attaque" radius={[4, 4, 0, 0]} maxBarSize={24}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.aine ? SERIE.I : RETRAIT} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </>
  )
}

/* ─── matrice de contacts ───────────────────────────────────────────────── */

export function HeatmapContacts({ matrice }: { matrice: MatriceContacts }) {
  const [survol, setSurvol] = useState<{ i: number; j: number } | null>(null)

  const CELL = 26
  const MARGE_G = 52
  const MARGE_H = 30
  const n = matrice.age_labels.length
  const W = MARGE_G + n * CELL + 6
  const H = MARGE_H + n * CELL + 6

  // Racine carrée : sans elle, la diagonale écrase tout le reste de la grille.
  const teinte = (v: number) => {
    const t = Math.sqrt(Math.max(0, v) / (matrice.max_value || 1))
    return RAMPE[Math.min(RAMPE.length - 1, Math.round(t * (RAMPE.length - 1)))]
  }

  return (
    <div>
      <div
        className="max-w-full min-w-0 overflow-x-auto"
        tabIndex={0}
        aria-label="Matrice de contacts, défilement horizontal"
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full min-w-[460px]"
          role="img"
          aria-label="Matrice de contacts par tranche d'âge"
          onMouseLeave={() => setSurvol(null)}
        >
          {matrice.matrix.map((ligne, i) =>
            ligne.map((v, j) => {
              const vise = survol?.i === i && survol?.j === j
              return (
                <rect
                  key={`${i}-${j}`}
                  x={MARGE_G + j * CELL}
                  y={MARGE_H + i * CELL}
                  /* écart de 2 px laissé en couleur de surface, pas de contour */
                  width={CELL - 2}
                  height={CELL - 2}
                  rx={2}
                  fill={teinte(v)}
                  stroke={vise ? REPERE : 'none'}
                  strokeWidth={vise ? 1.5 : 0}
                  onMouseEnter={() => setSurvol({ i, j })}
                />
              )
            }),
          )}

          {matrice.age_labels.map((l, i) =>
            i % 2 === 0 ? (
              <text
                key={`y${i}`}
                x={MARGE_G - 8}
                y={MARGE_H + i * CELL + CELL / 2 + 2}
                textAnchor="end"
                fill={AXE}
                className="font-mono"
                style={{ fontSize: 10 }}
              >
                {l}
              </text>
            ) : null,
          )}
          {matrice.age_labels.map((l, j) =>
            j % 2 === 0 ? (
              <text
                key={`x${j}`}
                x={MARGE_G + j * CELL + CELL / 2}
                y={MARGE_H - 10}
                textAnchor="middle"
                fill={AXE}
                className="font-mono"
                style={{ fontSize: 10 }}
              >
                {l}
              </text>
            ) : null,
          )}
        </svg>
      </div>

      {/* Échelle : obligatoire pour une rampe séquentielle. */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span className="font-mono text-[11.5px] text-encre-3">0</span>
        <div className="flex h-2.5 flex-1 overflow-hidden rounded-full">
          {RAMPE.map((c) => (
            <span key={c} className="flex-1" style={{ background: c }} />
          ))}
        </div>
        <span className="font-mono text-[11.5px] whitespace-nowrap text-encre-3">
          {matrice.max_value.toFixed(1)} contacts/jour
        </span>
      </div>

      <p className="mt-2.5 min-h-[20px] text-[13px] text-encre-2">
        {survol ? (
          <>
            <span className="font-medium">{matrice.age_labels[survol.i]}</span> ans →{' '}
            <span className="font-medium">{matrice.age_labels[survol.j]}</span> ans ·{' '}
            <strong className="tabular-nums">
              {matrice.matrix[survol.i][survol.j].toFixed(2)}
            </strong>{' '}
            contacts par jour
          </>
        ) : (
          <span className="text-encre-3">
            Âge du contaminé en ligne, âge du contact en colonne. Survolez une case.
          </span>
        )}
      </p>
    </div>
  )
}
