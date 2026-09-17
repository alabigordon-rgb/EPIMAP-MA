import type { ReactNode } from 'react'
import { Activity, CircleGauge, ShieldAlert, TrendingUp } from 'lucide-react'

interface LectureGuideeProps {
  rEffectifFinal: number | null
  incidence7j: number
  picInfectieux: number
  jourPic: number
  tauxAttaque: number
  risque65Plus: number
  horizonJours: number
}

function CarteLecture({
  icone,
  titre,
  texte,
}: {
  icone: ReactNode
  titre: string
  texte: string
}) {
  return (
    <div className="rounded-xl border border-trait bg-surface p-4">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0 rounded-lg bg-fond p-2 text-accent">
          {icone}
        </div>

        <div>
          <h3 className="text-[14.5px] font-semibold text-encre">
            {titre}
          </h3>

          <p className="mt-1 text-[13.5px] leading-relaxed text-encre-2">
            {texte}
          </p>
        </div>
      </div>
    </div>
  )
}

export default function LectureGuidee({
  rEffectifFinal,
  incidence7j,
  picInfectieux,
  jourPic,
  tauxAttaque,
  risque65Plus,
  horizonJours,
}: LectureGuideeProps) {
  const lectureR =
    rEffectifFinal == null
      ? 'Le R effectif dérivé n’est pas disponible pour ce scénario.'
      : rEffectifFinal > 1
        ? `À la fin de l’horizon simulé, le R effectif dérivé vaut ${rEffectifFinal.toFixed(
            2,
          )}. Il reste donc au-dessus du seuil de référence 1 dans le diagnostic du modèle.`
        : rEffectifFinal < 1
          ? `À la fin de l’horizon simulé, le R effectif dérivé vaut ${rEffectifFinal.toFixed(
              2,
            )}. Il se situe donc sous le seuil de référence 1 dans le diagnostic du modèle.`
          : 'À la fin de l’horizon simulé, le R effectif dérivé est proche de 1, c’est-à-dire du seuil de référence du modèle.'

  return (
    <section className="mt-6">
      <div className="mb-3">
        <h2 className="text-[18px] font-semibold tracking-tight text-encre">
          Lecture guidée
        </h2>

        <p className="mt-1 max-w-3xl text-[13.5px] leading-relaxed text-encre-3">
          Synthèse des principaux résultats de la simulation nationale.
          Ces indicateurs sont produits par le modèle et ne constituent pas
          des observations épidémiologiques réelles.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <CarteLecture
          icone={<CircleGauge size={18} />}
          titre="Transmission"
          texte={lectureR}
        />

        <CarteLecture
          icone={<TrendingUp size={18} />}
          titre="Pic infectieux"
          texte={`Le maximum simulé atteint environ ${Math.round(
            picInfectieux,
          ).toLocaleString('fr-FR')} personnes infectieuses autour du jour ${Math.round(
            jourPic,
          )}, sur un horizon total de ${horizonJours} jours.`}
        />

        <CarteLecture
          icone={<Activity size={18} />}
          titre="Circulation simulée"
          texte={`L’incidence des 7 derniers jours simulés est de ${incidence7j.toFixed(
            1,
          )} pour 100 000 habitants. Le taux d’attaque national atteint ${tauxAttaque.toFixed(
            1,
          )} % à la fin de l’horizon.`}
        />

        <CarteLecture
          icone={<ShieldAlert size={18} />}
          titre="Classes 65–79 ans"
          texte={`Le taux d’attaque pondéré simulé pour les classes 65–79 ans est de ${risque65Plus.toFixed(
            1,
          )} %. Cet indicateur ne mesure pas directement les hospitalisations, les formes graves ou la mortalité.`}
        />
      </div>
    </section>
  )
}