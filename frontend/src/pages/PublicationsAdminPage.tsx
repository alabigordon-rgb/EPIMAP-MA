import { useEffect, useState } from 'react'
import { ExternalLink, Pencil, Trash2 } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import { useAuth } from '../auth/useAuth'
import {
  ajouterPublication,
  chargerPublications,
  modifierPublication,
  supprimerPublication,
} from '../api/publications'
import type { Publication, SaisiePublication } from '../api/publications'

const champ =
  'mt-1 w-full rounded-lg border border-trait bg-surface px-3 py-2 text-[14.5px] focus:border-accent focus:outline-none'

function Formulaire({
  initiale,
  libelle,
  onEnregistrer,
  onAnnuler,
}: {
  initiale: SaisiePublication
  libelle: string
  onEnregistrer: (saisie: SaisiePublication) => Promise<void>
  onAnnuler?: () => void
}) {
  const [saisie, setSaisie] = useState(initiale)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const changer = (cle: keyof SaisiePublication) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setSaisie({ ...saisie, [cle]: cle === 'year' ? Number(e.target.value) : e.target.value })

  async function envoyer(e: React.FormEvent) {
    e.preventDefault()
    setEnCours(true)
    setErreur('')
    try {
      await onEnregistrer(saisie)
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Enregistrement impossible.')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <form onSubmit={(e) => void envoyer(e)} className="grid gap-3 sm:grid-cols-2">
      <label className="text-[13.5px] font-medium sm:col-span-2">
        Titre
        <input required value={saisie.title} onChange={changer('title')} className={champ} />
      </label>
      <label className="text-[13.5px] font-medium sm:col-span-2">
        Auteurs
        <input required value={saisie.authors} onChange={changer('authors')} className={champ} />
      </label>
      <label className="text-[13.5px] font-medium">
        Revue ou conférence
        <input required value={saisie.venue} onChange={changer('venue')} className={champ} />
      </label>
      <label className="text-[13.5px] font-medium">
        Année
        <input
          required
          type="number"
          min={1900}
          value={saisie.year}
          onChange={changer('year')}
          className={champ}
        />
      </label>
      <label className="text-[13.5px] font-medium sm:col-span-2">
        Lien
        <input
          required
          type="url"
          placeholder="https://doi.org/…"
          value={saisie.url}
          onChange={changer('url')}
          className={champ}
        />
      </label>
      {erreur && (
        <p role="alert" className="text-[14px] whitespace-pre-line text-rouge sm:col-span-2">
          {erreur}
        </p>
      )}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button
          type="submit"
          disabled={enCours}
          className="btn-primaire rounded-lg px-4 py-2 text-[14px] font-medium"
        >
          {enCours ? 'Enregistrement…' : libelle}
        </button>
        {onAnnuler && (
          <button
            type="button"
            onClick={onAnnuler}
            className="btn-secondaire rounded-lg px-4 py-2 text-[14px]"
          >
            Annuler
          </button>
        )}
      </div>
    </form>
  )
}

const VIDE: SaisiePublication = {
  title: '',
  authors: '',
  venue: '',
  year: new Date().getFullYear(),
  url: '',
}

/** Les publications de l'accueil : les ajouter, les corriger, les retirer. */
export default function PublicationsAdminPage() {
  const { compte } = useAuth()
  const [publications, setPublications] = useState<Publication[] | null>(null)
  const [erreur, setErreur] = useState('')
  const [edition, setEdition] = useState<number | null>(null)
  const [aSupprimer, setASupprimer] = useState<number | null>(null)
  // Change à chaque ajout, pour repartir d'un formulaire vide.
  const [formulaire, setFormulaire] = useState(0)

  async function recharger() {
    setPublications(await chargerPublications())
  }

  useEffect(() => {
    let actif = true
    chargerPublications()
      .then((liste) => {
        if (actif) setPublications(liste)
      })
      .catch((e) => {
        if (actif) setErreur(e.message)
      })
    return () => {
      actif = false
    }
  }, [])

  async function supprimer(id: number) {
    setErreur('')
    try {
      await supprimerPublication(id)
      setASupprimer(null)
      await recharger()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Suppression impossible.')
    }
  }

  return (
    <AppShell titre="Publications et contenus">
      <div className="mx-auto max-w-5xl px-5 py-8">
        <p className="text-sm font-medium text-accent">Administration · {compte?.nom}</p>
        <h1 className="mt-2 text-3xl font-semibold">Publications et contenus</h1>
        <p className="mt-3 max-w-2xl text-encre-2">
          Les publications listées sur la page d’accueil, des plus récentes aux plus anciennes.
          Chaque modification y est visible aussitôt.
        </p>

        {erreur && (
          <p role="alert" className="mt-5 text-rouge">
            {erreur}
          </p>
        )}
        {!publications && !erreur && (
          <p role="status" className="mt-8">
            Chargement des publications…
          </p>
        )}

        {publications && (
          <ul className="mt-8 divide-y divide-trait overflow-hidden rounded-xl border border-trait bg-surface">
            {publications.length === 0 && (
              <li className="p-6 text-center text-encre-2">Aucune publication pour le moment.</li>
            )}
            {publications.map((p) => (
              <li key={p.id} className="p-5">
                {edition === p.id ? (
                  <Formulaire
                    initiale={p}
                    libelle="Enregistrer"
                    onAnnuler={() => setEdition(null)}
                    onEnregistrer={async (saisie) => {
                      await modifierPublication(p.id, saisie)
                      setEdition(null)
                      await recharger()
                    }}
                  />
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-start gap-2 font-medium text-accent hover:underline"
                      >
                        {p.title}
                        <ExternalLink size={14} className="mt-1 shrink-0" aria-hidden />
                        <span className="sr-only"> (nouvel onglet)</span>
                      </a>
                      <p className="mt-1 text-[13.5px] text-encre-2">
                        {p.authors} — {p.venue} · {p.year}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {aSupprimer === p.id ? (
                        <>
                          <button
                            onClick={() => void supprimer(p.id)}
                            className="rounded-lg bg-rouge px-3 py-1.5 text-[13.5px] font-medium text-white hover:bg-rouge-sombre"
                          >
                            Confirmer la suppression
                          </button>
                          <button
                            onClick={() => setASupprimer(null)}
                            className="btn-secondaire rounded-lg px-3 py-1.5 text-[13.5px]"
                          >
                            Annuler
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => setEdition(p.id)}
                            className="btn-secondaire inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13.5px]"
                          >
                            <Pencil size={13} aria-hidden /> Modifier
                          </button>
                          <button
                            onClick={() => setASupprimer(p.id)}
                            aria-label={`Supprimer « ${p.title} »`}
                            className="btn-secondaire inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13.5px] hover:text-rouge"
                          >
                            <Trash2 size={13} aria-hidden /> Supprimer
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <section className="mt-10 rounded-xl border border-trait bg-surface p-5">
          <h2 className="mb-4 text-[19px] font-semibold tracking-tight">Ajouter une publication</h2>
          <Formulaire
            key={formulaire}
            initiale={VIDE}
            libelle="Ajouter"
            onEnregistrer={async (saisie) => {
              await ajouterPublication(saisie)
              setFormulaire((n) => n + 1)
              await recharger()
            }}
          />
        </section>
      </div>
    </AppShell>
  )
}
