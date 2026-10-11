import { Link, useLocation } from 'react-router-dom'
import { ExternalLink, LogIn } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import MenuCompte from './MenuCompte'

export const ARTICLE_URL = 'https://www.aimspress.com/article/doi/10.3934/mbe.2024193'

/**
 * La mise en page du site public : accueil, connexion, demande d'accès.
 *
 * Une seule barre et un seul pied pour les trois pages. Connecté, la barre
 * porte le menu du compte à la place des boutons d'accès ; sur la page de
 * connexion, elle ne propose pas de s'y rendre.
 */
export default function PageSite({ children }: { children: React.ReactNode }) {
  const { compte } = useAuth()
  const { pathname } = useLocation()

  return (
    <div className="fond-zellige flex min-h-screen flex-col text-encre">
      {/* Filet et barre solidaires : rendre seul l'en-tête collant ferait
          disparaître le filet au défilement. */}
      <div className="sticky top-0 z-40">
        <div className="filet-maroc h-1 w-full" />

        <header className="border-b border-trait bg-surface">
          <div className="mx-auto flex min-h-16 max-w-[1400px] flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
            <Link to="/" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rouge text-[15.5px] font-bold text-white">
                E
              </span>
              <span className="leading-none">
                <span className="block text-[16.5px] font-semibold tracking-tight">
                  EPIMAP<span className="text-accent">·</span>MA
                </span>
                <span className="mt-0.5 block font-mono text-[11px] tracking-wide text-encre-3">
                  Modélisation épidémique
                </span>
              </span>
            </Link>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={ARTICLE_URL}
                target="_blank"
                rel="noreferrer"
                className="group hidden items-center gap-1.5 text-[14px] text-encre-2 transition-colors hover:text-accent sm:inline-flex"
              >
                Article MBE 2024
                <ExternalLink size={12} className="text-encre-3 group-hover:text-accent" />
              </a>

              {compte ? (
                <MenuCompte />
              ) : (
                <>
                  {pathname !== '/demander-acces' && (
                    <Link
                      to="/demander-acces"
                      className="btn-primaire rounded-lg px-4 py-2 text-[14.5px] font-medium"
                    >
                      Demander un accès
                    </Link>
                  )}
                  {pathname !== '/connexion' && (
                    <Link
                      to="/connexion"
                      className="btn-primaire inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-[14.5px] font-medium"
                    >
                      <LogIn size={13} /> Connexion
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>
        </header>
      </div>

      <main className="flex-1">{children}</main>

      {/* Une seule bande, sans séparateur interne ni second appel à l'action.
          Ne subsiste que ce qui engage — la référence, la provenance des
          données, et la nature des résultats. */}
      <footer className="border-t border-trait bg-surface">
        <div className="mx-auto max-w-[1400px] px-5 py-9 sm:px-8">
          <div className="flex flex-col gap-7 md:flex-row md:justify-between md:gap-12">
            <div className="max-w-sm">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-rouge text-[14px] font-bold text-white">
                  E
                </span>
                <span className="text-[15px] font-semibold tracking-tight">
                  EPIMAP<span className="text-accent">·</span>MA
                </span>
              </div>
              <p className="mt-3 text-[13.5px] leading-relaxed text-encre-2">
                Déploiement des travaux de modélisation épidémique appliqués à la population
                marocaine.
              </p>
            </div>

            <div className="md:max-w-md">
              <div className="font-mono text-[11.5px] tracking-[0.12em] text-encre-3 uppercase">
                Références
              </div>
              <p className="mt-3 text-[13.5px] leading-relaxed text-encre-2">
                Lamghari A., Kanté D.S.I., Jebrane A., Hakim A.,{' '}
                <a
                  href={ARTICLE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent underline underline-offset-2 hover:text-accent-vif"
                >
                  Math. Biosci. Eng. 21(3), 2024
                </a>
                . Démographie : RGPH, Haut-Commissariat au Plan. Découpage administratif en 12
                régions (2015).
              </p>
              <p className="mt-3 text-[13px] leading-relaxed text-encre-3">
                Les courbes et indicateurs sont des sorties de modèle : ni données de surveillance
                observées, ni prévision.
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
