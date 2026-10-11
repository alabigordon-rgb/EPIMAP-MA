import { ChartColumn, Users, UserRound } from 'lucide-react'
import viral from '../../assets/accueil/dynamique-virale.webp'
import aerien from '../../assets/accueil/transmission-aerienne.webp'
import foule from '../../assets/accueil/mouvements-foule.webp'
import epidemie from '../../assets/accueil/propagation-epidemique.webp'

const IMAGES: Record<string, { src: string; alt: string }> = {
  viral: {
    src: viral,
    alt: 'Illustration de trois évolutions de la charge virale selon la réponse immunitaire.',
  },
  aerien: {
    src: aerien,
    alt: 'Illustration de la dispersion de particules virales dans un espace intérieur occupé.',
  },
  foule: {
    src: foule,
    alt: 'Illustration de déplacements de foule dans un passage, avec différentes densités de piétons.',
  },
  epidemie: {
    src: epidemie,
    alt: 'Schéma des interactions entre résidences, lieux de travail, écoles et centres commerciaux.',
  },
}

/** Visuels fournis pour l’accueil ; les figures calculées restent dans les résultats. */
export function IllustrationModele({ modele }: { modele: string }) {
  const illustration = IMAGES[modele]
  if (!illustration) return null
  return (
    <figure className="m-0 overflow-hidden rounded-lg border border-trait/60 bg-surface">
      <img
        src={illustration.src}
        alt={illustration.alt}
        width={960}
        height={720}
        loading="lazy"
        decoding="async"
        className="aspect-[4/3] w-full object-contain"
      />
      <figcaption className="border-t border-trait/50 px-2 py-1 text-right text-[10px] text-encre-3">
        Illustration du modèle
      </figcaption>
    </figure>
  )
}

export function IllustrationEchelles() {
  const echelles = [
    { icone: UserRound, titre: 'Individu', detail: 'Réponse immunitaire' },
    { icone: Users, titre: 'Interactions', detail: 'Contacts et déplacements' },
    { icone: ChartColumn, titre: 'Population', detail: 'Propagation épidémique' },
  ]
  return (
    <ol
      aria-label="Trois échelles de modélisation"
      className="grid grid-cols-3 gap-3 border-t border-white/25 pt-6 text-white lg:grid-cols-1 lg:gap-7 lg:border-0 lg:pt-0"
    >
      {echelles.map(({ icone: Icone, titre, detail }, i) => (
        <li
          key={titre}
          className="relative flex flex-col items-start gap-3 sm:flex-row sm:items-center lg:gap-4"
        >
          {i > 0 && (
            <span
              className="absolute -top-7 left-[23px] hidden h-7 w-px bg-white/40 lg:block"
              aria-hidden
            />
          )}
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/70 bg-white/10 backdrop-blur-sm">
            <Icone size={24} strokeWidth={1.7} aria-hidden />
          </span>
          <div>
            <p className="text-[13px] font-semibold sm:text-[15px]">{titre}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-white/85 sm:text-xs">{detail}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}
