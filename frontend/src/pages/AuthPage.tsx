import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Info } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import Etoile from '../components/Etoile'

type Mode = 'connexion' | 'inscription'

export default function AuthPage() {
  const { compte, connexion } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<Mode>('connexion')
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  if (compte) return <Navigate to="/tableau-de-bord" replace />

  const soumettre = (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !email.includes('@')) {
      setErreur('Saisissez une adresse e-mail valide.')
      return
    }
    if (mode === 'inscription' && !nom.trim()) {
      setErreur('Saisissez votre nom.')
      return
    }
    if (!motDePasse) {
      setErreur('Saisissez un mot de passe.')
      return
    }
    // Le mot de passe n'est ni vérifié ni conservé : voir l'avertissement
    // ci-dessous et le commentaire d'en-tête de src/auth/auth.tsx.
    connexion(email, mode === 'inscription' ? nom : undefined)
    navigate('/tableau-de-bord', { replace: true })
  }

  const champ =
    'mt-1 w-full rounded-lg border border-trait bg-surface px-3 py-2 text-[15.5px] ' +
    'outline-none transition-colors focus:border-accent'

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
                : 'Votre historique de simulations sera conservé sur cet appareil.'}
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
                />
              </label>

              {erreur && (
                <p className="rounded-lg border border-rouge/30 bg-rouge-pale px-3 py-2 text-[14px] text-rouge">
                  {erreur}
                </p>
              )}

              <button
                type="submit"
                className="btn-primaire inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-[16px] font-medium"
              >
                {mode === 'connexion' ? 'Se connecter' : 'Créer mon accès'}
                <ArrowRight size={15} />
              </button>
            </form>

            <p className="mt-5 text-center text-[14.5px] text-encre-2">
              {mode === 'connexion' ? "Pas encore d'accès ?" : 'Déjà un accès ?'}{' '}
              <button
                onClick={() => {
                  setMode(mode === 'connexion' ? 'inscription' : 'connexion')
                  setErreur(null)
                }}
                className="font-medium text-accent underline underline-offset-2 hover:text-accent-vif"
              >
                {mode === 'connexion' ? 'Créer un accès' : 'Se connecter'}
              </button>
            </p>
          </div>

          {/* Le statut réel de cette authentification, dit à l'utilisateur. */}
          <p className="mt-4 flex items-start gap-2 rounded-lg border border-or/30 bg-or-pale px-3 py-2.5 text-[13px] leading-snug text-encre-2">
            <Info size={13} className="mt-0.5 shrink-0 text-or" />
            <span>
              <strong>Accès de démonstration.</strong> Le mot de passe n'est pas vérifié et la
              session reste sur cet appareil : le backend n'expose pas encore de comptes. À
              remplacer par une authentification serveur avant toute mise en ligne.
            </span>
          </p>
        </div>
      </div>
    </div>
  )
}
