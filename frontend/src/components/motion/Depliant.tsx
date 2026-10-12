import type { ReactNode } from 'react'

/** Reste mesurable pour animer la fermeture ; fermé, aucun lien n’est accessible. */
export default function Depliant({
  ouvert,
  children,
  className = '',
  id,
}: {
  ouvert: boolean
  children: ReactNode
  className?: string
  id?: string
}) {
  return (
    <div
      id={id}
      className={`depliant ${className}`}
      data-ouvert={ouvert}
      inert={!ouvert}
      aria-hidden={!ouvert}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  )
}
