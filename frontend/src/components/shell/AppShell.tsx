import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, LogOut, Play, RefreshCw } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import { useSimulation } from '../../state/useSimulation'
import NavigationPrincipale from './NavigationPrincipale'
interface AppShellProps {
  titre: string
  /** Masque le bouton « Nouvelle simulation » quand la page en porte déjà un. */
  masquerNouvelleSimulation?: boolean
  actions?: React.ReactNode
  onNouvelleSimulation: () => void
  children: React.ReactNode
}

/**
 * Alerte de disponibilité du service de calcul.
 *
 * Rien ne s'affiche quand tout va bien : un voyant vert permanent occupe de la
 * place pour ne rien dire.
 *
 * Le message tient en trois points : ce qui ne marche pas, ce qui marche
 * encore, et le seul geste qui appartienne à l'utilisateur — réessayer. Le
 * code HTTP et la commande de démarrage sont des informations d'exploitation ;
 * elles se lisent dans la console du serveur, pas dans une bannière.
 */
function AlerteApi() {
  const { statutApi, erreurMetadonnees, reessayer } = useSimulation()
  const enCours = statutApi === 'verification'

  if (statutApi !== 'injoignable' && !(enCours && erreurMetadonnees)) {
    return null
  }

  return (
    <div role="alert" className="border-b border-rouge/30 bg-rouge-pale">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 sm:px-6">
        <AlertTriangle size={16} className="shrink-0 text-rouge" />

        <p className="flex-1 text-[13.5px] leading-snug text-encre-2">
          <strong className="text-rouge">Service de calcul momentanément indisponible.</strong>{' '}
          Aucune nouvelle simulation ne peut être lancée pour l'instant. Vos résultats déjà
          enregistrés restent consultables.
        </p>

        <button
          onClick={reessayer}
          disabled={enCours}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-rouge/40 bg-surface px-2.5 py-1 text-[13.5px] font-medium text-rouge transition-colors hover:bg-rouge hover:text-white disabled:opacity-60"
        >
          <RefreshCw size={12} className={enCours ? 'animate-spin' : undefined} />
          {enCours ? 'Connexion…' : 'Réessayer'}
        </button>
      </div>
    </div>
  )
}

/** Pastille ronde aux initiales, ouvrant le menu du compte. */
function MenuCompte() {
  const { compte, deconnexion } = useAuth()
  const [ouvert, setOuvert] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (!ouvert) return

    const fermer = () => setOuvert(false)
    window.addEventListener('click', fermer)

    return () => window.removeEventListener('click', fermer)
  }, [ouvert])

  if (!compte) return null

  const initiales = compte.nom.slice(0, 2).toUpperCase()

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        onClick={() => setOuvert((v) => !v)}
        aria-controls="menu-compte"
        aria-expanded={ouvert}
        aria-label={`Compte de ${compte.nom}`}
        title={compte.nom}
        className={`flex h-9 w-9 items-center justify-center rounded-full bg-accent text-[13px] font-bold text-white transition-shadow hover:shadow-md ${
          ouvert ? 'ring-2 ring-accent/40 ring-offset-2 ring-offset-surface' : ''
        }`}
      >
        {initiales}
      </button>

      {ouvert && (
        <div
          id="menu-compte"
          className="absolute right-0 z-40 mt-2 w-60 rounded-lg border border-trait bg-surface p-1 shadow-lg"
        >
          <div className="border-b border-trait px-3 py-2.5">
            <div className="truncate text-[14.5px] font-medium">{compte.nom}</div>

            <div className="truncate font-mono text-[12px] text-encre-3">{compte.email}</div>
          </div>

          {compte.role === 'admin' && (
            <Link
              to="/admin"
              className="block rounded-md px-3 py-2 text-[14.5px] text-accent hover:bg-fond"
            >
              Administration des accès
            </Link>
          )}
          <button
            onClick={() => {
              deconnexion()
              navigate('/', { replace: true })
            }}
            className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[14.5px] text-encre-2 transition-colors hover:bg-fond hover:text-rouge"
          >
            <LogOut size={14} />
            Se déconnecter
          </button>
        </div>
      )}
    </div>
  )
}

export default function AppShell({
  titre,
  masquerNouvelleSimulation = false,
  actions,
  onNouvelleSimulation,
  children,
}: AppShellProps) {
  useEffect(() => {
    document.title = `${titre} — EPIMAP·MA`
  }, [titre])

  return (
    <div className="min-h-screen bg-fond text-encre">
      {/* Filet et barre solidaires, pour que le filet ne file pas au défilement. */}
      <div className="sticky top-0 z-40">
        <div className="filet-maroc h-1 w-full" />

        <header className="border-b border-trait bg-surface/90 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
            {/* Identité EPIMAP·MA + navigation principale. */}
            <div className="flex min-w-0 items-center gap-2 md:gap-6">
              <Link to="/" className="flex shrink-0 items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-md bg-rouge text-[15px] font-bold text-white">
                  E
                </span>

                <span className="hidden text-[16px] font-semibold tracking-tight sm:inline">
                  EPIMAP<span className="text-accent">·</span>MA
                </span>
              </Link>

              <NavigationPrincipale />
            </div>

            {/* Action principale, puis le compte : le profil ferme la barre. */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
              {actions}

              {!masquerNouvelleSimulation && (
                <button
                  onClick={onNouvelleSimulation}
                  className="btn-primaire inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[14.5px] font-medium"
                >
                  <Play size={13} />

                  <span className="hidden sm:inline">Nouvelle simulation</span>

                  <span className="sm:hidden">Simuler</span>
                </button>
              )}

              <MenuCompte />
            </div>
          </div>
        </header>

        <AlerteApi />
      </div>

      <main>{children}</main>
    </div>
  )
}
