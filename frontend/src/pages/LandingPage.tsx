import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  ChartColumn,
  ExternalLink,
  Landmark,
  Lightbulb,
  Monitor,
  MousePointer2,
  Play,
  SlidersHorizontal,
} from 'lucide-react'
import PageSite from '../components/shell/PageSite'
import { chargerPublications } from '../api/publications'
import type { Publication } from '../api/publications'
import { useAuth } from '../auth/useAuth'
import { IllustrationEchelles } from '../components/accueil/Illustrations'
import CarteModele from '../components/accueil/CarteModele'
import { MODELES_ACCUEIL } from '../data/modelesAccueil'
import heroCasablanca from '../assets/accueil/hero-casablanca.webp'

const ATOUTS = [
  {
    icone: BookOpen,
    titre: 'Des modèles documentés',
    texte: 'Issus de publications scientifiques',
  },
  {
    icone: SlidersHorizontal,
    titre: 'Une simulation interactive',
    texte: 'Pour explorer différents scénarios',
  },
  {
    icone: Lightbulb,
    titre: 'Éclairer les décisions',
    texte: 'Comprendre les mécanismes et comparer les hypothèses',
  },
  {
    icone: Landmark,
    titre: 'Un projet soutenu par',
    texte: 'L’Académie Hassan II des Sciences et Techniques',
  },
]

const ETAPES = [
  {
    icone: MousePointer2,
    titre: 'Choisir un modèle',
    texte: 'Sélectionnez la simulation qui correspond à votre question.',
  },
  {
    icone: SlidersHorizontal,
    titre: 'Configurer les paramètres',
    texte: 'Utilisez les valeurs de référence ou explorez vos propres hypothèses.',
  },
  {
    icone: Play,
    titre: 'Lancer la simulation',
    texte: 'Le modèle calcule le scénario à partir des paramètres choisis.',
  },
  {
    icone: ChartColumn,
    titre: 'Analyser les résultats',
    texte: 'Visualisez les courbes et indicateurs, puis comparez vos scénarios.',
  },
]

