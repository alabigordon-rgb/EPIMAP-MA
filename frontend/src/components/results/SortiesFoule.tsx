import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { SortiesFoule as Donnees } from '../../api/types'
import { AXE, GRILLE, RAMPE, SERIE } from '../../viz/palette'
import { Bloc } from './Blocs'
import { PanneauGraphique } from './Graphiques'

/**
 * Les figures de Kanté et al. (2024), et elles seules, dans l'ordre et
 * l'orientation de l'article : chaque matrice met l'âge de l'individu en
 * abscisse et l'âge de ses contacts en ordonnée, les plus jeunes en bas.
 * Les chiffres par lieu restent dans le résultat exporté.
 */

const virgule = (v: number, decimales = 1) => v.toFixed(decimales).replace('.', ',')

/** Racine carrée, comme la heatmap des simulations : sans elle, la diagonale écrase tout. */
function teinte(v: number, max: number): string {
  const t = Math.sqrt(Math.max(0, v) / (max || 1))
  return RAMPE[Math.min(RAMPE.length - 1, Math.round(t * (RAMPE.length - 1)))]
}

function MiniMatrice({
  titre,
  matrice,
  ages,
}: {
  titre: string
  matrice: number[][]
  ages: string[]
}) {
  const n = ages.length
  const CASE = 10
  const GAUCHE = 30
  const max = Math.max(...matrice.flat())
  return (
    <figure className="m-0 min-w-0">
      <figcaption className="mb-1 text-[13.5px] font-semibold">{titre}</figcaption>
      <svg
        viewBox={`0 0 ${GAUCHE + n * CASE + 2} ${n * CASE + 14}`}
        className="block h-auto w-full"
        role="img"
        aria-label={`${titre} : matrice de contacts 16 × 16, maximum ${virgule(max, 2)}`}
      >
        {matrice.map((ligne, i) =>
          ligne.map((v, j) => (
            <rect
              key={`${i}-${j}`}
              x={GAUCHE + i * CASE}
              y={(n - 1 - j) * CASE}
              width={CASE - 0.6}
              height={CASE - 0.6}
              fill={teinte(v, max)}
            >
              <title>{`${ages[i]} ans, contacts de ${ages[j]} ans : ${virgule(v, 2)}`}</title>
            </rect>
          )),
        )}
        {ages.map((age, k) =>
          k % 4 === 0 ? (
            <g key={age} fill={AXE} style={{ fontSize: 7.5 }}>
              <text x={GAUCHE - 3} y={(n - 1 - k) * CASE + 7} textAnchor="end">
                {age}
              </text>
              <text x={GAUCHE + k * CASE + CASE / 2} y={n * CASE + 9} textAnchor="middle">
                {age}
              </text>
            </g>
          ) : null,
        )}
      </svg>
      <div className="mt-1 flex items-center gap-2">
        <span className="font-mono text-[10.5px] text-encre-3">0</span>
        <div className="flex h-1.5 flex-1 overflow-hidden rounded-full">
          {RAMPE.map((c) => (
            <span key={c} className="flex-1" style={{ background: c }} />
          ))}
        </div>
        <span className="font-mono text-[10.5px] text-encre-3">{virgule(max, 2)}</span>
      </div>
    </figure>
  )
}

const LECTURE =
  'Âge de l’individu en abscisse, âge de ses contacts en ordonnée ; chaque panneau a sa propre échelle. Survolez une case pour sa valeur.'

function Matrices({ o, jeu }: { o: Donnees; jeu: Record<string, number[][]> }) {
  return (
    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
      {o.lieux.map((lieu) => (
        <MiniMatrice key={lieu.id} titre={lieu.nom} matrice={jeu[lieu.id]} ages={o.age_labels} />
      ))}
    </div>
  )
}

function BulleBaisse({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ value?: number | null }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  const v = payload[0]?.value
  return (
    <div className="rounded-lg border border-trait bg-surface px-3 py-2 text-[13px] shadow-lg">
      <span className="font-mono text-encre-3">{label} ans · </span>
      {v == null ? 'aucun contact dans ce lieu' : `baisse de ${virgule(v)} %`}
    </div>
  )
}

