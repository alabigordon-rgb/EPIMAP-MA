import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react'
import { demanderAcces } from '../api/access'

export default function AccessRequestPage() {
  const [nom, setNom] = useState('')
  const [prenom, setPrenom] = useState('')
  const [email, setEmail] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => {
    document.title = 'Demander un accès — EPIMAP·MA'
  }, [])
  async function soumettre(e: React.FormEvent) {
    e.preventDefault()
    if (enCours) return
    setEnCours(true)
    setErreur('')
    try {
      setMessage((await demanderAcces(prenom, nom, email)).message)
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Impossible de soumettre la demande.')
    } finally {
      setEnCours(false)
    }
  }
  const champ =
    'mt-1 w-full rounded-lg border border-trait bg-surface px-3 py-2 outline-none focus:border-accent'
  return (
    <div className="fond-zellige min-h-screen text-encre">
      <div className="filet-maroc h-1" />
      <main className="mx-auto max-w-lg px-5 py-12">
        <Link to="/" className="inline-flex items-center gap-2 text-encre-2">
          <ArrowLeft size={16} /> Retour à l’accueil
        </Link>
        <div className="mt-5 rounded-2xl border border-trait bg-surface p-7 shadow-sm">
          <p className="font-semibold text-accent">EPIMAP·MA</p>
          <h1 className="mt-3 text-2xl font-semibold">Demander un accès</h1>
          {message ? (
            <div role="status" className="mt-6 space-y-4">
              <CheckCircle2 className="text-accent" />
              <p>{message}</p>
              <p className="text-sm text-encre-2">
                Vous recevrez vos informations de connexion une fois votre compte créé.
              </p>
              <Link to="/connexion" className="inline-block font-medium text-accent underline">
                Aller à la connexion
              </Link>
            </div>
          ) : (
            <>
              <p className="mt-2 text-encre-2">
                Renseignez vos coordonnées. Un administrateur examinera votre demande et créera
                votre compte.
              </p>
              <form onSubmit={soumettre} className="mt-6 space-y-4">
                <fieldset disabled={enCours} className="space-y-4">
                  <label className="block">
                    Nom
                    <input
                      required
                      maxLength={50}
                      autoComplete="family-name"
                      className={champ}
                      value={nom}
                      onChange={(e) => setNom(e.target.value)}
                    />
                  </label>
                  <label className="block">
                    Prénom
                    <input
                      required
                      maxLength={50}
                      autoComplete="given-name"
                      className={champ}
                      value={prenom}
                      onChange={(e) => setPrenom(e.target.value)}
                    />
                  </label>
                  <label className="block">
                    Adresse e-mail
                    <input
                      required
                      type="email"
                      maxLength={320}
                      autoComplete="email"
                      className={champ}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                  {erreur && (
                    <p role="alert" className="text-rouge">
                      {erreur}
                    </p>
                  )}
                  <button
                    className="btn-primaire inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3"
                    type="submit"
                  >
                    {enCours && <Loader2 size={16} className="animate-spin" />}
                    {enCours ? 'Envoi…' : 'Soumettre ma demande'}
                  </button>
                </fieldset>
              </form>
              <p className="mt-5 text-sm text-encre-2">
                Déjà un compte ?{' '}
                <Link to="/connexion" className="text-accent underline">
                  Connexion
                </Link>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