export default function LandingPage() {
  const { compte } = useAuth()
  const [publications, setPublications] = useState<Publication[] | null>(null)
  const [erreurPublications, setErreurPublications] = useState(false)
  useEffect(() => {
    document.title = 'm2covid — Simulation scientifique multi-échelle'
  }, [])
  // Tenues à jour par l'administration : on les lit au serveur.
  useEffect(() => {
    let actif = true
    chargerPublications()
      .then((liste) => {
        if (actif) setPublications(liste)
      })
      .catch(() => {
        if (actif) setErreurPublications(true)
      })
    return () => {
      actif = false
    }
  }, [])

  return (
    <PageSite>
      <section className="hero-accueil relative isolate overflow-hidden">
        <img
          src={heroCasablanca}
          alt=""
          width={2172}
          height={724}
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover object-[65%_center] lg:object-center"
        />
        <div className="relative z-10 mx-auto grid max-w-[1400px] items-center gap-10 px-5 py-10 sm:px-8 sm:py-14 lg:min-h-[490px] lg:grid-cols-[minmax(0,1fr)_230px] lg:gap-14 lg:py-16">
          <div className="relative z-10">
            <p className="flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[.12em] text-white/90 uppercase sm:text-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-white/80" aria-hidden />
              Plateforme de simulation multi-échelle
            </p>
            <h1 className="mt-5 max-w-[800px] text-[38px] leading-[1.12] font-semibold tracking-[-.035em] text-white sm:text-[49px] xl:text-[56px]">
              Simuler pour comprendre.
              <br />
              Comparer pour décider.
            </h1>
            <p className="mt-6 max-w-[600px] text-base leading-relaxed text-white/95 sm:text-[17px]">
              Une plateforme scientifique pour explorer les mécanismes de propagation des maladies
              infectieuses respiratoires, évaluer différents scénarios et éclairer les décisions de
              prévention.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#modeles"
                className="bouton-relief inline-flex items-center gap-3 rounded-lg px-5 py-3 text-[15px] font-medium text-white"
              >
                Explorer nos modèles <ArrowRight size={17} aria-hidden />
              </a>
              <a
                href="#aide"
                className="inline-flex items-center rounded-lg border border-white/70 bg-white/5 px-5 py-3 text-[15px] font-medium text-white transition-colors hover:bg-white/15"
              >
                Comment ça marche
              </a>
            </div>
          </div>
          <IllustrationEchelles />
        </div>
      </section>

      <section aria-label="La plateforme en bref" className="border-b border-trait bg-surface">
        <ul className="mx-auto grid max-w-[1400px] gap-6 px-5 py-7 sm:grid-cols-2 sm:px-8 lg:grid-cols-4 lg:gap-0">
          {ATOUTS.map(({ icone: Icone, titre, texte }) => (
            <li
              key={titre}
              className="flex items-start gap-3.5 lg:px-5 lg:not-first:border-l lg:not-first:border-trait lg:first:pl-0 lg:last:pr-0"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-pale text-accent">
                <Icone size={21} strokeWidth={1.7} aria-hidden />
              </span>
              <div>
                <h2 className="text-sm font-semibold tracking-normal">{titre}</h2>
                <p className="mt-1 text-[13px] leading-snug text-encre-2">{texte}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section id="modeles" className="mx-auto max-w-[1400px] px-5 py-12 sm:px-8 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-medium tracking-[.1em] text-accent uppercase">
              Nos modèles scientifiques
            </p>
            <h2 className="mt-2 max-w-3xl text-[27px] leading-tight font-semibold tracking-tight sm:text-[31px]">
              Quatre approches complémentaires pour mieux comprendre et agir
            </h2>
          </div>
          <Link
            to="/modeles"
            className="inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline"
          >
            Voir tous les modèles <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
        {/* Quatre de front dès 1024 px, comme sur la maquette. */}
        <div className="mt-7 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {MODELES_ACCUEIL.map((modele, i) => (
            <CarteModele key={modele.id} modele={modele} numero={i + 1} />
          ))}
        </div>
      </section>

      <section id="aide" className="border-y border-trait bg-surface/80">
        <div className="mx-auto max-w-[1400px] px-5 py-11 sm:px-8 sm:py-12">
          <p className="font-mono text-xs font-medium tracking-[.1em] text-accent uppercase">
            Comment fonctionne la plateforme ?
          </p>
          <h2 className="mt-2 text-[27px] leading-tight font-semibold sm:text-[31px]">
            De votre question à vos résultats
          </h2>
          <ol className="mt-8 grid gap-7 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            {ETAPES.map(({ icone: Icone, titre, texte }, i) => (
              <li key={titre} className="relative">
                <div className="mb-4 flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-pale font-mono text-base font-medium text-accent">
                    0{i + 1}
                  </span>
                  <Icone size={25} strokeWidth={1.5} className="text-accent" aria-hidden />
                  {i < ETAPES.length - 1 && (
                    <span
                      className="ml-2 hidden flex-1 items-center text-trait-fort lg:flex"
                      aria-hidden
                    >
                      <span className="h-px flex-1 bg-trait" />
                      <ArrowRight size={17} />
                    </span>
                  )}
                </div>
                <h3 className="text-base font-semibold">{titre}</h3>
                <p className="mt-2 max-w-[280px] text-sm leading-relaxed text-encre-2">{texte}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10 flex flex-col gap-5 rounded-xl border border-trait bg-fond px-6 py-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <Monitor
                size={35}
                strokeWidth={1.5}
                className="mt-1 hidden shrink-0 text-accent sm:block"
                aria-hidden
              />
              <div>
                <h3 className="text-[23px] leading-tight font-semibold">
                  Explorez vos propres scénarios
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-encre-2">
                  {compte
                    ? 'Retrouvez vos simulations et poursuivez vos explorations depuis votre espace.'
                    : 'Demandez un accès à la plateforme. Après validation par un administrateur, vous recevrez vos identifiants de connexion.'}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              {compte ? (
                <Link
                  to="/tableau-de-bord"
                  className="btn-primaire inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-medium"
                >
                  Mon tableau de bord <ArrowRight size={16} aria-hidden />
                </Link>
              ) : (
                <>
                  <Link
                    to="/demander-acces"
                    className="btn-primaire rounded-lg px-5 py-3 text-sm font-medium"
                  >
                    Demander un accès
                  </Link>
                  <Link
                    to="/connexion"
                    className="btn-secondaire rounded-lg px-5 py-3 text-sm font-medium"
                  >
                    Se connecter
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <section id="publications" className="mx-auto max-w-[1400px] px-5 py-10 sm:px-8">
        <details className="group rounded-xl border border-trait bg-surface">
          <summary className="flex list-none items-center gap-3 px-5 py-5 [&::-webkit-details-marker]:hidden">
            <BookOpen size={23} className="shrink-0 text-accent" aria-hidden />
            <span className="flex-1">
              <span className="block text-base font-semibold">
                Les publications derrière les modèles
              </span>
              <span className="mt-0.5 block text-sm text-encre-2">
                Consultez les articles scientifiques et leurs méthodes.
              </span>
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-fond text-accent transition-transform group-open:rotate-90">
              <ArrowRight size={16} aria-hidden />
            </span>
          </summary>
          <ul className="border-t border-trait px-5">
            {(erreurPublications || publications?.length === 0) && (
              <li className="py-5 text-sm text-encre-2">
                {erreurPublications
                  ? 'Les publications n’ont pas pu être chargées. Réessayez plus tard.'
                  : 'Aucune publication pour le moment.'}
              </li>
            )}
            {!publications && !erreurPublications && (
              <li role="status" className="py-5 text-sm text-encre-2">
                Chargement des publications…
              </li>
            )}
            {publications?.map((publication) => (
              <li key={publication.id} className="py-5 not-last:border-b not-last:border-trait">
                <a
                  href={publication.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-start gap-2 text-sm font-medium text-accent hover:underline"
                >
                  {publication.title}
                  <ExternalLink size={14} className="mt-1 shrink-0" aria-hidden />
                  <span className="sr-only"> (nouvel onglet)</span>
                </a>
                <p className="mt-1 text-xs text-encre-2">
                  {publication.authors} — {publication.venue} · {publication.year}
                </p>
              </li>
            ))}
          </ul>
        </details>
      </section>
    </PageSite>
  )
}
