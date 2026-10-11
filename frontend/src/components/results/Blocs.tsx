/** Les briques communes aux sorties propres de chaque option. */

export function Bloc({
  titre,
  sous,
  children,
}: {
  titre: string
  sous?: string
  children: React.ReactNode
}) {
  return (
    <section className="mt-6 min-w-0 rounded-xl border border-trait bg-surface p-4">
      <h2 className="text-[15.5px] font-semibold">{titre}</h2>
      {sous && <p className="mt-0.5 text-[13px] leading-snug text-encre-2">{sous}</p>}
      <div className="mt-3 min-w-0">{children}</div>
    </section>
  )
}

export function Chiffre({ label, valeur, sous }: { label: string; valeur: string; sous?: string }) {
  return (
    <div className="rounded-lg border border-trait bg-fond p-3.5">
      <div className="font-mono text-[11px] tracking-[0.1em] text-encre-3 uppercase">{label}</div>
      <div className="mt-1 text-[21px] font-semibold">{valeur}</div>
      {sous && <div className="mt-0.5 text-[12.5px] text-encre-3">{sous}</div>}
    </div>
  )
}
