# 🤖 Robot Secrétaire SaaS

Une application SaaS complète pour automatiser la relance de factures impayées.

## ✨ Fonctionnalités

- **Tableau de Bord** : Vue d'ensemble des retards et montants en jeu.
- **Gestion Clients & Factures** : Ajout facile et suivi des statuts.
- **Robot Automatique** : Script qui analyse les factures tous les jours et envoie des emails.
- **Scénarios Intelligents** :
  - *J+3* : Rappel gentil.
  - *J+15* : Mise en demeure (Email menaçant).
- **Multi-Utilisateurs** : Chaque entreprise a son propre espace sécurisé (isolation des données).
- **Paramètres** : Configuration du nom d'entreprise, email d'envoi et seuils.

## 🛠 Installation Technique

### Pré-requis
- Node.js
- Compte Supabase (pour la base de données)

### Installation
1.  Cloner le dépôt.
2.  `npm install`
3.  Créer un fichier `.env` avec :
    ```env
    SUPABASE_URL=votre_url_supabase
    SUPABASE_KEY=votre_cle_publique_anon
    SUPABASE_SERVICE_ROLE_KEY=votre_cle_privee_admin
    ETHEREAL_USER=votre_user_ethereal (pour tests)
    ETHEREAL_PASS=votre_pass_ethereal
    ```
4.  Lancer le serveur : `npm start` (ou `node index.js`)

## 🚀 Déploiement

Prêt pour **Render** ou **Railway**.
Le "Worker" (Robot) doit être déclenché via une tâche CRON (appel HTTP POST vers `/run-robot` ou exécution directe de `node robot.js`).
