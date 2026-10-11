import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import { OPTIONS } from '../catalogue'

/**
 * Premier écran d'une nouvelle simulation : choisir le modèle.
 *
 * Chaque carte mène à la page du modèle, où son infographie précède ses
 * paramètres. Seules les options proposées aujourd'hui apparaissent.
 */
export default function NouvelleSimulationPage() {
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

        <ul className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {OPTIONS.map((fiche) => (
            <li key={fiche.id}>
              <Link
                to={`/nouvelle-simulation/${fiche.id}`}
                className="carte-interactive group flex h-full flex-col rounded-xl border border-trait bg-surface p-5"
              >
                <span className="font-mono text-[11px] tracking-wide text-encre-3 uppercase">
                  {fiche.trajectoire ? 'trajectoire dans le temps' : 'calcul à un instant'}
                </span>
                <span className="mt-1 text-[17px] leading-snug font-semibold">{fiche.nom}</span>
                <span className="mt-1.5 flex-1 text-[14px] leading-snug text-encre-2">
                  {fiche.resume}
                </span>
                <span className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-medium text-accent">
                  Voir le modèle
                  <ArrowRight
                    size={15}
                    className="transition-transform group-hover:translate-x-0.5"
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </AppShell>
  )
}
