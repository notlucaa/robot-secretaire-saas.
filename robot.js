const supabase = require('./supabaseClient');
const { envoyerEmail } = require('./mailer'); // On importe notre nouveau facteur

async function lancerLeRobot() {
    console.log("🤖 Le Robot Secrétaire se réveille...");

    // 0. Récupérer les paramètres du robot
    let config = { nom_entreprise: 'Mon SaaS', email_robot: 'robot@saas.com', seuil_relance: 3 };
    const { data: parametres, error: errorParams } = await supabase
        .from('parametres')
        .select('*')
        .limit(1)
        .single();

    if (parametres) {
        config = parametres;
        console.log(`⚙️ Config chargée : Seuil=${config.seuil_relance}j | Email=${config.email_robot}`);
    }

    const aujourdhui = new Date();
    const dateStr = aujourdhui.toISOString().split('T')[0];
    console.log(`📅 Date du jour : ${dateStr}`);

    console.log("🔍 Recherche des factures en retard...");

    // 1. On récupère les factures en retard
    const { data: factures, error } = await supabase
        .from('factures')
        .select('*, clients(nom, email)')
        .eq('statut', 'EN_ATTENTE')
        .lt('date_limite', dateStr);

    if (error) {
        console.error("❌ Erreur de lecture :", error.message);
        return;
    }

    if (factures.length === 0) {
        console.log("✅ Aucune facture en retard aujourd'hui. Je retourne dormir.");
        return; // Important: On arrête là s'il n'y a rien
    }

    console.log(`⚠️  J'ai trouvé ${factures.length} facture(s) en retard.`);

    // 2. On analyse chaque facture
    for (const facture of factures) {
        // Calcul du nombre de jours de retard
        const dateLimite = new Date(facture.date_limite);
        const differenceTemps = aujourdhui - dateLimite;
        // On convertit les millisecondes en jours
        const joursRetard = Math.floor(differenceTemps / (1000 * 60 * 60 * 24));

        console.log(`\n➡️ Facture #${facture.reference || facture.id} (${facture.clients.nom}) : ${joursRetard} jours de retard.`);

        // 3. La logique de décision (Cerveau)
        // Seuil critique = 5 fois le seuil normal (arbitraire, ou tu peux ajouter un param 'seuil_critique')
        const seuilCritique = config.seuil_relance * 3;

        if (joursRetard >= seuilCritique) {
            console.log("   🚨 ACTION : Envoyer EMAIL MENAÇANT (Niveau 2)");
            await envoyerEmail(
                facture.clients.email,
                `URGENT: Retard de paiement facture #${facture.reference}`,
                `Bonjour ${facture.clients.nom},\n\nVotre facture de ${facture.montant}€ est en retard de ${joursRetard} jours.\nCeci est un dernier avertissement avant contentieux.\n\nCordialement,\nLe Robot de ${config.nom_entreprise}.`,
                config.email_robot // On passe l'email expéditeur
            );
            // Enregistrer dans l'historique
            await supabase.from('historique').insert([{
                facture_id: facture.id,
                type_message: 'EMAIL_MENACANT',
                date_envoi: new Date()
            }]);
        }
        else if (joursRetard >= config.seuil_relance) {
            console.log(`   🔔 ACTION : Envoyer RAPPEL GENTIL (Seuil: ${config.seuil_relance}j)`);
            await envoyerEmail(
                facture.clients.email,
                `Rappel: Facture #${facture.reference} en attente`,
                `Bonjour ${facture.clients.nom},\n\nSauf erreur de notre part, la facture de ${facture.montant}€ n'est pas réglée.\nMerci de faire le nécessaire.\n\nCordialement,\nLe Robot de ${config.nom_entreprise}.`,
                config.email_robot
            );
            // Enregistrer dans l'historique
            await supabase.from('historique').insert([{
                facture_id: facture.id,
                type_message: 'RAPPEL_GENTIL',
                date_envoi: new Date()
            }]);
        } else {
            console.log(`   ⏳ Pas d'action pour le moment (attente seuil ${config.seuil_relance} jours).`);
        }
    }
}

// Si on lance ce fichier directement (node robot.js), on exécute la fonction
if (require.main === module) {
    lancerLeRobot();
}

// Sinon, on l'exporte pour que index.js puisse l'utiliser
module.exports = { lancerLeRobot };
