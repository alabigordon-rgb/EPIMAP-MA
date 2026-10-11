import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import { useAuth } from '../auth/useAuth'
import { changerDisponibilite, chargerDisponibilite } from '../api/modeles'
import type { Disponibilite } from '../api/modeles'
import type { Portee } from '../api/types'
import { OPTIONS } from '../catalogue'
import { nomPublic } from '../data/modelesAccueil'

/** Ouvrir ou fermer chaque modèle proposé aux utilisateurs. */
export default function ModelesAdminPage() {
  const { compte } = useAuth()
  const [disponibilite, setDisponibilite] = useState<Disponibilite | null>(null)
  const [enCours, setEnCours] = useState<Portee | null>(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    let actif = true
    chargerDisponibilite()
      .then((d) => {
        if (actif) setDisponibilite(d)
      })
      .catch((e) => {
        if (actif) setErreur(e.message)
      })
    return () => {
      actif = false
    }
  }, [])

  async function basculer(portee: Portee, ouvert: boolean) {
    setEnCours(portee)
    setErreur('')
    try {
      setDisponibilite(await changerDisponibilite(portee, ouvert))
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Modification impossible.')
    } finally {
      setEnCours(null)
    }
  }

  return (
    <AppShell titre="Modèles et paramètres">
      <div className="mx-auto max-w-5xl px-5 py-8">
        <p className="text-sm font-medium text-accent">Administration · {compte?.nom}</p>
        <h1 className="mt-2 text-3xl font-semibold">Modèles et paramètres</h1>
        <p className="mt-3 max-w-2xl text-encre-2">
          Choisissez les modèles que les utilisateurs peuvent lancer. Un modèle désactivé reste
          décrit dans le catalogue public, mais le serveur refuse toute nouvelle simulation tant
          qu’il n’est pas réactivé ; les résultats déjà enregistrés restent consultables.
        </p>

        {erreur && (
          <p role="alert" className="mt-5 text-rouge">
            {erreur}
          </p>
        )}
        {!disponibilite && !erreur && (
          <p role="status" className="mt-8">
            Chargement des modèles…
          </p>
        )}

        {disponibilite && (
          <ul className="mt-8 divide-y divide-trait overflow-hidden rounded-xl border border-trait bg-surface">
            {OPTIONS.map((fiche) => {
              const ouvert = disponibilite[fiche.id] !== false
              return (
                <li
                  key={fiche.id}
                  className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[16.5px] font-semibold">{nomPublic(fiche)}</h2>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[12.5px] font-medium ${
                          ouvert ? 'bg-accent-pale text-accent' : 'bg-rouge-pale text-rouge'
                        }`}
                      >
                        {ouvert ? 'Proposé' : 'Désactivé'}
                      </span>
                    </div>
                    <p className="mt-1 max-w-2xl text-[14px] text-encre-2">{fiche.resume}</p>
                    <Link
                      to={`/modeles/${fiche.id}`}
                      className="mt-1.5 inline-flex items-center gap-1 text-[13.5px] font-medium text-accent hover:underline"
                    >
                      Voir la fiche <ArrowRight size={13} aria-hidden />
                    </Link>
                  </div>
                  <button
                    onClick={() => void basculer(fiche.id, !ouvert)}
                    disabled={enCours !== null}
                    className={`shrink-0 rounded-lg px-4 py-2 text-[14px] font-medium ${
                      ouvert ? 'btn-secondaire' : 'btn-primaire'
                    }`}
                  >
                    {enCours === fiche.id ? 'Enregistrement…' : ouvert ? 'Désactiver' : 'Réactiver'}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </AppShell>
  )
}
