import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import Marque from '../Marque'
import MenuCompte from './MenuCompte'
import ContenuAnime from '../motion/ContenuAnime'
import Depliant from '../motion/Depliant'
import IconeMenu from './IconeMenu'

const LIENS = [
  { href: '/', label: 'Accueil' },
  { href: '/modeles', label: 'Nos modèles' },
  { href: '/#publications', label: 'Publications' },
  { href: '/#aide', label: 'Aide' },
]

/** Même navigation et même accès au compte sur toutes les pages publiques. */
export default function PageSite({ children }: { children: React.ReactNode }) {
  const { compte } = useAuth()
  const { pathname, hash } = useLocation()
  const [menuOuvert, setMenuOuvert] = useState(false)
  const boutonMobile = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!menuOuvert) return
    const fermer = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOuvert(false)
        boutonMobile.current?.focus()
      }
    }
    window.addEventListener('keydown', fermer)
    return () => window.removeEventListener('keydown', fermer)
  }, [menuOuvert])

  // Les ancres fonctionnent aussi lorsqu’on arrive depuis la page de connexion.
  useEffect(() => {
    if (hash) {
      const cible = document.getElementById(hash.slice(1))
      const publications = hash === '#publications' ? cible?.querySelector('details') : null
      if (publications) publications.open = true
      cible?.scrollIntoView()
    } else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, hash])

  const acces = (
    <>
      {pathname !== '/connexion' && (
        <Link
          to="/connexion"
          onClick={() => setMenuOuvert(false)}
          className="btn-secondaire rounded-lg px-4 py-2.5 text-sm font-medium"
        >
          Se connecter
        </Link>
      )}
      {pathname !== '/demander-acces' && (
        <Link
          to="/demander-acces"
          onClick={() => setMenuOuvert(false)}
          className="btn-primaire rounded-lg px-4 py-2.5 text-sm font-medium"
        >
          Demander un accès
        </Link>
      )}
    </>
  )

  return (
    <div className="flex min-h-screen flex-col bg-fond text-encre">
      <a
        href="#contenu"
        className="sr-only z-50 bg-surface p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Aller au contenu
      </a>
      <div className="sticky top-0 z-40">
        <div className="filet-site h-1 w-full" />
        <header className="shell-barre border-b border-trait bg-surface/95 backdrop-blur-md">
          <div className="mx-auto flex min-h-20 max-w-[1400px] items-center justify-between gap-5 px-5 sm:px-8">
            <Link
              to="/"
              onClick={() => setMenuOuvert(false)}
              aria-label="m2covid — Accueil"
              className="shell-entree shell-marque"
            >
              <Marque />
            </Link>
            <nav
              aria-label="Navigation principale"
              className="shell-entree hidden items-center gap-7 lg:flex"
            >
              {LIENS.map(({ href, label }) => (
                <Link
                  key={href}
                  to={href}
                  aria-current={
                    pathname + hash === href || (href === '/modeles' && pathname.startsWith(href))
                      ? 'page'
                      : undefined
                  }
                  className="shell-lien-public py-7 text-sm font-medium text-encre-2 hover:text-accent aria-[current=page]:text-accent"
                >
                  {label}
                </Link>
              ))}
            </nav>
            <div className="shell-entree shell-actions flex items-center gap-3">
              {compte ? (
                <MenuCompte />
              ) : (
                <div className="hidden items-center gap-2 sm:flex">{acces}</div>
              )}
              <button
                ref={boutonMobile}
                type="button"
                aria-label={menuOuvert ? 'Fermer le menu' : 'Ouvrir le menu'}
                aria-expanded={menuOuvert}
                aria-controls="navigation-mobile"
                onClick={() => setMenuOuvert(!menuOuvert)}
                className="btn-secondaire shell-bouton rounded-lg p-2.5 lg:hidden"
              >
                <IconeMenu ouvert={menuOuvert} />
              </button>
            </div>
          </div>
          <Depliant ouvert={menuOuvert} id="navigation-mobile" className="lg:hidden">
            <div className="border-t border-trait px-5 pb-5">
              <nav
                aria-label="Navigation mobile"
                className="flex flex-wrap gap-x-6 gap-y-2 py-4 text-sm font-medium"
              >
                {LIENS.map(({ href, label }) => (
                  <Link
                    key={href}
                    to={href}
                    onClick={() => setMenuOuvert(false)}
                    className="py-1 text-accent"
                  >
                    {label}
                  </Link>
                ))}
              </nav>
              {!compte && <div className="flex flex-wrap gap-2 sm:hidden">{acces}</div>}
            </div>
          </Depliant>
        </header>
      </div>
      <main id="contenu" className="flex-1">
        <ContenuAnime>{children}</ContenuAnime>
      </main>
      <footer className="border-t border-trait bg-surface">
        <div className="mx-auto max-w-[1400px] px-5 py-7 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <nav
              aria-label="Pied de page"
              className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-encre-2"
            >
              {LIENS.map(({ href, label }) => (
                <Link key={href} to={href} className="hover:text-accent">
                  {label}
                </Link>
              ))}
            </nav>
            <p className="text-sm text-encre-3">© {new Date().getFullYear()} m2covid</p>
          </div>
          <p className="mt-4 max-w-3xl text-xs leading-relaxed text-encre-3">
            Une plateforme de recherche. Les simulations explorent des hypothèses : leurs résultats
            ne sont ni des données de surveillance, ni des prévisions.
          </p>
        </div>
      </footer>
    </div>
  )
}
