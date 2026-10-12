import { useEffect, useState } from 'react'
import { chargerResultatsAeriens } from '../../api/client'
import type { ResultatsAeriens } from '../../api/types'
import { nombre } from '../../utils/format'
import { MASQUES, SERIE } from '../../viz/palette'
import { BarresErreur, PanneauGraphique } from './Graphiques'

const pourcentage = (v: number) => `${v.toFixed(1).replace('.', ',')} %`

/**
 * Les résultats publiés de Kanté et al. (2023) : le simulateur n'est pas
 * intégré, ces figures sont fixes et se lisent sans compte.
 */
export default function SortiesAerien() {
  const [resultats, setResultats] = useState<ResultatsAeriens | null>(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    let actif = true
    chargerResultatsAeriens()
      .then((r) => {
        if (actif) setResultats(r)
      })
      .catch((e) => {
        if (actif) setErreur(e.message)
      })
    return () => {
      actif = false
    }
  }, [])

  if (erreur) {
    return (
      <p role="alert" className="text-rouge">
        Les résultats n’ont pas pu être chargés. {erreur}
      </p>
    )
  }
  if (!resultats) {
    return (
      <p role="status" className="text-encre-3">
        Chargement des résultats…
      </p>
    )
  }

  const { age_labels: ages, lieux, masques } = resultats
  // Une même échelle pour les cinq lieux : c'est leur comparaison qui importe.
  const sommet = Math.max(
    ...lieux.flatMap((l) => l.moyenne.map((v, i) => (v ?? 0) + (l.erreur[i] ?? 0))),
  )
  const pas = 2500
  const plafond = Math.ceil(sommet / pas) * pas
  const graduations = Array.from({ length: plafond / pas + 1 }, (_, i) => i * pas)
  const parts = masques.parts_percent.map((part, i) => ({
    part: `${part} %`,
    ...Object.fromEntries(
      masques.types.flatMap((t) => [
        [t.id, t.reduction_percent[i]],
        [`${t.id}_erreur`, t.erreur_percent[i]],
      ]),
    ),
  }))

  return (
    <div className="space-y-10">
      <section>
        <h2 className="text-[20px] font-semibold tracking-tight">
          Figure 1 — Virus inhalé par classe d’âge, selon le lieu
        </h2>
        <p className="mt-1 max-w-3xl text-[14px] text-encre-2">
          Concentration de virus accumulée par une personne au bout de dix minutes (en copies) :
          moyenne de 16 simulations et erreur standard. Une classe d’âge absente du lieu n’a pas de
          barre. Figure 4 (A à E) de l’article.
        </p>
        <div className="mt-4 grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {lieux.map((lieu) => {
            const lignes = ages.map((age, i) => ({
              age,
              moyenne: lieu.moyenne[i],
              moyenne_erreur: lieu.erreur[i],
            }))
            return (
              <PanneauGraphique
                key={lieu.id}
                titre={lieu.nom}
                lignes={lignes.map((l) => ({
                  age: l.age,
                  moyenne: l.moyenne ?? '—',
                  erreur: l.moyenne_erreur ?? '—',
                }))}
                colonnes={[
                  { cle: 'age', entete: 'Âge' },
                  { cle: 'moyenne', entete: 'Copies', format: nombre },
                  { cle: 'erreur', entete: 'Erreur standard', format: nombre },
                ]}
              >
                <BarresErreur
                  lignes={lignes}
                  series={[{ cle: 'moyenne', nom: 'Virus inhalé', couleur: SERIE.I }]}
                  categorie="age"
                  format={(v) => nombre(v)}
                  plafond={plafond}
                  graduations={graduations}
                  inclinees
                  prefixe="Classe"
                />
              </PanneauGraphique>
            )
          })}
        </div>
      </section>

      <section>
        <h2 className="text-[20px] font-semibold tracking-tight">
          Figure 2 — Réduction du risque d’infection selon le masque
        </h2>
        <p className="mt-1 max-w-3xl text-[14px] text-encre-2">
          Baisse de la probabilité moyenne d’infection (modèle de Wells-Riley) par rapport à une
          population sans masque, selon la part des personnes qui en portent : moyenne des
          simulations répétées et erreur standard. Figure 6 de l’article.
        </p>
        <div className="mt-4 max-w-3xl">
          <PanneauGraphique
            titre="Réduction du risque selon la part de personnes masquées"
            lignes={parts}
            colonnes={[
              { cle: 'part', entete: 'Personnes masquées' },
              ...masques.types.map((t) => ({ cle: t.id, entete: t.nom, format: pourcentage })),
            ]}
          >
            <BarresErreur
              lignes={parts}
              series={masques.types.map((t) => ({
                cle: t.id,
                nom: t.nom,
                couleur: MASQUES[t.id as keyof typeof MASQUES] ?? SERIE.S,
              }))}
              categorie="part"
              format={(v) => `${Math.round(v)} %`}
              prefixe="Masques portés par"
              suffixe=" %"
              decimales={1}
            />
          </PanneauGraphique>
        </div>
      </section>
    </div>
  )
}
