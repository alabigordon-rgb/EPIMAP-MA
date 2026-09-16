import { useState, useMemo, useRef } from 'react'
import { geoMercator, geoPath } from 'd3-geo'
import type { FeatureCollection, Geometry } from 'geojson'
import { REGION_BY_ID, type Region } from '../data/regionsMeta'
import { compact, pourcent } from '../utils/format'
import { Users, Building2, Activity, MapPin } from 'lucide-react'

const W = 680
const H = 820

export interface ProprietesRegion {
  id: string
  nom: string
  nom_ar?: string
}

export type GeoRegions = FeatureCollection<Geometry, ProprietesRegion>

interface PuzzleMapMoroccoProps {
  geo: GeoRegions
  onSelectRegion?: (regionId: string) => void
}

/**
 * Palette des pièces du puzzle.
 *
 * Gamme chaude — terre, safran, argile, olive — avec deux notes plus froides
 * pour les régions côtières du Sud. Même clarté et même saturation d'une
 * pièce à l'autre : elles se distinguent sans partir en arc-en-ciel.
 * `survol` est toujours la même teinte assombrie, jamais une autre couleur.
 */
// prettier-ignore
const COULEURS_PUZZLE: Record<string, { fond: string; survol: string }> = {
  'tanger-tetouan-al-hoceima': { fond: '#e8a87c', survol: '#c9743d' },
  'oriental':                  { fond: '#d9a566', survol: '#b07c2e' },
  'fes-meknes':                { fond: '#a3be8c', survol: '#6c8e56' },
  'rabat-sale-kenitra':        { fond: '#e4b7a0', survol: '#bf7d5e' },
  'beni-mellal-khenifra':      { fond: '#c9b79c', survol: '#9a8362' },
  'casablanca-settat':         { fond: '#e09b8a', survol: '#bc5f4a' },
  'marrakech-safi':            { fond: '#e5c07b', survol: '#bd8f26' },
  'draa-tafilalet':            { fond: '#d98c6a', survol: '#b05a34' },
  'souss-massa':               { fond: '#9fc7a6', survol: '#5d9468' },
  'guelmim-oued-noun':         { fond: '#c7a3ae', survol: '#9c6376' },
  'laayoune-sakia-el-hamra':   { fond: '#dba6a0', survol: '#b26660' },
  'dakhla-oued-ed-dahab':      { fond: '#a8bfc9', survol: '#6a93a3' },
}

const DEFAUT = { fond: '#cbd5e1', survol: '#64748b' }

