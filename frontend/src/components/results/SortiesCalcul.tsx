import type {
  Portee,
  ResultatSansTrajectoire,
  SortiesLambda,
  SortiesFoule as DonneesFoule,
  SortiesMatrice,
  SortiesReseau,
  SortiesViral as DonneesViral,
  ViralDynamicsRequest,
} from '../../api/types'
import { compact, nombre } from '../../utils/format'
import { RAMPE, RAMPE_SOMBRE_DES, RETRAIT, SERIE } from '../../viz/palette'
import { Bloc, Chiffre } from './Blocs'
import SortiesFoule from './SortiesFoule'
import SortiesViral from './SortiesViral'

/**
 * Les sorties des options qui ne déroulent pas une épidémie SEIR.
 *
 * Pas les indicateurs d'une épidémie : la matrice de contacts et la force
 * d'infection n'ont pas d'axe temporel, le mode réseau compare des scénarios,
 * et la dynamique virale suit un hôte. Ce qui est montré, ce sont leurs
 * sorties propres.
 */

/** Index dans la rampe séquentielle, pour une valeur rapportée au maximum. */
function palier(valeur: number, max: number): number {
  if (max <= 0) return 0
  return Math.min(RAMPE.length - 1, Math.round((valeur / max) * (RAMPE.length - 1)))
}

/* ── Matrice de contacts ─────────────────────────────────────────────────── */

