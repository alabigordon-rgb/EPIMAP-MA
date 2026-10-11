import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import { useAuth } from '../auth/useAuth'
import { chargerSimulationsSuivies, chargerSuivi } from '../api/suivi'
import type { PageSimulationsSuivies, StatutSuivi, Suivi } from '../api/suivi'
import type { Portee } from '../api/types'
import { FICHE_PAR_ID } from '../catalogue'
import { nomPublic } from '../data/modelesAccueil'
import { compact, horodatage, nombre } from '../utils/format'

const STATUT: Record<StatutSuivi, { label: string; classe: string }> = {
  en_attente: { label: 'En attente', classe: 'bg-fond-creux text-encre-2' },
  en_cours: { label: 'En cours', classe: 'bg-accent-pale text-accent' },
  terminee: { label: 'Terminée', classe: 'bg-fond-creux text-encre-2' },
  refusee: { label: 'Paramètres refusés', classe: 'bg-or-pale text-or' },
  echouee: { label: 'Échec', classe: 'bg-rouge-pale text-rouge' },
}

function nomModele(portee: Portee | string) {
  const fiche = FICHE_PAR_ID[portee]
  return fiche ? nomPublic(fiche) : portee || '—'
}

function Chiffre({ label, valeur }: { label: string; valeur: number }) {
  return (
    <div className="rounded-xl border border-trait bg-surface p-4">
      <div className="font-mono text-[11px] tracking-[0.1em] text-encre-3 uppercase">{label}</div>
      <div className="mt-1.5 text-[24px] font-semibold tabular-nums">{nombre(valeur)}</div>
    </div>
  )
}

const cellule = 'px-3 py-2 text-left'
const entete = `${cellule} font-mono text-[11px] font-normal tracking-wide text-encre-3 uppercase`

