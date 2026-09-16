import { useMemo, useState } from 'react'
import { geoMercator, geoPath } from 'd3-geo'
import geoBrut from '../../data/regions.json'
import type { GeoRegions } from '../PuzzleMapMorocco'
import type { DetailRegional, LigneRegion } from '../../api/types'
import { compact, nombre } from '../../utils/format'
import { RAMPE, RETRAIT, SURFACE, TEXTE_2, TEXTE_3 } from '../../viz/palette'

const geo = geoBrut as unknown as GeoRegions

const W = 560
const H = 680

/**
 * Ce qu'on peut lire sur la carte.
 *
 * Trois questions, trois mesures. `croissant` dit dans quel sens va la rampe :
 * pour un jour d'arrivée, c'est *tôt* qui doit être foncé, puisque c'est tôt
 * qui est grave.
 */
const MESURES = {
  attaque: {
    label: "Taux d'attaque",
    unite: '%',
    lire: (r: LigneRegion) => r.attack_rate_percent,
    format: (v: number) => `${v.toFixed(1).replace('.', ',')} %`,
    croissant: true,
    aide: "Part de la population régionale ayant quitté l'état susceptible.",
  },
  pic: {
    label: 'Prévalence au pic',
    unite: '%',
    lire: (r: LigneRegion) => r.peak_prevalence_percent,
    format: (v: number) => `${v.toFixed(1).replace('.', ',')} %`,
    croissant: true,
    aide: 'Part de la population régionale infectieuse au moment le plus fort.',
  },
  arrivee: {
    label: "Jour d'arrivée",
    unite: 'j',
    lire: (r: LigneRegion) => r.arrival_day,
    format: (v: number) => `jour ${Math.round(v)}`,
    croissant: false,
    aide: 'Premier jour où la région compte au moins un cas infectieux. Le foncé marque les régions atteintes le plus tôt.',
  },
} as const

type CleMesure = keyof typeof MESURES

/** Index dans la rampe, ou `null` pour une valeur absente. */
function palier(
  valeur: number | null,
  min: number,
  max: number,
  croissant: boolean,
): number | null {
  if (valeur === null || !Number.isFinite(valeur)) return null
  if (max <= min) return RAMPE.length - 1
  const t = (valeur - min) / (max - min)
  const oriente = croissant ? t : 1 - t
  return Math.min(RAMPE.length - 1, Math.max(0, Math.round(oriente * (RAMPE.length - 1))))
}

function Segments({ valeur, onChange }: { valeur: CleMesure; onChange: (v: CleMesure) => void }) {
  return (
    <div className="inline-flex rounded-md border border-trait bg-fond p-0.5">
      {(Object.keys(MESURES) as CleMesure[]).map((cle) => (
        <button
          key={cle}
          onClick={() => onChange(cle)}
          className={`rounded px-2.5 py-1 text-[13px] transition-colors ${
            valeur === cle
              ? 'bg-surface font-medium text-encre shadow-sm'
              : 'text-encre-2 hover:text-encre'
          }`}
        >
          {MESURES[cle].label}
        </button>
      ))}
    </div>
  )
}

/** Échelle de la rampe, avec ses deux bornes chiffrées. */
function Echelle({
  min,
  max,
  croissant,
  format,
}: {
  min: number
  max: number
  croissant: boolean
  format: (v: number) => string
}) {
  const gauche = croissant ? min : max
  const droite = croissant ? max : min
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-[11.5px]" style={{ color: TEXTE_3 }}>
        {format(gauche)}
      </span>
      <div className="flex">
        {RAMPE.map((c) => (
          <span key={c} className="h-2.5 w-5" style={{ backgroundColor: c }} />
        ))}
      </div>
      <span className="font-mono text-[11.5px]" style={{ color: TEXTE_3 }}>
        {format(droite)}
      </span>
    </div>
  )
}

