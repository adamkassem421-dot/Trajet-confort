# Ton Trajet Confort

Des trajets à pied adaptés à chacun à Lyon et Villeurbanne : selon son corps (fauteuil, poussette, fatigue, effort limité), ses envies et le temps qu’il fait. Chaque recommandation est expliquée, et une donnée manquante est dite « à vérifier » au lieu d’être inventée.

- Calcul sur l’appareil (Web Worker), fonctionne hors connexion une fois chargé.
- Données publiques : IGN BD TOPO, Métropole de Lyon (trottoirs, marches, arbres, îlots de chaleur, bancs, toilettes, fontaines, chantiers), SYTRAL Mobilités (arrêts TCL), Open-Meteo.
- Accessibilité visée : RGAA 4.1 / WCAG 2.2 AA. Tests automatiques axe à 1280 px et 320 px, texte jusqu’à 200 %.
- Aucun traceur, aucun cookie, gratuit à héberger (GitHub Pages).

La méthode, les formules et leurs limites sont décrites dans le site (page « Méthode et sources ») et dans [docs/USER-STORIES.md](docs/USER-STORIES.md).

## Développer

```sh
npm ci
npm run dev          # site local
npm test             # tests unitaires (Vitest)
npm run test:e2e     # navigateur + accessibilité (Playwright, axe)
npm run data:fetch   # télécharge les données ouvertes dans data-raw/
npm run data:build   # construit public/data/<zone>/network.json
```

## Automatisation (GitHub Actions)

- `ci.yml` : types, tests unitaires, tests navigateur et accessibilité à chaque push et pull request.
- `deploy.yml` : publie le site sur GitHub Pages à chaque push sur `main`.
- `data.yml` : chaque nuit, chantiers et arrêts TCL ; chaque lundi, toutes les données ; puis reconstruit le réseau et republie si quelque chose a changé.

Pour activer : Settings → Pages → Source « GitHub Actions ».

## Comptes (facultatif)

Sans configuration, tout reste sur l’appareil. Pour ouvrir les comptes (lien de connexion par e-mail) et partager les signalements, créer un projet Supabase gratuit, exécuter `supabase/schema.sql`, puis renseigner les variables du dépôt `SUPABASE_URL` et `SUPABASE_ANON_KEY` (Settings → Secrets and variables → Actions → Variables). La clé « anon » est publique par conception ; la sécurité repose sur les règles RLS du schéma.

## Licences

Code sous licence MIT. Données : Licence Ouverte 2.0 (IGN, Métropole de Lyon, SYTRAL), ODbL (bancs, fond de carte OpenStreetMap via OpenFreeMap), CC BY 4.0 (Open-Meteo).
