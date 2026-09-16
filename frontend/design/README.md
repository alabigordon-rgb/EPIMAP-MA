# Sources de conception

Fichiers d'origine, **non servis** : ils ne sont pas dans `public/` et
n'entrent pas dans le build.

## `zelig-source.png`

Image de référence du motif de zellige, 651 × 210 px.

Le carreau réellement utilisé (`public/zellige.png`) en est dérivé :

1. le bandeau brun des 7 premières lignes est écarté ;
2. les périodes du motif ont été mesurées par autocorrélation —
   **133,000 px** en largeur (exacte), **67,480 px** en hauteur (non entière) ;
3. on découpe une période en largeur et deux en hauteur depuis (68, 33),
   rééchantillonnées à 133 × 135 px, soit 0,03 % de déformation ;
4. la source n'étant pas assez régulière pour un pavage par translation — le
   raccord vertical laissait un écart de 17/255, visible à l'œil — le carreau
   est **mis en miroir** sur les deux axes. Chaque bord devient son propre
   reflet : raccord exact, écart mesuré 0,00 ;
5. le résultat est teinté en encre seule sur fond transparent (gris chaud
   `#8a7f70`, intensité 0,85) puis réduit à une palette de 32 couleurs :
   **5,8 ko** au lieu de 61,5 ko, pour 1,2 % d'écart perçu.

Pour régénérer ou changer l'intensité, refaire ces étapes avec Pillow.