/**
 * Carte choroplèthe des 12 régions.
 *
 * La rampe est séquentielle à teinte unique — celle validée dans `viz/palette`
 * — et non la palette d'identité du puzzle de l'accueil : ici la couleur porte
 * une grandeur, pas une identité. Un tableau accompagne toujours la carte, sans
 * quoi la valeur exacte ne serait lisible nulle part.
 */
export function CarteRegions({ detail }: { detail: DetailRegional }) {
  const [mesure, setMesure] = useState<CleMesure>('attaque')
  const [survolee, setSurvolee] = useState<string | null>(null)

  const chemins = useMemo(() => {
    const projection = geoMercator().fitExtent(
      [
        [14, 14],
        [W - 14, H - 14],
      ],
      geo,
    )
    const path = geoPath(projection)
    return geo.features.map((f) => ({
      id: f.properties.id,
      nom: f.properties.nom,
      d: path(f) ?? '',
    }))
  }, [])

  const config = MESURES[mesure]
  const parId = useMemo(
    () => Object.fromEntries(detail.regions.map((r) => [r.id, r])),
    [detail.regions],
  )

  const valeurs = detail.regions
    .map((r) => config.lire(r))
    .filter((v): v is number => v !== null && Number.isFinite(v))
  const min = valeurs.length ? Math.min(...valeurs) : 0
  const max = valeurs.length ? Math.max(...valeurs) : 0

  const active = survolee ? parId[survolee] : null
  const valeurActive = active ? config.lire(active) : null

  // Quand toutes les régions tombent sur la même valeur, la carte est d'un seul
  // aplat. Ce n'est pas une panne, c'est le résultat — mais il faut le dire,
  // sinon l'écran se lit comme un bug.
  const uniforme = valeurs.length > 1 && max - min < Math.max(1e-9, Math.abs(max) * 1e-6)

  return (
    <div className="rounded-xl border border-trait bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[15.5px] font-semibold">{config.label} par région</h3>
          <p className="mt-0.5 text-[13px] leading-snug text-encre-2">{config.aide}</p>
        </div>
        <Segments valeur={mesure} onChange={setMesure} />
      </div>

      <div className="mt-3">
        {uniforme ? (
          <p className="text-[13px] text-encre-2">
            Valeur identique dans les 12 régions ({config.format(min)}) : la carte n'a rien à
            distinguer. Essayez « {MESURES.arrivee.label} » pour voir la propagation.
          </p>
        ) : (
          <Echelle min={min} max={max} croissant={config.croissant} format={config.format} />
        )}
      </div>

      <div className="relative mt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block h-auto w-full max-w-[420px]">
          {chemins.map((c) => {
            const ligne = parId[c.id]
            const index = ligne ? palier(config.lire(ligne), min, max, config.croissant) : null
            const survol = survolee === c.id
            return (
              <path
                key={c.id}
                d={c.d}
                fill={index === null ? RETRAIT : RAMPE[index]}
                // Le liseré blanc de 2 px sépare deux aplats voisins : sans lui,
                // deux paliers proches se confondent en une seule tache.
                stroke={survol ? TEXTE_2 : SURFACE}
                strokeWidth={survol ? 2 : 1.5}
                className="cursor-pointer transition-[stroke]"
                onMouseEnter={() => setSurvolee(c.id)}
                onMouseLeave={() => setSurvolee(null)}
                tabIndex={0}
                onFocus={() => setSurvolee(c.id)}
                onBlur={() => setSurvolee(null)}
              >
                <title>
                  {c.nom} —{' '}
                  {ligne && config.lire(ligne) !== null
                    ? config.format(config.lire(ligne) as number)
                    : 'jamais atteinte'}
                </title>
              </path>
            )
          })}
        </svg>

        {/* Lecture au survol, à place fixe : la carte ne bouge pas sous le curseur. */}
        <div className="mt-1 min-h-[42px] border-t border-trait pt-2">
          {active ? (
            <div className="flex items-baseline gap-2">
              <span className="text-[14.5px] font-medium">{active.nom}</span>
              <span className="font-mono text-[14.5px] text-encre">
                {valeurActive !== null ? config.format(valeurActive) : 'jamais atteinte'}
              </span>
              <span className="text-[12.5px] text-encre-3">
                {compact(active.population)} habitants
              </span>
            </div>
          ) : (
            <span className="text-[13px] text-encre-3">
              Survolez une région pour lire sa valeur.
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

type CleTri = 'nom' | 'attack_rate_percent' | 'peak_infectious' | 'peak_day' | 'arrival_day'

/** Le détail chiffré, qui est aussi la vue tableau de la carte. */
export function TableauRegions({ detail }: { detail: DetailRegional }) {
  const [tri, setTri] = useState<CleTri>('attack_rate_percent')

  const lignes = useMemo(() => {
    const copie = [...detail.regions]
    copie.sort((a, b) => {
      if (tri === 'nom') return a.nom.localeCompare(b.nom, 'fr')
      // Une région jamais atteinte n'a pas de jour d'arrivée : elle va en fin de
      // liste plutôt que d'être traitée comme un zéro, qui la mettrait en tête.
      const va = a[tri] ?? Number.POSITIVE_INFINITY
      const vb = b[tri] ?? Number.POSITIVE_INFINITY
      if (tri === 'arrival_day' || tri === 'peak_day') return (va as number) - (vb as number)
      return (vb as number) - (va as number)
    })
    return copie
  }, [detail.regions, tri])

  const entete = (cle: CleTri, libelle: string, alignerADroite = true) => (
    <th className={`px-3 py-2 ${alignerADroite ? 'text-right' : 'text-left'}`}>
      <button
        onClick={() => setTri(cle)}
        className={`transition-colors hover:text-encre ${tri === cle ? 'text-encre underline underline-offset-4' : ''}`}
      >
        {libelle}
      </button>
    </th>
  )

  return (
    <div className="overflow-x-auto rounded-xl border border-trait bg-surface">
      <table className="w-full border-collapse text-[14px]">
        <caption className="px-4 pt-4 pb-2 text-left">
          <span className="text-[15.5px] font-semibold">Détail par région</span>
          <span className="mt-0.5 block text-[13px] text-encre-2">
            Mêmes définitions que les indicateurs nationaux, rapportées à la population de chaque
            région.
          </span>
        </caption>
        <thead className="bg-fond-creux">
          <tr className="font-mono text-[11.5px] tracking-wide text-encre-2 uppercase">
            {entete('nom', 'Région', false)}
            {entete('attack_rate_percent', "Taux d'attaque")}
            {entete('peak_infectious', 'Pic infectieux')}
            {entete('peak_day', 'Jour du pic')}
            {entete('arrival_day', 'Arrivée')}
            <th className="px-3 py-2 text-right">β</th>
            <th className="px-3 py-2 text-right">Départs / jour</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((r) => (
            <tr key={r.id} className="border-t border-trait">
              <td className="px-3 py-1.5">
                {r.nom}
                {r.id === detail.seed_region && (
                  <span className="ml-1.5 font-mono text-[11px] text-rouge">foyer</span>
                )}
              </td>
              <td className="px-3 py-1.5 text-right">
                {r.attack_rate_percent.toFixed(1).replace('.', ',')} %
              </td>
              <td className="px-3 py-1.5 text-right">{compact(r.peak_infectious)}</td>
              <td className="px-3 py-1.5 text-right text-encre-2">{Math.round(r.peak_day)}</td>
              <td className="px-3 py-1.5 text-right text-encre-2">
                {r.arrival_day === null ? '—' : Math.round(r.arrival_day)}
              </td>
              <td className="px-3 py-1.5 text-right font-mono text-[13px] text-encre-2">
                {r.beta.toFixed(4).replace('.', ',')}
              </td>
              <td className="px-3 py-1.5 text-right font-mono text-[13px] text-encre-2">
                {nombre(r.daily_departures)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