/** Un panneau de la figure 4 : des points, pas des barres, puisque l'axe ne part pas de zéro. */
function Decroissance({
  titre,
  valeurs,
  ages,
}: {
  titre: string
  valeurs: (number | null)[]
  ages: string[]
}) {
  const definies = valeurs.filter((v): v is number => v !== null)
  const bas = definies.length ? Math.min(90, Math.floor(Math.min(...definies) / 5) * 5) : 0
  const data = ages.map((classe, i) => ({ classe, baisse: valeurs[i] }))
  return (
    <figure className="m-0 min-w-0">
      <figcaption className="mb-1 text-[13.5px] font-semibold">{titre}</figcaption>
      <ResponsiveContainer width="100%" height={160}>
        <ComposedChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={GRILLE} vertical={false} />
          <XAxis
            dataKey="classe"
            interval={3}
            tickLine={false}
            axisLine={{ stroke: GRILLE }}
            tick={{ fill: AXE, fontSize: 10.5 }}
          />
          <YAxis
            domain={[bas, 100]}
            tickLine={false}
            axisLine={false}
            // Une hausse donne des graduations comme « −340 % » : plus larges, et
            // l'espace insécable empêche le « % » de passer à la ligne.
            width={bas < 0 ? 64 : 48}
            tick={{ fill: AXE, fontSize: 10.5 }}
            tickFormatter={(v: number) => `${v}\u00a0%`}
          />
          <Tooltip content={<BulleBaisse />} cursor={{ stroke: GRILLE }} />
          <Line
            dataKey="baisse"
            stroke="none"
            isAnimationActive={false}
            dot={{ r: 3.5, fill: SERIE.S, stroke: SERIE.S }}
            activeDot={{ r: 5 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </figure>
  )
}

export default function SortiesFoule({ o }: { o: Donnees }) {
  const hausse = Object.values(o.decroissance).some((serie) =>
    serie.some((v) => v !== null && v < 0),
  )

  return (
    <>
      <Bloc titre="Figure 1 — Matrices de contacts normales" sous={LECTURE}>
        <Matrices o={o} jeu={o.normale} />
      </Bloc>

      <Bloc titre="Figure 2 — Matrices sous distanciation" sous={LECTURE}>
        <Matrices o={o} jeu={o.distanciation} />
      </Bloc>

      <Bloc
        titre="Figure 3 — Comparaison avec POLYMOD projetée sur le Maroc"
        sous="À gauche, la moyenne des cinq lieux simulés ; à droite, la moyenne des quatre lieux de POLYMOD (Prem, Cook & Jit 2017)."
      >
        <div className="grid max-w-3xl gap-6 sm:grid-cols-2">
          <MiniMatrice
            titre="(A) Matrice obtenue par simulation"
            matrice={o.normale.ensemble}
            ages={o.age_labels}
          />
          <MiniMatrice
            titre="(B) POLYMOD projetée sur le Maroc"
            matrice={o.polymod}
            ages={o.age_labels}
          />
        </div>
      </Bloc>

      <div className="mt-6">
        <PanneauGraphique
          titre="Figure 4 — Baisse du taux de contact par âge et par lieu"
          sous={`100 × (1 − contacts sous distanciation / contacts normaux), classe par classe. L’axe ne part pas de zéro ; une classe sans contact dans un lieu n’a pas de point.${
            hausse ? ' Une valeur négative est une hausse.' : ''
          }`}
          lignes={o.age_labels.map((classe, i) => ({
            classe,
            ...Object.fromEntries(
              o.lieux.map((l) => {
                const v = o.decroissance[l.id][i]
                return [l.id, v == null ? '—' : `${virgule(v)} %`]
              }),
            ),
          }))}
          colonnes={[
            { cle: 'classe', entete: 'Classe' },
            ...o.lieux.map((l) => ({ cle: l.id, entete: l.nom })),
          ]}
        >
          <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {o.lieux.map((l) => (
              <Decroissance
                key={l.id}
                titre={l.nom}
                valeurs={o.decroissance[l.id]}
                ages={o.age_labels}
              />
            ))}
          </div>
        </PanneauGraphique>
      </div>
    </>
  )
}
