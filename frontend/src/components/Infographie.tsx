import { ChartColumn, ChevronRight, Cog, Database, Info, Target } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { FicheOption } from '../catalogue'
import { nomPublic } from '../data/modelesAccueil'

/** `_{…}` s'écrit en indice, `^{…}` en exposant ; le reste tel quel. */
export function Formule({ texte }: { texte: string }) {
  return (
    <>
      {texte
        .split(/([_^]\{[^}]*\})/)
        .map((morceau, i) =>
          morceau.startsWith('_{') ? (
            <sub key={i}>{morceau.slice(2, -1)}</sub>
          ) : morceau.startsWith('^{') ? (
            <sup key={i}>{morceau.slice(2, -1)}</sup>
          ) : (
            morceau
          ),
        )}
    </>
  )
}

function EnTete({ icone: Icone, titre }: { icone: LucideIcon; titre: string }) {
  return (
    <h2 className="flex items-center gap-2.5 bg-accent px-4 py-2.5 text-[17px] font-semibold text-white">
      <Icone size={19} aria-hidden />
      {titre}
    </h2>
  )
}

/** La flèche d'une colonne à l'autre, sur grand écran seulement : empilées, elles se suivent déjà. */
function Fleche() {
  return (
    <div aria-hidden className="hidden items-center lg:flex">
      <ChevronRight size={26} className="text-trait-fort" />
    </div>
  )
}

/**
 * L'infographie d'une option : objectif, entrées, modèle, sorties.
 *
 * Tient lieu de description du modèle, sur la trame des infographies remises
 * avec les modèles de foule et de dynamique virale. Elle est engendrée depuis
 * le catalogue plutôt qu'importée en image : le texte reste lisible par un
 * lecteur d'écran, net à toutes les tailles, et toutes les options l'ont.
 */
export default function Infographie({ fiche }: { fiche: FicheOption }) {
  const g = fiche.infographie
  return (
    <figure aria-label={`Infographie du modèle ${nomPublic(fiche)}`} className="m-0">
      <div className="flex flex-col overflow-hidden rounded-xl border border-trait bg-surface sm:flex-row">
        <div className="flex shrink-0 items-center gap-2.5 bg-encre px-5 py-3 text-white">
          <Target size={22} aria-hidden />
          <span className="text-[19px] font-semibold">Objectif</span>
        </div>
        <p className="flex-1 px-5 py-3 text-[15.5px] leading-snug font-medium text-encre">
          {g.objectif}
        </p>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.2fr)_auto_minmax(0,1fr)]">
        <section className="min-w-0 overflow-hidden rounded-xl border border-trait bg-surface">
          <EnTete icone={Database} titre="Entrées" />
          <ul className="space-y-2 p-3">
            {g.entrees.map(({ titre, icone: Icone, elements }) => (
              <li key={titre} className="flex gap-3 rounded-lg bg-fond px-3 py-2.5">
                <Icone size={20} className="mt-0.5 shrink-0 text-accent" aria-hidden />
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold">{titre}</div>
                  <ul className="mt-0.5 space-y-0.5 text-[13px] leading-snug text-encre-2">
                    {elements.map((e) => (
                      <li key={e} className="flex gap-1.5">
                        <span aria-hidden>·</span>
                        <span>
                          <Formule texte={e} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <Fleche />

        <section className="min-w-0 overflow-hidden rounded-xl bg-encre text-white">
          <h2 className="flex items-center gap-2.5 border-b border-white/10 px-4 py-2.5 text-[17px] font-semibold">
            <Cog size={19} aria-hidden />
            Modèle
          </h2>
          <div className="space-y-4 p-4">
            {/* Une équation ne se coupe pas : trop longue, elle défile dans son cadre. */}
            <div className="overflow-x-auto rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-center">
              {g.equations.map((equation) => (
                <p
                  key={equation}
                  className="font-serif text-[15.5px] leading-relaxed whitespace-nowrap italic sm:text-[17px]"
                >
                  <Formule texte={equation} />
                </p>
              ))}
              <p className="mt-1.5 text-[13px] font-semibold text-white/80">{g.nomModele}</p>
            </div>

            <div>
              <h3 className="mb-2 border-b border-white/15 pb-1 text-[13.5px] font-semibold">
                Définition des variables
              </h3>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px] leading-snug">
                {g.variables.map(([symbole, definition]) => (
                  <div key={symbole} className="contents">
                    <dt className="font-serif whitespace-nowrap italic">
                      <Formule texte={symbole} />
                    </dt>
                    <dd className="m-0 text-white/75">{definition}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {g.etapes && (
              <ol className="grid gap-2">
                {g.etapes.map((etape, i) => (
                  <li
                    key={etape}
                    className="flex items-start gap-2 rounded-lg bg-surface px-2.5 py-2 text-[12.5px] leading-snug font-medium text-encre"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-encre text-[11px] text-white">
                      {i + 1}
                    </span>
                    {etape}
                  </li>
                ))}
              </ol>
            )}

            <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1 rounded-lg border border-white/15 px-3 py-2 text-[13px] font-medium">
              {g.chiffres.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        </section>

        <Fleche />

        <section className="min-w-0 overflow-hidden rounded-xl border border-trait bg-surface">
          <EnTete icone={ChartColumn} titre="Sorties" />
          <ul className="space-y-1.5 p-3">
            {g.sorties.map(({ titre, detail, icone: Icone }) => (
              <li key={titre} className="flex items-center gap-3 rounded-lg bg-fond px-3 py-2">
                <Icone size={18} className="shrink-0 text-accent" aria-hidden />
                <div className="min-w-0">
                  <div className="text-[13.5px] leading-snug font-semibold">
                    <Formule texte={titre} />
                  </div>
                  {detail && <div className="text-[12.5px] text-encre-3">{detail}</div>}
                </div>
              </li>
            ))}
          </ul>
          {g.note && (
            <p className="mx-3 mb-3 flex gap-2 rounded-lg bg-accent-pale px-3 py-2.5 text-[13px] leading-snug font-medium text-accent">
              <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
              {g.note}
            </p>
          )}
        </section>
      </div>

      <figcaption className="mt-2 font-mono text-[11.5px] leading-relaxed text-encre-3">
        Source : {fiche.source}
      </figcaption>
    </figure>
  )
}
