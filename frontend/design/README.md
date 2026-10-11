# Sources de conception

## Accueil m2covid — thème bleu (octobre 2026)

Le panorama et les quatre illustrations fournis pour l'accueil sont servis
depuis `src/assets/accueil/`, convertis en WebP à la taille où ils
s'affichent : le hero garde sa définition (2172 × 724), les cartes sont
ramenées à 960 × 720, assez pour un écran haute densité. L'ensemble passe de
8,7 Mo de PNG à 480 ko. Vite leur donne un nom versionné dans le build, pour
que chaque redéploiement recharge le bon visuel.

| Fichier fourni | Asset servi |
| --- | --- |
| `Casablanca futuriste sous tension virale.png` | `hero-casablanca.webp` |
| `Image ChatGPT 11 oct. 2026, 15_13_59-1.png` | `dynamique-virale.webp` |
| `Image ChatGPT 11 oct. 2026, 15_14_00-2.png` | `transmission-aerienne.webp` |
| `Image ChatGPT 11 oct. 2026, 15_14_01-3.png` | `mouvements-foule.webp` |
| `Image ChatGPT 11 oct. 2026, 15_14_02-4.png` | `propagation-epidemique.webp` |

Pour régénérer : Pillow, `quality=82, method=6`, redimensionnement Lanczos.

Le hero charge en priorité. Les illustrations des cartes chargent à
l'approche de l'écran, au ratio 4:3, sans couper les légendes ni les axes.
Ce sont des visuels de présentation, distincts des figures issues des calculs.

La palette commune dans `src/index.css` reprend le bleu des visuels : titres
bleu nuit, actions bleues, surfaces blanches et bleu pâle. Le rouge identifie
les erreurs et les actions destructives. Les graphiques suivent la même
palette (`src/viz/palette.ts`) : axes bleu-gris, matrices de contacts en
rampe bleue.
