# Performance : mesures de laboratoire (§50)

Mesures de **laboratoire** sur la version locale (`vite preview`), pas des données de
terrain. À refaire avant et après tout changement qui touche le chargement, la carte
ou les résultats, avec la même méthode.

## Référence du 2026-12-18 (avant le lot Saint-Jean → Fourvière)
Version : branche `ttc-lot-fourviere`, base 14d63a9 (site identique à `main` 622b08e).

### Accueil — Lighthouse 12.8.2 (`npx -y lighthouse@12`, Chrome du conteneur)
| Profil | Perf. | LCP | TBT | CLS | FCP | Poids |
|---|---|---|---|---|---|---|
| Mobile (simulation Lighthouse par défaut) | 99 | 2,0 s | 60 ms | 0 | 1,4 s | 177 Kio |
| Ordinateur (`--preset=desktop`) | 99 | 0,5 s | 0 ms | 0,081 | 0,4 s | 177 Kio |

Accessibilité 100 et bonnes pratiques 100 dans les deux cas (automatique seulement).
Pistes Lighthouse sur mobile : JavaScript inutilisé (~340 ms), CSS bloquant (~150 ms).
L'INP n'est pas mesurable en mode navigation ; le TBT sert d'indicateur.

### Recherche Saint-Jean → Fourvière — Playwright (`/tmp`, harnais `scripts/ttc/browser.ts`)
Du clic sur « Trouver mon trajet » à la première carte de trajet, réseau déjà chargé,
3 essais chacun ; tuiles de carte coupées (mocks hors ligne), donc la carte n'est pas
mesurée.
| Profil | Durée (3 essais) | CLS pendant la recherche | Tâches longues (fil principal) |
|---|---|---|---|
| Téléphone 390 × 844, processeur ÷ 4 | 174, 182, 183 ms | 0,014 | aucune |
| Ordinateur 1280 × 800 | 113, 103, 110 ms | 0,085–0,090 | aucune |

Le calcul tourne dans un worker, d'où l'absence de tâche longue. Le fichier réseau
(`public/data/lyon-villeurbanne/network.json`) pèse 3,6 Mo non compressé ; son
téléchargement, fait par le worker, n'apparaît pas dans ces mesures.

**À surveiller** : sur ordinateur, le CLS de l'accueil (0,081) et des résultats (0,09)
approche le seuil de 0,1.
