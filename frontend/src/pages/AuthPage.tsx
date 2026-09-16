import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Loader2, ShieldCheck } from 'lucide-react'
import { ApiError } from '../api/http'
import { useAuth } from '../auth/useAuth'
import Etoile from '../components/Etoile'

type Mode = 'connexion' | 'inscription'

/** Doit refléter MIN_PASSWORD_LENGTH côté API : le serveur reste seul juge. */
const LONGUEUR_MIN = 10

export default function AuthPage() {
  const { compte, enCours, connexion, inscription } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<Mode>('connexion')
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  if (compte) return <Navigate to="/tableau-de-bord" replace />

  const changerMode = () => {
    setMode(mode === 'connexion' ? 'inscription' : 'connexion')
    setErreur(null)
  }

  // Ces contrôles évitent un aller-retour réseau sur une saisie manifestement
  // incomplète ; ils ne remplacent pas la validation de l'API, qui décide.
  const verifierLaSaisie = (): string | null => {
    if (!email.trim() || !email.includes('@')) return 'Saisissez une adresse e-mail valide.'
    if (mode === 'inscription' && !nom.trim()) return 'Saisissez votre nom.'
    if (!motDePasse) return 'Saisissez un mot de passe.'
    if (mode === 'inscription' && motDePasse.length < LONGUEUR_MIN)
      return `Le mot de passe doit faire au moins ${LONGUEUR_MIN} caractères.`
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
      if (mode === 'inscription') await inscription(nom, email, motDePasse)
      else await connexion(email, motDePasse)
      // Le mot de passe quitte la mémoire dès que le serveur a répondu.
      setMotDePasse('')
      navigate('/tableau-de-bord', { replace: true })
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

            <h1 className="mt-4 text-[24px] font-semibold tracking-tight">
              {mode === 'connexion' ? 'Connexion' : 'Créer un accès'}
            </h1>
            <p className="mt-1 text-[14.5px] text-encre-2">
              {mode === 'connexion'
                ? 'Accédez à votre tableau de bord et à vos simulations.'
                : 'Un compte suffit pour lancer des simulations et retrouver vos résultats.'}
            </p>

            <form onSubmit={soumettre} className="mt-6 space-y-4">
              {mode === 'inscription' && (
                <label className="block">
                  <span className="text-[14px] font-medium">Nom</span>
                  <input
                    className={champ}
                    value={nom}
                    onChange={(e) => {
                      setNom(e.target.value)
                      setErreur(null)
                    }}
                    autoComplete="name"
                    placeholder="Sayouba"
                    disabled={enCours}
                  />
                </label>
              )}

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
                  autoComplete={mode === 'connexion' ? 'current-password' : 'new-password'}
                  disabled={enCours}
                />
                {mode === 'inscription' && (
                  <span className="mt-1 block text-[13px] text-encre-3">
                    {LONGUEUR_MIN} caractères minimum. Une phrase dont vous vous souvenez vaut mieux
                    qu'un mot court et tordu.
                  </span>
                )}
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
                    {mode === 'connexion' ? 'Connexion…' : 'Création…'}
                  </>
                ) : (
                  <>
                    {mode === 'connexion' ? 'Se connecter' : 'Créer mon accès'}
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
            </form>

            <p className="mt-5 text-center text-[14.5px] text-encre-2">
              {mode === 'connexion' ? "Pas encore d'accès ?" : 'Déjà un accès ?'}{' '}
              <button
                onClick={changerMode}
                disabled={enCours}
                className="font-medium text-accent underline underline-offset-2 hover:text-accent-vif disabled:opacity-60"
              >
                {mode === 'connexion' ? 'Créer un accès' : 'Se connecter'}
              </button>
            </p>
          </div>

          <p className="mt-4 flex items-start gap-2 rounded-lg border border-accent/25 bg-accent-pale px-3 py-2.5 text-[13px] leading-snug text-encre-2">
            <ShieldCheck size={13} className="mt-0.5 shrink-0 text-accent" />
            <span>
              Le mot de passe est vérifié par le serveur et n'y est conservé que sous forme
              d'empreinte <strong>Argon2id</strong>, jamais en clair. La session expire au bout de
              douze heures.
            </span>
          </p>
        </div>
      </div>
    </div>
  )
}
