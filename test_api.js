const axios = require('axios'); // Un outil pour faire des requêtes HTTP simplifiées

// URL de notre API locale
const API_URL = 'http://localhost:3000';

async function testScenario() {
    console.log("--- 🚀 Démarrage du scénario de test ---");

    try {
        // 0. Vérifier que le serveur répond
        console.log("\n📡 Test de connexion...");
        const home = await axios.get(API_URL);
        console.log("Réponse :", home.data);

        // Note: Pour que ça marche, tu dois d'abord avoir créé un client manuellement dans Supabase
        // Note: On utilise l'ID 7 que tu as créé dans Supabase (vu sur ta capture d'écran)
        const CLIENT_TEST_ID = 7;

        // 1. Créer une facture en retard (simulée)
        console.log("\n📝 Création d'une facture en retard...");
        const factureRetard = await axios.post(`${API_URL}/facture`, {
            client_id: CLIENT_TEST_ID,
            montant: 1500,
            date_limite: '2023-01-01' // Une date passée pour forcer le retard
        });
        console.log("Succès :", factureRetard.data.message);
        const idFactureRetard = factureRetard.data.facture.id;

        // 2. Créer une facture à payer plus tard
        console.log("\n📝 Création d'une facture future (pas en retard)...");
        await axios.post(`${API_URL}/facture`, {
            client_id: CLIENT_TEST_ID,
            montant: 500,
            date_limite: '2027-01-01'
        });
        console.log("Succès.");

        // 3. Vérifier les retards (On doit voir la première facture MAIS PAS la deuxième)
        console.log("\n🕵️  Recherche des mauvais payeurs...");
        const retards = await axios.get(`${API_URL}/retards`);
        console.log("Mauvais payeurs trouvés :", retards.data.mauvais_payeurs.length);
        console.log("Détails :", retards.data.mauvais_payeurs.map(f => `Facture #${f.id} de ${f.montant}€`));

        // 4. Payer la facture en retard
        console.log("\n💰 Paiement de la facture en retard...");
        await axios.post(`${API_URL}/paiement`, {
            facture_id: idFactureRetard
        });
        console.log("Paiement enregistré.");

        // 5. Vérifier à nouveau (La liste doit être vide ou diminuer)
        console.log("\n🕵️  Vérification après paiement...");
        const retardsApres = await axios.get(`${API_URL}/retards`);
        console.log("Mauvais payeurs restants :", retardsApres.data.mauvais_payeurs.length);

        console.log("\n--- ✅ Scénario terminé avec succès ! ---");

    } catch (error) {
        console.error("\n❌ Erreur pendant le test :", error.response ? error.response.data : error.message);
        console.log("(Astuce : As-tu bien lancé le serveur avec 'npm start' dans un autre terminal ? Et as-tu un client avec l'ID 1 dans ta base ?)");
    }
}

testScenario();
