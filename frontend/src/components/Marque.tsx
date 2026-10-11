import { Virus } from 'lucide-react'

/** Identité commune aux pages publiques et à l’espace de simulation. */
export default function Marque({ compacte = false }: { compacte?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2.5">
      <span className="flex h-10 w-10 items-center justify-center text-accent">
        <Virus size={37} strokeWidth={1.6} aria-hidden />
      </span>
      <span
        className={`text-[23px] font-semibold tracking-tight ${compacte ? 'sr-only sm:not-sr-only sm:text-[21px]' : ''}`}
      >
        m2covid
      </span>
    </span>
  )
}
