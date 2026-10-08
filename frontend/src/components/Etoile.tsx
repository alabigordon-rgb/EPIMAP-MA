/**
 * Étoile à cinq branches entrelacée, reprise du drapeau marocain.
 *
 * Tracée d'un seul trait — on relie un sommet sur deux d'un pentagone — et
 * laissée en contour plutôt qu'en aplat, comme sur le drapeau.
 * Elle prend la couleur du texte parent (`currentColor`).
 */
export default function Etoile({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 2 L17.88 20.09 L2.49 8.91 L21.51 8.91 L6.12 20.09 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}
