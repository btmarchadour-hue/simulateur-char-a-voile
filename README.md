# Char à Voile du Bout du Monde — Simulateur 3D

Simulateur 3D de char à voile (**Seagull Ludic**) développé pour le **Char à Voile du Bout du Monde** (Plage de Lestrevet, Plomodiern · Finistère 29), fonctionnant directement dans le navigateur avec météo vent réel en direct.

## Fonctionnalités

- **Modèle 3D Seagull Ludic** : châssis tubulaire ouvert en inox avec timon réglable, siège baquet ergonomique, garde-boue avant directionnel, essieu arrière en fibre, roues ballon 4.00×8, mât démontable & bôme en aluminium anodisé, palonnier, poulies et écoute animés en 3D.
- **Physique 120 Hz & comportement réaliste** : vent apparent, profil de voile (faseyement, laminaire, décrochage), levée de roue au vent, suspension/rebond, inertie de lacet et sous-virage selon le type de sable (*Lisse*, *Mouillé*, *Ridins*, *Mou*).
- **Champ de vent 3D lisible** : 340 flèches directionnelles + 260 lignes de flux colorées selon une échelle nautique fixe (5 à 26+ nœuds) synchronisée avec la légende latérale et la mini-carte de plage.
- **Météo live sur 7 spots français** : Plage de Lestrevet (29), Saint-Brevin-les-Pins (44), Berck-sur-Mer (62), Saint-Jean-de-Monts (85), Penthièvre · Quiberon (56), Asnelles · Omaha (14) et Le Touquet (62) via Open-Meteo (sans clé API).
- **Mode Tour Chrono & personnalisation** : parcours *Libre*, *Banane* ou *Triangle* avec chrono et records locaux, 4 surfaces de voile (*2,5 / 3,5 / 4,5 / 6,0 m²*), couleur du siège/garde-boue, thème de voile et numéro de voile en 3D.

## Commandes

| Action | Touches / Souris |
| --- | --- |
| Diriger (palonnier) | `←` / `→` ou `Q` / `D` ou glisser horizontalement |
| Border / Choquer l'écoute | `↑` / `↓` ou `Z` / `S` ou **molette de la souris** |
| Changer de caméra | `1` à `5` ou `C` (Poursuite, Dynamique, Pilote, Dessus, 360°) |
| Replacer le char | `R` |

## Installation locale

```bash
npm install
npm run dev
```

Puis ouvrez `http://localhost:3000`.

### Build de production & vérification TypeScript

```bash
npm run lint
npm run build
npm run preview
```

## Publication sur GitHub Pages

Un workflow GitHub Actions prêt à l'emploi est inclus dans `.github/workflows/deploy.yml`.

1. Poussez ce dépôt sur GitHub (branche `main`).
2. Dans votre dépôt GitHub, ouvrez **Settings → Pages**.
3. Sous **Build and deployment → Source**, sélectionnez **GitHub Actions**.
4. Le site se compile et se publie automatiquement à chaque `git push` sur `main`.
