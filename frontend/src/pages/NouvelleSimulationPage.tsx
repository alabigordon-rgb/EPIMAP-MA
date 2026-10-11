import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import { Formule } from '../components/Infographie'
import { IllustrationModele } from '../components/accueil/Illustrations'
import { OPTIONS } from '../catalogue'
import { MODELES_ACCUEIL, nomPublic } from '../data/modelesAccueil'
import { useDisponibilite } from '../api/modeles'

/** Rang de l'option parmi les axes de l'accueil ; les autres options viennent après. */
function rang(id: string): number {
  const i = MODELES_ACCUEIL.findIndex((m) => m.option === id)
  return i < 0 ? MODELES_ACCUEIL.length : i
}

/** Les axes de l'accueil d'abord, dans leur ordre ; le tri stable garde le reste du catalogue. */
const MODELES = [...OPTIONS].sort((a, b) => rang(a.id) - rang(b.id))

/**
 * Premier écran d'une nouvelle simulation : choisir le modèle.
 *
 * Chaque carte mène à la page du modèle, où son infographie précède ses
 * paramètres. Seules les options proposées aujourd'hui apparaissent.
 */
export default function NouvelleSimulationPage() {
  const disponibilite = useDisponibilite()
  return (
    <AppShell titre="Nouvelle simulation" masquerNouvelleSimulation>
      <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight">
          Nouvelle simulation
        </h1>
        <p className="mt-1 max-w-2xl text-[15px] text-encre-2">
          Choisissez le modèle à lancer. Sa page montre ce qu’il calcule — objectif, entrées,
          équations, sorties — avant ses paramètres.
        </p>

        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODELES.map((fiche) => {
            const axe = MODELES_ACCUEIL.find((m) => m.option === fiche.id)
            const ouvert = disponibilite?.[fiche.id] !== false
            const contenu = (
              <>
                <span className="font-mono text-[11px] tracking-wide text-encre-3 uppercase">
                  {fiche.trajectoire ? 'trajectoire dans le temps' : 'calcul à un instant'}
                </span>
                {/* Deux lignes réservées : les illustrations d'une même rangée restent alignées. */}
                <span className="mt-1 min-h-[2.75em] text-[17px] leading-snug font-semibold">
                  {nomPublic(fiche)}
                </span>
                <div className="mt-3">
                  {axe ? (
                    <IllustrationModele modele={axe.id} />
                  ) : (
                    // Pas d'illustration fournie : ses équations en tiennent lieu, dans
                    // le même cadre, pour que la grille reste régulière.
                    <figure className="m-0 overflow-hidden rounded-lg border border-trait/60 bg-surface">
                      <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 bg-encre px-4 text-center text-white">
                        {fiche.infographie.equations.map((equation) => (
                          <p key={equation} className="font-serif text-[14px] leading-snug italic">
                            <Formule texte={equation} />
                          </p>
                        ))}
                      </div>
                      <figcaption className="border-t border-trait/50 px-2 py-1 text-right text-[10px] text-encre-3">
                        Équations du modèle
                      </figcaption>
                    </figure>
                  )}
                </div>
                <span className="mt-3 flex-1 text-[14px] leading-snug text-encre-2">
                  {fiche.resume}
                </span>
                {ouvert ? (
                  <span className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-medium text-accent">
                    Voir le modèle
                    <ArrowRight
                      size={15}
                      className="transition-transform group-hover:translate-x-0.5"
                    />
                  </span>
                ) : (
                  <span className="mt-4 text-[14px] font-medium text-encre-3">
                    Momentanément indisponible
                  </span>
                )}
              </>
            )
            return (
              <li key={fiche.id}>
                {ouvert ? (
                  <Link
                    to={`/nouvelle-simulation/${fiche.id}`}
                    className="carte-interactive group flex h-full flex-col rounded-xl border border-trait bg-surface p-5"
                  >
                    {contenu}
                  </Link>
                ) : (
                  // Désactivé par l'administration : la carte reste, sans mener nulle part.
                  <div
                    aria-disabled="true"
                    className="flex h-full flex-col rounded-xl border border-trait bg-surface p-5 opacity-60"
                  >
                    {contenu}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </AppShell>
  )
}
