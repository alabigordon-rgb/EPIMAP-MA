import { useEffect } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, LockKeyhole, Play } from 'lucide-react'
import { OPTIONS, FICHE_PAR_ID } from '../catalogue'
import { useAuth } from '../auth/useAuth'
import Infographie from '../components/Infographie'
import PageSite from '../components/shell/PageSite'
import CarteModele from '../components/accueil/CarteModele'
import { IllustrationModele } from '../components/accueil/Illustrations'
import { MODELES_ACCUEIL } from '../data/modelesAccueil'
import SortiesAerien from '../components/results/SortiesAerien'

/** Les options proposées qui ne sont pas l'un des quatre axes de l'accueil. */
const AUTRES = OPTIONS.filter((f) => !MODELES_ACCUEIL.some((m) => m.option === f.id))

/** La documentation est publique ; les paramètres et calculs restent protégés. */
export default function ModelsPage() {
  const { option } = useParams()
  const { compte } = useAuth()
  const fiche = option ? FICHE_PAR_ID[option] : undefined
  // Un axe de l'accueil garde ici le nom de sa carte.
  const accueil = MODELES_ACCUEIL.find((m) => (m.option ?? m.id) === option)
  const titre = accueil?.titre ?? fiche?.nom ?? 'Nos modèles scientifiques'
  useEffect(() => {
    document.title = `${titre} — m2covid`
  }, [titre])

  if (option && !fiche?.disponible && !accueil) return <Navigate to="/modeles" replace />

  return (
    <PageSite>
      <div className="mx-auto max-w-[1400px] px-5 py-10 sm:px-8">
        <Link
          to={option ? '/modeles' : '/#modeles'}
          className="inline-flex items-center gap-2 text-sm text-accent hover:underline"
        >
          <ArrowLeft size={15} aria-hidden />
          {option ? 'Tous les modèles' : 'Retour à l’accueil'}
        </Link>
        <h1 className="mt-5 text-[30px] leading-tight font-semibold">{titre}</h1>
        {fiche?.disponible ? (
          <>
            <p className="mt-3 max-w-3xl text-encre-2">{fiche.resume}</p>
            <div className="mt-7">
              <Infographie fiche={fiche} />
            </div>
            <div className="mt-6 rounded-xl border border-trait bg-surface p-5">
              <h2 className="font-semibold">Pour interpréter les résultats</h2>
              <p className="mt-2 text-sm text-encre-2">{fiche.interpretation}</p>
              <p className="mt-3 text-xs text-encre-3">Source : {fiche.source}</p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Link
                to={compte ? `/nouvelle-simulation/${fiche.id}` : '/connexion'}
                className="btn-primaire inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-medium"
              >
                {compte ? <Play size={15} aria-hidden /> : <LockKeyhole size={15} aria-hidden />}
                {compte ? 'Configurer une simulation' : 'Se connecter pour simuler'}
              </Link>
              {!compte && (
                <Link
                  to="/demander-acces"
                  className="text-sm font-medium text-accent underline underline-offset-4"
                >
                  Demander un accès
                </Link>
              )}
            </div>
          </>
        ) : accueil ? (
          <>
            <div className="mt-7 grid max-w-4xl gap-8 rounded-xl border border-trait bg-surface p-6 sm:grid-cols-2">
              <IllustrationModele modele={accueil.id} />
              <div>
                <span className="rounded-full bg-or-pale px-3 py-1 text-xs font-medium">
                  {accueil.resultatsFixes ? 'Résultats publiés' : 'À venir'}
                </span>
                <p className="mt-4 text-encre-2">{accueil.description}</p>
                {accueil.resultatsFixes ? (
                  <>
                    <p className="mt-3 text-sm text-encre-2">
                      Le simulateur n’est pas encore intégré à la plateforme : voici les résultats
                      de l’étude, recalculés à partir des données des auteurs. Cent piétons se
                      déplacent dix minutes sur 50 m × 50 m, dont trois personnes infectieuses.
                    </p>
                    <p className="mt-3 text-xs text-encre-3">
                      Source : Kanté, Jebrane, Bouchnita, Hakim (2023), Mathematics 11(1), 254 —{' '}
                      <a
                        href="https://doi.org/10.3390/math11010254"
                        target="_blank"
                        rel="noreferrer"
                        className="text-accent underline underline-offset-2"
                      >
                        doi:10.3390/math11010254
                        <span className="sr-only"> (nouvel onglet)</span>
                      </a>
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-3 text-sm text-encre-2">
                      Ce modèle n’est pas encore disponible. Vous pouvez dès maintenant explorer les
                      autres modèles de la plateforme.
                    </p>
                    <Link
                      to="/modeles"
                      className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-accent"
                    >
                      Explorer les modèles disponibles <ArrowRight size={15} aria-hidden />
                    </Link>
                  </>
                )}
              </div>
            </div>
            {accueil.resultatsFixes && (
              <div className="mt-10">
                <SortiesAerien />
              </div>
            )}
          </>
        ) : (
          <>
            <p className="mt-3 max-w-2xl text-encre-2">
              Découvrez les objectifs, les paramètres et les limites de chaque modèle. Une connexion
              est nécessaire pour lancer un calcul.
            </p>

            <h2 className="mt-9 text-[22px] font-semibold tracking-tight">
              Quatre approches complémentaires
            </h2>
            <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {MODELES_ACCUEIL.map((modele, i) => (
                <CarteModele key={modele.id} modele={modele} numero={i + 1} />
              ))}
            </div>

            {AUTRES.length > 0 && (
              <>
                <h2 className="mt-12 text-[22px] font-semibold tracking-tight">
                  Autres modèles de la plateforme
                </h2>
                <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {AUTRES.map((m) => (
                    <li key={m.id}>
                      <Link
                        to={`/modeles/${m.id}`}
                        className="carte-interactive flex h-full flex-col rounded-xl border border-trait bg-surface p-6"
                      >
                        <h3 className="text-lg font-semibold">{m.nom}</h3>
                        <p className="mt-2 flex-1 text-sm text-encre-2">{m.resume}</p>
                        <span className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-accent">
                          Découvrir le modèle <ArrowRight size={15} aria-hidden />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </PageSite>
  )
}
