# Projet : Robot Secrétaire

## Installation Préalable
Ce projet nécessite **Node.js**.
Si Node.js n'est pas installé, téléchargez-le ici : [https://nodejs.org/](https://nodejs.org/) (Version LTS recommandée).

## Démarrage Rapide

1. Ouvrez un terminal dans ce dossier.
2. Installez les dépendances :
   ```bash
   npm install
   ```
3. Initialisez la base de données (Étape 1) :
   ```bash
   node init_db.js
   ```
   Cela va créer un fichier `compta.db` avec les tables `clients`, `factures`, et `historique`.

## Structure du Projet
- `init_db.js` : Script pour créer les tables de la base de données.
- `package.json` : Liste des outils utilisés (sqlite3, express, nodemailer).