function SortiesDeMatrice({ o }: { o: SortiesMatrice }) {
  const max = o.max_value
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Chiffre label="Contacts au total" valeur={nombre(o.total)} sous="somme de la matrice" />
        <Chiffre
          label="Moyenne par classe"
          valeur={o.moyenne_contacts.toFixed(1).replace('.', ',')}
          sous="contacts quotidiens"
        />
        <Chiffre label="Classe la plus exposée" valeur={o.classe_la_plus_exposee} sous="ans" />
        {o.comparaison && (
          <Chiffre
            label="Réduction"
            valeur={`${o.comparaison.reduction_totale_percent.toFixed(1).replace('.', ',')} %`}
            sous={`vs ${o.comparaison.reference_label}`}
          />
        )}
      </div>

      <Bloc
        titre="Matrice 16 × 16"
        sous="Nombre moyen de contacts quotidiens entre une personne de la classe en ligne et les personnes de la classe en colonne."
      >
        <div className="overflow-x-auto" tabIndex={0} aria-label="Tableau défilant horizontalement">
          <table className="border-collapse text-[11px]">
            <thead>
              <tr>
                <th className="sticky left-0 bg-surface px-1.5 py-1 text-left font-mono text-encre-3">
                  ans
                </th>
                {o.age_labels.map((a) => (
                  <th key={a} className="px-1 py-1 font-mono font-normal text-encre-3">
                    {a}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {o.matrix.map((ligne, i) => (
                <tr key={o.age_labels[i]}>
                  <th className="sticky left-0 bg-surface px-1.5 py-1 text-left font-mono font-normal text-encre-3">
                    {o.age_labels[i]}
                  </th>
                  {ligne.map((v, j) => (
                    <td
                      key={o.age_labels[j]}
                      title={`${o.age_labels[i]} → ${o.age_labels[j]} : ${v.toFixed(3)}`}
                      className="px-1 py-1 text-center text-encre"
                      style={{
                        backgroundColor: RAMPE[palier(v, max)],
                        // Sur les bleus les plus sombres, l'encre ne se lit plus.
                        color: palier(v, max) >= RAMPE_SOMBRE_DES ? '#ffffff' : undefined,
                      }}
                    >
                      {v >= 0.05 ? v.toFixed(1).replace('.', ',') : ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bloc>

      <Bloc titre="Contacts par classe d'âge" sous="Somme de chaque ligne de la matrice.">
        <table className="w-full border-collapse text-[14px]">
          <thead className="bg-fond-creux">
            <tr className="font-mono text-[11.5px] tracking-wide text-encre-2 uppercase">
              <th className="px-3 py-2 text-left">Classe</th>
              <th className="px-3 py-2 text-right">Contacts / jour</th>
              {o.comparaison && <th className="px-3 py-2 text-right">Référence</th>}
              {o.comparaison && <th className="px-3 py-2 text-right">Réduction</th>}
            </tr>
          </thead>
          <tbody>
            {o.age_labels.map((age, i) => (
              <tr key={age} className="border-t border-trait">
                <td className="px-3 py-1.5">{age}</td>
                <td className="px-3 py-1.5 text-right">
                  {o.contacts_par_age[i].toFixed(2).replace('.', ',')}
                </td>
                {o.comparaison && (
                  <td className="px-3 py-1.5 text-right text-encre-2">
                    {o.comparaison.contacts_par_age[i].toFixed(2).replace('.', ',')}
                  </td>
                )}
                {o.comparaison && (
                  <td className="px-3 py-1.5 text-right text-encre-2">
                    {o.comparaison.reduction_par_age_percent[i].toFixed(1).replace('.', ',')} %
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Bloc>
    </>
  )
}

/* ── Force d'infection ───────────────────────────────────────────────────── */

function SortiesDeLambda({ o }: { o: SortiesLambda }) {
  const max = Math.max(o.lambda_max, ...o.comparaison.lambda_par_age)
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Chiffre label="λ maximal" valeur={o.lambda_max.toFixed(5).replace('.', ',')} />
        <Chiffre label="λ moyen" valeur={o.lambda_moyenne.toFixed(5).replace('.', ',')} />
        <Chiffre label="Classe la plus exposée" valeur={o.classe_la_plus_exposee} sous="ans" />
      </div>

      <Bloc
        titre="Force d'infection par classe d'âge"
        sous={`Comparée au jeu « ${o.comparaison.contact_set_label} », à prévalence identique.`}
      >
        <table className="w-full border-collapse text-[14px]">
          <thead className="bg-fond-creux">
            <tr className="font-mono text-[11.5px] tracking-wide text-encre-2 uppercase">
              <th className="px-3 py-2 text-left">Classe</th>
              <th className="px-3 py-2">λ</th>
              <th className="px-3 py-2 text-right">λ comparé</th>
              <th className="px-3 py-2 text-right">Écart</th>
            </tr>
          </thead>
          <tbody>
            {o.age_labels.map((age, i) => {
              const v = o.lambda_par_age[i]
              return (
                <tr key={age} className="border-t border-trait">
                  <td className="px-3 py-1.5">{age}</td>
                  <td className="px-3 py-1.5">
                    {/* Une barre plutôt qu'un graphique : la lecture est la
                        même, sans axe ni légende à interpréter. */}
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 rounded-sm"
                        style={{
                          width: `${max > 0 ? (v / max) * 100 : 0}%`,
                          minWidth: v > 0 ? 2 : 0,
                          backgroundColor: age === o.classe_la_plus_exposee ? SERIE.I : RETRAIT,
                        }}
                      />
                      <span className="shrink-0 font-mono text-[12.5px] text-encre-2">
                        {v.toFixed(5).replace('.', ',')}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-1.5 text-right font-mono text-[12.5px] text-encre-2">
                    {o.comparaison.lambda_par_age[i].toFixed(5).replace('.', ',')}
                  </td>
                  <td className="px-3 py-1.5 text-right text-encre-2">
                    {o.comparaison.ecart_par_age_percent[i].toFixed(1).replace('.', ',')} %
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Bloc>
    </>
  )
}

/* ── Réseau des contextes sociaux ────────────────────────────────────────── */

function SortiesDeReseau({ o }: { o: SortiesReseau }) {
  const reference = o.scenarios.find((s) => s.reference)
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Chiffre label="Scénarios comparés" valeur={String(o.scenarios.length)} />
        <Chiffre
          label="Contextes"
          valeur={String(o.context_labels.length)}
          sous={o.context_labels
            .map(
              (label) =>
                ({
                  'Residential areas / households': 'Domiciles',
                  Schools: 'Écoles',
                  Workplaces: 'Lieux de travail',
                  'Public spaces': 'Espaces publics',
                  'Shopping centres': 'Commerces',
                })[label] ?? label,
            )
            .join(', ')}
        />
        {reference && (
          <Chiffre
            label="Pic de référence"
            valeur={compact(reference.peak_infectious)}
            sous={`jour ${Math.round(reference.peak_day)}`}
          />
        )}
      </div>

      <Bloc
        titre="Effet de chaque intervention"
        sous="Chaque scénario est rapporté aux contacts normaux, qui servent de référence."
      >
        <div className="overflow-x-auto" tabIndex={0} aria-label="Tableau défilant horizontalement">
          <table className="w-full border-collapse text-[14px]">
            <thead className="bg-fond-creux">
              <tr className="font-mono text-[11.5px] tracking-wide text-encre-2 uppercase">
                <th className="px-3 py-2 text-left">Scénario</th>
                <th className="px-3 py-2 text-right">Pic infectieux</th>
                <th className="px-3 py-2 text-right">Jour du pic</th>
                <th className="px-3 py-2 text-right">Réduction du pic</th>
                <th className="px-3 py-2 text-right">Réduction incidence</th>
              </tr>
            </thead>
            <tbody>
              {o.scenarios.map((s) => (
                <tr key={s.id} className="border-t border-trait">
                  <td className="px-3 py-1.5">
                    {s.nom}
                    {s.reference && (
                      <span className="ml-1.5 font-mono text-[11px] text-encre-3">référence</span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right">{compact(s.peak_infectious)}</td>
                  <td className="px-3 py-1.5 text-right text-encre-2">{Math.round(s.peak_day)}</td>
                  <td className="px-3 py-1.5 text-right">
                    {/* La référence ne se compare pas à elle-même. */}
                    {s.reduction_pic_percent === null
                      ? '—'
                      : `${s.reduction_pic_percent.toFixed(1).replace('.', ',')} %`}
                  </td>
                  <td className="px-3 py-1.5 text-right text-encre-2">
                    {s.reduction_incidence_percent === null
                      ? '—'
                      : `${s.reduction_incidence_percent.toFixed(1).replace('.', ',')} %`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bloc>
    </>
  )
}

export default function SortiesCalcul({ resultat }: { resultat: ResultatSansTrajectoire }) {
  const portee = resultat.scenario.scope as Portee
  if (portee === 'contacts') return <SortiesDeMatrice o={resultat.outputs as SortiesMatrice} />
  if (portee === 'lambda') return <SortiesDeLambda o={resultat.outputs as SortiesLambda} />
  if (portee === 'foule') return <SortiesFoule o={resultat.outputs as DonneesFoule} />
  if (portee === 'viral') {
    return (
      <SortiesViral
        o={resultat.outputs as DonneesViral}
        entrees={resultat.inputs as unknown as ViralDynamicsRequest}
      />
    )
  }
  return <SortiesDeReseau o={resultat.outputs as SortiesReseau} />
}
