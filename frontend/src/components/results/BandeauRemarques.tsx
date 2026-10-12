import { useId, useState } from 'react'
import { AlertTriangle, ChevronDown, Info } from 'lucide-react'
import type { Remarque } from '../../api/types'
import { classerRemarques, resumerRemarques } from '../../utils/remarques'
import Depliant from '../motion/Depliant'

/**
 * Les remarques du modèle, repliées en une ligne.
 *
 * Elles occupaient auparavant un bandeau par remarque, empilés au-dessus des
 * indicateurs : à quatre, les chiffres passaient sous la ligne de flottaison,
 * et une exécution régionale en produit quatre par défaut.
 *
 * Replier ne revient pas à cacher. La ligne dit toujours combien il y en a et
 * de quelle nature, et prend la couleur de la plus sérieuse : on sait d'un
 * coup d'œil s'il faut ouvrir. Les alertes viennent en tête une fois ouvert,
 * parce qu'elles parlent de ce scénario-ci, là où les notes rappellent des
 * limites du modèle vraies à chaque exécution.
 */
export default function BandeauRemarques({ remarques }: { remarques: Remarque[] }) {
  const [ouvert, setOuvert] = useState(false)
  const id = useId()
  if (remarques.length === 0) return null

  const decompte = classerRemarques(remarques)
  const alerte = decompte.niveau === 'alerte'
  const ordonnees = [...decompte.alertes, ...decompte.notes]

  return (
    <section
      className={`mb-6 overflow-hidden rounded-lg border ${
        alerte ? 'border-or/40 bg-or-pale' : 'border-trait bg-fond-creux'
      }`}
    >
      <h2>
        <button
          onClick={() => setOuvert((v) => !v)}
          aria-expanded={ouvert}
          aria-controls={id}
          className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-black/[0.03]"
        >
          {alerte ? (
            <AlertTriangle size={15} className="shrink-0 text-or" />
          ) : (
            <Info size={15} className="shrink-0 text-encre-3" />
          )}

          <span className="flex-1 text-[14px] text-encre-2">
            <strong className="font-medium text-encre">{resumerRemarques(decompte)}</strong>
            <span className="hidden sm:inline"> sur ce scénario</span>
          </span>

          <span className="hidden font-mono text-[12px] text-encre-3 sm:inline">
            {ouvert ? 'Masquer' : 'Afficher'}
          </span>
          <ChevronDown
            size={15}
            className={`shrink-0 text-encre-3 transition-transform ${ouvert ? 'rotate-180' : ''}`}
          />
        </button>
      </h2>

      <Depliant ouvert={ouvert} id={id}>
        <ul className="space-y-2 px-3.5 pt-1 pb-3.5">
          {ordonnees.map((r) => (
            <li key={r.id} className="flex items-start gap-2.5">
              <span
                className={`mt-1 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10.5px] tracking-wide uppercase ${
                  r.level === 'alerte' ? 'bg-or/25 text-encre-2' : 'bg-trait text-encre-3'
                }`}
              >
                {r.level === 'alerte' ? 'alerte' : 'note'}
              </span>
              <span className="text-[13.5px] leading-snug text-encre-2">{r.text}</span>
            </li>
          ))}
        </ul>
      </Depliant>
    </section>
  )
}
