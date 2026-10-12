import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AlertTriangle, Play, RefreshCw } from 'lucide-react'
import { useSimulation } from '../../state/useSimulation'
import MenuCompte from './MenuCompte'
import MenuLateral from './MenuLateral'
import Marque from '../Marque'
import ContenuAnime from '../motion/ContenuAnime'
import IconeMenu from './IconeMenu'

interface AppShellProps {
  titre: string
  /** Masque le bouton « Nouvelle simulation » quand la page en porte déjà un. */
  masquerNouvelleSimulation?: boolean
  actions?: React.ReactNode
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

/** Le menu replié se retrouve tel quel d'une page et d'une visite à l'autre. */
const CLE_MENU = 'm2covid.menu-replie'

function lireReplie(): boolean {
  try {
    const choix = localStorage.getItem(CLE_MENU)
    if (choix !== null) return choix === '1'
  } catch {
    /* stockage indisponible : on retombe sur la largeur de l'écran */
  }
  // Sans choix enregistré : sous 1280 px, le menu déplié serrerait les figures
  // des résultats, dont les grilles se règlent sur la largeur de l'écran.
  return window.matchMedia?.('(max-width: 1279.98px)').matches ?? false
}

const bouton = 'shell-bouton rounded-md p-2 text-encre-2 hover:bg-fond hover:text-encre'

export default function AppShell({
  titre,
  masquerNouvelleSimulation = false,
  actions,
  children,
}: AppShellProps) {
  /** Sur grand écran : le menu ne garde que ses icônes. */
  const [replie, setReplie] = useState(lireReplie)
  /** Sur petit écran : le menu, caché par défaut, s'ouvre par-dessus la page. */
  const [ouvert, setOuvert] = useState(false)
  const boutonMobile = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()
  const [grandEcran, setGrandEcran] = useState(
    () => window.matchMedia?.('(min-width: 1024px)').matches ?? true,
  )

  useEffect(() => {
    const media = window.matchMedia?.('(min-width: 1024px)')
    const adapter = () => setGrandEcran(media?.matches ?? true)
    media?.addEventListener?.('change', adapter)
    return () => media?.removeEventListener?.('change', adapter)
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])

  useEffect(() => {
    document.title = `${titre} — m2covid`
  }, [titre])

  useEffect(() => {
    if (!ouvert) return
    const fermer = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOuvert(false)
        boutonMobile.current?.focus()
      }
    }
    window.addEventListener('keydown', fermer)
    return () => window.removeEventListener('keydown', fermer)
  }, [ouvert])

  const basculerReplie = () => {
    const suivant = !replie
    setReplie(suivant)
    try {
      localStorage.setItem(CLE_MENU, suivant ? '1' : '0')
    } catch {
      /* stockage indisponible : le choix vaut pour cette page */
    }
  }

  return (
    <div className="min-h-screen bg-fond text-encre">
      {/* Filet et barre solidaires, pour que le filet ne file pas au défilement. */}
      <div className="sticky top-0 z-40">
        <div className="filet-site h-1 w-full" />

        <header className="shell-barre border-b border-trait bg-surface/90 backdrop-blur-md">
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4">
            <div className="shell-entree flex min-w-0 items-center gap-1.5 sm:gap-2.5">
              <button
                ref={boutonMobile}
                type="button"
                onClick={() => setOuvert(!ouvert)}
                aria-expanded={ouvert}
                aria-controls="menu-lateral"
                aria-label={ouvert ? 'Fermer le menu' : 'Ouvrir le menu'}
                className={`${bouton} lg:hidden`}
              >
                <IconeMenu ouvert={ouvert} />
              </button>
              <button
                type="button"
                onClick={basculerReplie}
                aria-expanded={!replie}
                aria-controls="menu-lateral"
                aria-label={replie ? 'Déplier le menu' : 'Replier le menu'}
                title={replie ? 'Déplier le menu' : 'Replier le menu'}
                className={`${bouton} hidden lg:inline-flex`}
              >
                <IconeMenu ouvert={!replie} lateral />
              </button>
              <Link
                to="/"
                aria-label="m2covid — Accueil"
                className="shell-marque flex shrink-0 items-center gap-2.5"
              >
                <Marque compacte />
              </Link>
            </div>

            {/* Action principale, puis le compte : le profil ferme la barre. */}
            <div className="shell-entree shell-actions flex shrink-0 items-center gap-1.5 sm:gap-3">
              {actions}

              {!masquerNouvelleSimulation && (
                <Link
                  to="/nouvelle-simulation"
                  className="btn-primaire inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[14.5px] font-medium"
                >
                  <Play size={13} />

                  <span className="hidden sm:inline">Nouvelle simulation</span>

                  <span className="sm:hidden">Simuler</span>
                </Link>
              )}

              <MenuCompte />
            </div>
          </div>
        </header>

        <AlerteApi />
      </div>

      <div className="flex">
        <div
          aria-hidden
          onClick={() => setOuvert(false)}
          className={`voile-menu fixed inset-x-0 top-[60px] bottom-0 z-20 bg-encre/30 lg:hidden ${ouvert ? 'voile-ouvert' : ''}`}
        />
        {/* Inerte dès la fermeture ; l’invisibilité attend la fin du glissement. */}
        <aside
          id="menu-lateral"
          data-replie={replie}
          inert={!grandEcran && !ouvert}
          className={`menu-lateral-anime fixed top-[60px] bottom-0 left-0 z-30 w-64 shrink-0 [scrollbar-width:thin] overflow-y-auto border-r border-trait bg-surface px-3 py-5 lg:sticky lg:bottom-auto lg:z-auto lg:h-[calc(100vh-60px)] lg:translate-x-0 ${
            ouvert ? 'menu-ouvert translate-x-0' : '-translate-x-full'
          } ${replie ? 'lg:w-16 lg:px-2' : ''}`}
        >
          <MenuLateral replie={replie} onNaviguer={() => setOuvert(false)} />
        </aside>

        <main className="min-w-0 flex-1">
          <ContenuAnime>{children}</ContenuAnime>
        </main>
      </div>
    </div>
  )
}
