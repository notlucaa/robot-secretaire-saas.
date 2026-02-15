const { createClient } = require('@supabase/supabase-js');
const { envoyerEmail } = require('./mailer');
require('dotenv').config();

// --- 0. INITIALISATION ADMIN (Bypass RLS) ---
const supabaseUrl = process.env.SUPABASE_URL;
// On essaie de prendre la clé "Service Role" (Admin) pour tout voir
// Sinon on prend la clé normale (risque de ne rien voir si RLS activé)
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.warn("⚠️ ATTENTION : 'SUPABASE_SERVICE_ROLE_KEY' manquante dans .env ! Le robot risque d'être aveugle (bloqué par RLS).");
}

const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

async function lancerLeRobot(client = null) {
    const isGlobalMode = !client;
    const supabase = client || supabaseAdmin;

    console.log(`🤖 Le Robot Secrétaire se réveille (${isGlobalMode ? 'Mode Global Multi-Tenant' : 'Mode Utilisateur Unique'})...`);

    const aujourdhui = new Date();
    const dateStr = aujourdhui.toISOString().split('T')[0];

    // 1. Récupération des factures
    // Si client user (RLS) -> ne renvoie que les siennes
    // Si client admin -> renvoie tout
    const { data: factures, error } = await supabase
        .from('factures')
        .select('*, clients(nom, email)')
        .eq('statut', 'EN_ATTENTE')
        .lt('date_limite', dateStr);

    if (error) {
        console.error("❌ Erreur lecture factures :", error.message);
        return { success: false, error: error.message };
    }

    if (!factures || factures.length === 0) {
        const msg = "✅ Aucune facture en retard à traiter.";
        console.log(msg);
        return { success: true, message: msg };
    }

    console.log(`⚠️  ${factures.length} facture(s) en retard trouvée(s).`);

    // 2. Traitement (Adapté selon le mode)

    // On groupe toujours par user_id pour simplifier la logique
    // En mode user unique, il n'y aura qu'une seule clé dans l'objet
    const facturesParUser = {};
    factures.forEach(f => {
        // En RLS, le user_id est parfois masqué ou on l'a déjà. 
        // Si f.user_id est vide (ce qui peut arriver selon la projection SELECT en RLS), 
        // on assume que c'est l'user courant si on est en mode User.
        const uid = f.user_id || 'current_user';
        if (!facturesParUser[uid]) facturesParUser[uid] = [];
        facturesParUser[uid].push(f);
    });

    let emailsEnvoyes = 0;

    for (const userId of Object.keys(facturesParUser)) {
        const facturesUser = facturesParUser[userId];

        // A. Récupérer la config
        let config = { nom_entreprise: 'Mon SaaS', email_robot: 'robot@saas.com', seuil_relance: 3 };

        try {
            // Si on est en mode User, on lit juste "ma" config
            // Si on est en mode Admin, on doit chercher celle du userId
            let query = supabase.from('parametres').select('*');

            if (isGlobalMode) {
                query = query.eq('user_id', userId).single();
            } else {
                query = query.single();
            }

            const { data: params } = await query;
            if (params) config = params;
        } catch (e) {
            console.warn(`Config défaut utilisée (Erreur: ${e.message})`);
        }

        // B. Analyser
        for (const facture of facturesUser) {
            const dateLimite = new Date(facture.date_limite);
            const diffTime = aujourdhui - dateLimite;
            const joursRetard = Math.floor(diffTime / (1000 * 60 * 60 * 24));

            // Seuils
            const seuilCritique = (config.seuil_relance || 3) * 3;
            const seuilRelance = config.seuil_relance || 3;

            if (joursRetard >= seuilCritique) {
                await envoyerEmail(
                    facture.clients.email,
                    `URGENT: Retard facture #${facture.reference}`,
                    `Bonjour ${facture.clients.nom},\n\nVotre facture de ${facture.montant}€ a ${joursRetard} jours de retard.\nDernier avertissement avant contentieux.\n\n${config.nom_entreprise}.`,
                    config.email_robot
                );

                // Enregistrement historique
                // En mode User, supabase.auth.user() est déjà lié, on n'a pas besoin de forcer user_id si RLS est bien fait
                // Mais pour être sûr :
                const histPayload = {
                    facture_id: facture.id,
                    type_message: 'EMAIL_MENACANT',
                    date_envoi: new Date()
                };
                // En mode Global (Admin), il FAUT spécifier le user_id
                if (isGlobalMode) histPayload.user_id = userId;

                await supabase.from('historique').insert([histPayload]);
                emailsEnvoyes++;
            }
            else if (joursRetard >= seuilRelance) {
                await envoyerEmail(
                    facture.clients.email,
                    `Rappel: Facture #${facture.reference}`,
                    `Bonjour ${facture.clients.nom},\n\nSauf erreur, facture de ${facture.montant}€ impayée.\nMerci de régulariser.\n\n${config.nom_entreprise}.`,
                    config.email_robot
                );
                const histPayload = {
                    facture_id: facture.id,
                    type_message: 'RAPPEL_GENTIL',
                    date_envoi: new Date()
                };
                if (isGlobalMode) histPayload.user_id = userId;

                await supabase.from('historique').insert([histPayload]);
                emailsEnvoyes++;
            }
        }
    }

    return { success: true, message: `${emailsEnvoyes} email(s) de relance envoyé(s).` };
}

// Export / Run
if (require.main === module) {
    lancerLeRobot();
}
module.exports = { lancerLeRobot };
