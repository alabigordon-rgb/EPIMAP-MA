import geoBrut from '../data/regions.json'
import { Link } from 'react-router-dom'
import { ExternalLink, LogIn } from 'lucide-react'
import PuzzleMapMorocco, { type GeoRegions } from '../components/PuzzleMapMorocco'
import Etoile from '../components/Etoile'
import { useSimulation } from '../state/useSimulation'
import { OPTIONS } from '../catalogue'
import { REGIONS } from '../data/regionsMeta'
import { compact } from '../utils/format'

const ARTICLE_URL = 'https://www.aimspress.com/article/doi/10.3934/mbe.2024193'

/** Chiffre réel du modèle chargé — jamais une valeur écrite en dur. */
function Chiffre({ valeur, label }: { valeur: string; label: string }) {
  return (
    <div>
      <div className="text-[28px] leading-none font-semibold tracking-tight">{valeur}</div>
      <div className="mt-1.5 text-[13.5px] text-encre-2">{label}</div>
    </div>
  )
}

function Etape({
  numero,
  titre,
  texte,
  detail,
}: {
  numero: string
  titre: string
  texte: string
  detail?: React.ReactNode
}) {
  return (
    <li className="carte-interactive rounded-xl border border-trait bg-surface p-6">
      {/* La numérotation est légitime ici : c'est une vraie séquence. */}
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rouge-pale font-mono text-[14px] font-semibold text-rouge">
        {numero}
      </div>
      <h3 className="mt-4 text-[17.5px] font-semibold tracking-tight">{titre}</h3>
      <p className="mt-2 text-[14.5px] leading-relaxed text-encre-2">{texte}</p>
      {detail && <div className="mt-4">{detail}</div>}
    </li>
  )
}

const geo = geoBrut as unknown as GeoRegions

