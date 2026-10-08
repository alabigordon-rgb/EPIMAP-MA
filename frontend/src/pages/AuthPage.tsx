import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react'
import { ApiError } from '../api/http'
import { useAuth } from '../auth/useAuth'
import Etoile from '../components/Etoile'

export default function AuthPage() {
  const { compte, enCours, connexion } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Connexion — EPIMAP·MA'
  }, [])

  if (compte)
    return <Navigate to={compte.role === 'admin' ? '/admin' : '/tableau-de-bord'} replace />

  // Ces contrôles évitent un aller-retour réseau sur une saisie manifestement
  // incomplète ; ils ne remplacent pas la validation de l'API, qui décide.
  const verifierLaSaisie = (): string | null => {
    if (!email.trim() || !email.includes('@')) return 'Saisissez une adresse e-mail valide.'
    if (!motDePasse) return 'Saisissez un mot de passe.'
    return null
  }

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault()
    const probleme = verifierLaSaisie()
    if (probleme) {
      setErreur(probleme)
      return
    }

    try {
      const session = await connexion(email, motDePasse)
      // Le mot de passe quitte la mémoire dès que le serveur a répondu.
      setMotDePasse('')
      navigate(session.role === 'admin' ? '/admin' : '/tableau-de-bord', { replace: true })
    } catch (err: unknown) {
      setErreur(err instanceof ApiError ? err.message : 'Erreur inattendue. Réessayez.')
    }
  }

  const champ =
    'mt-1 w-full rounded-lg border border-trait bg-surface px-3 py-2 text-[15.5px] ' +
    'outline-none transition-colors focus:border-accent disabled:bg-fond disabled:text-encre-3'

  return (
    <div className="fond-zellige flex min-h-screen flex-col text-encre">
      <div className="filet-maroc h-1 w-full" />

      <div className="flex flex-1 items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[14.5px] text-encre-2 transition-colors hover:text-accent"
          >
            <ArrowLeft size={14} /> Retour à l'accueil
          </Link>

          <div className="mt-4 rounded-2xl border border-trait bg-surface p-7 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-rouge text-[16.5px] font-bold text-white">
                E
              </span>
              <Etoile className="h-5 w-5 text-accent" />
            </div>

            <h1 className="mt-4 text-[24px] font-semibold tracking-tight">Connexion</h1>
            <p className="mt-1 text-[14.5px] text-encre-2">
              Accédez à votre espace avec les identifiants transmis par un administrateur.
            </p>

            <form onSubmit={soumettre} className="mt-6 space-y-4">
              <label className="block">
                <span className="text-[14px] font-medium">Adresse e-mail</span>
                <input
                  type="email"
                  className={champ}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    setErreur(null)
                  }}
                  autoComplete="email"
                  placeholder="prenom.nom@exemple.ma"
                  disabled={enCours}
                />
              </label>

              <label className="block">
                <span className="text-[14px] font-medium">Mot de passe</span>
                <input
                  type="password"
                  className={champ}
                  value={motDePasse}
                  onChange={(e) => {
                    setMotDePasse(e.target.value)
                    setErreur(null)
                  }}
                  autoComplete="current-password"
                  disabled={enCours}
                />
              </label>

              {erreur && (
                <p
                  role="alert"
                  className="rounded-lg border border-rouge/30 bg-rouge-pale px-3 py-2 text-[14px] whitespace-pre-line text-rouge"
                >
                  {erreur}
                </p>
              )}

              <button
                type="submit"
                disabled={enCours}
                className="btn-primaire inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-[16px] font-medium disabled:opacity-60"
              >
                {enCours ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Connexion…
                  </>
                ) : (
                  <>
                    Se connecter
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
            </form>

            <p className="mt-5 text-center text-[14.5px] text-encre-2">
              Pas encore d'accès ?{' '}
              <Link
                to="/demander-acces"
                className="font-medium text-accent underline underline-offset-2"
              >
                Demander un accès
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
