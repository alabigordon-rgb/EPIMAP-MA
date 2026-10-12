import { useEffect, useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

const CIBLES = 'section, article, .carte-interactive, [data-animer]'

/** Apparitions ponctuelles, y compris pour les cartes chargées après la navigation. */
export default function ContenuAnime({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const racine = ref.current
    if (!racine || !window.IntersectionObserver || !Element.prototype.animate) return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const observes = new WeakSet<Element>()
    const animations = new Set<Animation>()
    const observer = new IntersectionObserver(
      (entrees) => {
        let rang = 0
        for (const entree of entrees) {
          if (!entree.isIntersecting) continue
          observer.unobserve(entree.target)
          if (preference.matches) continue
          const animation = entree.target.animate(
            [
              { opacity: 0, transform: 'translateY(10px)' },
              { opacity: 1, transform: 'none' },
            ],
            {
              duration: 360,
              delay: Math.min(rang++ * 45, 135),
              easing: 'cubic-bezier(.22, 1, .36, 1)',
              fill: 'backwards',
            },
          )
          animations.add(animation)
          animation.onfinish = () => animations.delete(animation)
        }
      },
      { threshold: 0.05 },
    )

    const reperer = () => {
      racine.querySelectorAll(CIBLES).forEach((element) => {
        // Une carte à l’intérieur d’une section déjà animée ne doit pas bouger deux fois.
        if (observes.has(element) || element.parentElement?.closest(CIBLES)) return
        observes.add(element)
        observer.observe(element)
      })
    }
    const reduire = () => {
      if (preference.matches) {
        animations.forEach((animation) => animation.cancel())
        animations.clear()
      }
    }
    reperer()
    const mutations = new MutationObserver(reperer)
    mutations.observe(racine, { childList: true, subtree: true })
    preference.addEventListener('change', reduire)
    return () => {
      observer.disconnect()
      mutations.disconnect()
      preference.removeEventListener('change', reduire)
      animations.forEach((animation) => animation.cancel())
    }
  }, [pathname])

  return (
    <div key={pathname} ref={ref} className="page-animee">
      {children}
    </div>
  )
}
