import type { FicheOption } from '../catalogue'

/**
 * La fiche d'une option : ce qu'elle calcule, avec quoi, et ce qu'elle rend.
 *
 * Écrite sur le modèle de la documentation fournie avec le code de la force
 * d'infection. Elle n'est pas décorative : c'est elle qui empêche de confondre
 * deux options, et qui dit ce qu'un résultat ne prouve pas.
 */
function Rubrique({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="font-mono text-[11px] tracking-[0.12em] text-encre-3 uppercase">{titre}</h4>
      <div className="mt-1.5 text-[13.5px] leading-relaxed text-encre-2">{children}</div>
    </div>
  )
}

function Liste({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-trait-fort" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

export default function FicheModele({ fiche }: { fiche: FicheOption }) {
  return (
    <div className="rounded-lg border border-trait bg-fond p-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-[15.5px] font-semibold">{fiche.nom}</h3>
        <span className="font-mono text-[11px] tracking-wide text-encre-3 uppercase">
          {fiche.trajectoire ? 'trajectoire dans le temps' : 'calcul à un instant'}
        </span>
      </div>

      <p className="mt-2 overflow-x-auto rounded-md border border-trait bg-surface px-3 py-2 font-mono text-[12.5px] whitespace-nowrap text-encre">
        {fiche.formule}
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Rubrique titre="Entrées">
          <Liste items={fiche.entrees} />
        </Rubrique>
        <Rubrique titre="Sorties">
          <Liste items={fiche.sorties} />
        </Rubrique>
      </div>

      <div className="mt-4 space-y-3 border-t border-trait pt-3">
        <Rubrique titre="Interprétation">{fiche.interpretation}</Rubrique>
        <Rubrique titre="Source">
          <span className="text-[13px] text-encre-3">{fiche.source}</span>
        </Rubrique>
      </div>
    </div>
  )
}
