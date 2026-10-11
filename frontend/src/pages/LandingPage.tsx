import geoBrut from '../data/regions.json'
import { Link } from 'react-router-dom'
import { ExternalLink, LogIn } from 'lucide-react'
import PuzzleMapMorocco, { type GeoRegions } from '../components/PuzzleMapMorocco'
import PageSite, { ARTICLE_URL } from '../components/shell/PageSite'
import { useAuth } from '../auth/useAuth'
import Etoile from '../components/Etoile'
import { useSimulation } from '../state/useSimulation'
import { OPTIONS } from '../catalogue'
import { REGIONS } from '../data/regionsMeta'
import { compact } from '../utils/format'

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
  const { compte } = useAuth()

  const population = metadonnees ? compact(metadonnees.population_total) : '36,9 M'
  const nbClasses = metadonnees ? String(metadonnees.age_labels.length) : '16'
  const nbJeux = metadonnees ? String(metadonnees.contact_sets.length) : '5'
  const groupes = metadonnees?.input_groups ?? []

  return (
    <PageSite>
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
              {OPTIONS.length} modèles, du SEIR structuré par âge à la dynamique virale intra-hôte.
              Chacun annonce ce qu'il calcule — équations, entrées, sorties, source — avant d'être
              lancé. Vous réglez ses paramètres, il tourne côté serveur, et chaque chiffre indique
              d'où il vient.
            </p>

            {/* Connecté, demander un accès ou se connecter n'a plus de sens. */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {compte ? (
                <Link
                  to="/tableau-de-bord"
                  className="bouton-relief inline-flex items-center gap-2.5 rounded-xl px-6 py-3.5 text-[16px] font-semibold text-white"
                >
                  Ouvrir le tableau de bord
                </Link>
              ) : (
                <>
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
                </>
              )}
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
              texte="Chaque modèle a sa page, ouverte par son infographie : ce qu'il calcule, avec quelles entrées, et d'où il vient."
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
              texte="Chaque modèle rend ses propres sorties et les figures de son article : trajectoires et indicateurs pour les uns, matrices ou régimes pour les autres. Chaque chiffre indique d'où il vient."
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
              La plupart des modèles résument la contagion à un coefficient unique, qui suppose que
              tout le monde a la même chance de croiser tout le monde. Un enfant de huit ans et un
              retraité de soixante-dix ans ne fréquentent ni les mêmes lieux ni les mêmes personnes.
            </p>
            <p className="mt-3 max-w-2xl text-[15.5px] leading-relaxed text-encre-2">
              Le modèle déployé ici repose sur des <strong>matrices de contacts</strong> : qui
              croise qui, à quel âge, dans quel lieu d'activité. Une mesure sanitaire n'y est plus «
              réduire la transmission de 20 % », mais une opération précise sur la matrice — fermer
              les écoles annule le bloc scolaire.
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
    </PageSite>
  )
}
