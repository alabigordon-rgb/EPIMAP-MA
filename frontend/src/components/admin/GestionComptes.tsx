import { useEffect, useState } from 'react'
import { PauseCircle, PlayCircle, RefreshCw, Trash2 } from 'lucide-react'
import { chargerComptes, modifierStatutCompte, supprimerCompte } from '../../api/access'
import type { CompteAdmin, PageComptes } from '../../api/access'
import ConfirmationAction from './ConfirmationAction'

function CarteCompte({
  compte,
  onModifier,
  onSupprimer,
  bloque,
  onOccupation,
}: {
  compte: CompteAdmin
  onModifier: (compte: CompteAdmin) => void
  onSupprimer: () => void
  bloque: boolean
  onOccupation: (occupe: boolean) => void
}) {
  const [action, setAction] = useState<'statut' | 'supprimer' | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  async function confirmer() {
    if (!action || enCours || bloque) return
    setEnCours(true)
    onOccupation(true)
    setErreur('')
    try {
      if (action === 'supprimer') {
        await supprimerCompte(compte.id)
        onSupprimer()
      } else {
        onModifier(await modifierStatutCompte(compte.id, !compte.is_active))
      }
      setAction(null)
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Action impossible. Réessayez.')
    } finally {
      setEnCours(false)
      onOccupation(false)
    }
  }
  return (
    <article className="rounded-xl border border-trait bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold">{compte.name}</h3>
          <p className="break-all text-encre-2">{compte.email}</p>
          <p className="mt-1 text-xs text-encre-3">
            Compte créé le {new Date(compte.created_at).toLocaleDateString('fr-FR')}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-sm ${compte.is_active ? 'bg-accent-pale text-accent' : 'bg-rouge-pale text-rouge'}`}
        >
          {compte.is_active ? 'Actif' : 'Désactivé'}
        </span>
      </div>
      {erreur && (
        <p role="alert" className="mt-4 text-sm text-rouge">
          {erreur}
        </p>
      )}
      {action ? (
        <ConfirmationAction
          message={
            action === 'supprimer'
              ? `Supprimer définitivement le compte de ${compte.email} ? Ses simulations et sa demande d’accès seront également supprimées. Cette action est irréversible.`
              : compte.is_active
                ? `Désactiver le compte de ${compte.email} ? L’accès sera révoqué, y compris pour les sessions déjà ouvertes. Ses simulations seront conservées.`
                : `Réactiver le compte de ${compte.email} ? Cette personne pourra se reconnecter avec ses identifiants habituels et retrouver ses simulations.`
          }
          libelle={
            action === 'supprimer'
              ? 'Supprimer définitivement'
              : compte.is_active
                ? 'Confirmer la désactivation'
                : 'Confirmer la réactivation'
          }
          enCours={enCours || bloque}
          onConfirmer={() => void confirmer()}
          onAnnuler={() => {
            setAction(null)
            setErreur('')
          }}
        />
      ) : (
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={bloque}
            onClick={() => setAction('statut')}
            className="btn-secondaire inline-flex items-center gap-2 rounded-lg px-4 py-2 disabled:opacity-60"
          >
            {compte.is_active ? <PauseCircle size={16} /> : <PlayCircle size={16} />}
            {compte.is_active ? 'Désactiver' : 'Réactiver'}
          </button>
          <button
            type="button"
            disabled={bloque}
            onClick={() => setAction('supprimer')}
            className="inline-flex items-center gap-2 rounded-lg border border-rouge/30 px-4 py-2 text-rouge transition-colors hover:bg-rouge-pale disabled:opacity-60"
          >
            <Trash2 size={16} /> Supprimer le compte
          </button>
        </div>
      )}
    </article>
  )
}

export default function GestionComptes() {
  const [page, setPage] = useState<PageComptes | null>(null)
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')
  const [chargement, setChargement] = useState(false)
  const [mutation, setMutation] = useState(false)
  useEffect(() => {
    let actif = true
    chargerComptes()
      .then((p) => {
        if (actif) setPage(p)
      })
      .catch((e) => {
        if (actif) setErreur(e instanceof Error ? e.message : 'Chargement impossible.')
      })
    return () => {
      actif = false
    }
  }, [])
  async function charger(suite = false) {
    if (chargement || mutation) return
    setChargement(true)
    setErreur('')
    try {
      const p = await chargerComptes(suite ? (page?.next_offset ?? 0) : 0)
      setPage((prev) => ({
        ...p,
        items:
          suite && prev
            ? [
                ...prev.items,
                ...p.items.filter((item) => !prev.items.some((old) => old.id === item.id)),
              ]
            : p.items,
      }))
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Chargement impossible.')
    } finally {
      setChargement(false)
    }
  }
  return (
    <section className="mt-6" aria-label="Gestion des comptes">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Comptes utilisateurs</h2>
        <button
          type="button"
          onClick={() => void charger()}
          disabled={chargement || mutation || (!page && !erreur)}
          className="btn-secondaire inline-flex items-center gap-2 rounded-lg px-3 py-2 disabled:opacity-60"
        >
          <RefreshCw size={16} className={chargement ? 'animate-spin' : ''} /> Actualiser
        </button>
      </div>
      <p className="mt-3 max-w-2xl text-encre-2">
        La désactivation suspend l’accès et conserve les simulations. La suppression efface
        définitivement le compte et son historique. Les comptes administrateurs sont protégés.
      </p>
      {erreur && (
        <p role="alert" className="mt-5 text-rouge">
          {erreur}
        </p>
      )}
      {message && (
        <p role="status" className="mt-5 text-accent">
          {message}
        </p>
      )}
      {!page && !erreur && (
        <p role="status" className="mt-8">
          Chargement des comptes…
        </p>
      )}
      {page?.items.length === 0 && (
        <p className="mt-8 rounded-xl border border-trait bg-surface p-8 text-center text-encre-2">
          Aucun compte utilisateur pour le moment.
        </p>
      )}
      <div className="mt-6 space-y-4">
        {page?.items.map((compte) => (
          <CarteCompte
            key={compte.id}
            compte={compte}
            bloque={chargement || mutation}
            onOccupation={setMutation}
            onModifier={(nouveau) => {
              setPage(
                (p) =>
                  p && {
                    ...p,
                    items: p.items.map((item) => (item.id === nouveau.id ? nouveau : item)),
                  },
              )
              setMessage(
                `Le compte de ${nouveau.email} a été ${nouveau.is_active ? 'réactivé' : 'désactivé'}.`,
              )
            }}
            onSupprimer={() => {
              setPage(
                (p) =>
                  p && {
                    ...p,
                    items: p.items.filter((item) => item.id !== compte.id),
                    next_offset: p.next_offset === null ? null : Math.max(0, p.next_offset - 1),
                  },
              )
              setMessage(`Le compte de ${compte.email} et son historique ont été supprimés.`)
            }}
          />
        ))}
      </div>
      {page?.next_offset != null && (
        <button
          type="button"
          disabled={chargement || mutation}
          onClick={() => void charger(true)}
          className="btn-secondaire mt-6 rounded-lg px-4 py-2 disabled:opacity-60"
        >
          Afficher les comptes précédents
        </button>
      )}
    </section>
  )
}