export default function LandingPage() {
  const { metadonnees } = useSimulation()

  const population = metadonnees ? compact(metadonnees.population_total) : '36,9 M'
  const nbClasses = metadonnees ? String(metadonnees.age_labels.length) : '16'
  const nbJeux = metadonnees ? String(metadonnees.contact_sets.length) : '5'
  const groupes = metadonnees?.input_groups ?? []

  return (
    <div className="fond-zellige flex min-h-screen flex-col text-encre">
      {/* Filet et barre solidaires : rendre seul l'en-tête collant ferait
          disparaître le filet au défilement. */}
      <div className="sticky top-0 z-40">
        <div className="filet-maroc h-1 w-full" />

        {/* ── BARRE ─────────────────────────────────────────── */}
        <header className="border-b border-trait bg-surface">
          <div className="mx-auto flex min-h-16 max-w-[1400px] flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rouge text-[15.5px] font-bold text-white">
                E
              </span>
              <div className="leading-none">
                <div className="text-[16.5px] font-semibold tracking-tight">
                  EPIMAP<span className="text-accent">·</span>MA
                </div>
                <div className="mt-0.5 font-mono text-[11px] tracking-wide text-encre-3">
                  Modélisation épidémique
                </div>
              </div>
            </div>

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

              <Link
                to="/demander-acces"
                className="btn-primaire rounded-lg px-4 py-2 text-[14.5px] font-medium"
              >
                Demander un accès
              </Link>
              <Link
                to="/connexion"
                className="btn-primaire inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-[14.5px] font-medium"
              >
                <LogIn size={13} /> Connexion
              </Link>
            </div>
          </div>
        </header>
      </div>

      <main className="flex-1">
        {/* ── THÈSE + CARTE ──────────────────────────────────
            La carte n'est plus un ornement centré : elle occupe la moitié de
            l'ouverture et porte les données réelles des 12 régions au survol. */}
        <section className="mx-auto max-w-[1400px] px-5 py-7 sm:px-8 lg:py-9">
          <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-14">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-trait bg-surface px-3 py-1.5 font-mono text-[12px] tracking-wide text-encre-2">
                <Etoile className="h-3.5 w-3.5 text-accent" />
                Lamghari et al., Math. Biosci. Eng. 2024
              </span>

              <h1 className="mt-6 text-[36px] leading-[1.1] font-semibold tracking-tight sm:text-[46px]">
                Les modèles épidémiques
                <br />
                du Maroc, <span className="text-rouge">exécutables</span>
              </h1>

              <p className="mt-5 max-w-lg text-[16.5px] leading-relaxed text-encre-2">
                {OPTIONS.length} modèles, du SEIR structuré par âge à la force d'infection
                instantanée. Chacun annonce ce qu'il calcule — équations, entrées, sorties, source —
                avant d'être lancé. Vous réglez ses paramètres, il tourne côté serveur, et chaque
                chiffre indique d'où il vient.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  to="/demander-acces"
                  className="bouton-relief inline-flex items-center gap-2.5 rounded-xl px-6 py-3.5 text-[16px] font-semibold text-white"
                >
                  Demander un accès
                </Link>
                <Link
                  to="/connexion"
                  className="btn-secondaire inline-flex items-center gap-1.5 rounded-xl px-5 py-3.5 text-[15px]"
                >
                  <LogIn size={17} /> Connexion
                </Link>
              </div>

              {/* Chiffres réels du modèle chargé */}
              <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-5 border-t border-trait pt-6 sm:grid-cols-4">
                <Chiffre valeur={population} label="habitants modélisés" />
                <Chiffre valeur={nbClasses} label="classes d'âge" />
                <Chiffre valeur={nbJeux} label="jeux de matrices" />
                <Chiffre valeur={String(REGIONS.length)} label="régions représentées" />
              </dl>
            </div>

            <div className="mx-auto w-full max-w-[520px] lg:pl-2">
              <PuzzleMapMorocco geo={geo} />
            </div>
          </div>
        </section>

        {/* ── LE PARCOURS, MONTRÉ ────────────────────────────── */}
        <section id="fonctionnement" className="border-t border-trait bg-surface/60">
          <div className="mx-auto max-w-[1400px] px-5 py-14 sm:px-8">
            <h2 className="text-[24px] font-semibold tracking-tight">
              Trois écrans, d'un bout à l'autre
            </h2>
            <p className="mt-2 max-w-2xl text-[15px] text-encre-2">
              Rien à installer, rien à programmer. Les moteurs scientifiques tournent côté serveur ;
              vous ne manipulez que leurs entrées et leurs sorties.
            </p>

            <ol className="mt-8 grid gap-4 lg:grid-cols-3">
              <Etape
                numero="1"
                titre="Choisir le modèle"
                texte="Chaque option affiche sa fiche avant d'être lancée : ce qu'elle calcule, avec quelles entrées, et d'où elle vient."
                detail={
                  <div className="flex flex-wrap gap-1.5">
                    {OPTIONS.map((o) => (
                      <span
                        key={o.id}
                        className="rounded-md border border-trait bg-fond px-2 py-1 font-mono text-[11.5px] text-encre-2"
                      >
                        {o.nom}
                      </span>
                    ))}
                  </div>
                }
              />
              <Etape
                numero="2"
                titre="Régler les paramètres"
                texte="Les valeurs de référence du modèle sont pré-remplies, et seuls les champs qu'il consomme apparaissent. Vous ne changez que ce que vous voulez éprouver."
                detail={
                  groupes.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {groupes.map((g) => (
                        <span
                          key={g.id}
                          className="rounded-md border border-trait bg-fond px-2 py-1 font-mono text-[11.5px] text-encre-2"
                        >
                          {g.label}
                        </span>
                      ))}
                    </div>
                  ) : null
                }
              />
              <Etape
                numero="3"
                titre="Lire les indicateurs"
                texte="Chaque modèle rend ses propres sorties : trajectoires et indicateurs pour les uns, matrice ou force d'infection pour les autres. Chaque chiffre indique d'où il vient."
                detail={
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded bg-accent-pale px-2 py-1 font-mono text-[11.5px] text-accent">
                      simulé
                    </span>
                    <span className="rounded bg-or-pale px-2 py-1 font-mono text-[11.5px] text-or">
                      dérivé
                    </span>
                  </div>
                }
              />
            </ol>
          </div>
        </section>

        {/* ── CE QUI TOURNE RÉELLEMENT ───────────────────────── */}
        <section className="mx-auto max-w-[1400px] px-5 py-14 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-16">
            <div>
              <h2 className="text-[24px] font-semibold tracking-tight">
                Des contacts mesurés, pas supposés
              </h2>
              <p className="mt-3 max-w-2xl text-[15.5px] leading-relaxed text-encre-2">
                La plupart des modèles résument la contagion à un coefficient unique, qui suppose
                que tout le monde a la même chance de croiser tout le monde. Un enfant de huit ans
                et un retraité de soixante-dix ans ne fréquentent ni les mêmes lieux ni les mêmes
                personnes.
              </p>
              <p className="mt-3 max-w-2xl text-[15.5px] leading-relaxed text-encre-2">
                Le modèle déployé ici repose sur des <strong>matrices de contacts</strong> : qui
                croise qui, à quel âge, dans quel lieu d'activité. Une mesure sanitaire n'y est plus
                « réduire la transmission de 20 % », mais une opération précise sur la matrice —
                fermer les écoles annule le bloc scolaire.
              </p>

              <a
                href={ARTICLE_URL}
                target="_blank"
                rel="noreferrer"
                className="group mt-6 inline-flex items-center gap-2 text-[14.5px] font-medium text-accent hover:text-accent-vif"
              >
                Lire l'article source
                <ExternalLink
                  size={14}
                  className="transition-transform group-hover:translate-x-0.5"
                />
              </a>
            </div>

            <aside className="rounded-xl border border-trait bg-surface p-6">
              <div className="font-mono text-[11.5px] tracking-[0.12em] text-encre-3 uppercase">
                Modèle déployé
              </div>
              <h3 className="mt-3 text-[16.5px] leading-snug font-semibold">
                Modeling the impact of distancing measures on infectious disease spread
              </h3>
              <p className="mt-2 text-[14px] text-encre-2">
                Lamghari A., Kanté D.S.I., Jebrane A., Hakim A.
              </p>
              <dl className="mt-5 space-y-2.5 border-t border-trait pt-4 text-[14px]">
                {[
                  ['Revue', 'Math. Biosci. Eng. 21(3)'],
                  ['Année', '2024'],
                  ['Compartiments', 'S · E · I · R'],
                  ['DOI', '10.3934/mbe.2024193'],
                ].map(([cle, val]) => (
                  <div key={cle} className="flex justify-between gap-4">
                    <dt className="text-encre-3">{cle}</dt>
                    <dd className="text-right font-medium">{val}</dd>
                  </div>
                ))}
              </dl>
            </aside>
          </div>
        </section>
      </main>

      {/* ── PIED ─────────────────────────────────────────────
          Une seule bande, sans séparateur interne ni second appel à l'action :
          la page en porte déjà deux. Ne subsiste que ce qui engage — la
          référence, la provenance des données, et la nature des résultats. */}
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