export default function PuzzleMapMorocco({ geo, onSelectRegion }: PuzzleMapMoroccoProps) {
  const [regionSurvoleeId, setRegionSurvoleeId] = useState<string | null>(null)
  const [posCurseur, setPosCurseur] = useState<{ x: number; y: number } | null>(null)
  const conteneurRef = useRef<HTMLDivElement>(null)

  const chemins = useMemo(() => {
    const projection = geoMercator().fitExtent(
      [
        [20, 20],
        [W - 20, H - 20],
      ],
      geo,
    )
    const path = geoPath(projection)
    return geo.features.map((f) => ({
      id: f.properties.id,
      nom: f.properties.nom,
      nomAr: f.properties.nom_ar,
      d: path(f) ?? '',
    }))
  }, [geo])

  const regionActive: Region | undefined = regionSurvoleeId
    ? REGION_BY_ID[regionSurvoleeId]
    : undefined

  const featureActive = regionSurvoleeId
    ? chemins.find((c) => c.id === regionSurvoleeId)
    : undefined

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!conteneurRef.current) return
    const rect = conteneurRef.current.getBoundingClientRect()
    setPosCurseur({ x: e.clientX - rect.left, y: e.clientY - rect.top })
  }

  // La région survolée passe au premier plan pour que son ombre soit visible.
  const cheminsTries = useMemo(() => {
    if (!regionSurvoleeId) return chemins
    return [
      ...chemins.filter((c) => c.id !== regionSurvoleeId),
      ...chemins.filter((c) => c.id === regionSurvoleeId),
    ]
  }, [chemins, regionSurvoleeId])

  return (
    <div
      ref={conteneurRef}
      className="relative mx-auto w-full max-w-[680px] select-none"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        setRegionSurvoleeId(null)
        setPosCurseur(null)
      }}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Carte interactive du Maroc découpée en puzzle de 12 régions"
      >
        <defs>
          <filter id="puzzle-elevation" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="5" stdDeviation="7" floodColor="#0f172a" floodOpacity="0.2" />
          </filter>
        </defs>

        {cheminsTries.map((c) => {
          const estSurvole = regionSurvoleeId === c.id
          const palette = COULEURS_PUZZLE[c.id] ?? DEFAUT

          return (
            <path
              key={c.id}
              d={c.d}
              fill={estSurvole ? palette.survol : palette.fond}
              stroke="#ffffff"
              strokeWidth={estSurvole ? 2.5 : 1.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              filter={estSurvole ? 'url(#puzzle-elevation)' : undefined}
              className="cursor-pointer transition-all duration-150 ease-out"
              style={{ opacity: regionSurvoleeId && !estSurvole ? 0.78 : 1 }}
              role="button"
              tabIndex={0}
              aria-label={`${c.nom} — voir les informations`}
              onMouseEnter={() => setRegionSurvoleeId(c.id)}
              onMouseLeave={() => setRegionSurvoleeId((prev) => (prev === c.id ? null : prev))}
              onClick={() => onSelectRegion?.(c.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectRegion?.(c.id)
                }
              }}
            />
          )
        })}
      </svg>

      {/* Bulle flottante suivant le curseur, visible au survol d'une région. */}
      {regionSurvoleeId && regionActive && posCurseur && (
        <div
          className="pointer-events-none absolute z-50"
          style={{
            left: `${posCurseur.x}px`,
            top: `${posCurseur.y}px`,
            transform: posCurseur.y < 170 ? 'translate(-50%, 22px)' : 'translate(-50%, -114%)',
          }}
        >
          <div className="w-[272px] rounded-xl border border-stone-700/60 bg-stone-900/92 p-3.5 text-xs text-white shadow-2xl backdrop-blur-md">
            <div className="mb-2 flex items-start justify-between gap-2 border-b border-stone-700/70 pb-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/20"
                    style={{
                      backgroundColor: (COULEURS_PUZZLE[regionActive.id] ?? DEFAUT).survol,
                    }}
                  />
                  <span className="text-sm leading-tight font-semibold tracking-tight text-white">
                    {regionActive.nom}
                  </span>
                </div>
                {featureActive?.nomAr && (
                  <div dir="rtl" className="mt-0.5 text-[12.5px] text-stone-400">
                    {featureActive.nomAr}
                  </div>
                )}
              </div>
              <span className="inline-flex shrink-0 items-center rounded border border-stone-700 bg-stone-800 px-2 py-0.5 text-[11.5px] font-semibold text-stone-300">
                {regionActive.chefLieu}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                {
                  Icone: Users,
                  teinte: 'text-sky-400',
                  label: 'Population',
                  valeur: `${compact(regionActive.population)} hab.`,
                },
                {
                  Icone: Building2,
                  teinte: 'text-indigo-400',
                  label: 'Densité',
                  valeur: `${regionActive.densite} hab./km²`,
                },
                {
                  Icone: Activity,
                  teinte: 'text-emerald-400',
                  label: 'Urbanisation',
                  valeur: pourcent(regionActive.urbanisation, 0),
                },
                {
                  Icone: MapPin,
                  teinte: 'text-amber-400',
                  label: 'Chef-lieu',
                  valeur: regionActive.chefLieu,
                },
              ].map(({ Icone, teinte, label, valeur }) => (
                <div
                  key={label}
                  className="flex items-center gap-2 rounded-lg border border-stone-700/40 bg-stone-800/60 p-1.5"
                >
                  <Icone size={13} className={`shrink-0 ${teinte}`} />
                  <div className="min-w-0">
                    <div className="text-[11.5px] tracking-wider text-stone-400 uppercase">
                      {label}
                    </div>
                    <div className="truncate text-[12.5px] font-semibold text-white">{valeur}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
