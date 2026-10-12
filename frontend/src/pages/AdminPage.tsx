import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail, Loader2, RefreshCw, CheckCircle2 } from 'lucide-react'
import { chargerDemandes, creerCompte, renouvelerMotDePasse, courrielAcces } from '../api/access'
import type { Demande, Identifiants, PageDemandes } from '../api/access'
import { useAuth } from '../auth/useAuth'
import AppShell from '../components/shell/AppShell'

function CarteDemande({
  demande,
  onCompteCree,
}: {
  demande: Demande
  onCompteCree: (id: number) => void
}) {
  const [identifiants, setIdentifiants] = useState<Identifiants | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [confirmer, setConfirmer] = useState(false)
  const [erreur, setErreur] = useState('')
  const [copie, setCopie] = useState(false)
  const courriel = identifiants
    ? courrielAcces(demande, identifiants, window.location.origin)
    : null
  async function creer(renouveler = false) {
    if (enCours) return
    setEnCours(true)
    setErreur('')
    setCopie(false)
    try {
      const acces = renouveler
        ? await renouvelerMotDePasse(demande.id)
        : await creerCompte(demande.id)
      setIdentifiants(acces)
      setConfirmer(false)
      onCompteCree(acces.user_id)
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Action impossible. Réessayez.')
    } finally {
      setEnCours(false)
    }
  }
  async function copier() {
    if (!courriel) return
    try {
      await navigator.clipboard.writeText(
        `À : ${demande.email}\nObjet : ${courriel.sujet}\n\n${courriel.corps}`,
      )
      setCopie(true)
    } catch {
      setErreur('Copie indisponible. Sélectionnez le message ci-dessous pour le copier.')
    }
  }
  return (
    <article className="rounded-xl border border-trait bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">
            {demande.first_name} {demande.last_name}
          </h2>
          <p className="break-all text-encre-2">{demande.email}</p>
          <p className="mt-1 text-xs text-encre-3">
            Demande du {new Date(demande.created_at).toLocaleDateString('fr-FR')}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-sm ${demande.user_id ? 'bg-accent-pale text-accent' : 'bg-fond text-encre-2'}`}
        >
          {demande.user_id ? 'Compte créé' : 'En attente'}
        </span>
      </div>
      {erreur && (
        <p role="alert" className="mt-4 text-sm text-rouge">
          {erreur}
        </p>
      )}
      {!demande.user_id && (
        <button
          type="button"
          disabled={enCours}
          onClick={() => void creer()}
          className="btn-primaire mt-5 inline-flex items-center gap-2 rounded-lg px-4 py-2 disabled:opacity-60"
        >
          {enCours && <Loader2 size={16} className="animate-spin" />}Créer le compte
        </button>
      )}
      {courriel && (
        <div className="mt-5 border-t border-trait pt-4">
          <p role="status" className="flex items-center gap-2 text-sm text-accent">
            <CheckCircle2 size={16} /> Les informations de connexion sont prêtes.
          </p>
          <p className="mt-2 text-sm text-encre-2">
            Ouvrez votre messagerie, puis cliquez sur Envoyer pour transmettre le message.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href={courriel.lien}
              className="btn-primaire inline-flex items-center gap-2 rounded-lg px-4 py-2"
            >
              <Mail size={16} />
              Envoyer les informations par e-mail
            </a>
            <button
              type="button"
              onClick={() => void copier()}
              className="btn-secondaire rounded-lg px-4 py-2"
            >
              {copie ? 'Message copié' : 'Copier le message'}
            </button>
          </div>
          <details className="mt-4 text-sm text-encre-2">
            <summary className="cursor-pointer">Voir le message et les identifiants</summary>
            <pre className="mt-3 rounded-lg bg-fond p-4 font-sans break-words whitespace-pre-wrap">{`À : ${demande.email}\nObjet : ${courriel.sujet}\n\n${courriel.corps}`}</pre>
          </details>
          <p className="mt-3 text-xs text-encre-3">
            Préparez le message avant de quitter cette page. Le mot de passe ne pourra plus être
            affiché ensuite.
          </p>
        </div>
      )}
      {demande.user_id && !courriel && (
        <div className="mt-5 border-t border-trait pt-4">
          <p className="text-sm text-encre-2">
            Le compte existe déjà. Pour transmettre de nouveaux identifiants, générez un nouveau mot
            de passe.
          </p>
          {confirmer ? (
            <div className="mt-3 rounded-lg bg-fond p-4">
              <p className="text-sm">
                L’ancien mot de passe cessera de fonctionner. Générer un nouveau mot de passe pour{' '}
                {demande.email} ?
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={enCours}
                  onClick={() => void creer(true)}
                  className="btn-primaire rounded-lg px-3 py-2 disabled:opacity-60"
                >
                  {enCours ? 'Génération…' : 'Confirmer et préparer les identifiants'}
                </button>
                <button
                  type="button"
                  disabled={enCours}
                  onClick={() => setConfirmer(false)}
                  className="btn-secondaire rounded-lg px-3 py-2"
                >
                  Annuler
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmer(true)}
              className="mt-3 text-sm font-medium text-accent underline"
            >
              Préparer de nouveaux identifiants
            </button>
          )}
        </div>
      )}
    </article>
  )
}

export default function AdminPage() {
  const { compte } = useAuth()
  const [page, setPage] = useState<PageDemandes | null>(null)
  const [erreur, setErreur] = useState('')
  const [chargement, setChargement] = useState(false)
  useEffect(() => {
    let actif = true
    chargerDemandes()
      .then((p) => {
        if (actif) setPage(p)
      })
      .catch((e) => {
        if (actif) setErreur(e.message)
      })
    return () => {
      actif = false
    }
  }, [])
  async function charger(suite = false) {
    if (chargement) return
    setChargement(true)
    setErreur('')
    try {
      const p = await chargerDemandes(suite ? (page?.next_offset ?? 0) : 0)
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
    // L'en-tête de l'application : le tableau de bord et la déconnexion passent
    // par le menu du compte, comme sur les autres pages.
    <AppShell titre="Administration des accès">
      <div className="mx-auto max-w-5xl px-5 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm font-medium text-accent">
          <p>Administration · {compte?.nom}</p>
          <Link to="/compte" className="underline underline-offset-4">
            Modifier mes identifiants
          </Link>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-semibold">Demandes d’accès</h1>
          <button
            onClick={() => void charger()}
            disabled={chargement}
            className="btn-secondaire inline-flex items-center gap-2 rounded-lg px-3 py-2"
          >
            <RefreshCw size={16} className={chargement ? 'animate-spin' : ''} />
            Actualiser
          </button>
        </div>
        <p className="mt-3 max-w-2xl text-encre-2">
          Créez les comptes des personnes qui demandent un accès, puis préparez leur courriel de
          connexion dans votre messagerie.
        </p>
        {erreur && (
          <p role="alert" className="mt-5 text-rouge">
            {erreur}
          </p>
        )}
        {!page && !erreur && (
          <p role="status" className="mt-8">
            Chargement des demandes…
          </p>
        )}
        {page && page.items.length === 0 && (
          <p className="mt-8 rounded-xl border border-trait bg-surface p-8 text-center text-encre-2">
            Aucune demande d’accès pour le moment.
          </p>
        )}
        <div className="mt-8 space-y-4">
          {page?.items.map((d) => (
            <CarteDemande
              key={d.id}
              demande={d}
              onCompteCree={(id) =>
                setPage(
                  (p) =>
                    p && {
                      ...p,
                      items: p.items.map((item) =>
                        item.id === d.id ? { ...item, user_id: id } : item,
                      ),
                    },
                )
              }
            />
          ))}
        </div>
        {page?.next_offset != null && (
          <button
            disabled={chargement}
            onClick={() => void charger(true)}
            className="btn-secondaire mt-6 rounded-lg px-4 py-2"
          >
            Afficher les demandes précédentes
          </button>
        )}
      </div>
    </AppShell>
  )
}