/** Ce que calcule la plateforme : la file en cours, puis l'historique de tous les comptes. */
export default function SuiviPage() {
  const { compte } = useAuth()
  const [suivi, setSuivi] = useState<Suivi | null>(null)
  const [page, setPage] = useState<PageSimulationsSuivies | null>(null)
  const [erreur, setErreur] = useState('')
  const [chargement, setChargement] = useState(false)

  async function charger(suite = false) {
    setChargement(true)
    setErreur('')
    try {
      if (suite) {
        const p = await chargerSimulationsSuivies(page?.next_offset ?? 0)
        // Des simulations enregistrées entre-temps décalent les pages : pas de doublon.
        setPage((prev) => ({
          ...p,
          items: [
            ...(prev?.items ?? []),
            ...p.items.filter((s) => !prev?.items.some((vue) => vue.id === s.id)),
          ],
        }))
      } else {
        const [s, p] = await Promise.all([chargerSuivi(), chargerSimulationsSuivies()])
        setSuivi(s)
        setPage(p)
      }
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Chargement impossible.')
    } finally {
      setChargement(false)
    }
  }

  useEffect(() => {
    let actif = true
    Promise.all([chargerSuivi(), chargerSimulationsSuivies()])
      .then(([s, p]) => {
        if (!actif) return
        setSuivi(s)
        setPage(p)
      })
      .catch((e) => {
        if (actif) setErreur(e.message)
      })
    return () => {
      actif = false
    }
  }, [])

  const parModele = Object.entries(suivi?.by_scope ?? {}).sort((a, b) => b[1] - a[1])
  const plusGrand = Math.max(1, ...parModele.map(([, n]) => n))

  return (
    <AppShell titre="Suivi des simulations">
      <div className="mx-auto max-w-5xl px-5 py-8">
        <p className="text-sm font-medium text-accent">Administration · {compte?.nom}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-semibold">Suivi des simulations</h1>
          <button
            onClick={() => void charger()}
            disabled={chargement}
            className="btn-secondaire inline-flex items-center gap-2 rounded-lg px-3 py-2"
          >
            <RefreshCw size={16} className={chargement ? 'animate-spin' : ''} />
            Actualiser
          </button>
        </div>
        <p className="mt-3 max-w-2xl text-encre-2">
          Les calculs en cours sur la plateforme, puis les simulations enregistrées par tous les
          comptes. Le contenu des scénarios reste privé à chacun.
        </p>

        {erreur && (
          <p role="alert" className="mt-5 text-rouge">
            {erreur}
          </p>
        )}
        {!suivi && !erreur && (
          <p role="status" className="mt-8">
            Chargement du suivi…
          </p>
        )}

        {suivi && (
          <>
            <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Chiffre
                label="En cours"
                valeur={suivi.jobs.filter((t) => t.status === 'en_cours').length}
              />
              <Chiffre
                label="En attente"
                valeur={suivi.jobs.filter((t) => t.status === 'en_attente').length}
              />
              <Chiffre label="Enregistrées" valeur={suivi.total} />
              <Chiffre label="7 derniers jours" valeur={suivi.last_7_days} />
            </div>

            <section className="mt-10">
              <h2 className="text-[19px] font-semibold tracking-tight">File de calcul</h2>
              <p className="mt-1 text-[14px] text-encre-2">
                Les calculs terminés y restent quinze minutes, échecs compris ; l'historique
                ci-dessous ne garde que les réussites.
              </p>
              {suivi.jobs.length === 0 ? (
                <p className="mt-4 rounded-xl border border-trait bg-surface p-6 text-center text-encre-2">
                  Aucun calcul dans la file.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-xl border border-trait bg-surface">
                  <table className="w-full text-[14px]">
                    <thead className="bg-fond">
                      <tr>
                        <th className={entete}>Déposé</th>
                        <th className={entete}>Compte</th>
                        <th className={entete}>Modèle</th>
                        <th className={entete}>Statut</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...suivi.jobs].reverse().map((t) => (
                        <tr key={t.job_id} className="border-t border-trait">
                          <td className={`${cellule} whitespace-nowrap tabular-nums`}>
                            {horodatage.format(new Date(t.submitted_at))}
                          </td>
                          <td className={`${cellule} whitespace-nowrap`}>{t.user_email ?? '—'}</td>
                          <td className={cellule}>{nomModele(t.scope)}</td>
                          <td className={cellule}>
                            <span
                              className={`inline-block rounded-md px-2 py-0.5 text-[12.5px] font-medium whitespace-nowrap ${STATUT[t.status].classe}`}
                            >
                              {STATUT[t.status].label}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {parModele.length > 0 && (
              <section className="mt-10">
                <h2 className="text-[19px] font-semibold tracking-tight">Par modèle</h2>
                <p className="mt-1 text-[14px] text-encre-2">
                  {nombre(suivi.total)} simulations enregistrées par {nombre(suivi.accounts)} compte
                  {suivi.accounts > 1 ? 's' : ''}.
                </p>
                <ul className="mt-4 space-y-2.5 rounded-xl border border-trait bg-surface p-5">
                  {parModele.map(([portee, n]) => (
                    <li
                      key={portee}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_auto]"
                    >
                      <span className="text-[14px]">{nomModele(portee)}</span>
                      <span className="order-last col-span-2 h-2 rounded-full bg-fond-creux sm:order-none sm:col-span-1">
                        <span
                          className="block h-2 rounded-full bg-accent"
                          style={{ width: `${(100 * n) / plusGrand}%` }}
                        />
                      </span>
                      <span className="text-right font-mono text-[13px] tabular-nums">
                        {nombre(n)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {page && (
          <section className="mt-10">
            <h2 className="text-[19px] font-semibold tracking-tight">Dernières simulations</h2>
            {page.items.length === 0 ? (
              <p className="mt-4 rounded-xl border border-trait bg-surface p-6 text-center text-encre-2">
                Aucune simulation enregistrée pour le moment.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-xl border border-trait bg-surface">
                <table className="w-full text-[14px]">
                  <thead className="bg-fond">
                    <tr>
                      <th className={entete}>Date</th>
                      <th className={entete}>Compte</th>
                      <th className={entete}>Modèle</th>
                      <th className={entete}>Scénario</th>
                      <th className={`${entete} text-right`}>Pic</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((s) => (
                      <tr key={s.id} className="border-t border-trait">
                        <td className={`${cellule} whitespace-nowrap tabular-nums`}>
                          {horodatage.format(new Date(s.created_at))}
                        </td>
                        <td className={cellule}>
                          <div>{s.user_name}</div>
                          <div className="font-mono text-[12px] whitespace-nowrap text-encre-3">
                            {s.user_email}
                          </div>
                        </td>
                        <td className={cellule}>{nomModele(s.scope)}</td>
                        <td className={`${cellule} text-encre-2`}>
                          {s.contact_set_label} · {s.context_label}
                        </td>
                        <td
                          className={`${cellule} text-right font-medium whitespace-nowrap tabular-nums`}
                        >
                          {s.peak_infectious == null ? '—' : compact(s.peak_infectious)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {page.next_offset != null && (
              <button
                onClick={() => void charger(true)}
                disabled={chargement}
                className="btn-secondaire mt-4 rounded-lg px-4 py-2"
              >
                {chargement ? 'Chargement…' : 'Afficher les simulations précédentes'}
              </button>
            )}
          </section>
        )}
      </div>
    </AppShell>
  )
}
