import { useId } from 'react'

export default function ConfirmationAction({
  message,
  libelle,
  enCours,
  onConfirmer,
  onAnnuler,
}: {
  message: string
  libelle: string
  enCours: boolean
  onConfirmer: () => void
  onAnnuler: () => void
}) {
  const id = useId()
  return (
    <div
      role="group"
      aria-labelledby={id}
      aria-busy={enCours}
      className="mt-4 rounded-lg border border-trait bg-fond p-4"
    >
      <p id={id} className="text-sm leading-relaxed">
        {message}
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={enCours}
          onClick={onAnnuler}
          className="btn-secondaire rounded-lg px-3 py-2 disabled:opacity-60"
        >
          Annuler
        </button>
        <button
          type="button"
          disabled={enCours}
          onClick={onConfirmer}
          className="btn-primaire rounded-lg px-3 py-2 disabled:opacity-60"
        >
          {enCours ? 'Traitement…' : libelle}
        </button>
      </div>
    </div>
  )
}
