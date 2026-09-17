import { RETRAIT, SURFACE } from '../../viz/palette'

export type Nature = 'simulé' | 'dérivé' | 'indisponible'

const TONS: Record<Nature, string> = {
  simulé: 'bg-accent-pale text-accent',
  dérivé: 'bg-or-pale text-or',
  indisponible: 'bg-fond text-encre-3',
}

/**
 * Sparkline d'une tuile : le tracé complet en gris de retrait, le point courant
 * dans la couleur d'accent, cerné d'un anneau de 2 px à la couleur de la
 * surface pour rester lisible quand il croise la ligne.
 */
function Sparkline({
  valeurs,
  accent,
  hauteur = 34,
}: {
  valeurs: number[]
  accent: string
  hauteur?: number
}) {
  if (valeurs.length < 2) return null

  const W = 150
  const H = hauteur
  const max = Math.max(...valeurs)
  const min = Math.min(...valeurs)
  const etendue = max - min || 1

  // Sous-échantillonnage : 60 points suffisent à la forme et allègent le DOM.
  const pas = Math.max(1, Math.floor(valeurs.length / 60))
  const points = valeurs.filter((_, i) => i % pas === 0 || i === valeurs.length - 1)

  const x = (i: number) => (i / (points.length - 1)) * (W - 6) + 3
  const y = (v: number) => H - 3 - ((v - min) / etendue) * (H - 8)

  const d = points
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join(' ')
  const dernier = points.length - 1

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 block h-[34px] w-full" aria-hidden="true">
      <path
        d={d}
        fill="none"
        stroke={RETRAIT}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle
        cx={x(dernier)}
        cy={y(points[dernier])}
        r="4"
        fill={accent}
        stroke={SURFACE}
        strokeWidth="2"
      />
    </svg>
  )
}

/**
 * Jauge : le remplissage porte la sévérité, la piste est un pas plus clair de
 * la même rampe — l'état se lit sur toute la barre, pas seulement sur la partie
 * remplie.
 */
function Jauge({ part, accent }: { part: number; accent: string }) {
  const p = Math.max(0, Math.min(1, part))
  return (
    <div className="mt-3.5">
      <div
        className="h-2 w-full overflow-hidden rounded-full"
        style={{ background: `${accent}26` }}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${p * 100}%`, background: accent }}
        />
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[11px] text-encre-3">
        <span>0 %</span>
        <span>100 %</span>
      </div>
    </div>
  )
}

interface StatTileProps {
  label: string
  valeur: string
  unite?: string
  sous?: string
  nature: Nature
  accent: string
  /** Série de contexte, tracée en gris sous la valeur. */
  serie?: number[]
  /** Valeur entre 0 et 1 : affiche une jauge au lieu d'une sparkline. */
  jauge?: number
}

export default function StatTile({
  label,
  valeur,
  unite,
  sous,
  nature,
  accent,
  serie,
  jauge,
}: StatTileProps) {
  return (
    <article className="carte-interactive rounded-xl border border-trait bg-surface p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-[11.5px] tracking-[0.1em] text-encre-3 uppercase">
          {label}
        </span>
        <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] ${TONS[nature]}`}>
          {nature}
        </span>
      </div>

      {/* Chiffres proportionnels : `tabular-nums` élargirait les grands nombres. */}
      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className="text-[32px] leading-none font-semibold tracking-tight">{valeur}</span>
        {unite && <span className="font-mono text-[12.5px] text-encre-3">{unite}</span>}
      </div>

      {jauge !== undefined ? (
        <Jauge part={jauge} accent={accent} />
      ) : serie && serie.length > 1 ? (
        <Sparkline valeurs={serie} accent={accent} />
      ) : null}

      {sous && <p className="mt-2.5 text-[13px] leading-snug text-encre-3">{sous}</p>}
    </article>
  )
}
