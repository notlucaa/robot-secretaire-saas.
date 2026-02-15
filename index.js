const express = require('express');
const { lancerLeRobot } = require('./robot');
const supabase = require('./supabaseClient'); // On importe notre connexion au "Cerveau" (Supabase)

const app = express();
app.use(express.json());
app.use(express.static('public')); // ✅ Le serveur partage maintenant le dossier "public" sur le web

const PORT = 3000;

// Route de bienvenue (pour tester si le serveur marche)
app.get('/', (req, res) => {
    res.send('🤖 Le Robot Secrétaire est en ligne !');
});

// 1. Ajouter une facture (POST /facture)
app.post('/facture', async (req, res) => {
    const { client_id, montant, date_limite } = req.body;

    // On génère une référence unique pour la facture (ex: REF-1701234567)
    const reference = `REF-${Date.now()}`;

    // On demande à Supabase d'ajouter une ligne dans la table 'factures'
    const { data, error } = await supabase
        .from('factures')
        .insert([{
            client_id,
            montant,
            date_limite,
            reference,
            date_emission: new Date() // Date d'aujourd'hui
        }])
        .select();

    if (error) return res.status(400).json({ error: error.message });
    res.json({ message: "Facture ajoutée !", facture: data[0] });
});

// 2. Marquer une facture comme payée (POST /paiement)
app.post('/paiement', async (req, res) => {
    const { facture_id } = req.body;

    // On met à jour le statut
    const { data, error } = await supabase
        .from('factures')
        .update({ statut: 'PAYE' })
        .eq('id', facture_id)
        .select();

    if (error) return res.status(400).json({ error: error.message });
    res.json({ message: "Paiement enregistré !", facture: data[0] });
});

// 3. Trouver les mauvais payeurs (GET /retards)
app.get('/retards', async (req, res) => {
    const aujourdhui = new Date().toISOString().split('T')[0]; // Date format YYYY-MM-DD

    // On cherche les factures non payées dont la date limite est passée
    const { data, error } = await supabase
        .from('factures')
        .select(`
      *,
      clients (nom, email)
    `)
        .eq('statut', 'EN_ATTENTE')
        .lt('date_limite', aujourdhui); // "lt" veut dire "less than" (plus petit que / avant)

    if (error) return res.status(400).json({ error: error.message });

    res.json({
        message: `${data.length} retard(s) trouvé(s)`,
        mauvais_payeurs: data
    });
});

// 4. Récupérer l'historique (GET /historique)
app.get('/historique', async (req, res) => {
    const { data, error } = await supabase
        .from('historique')
        .select('*, factures(reference, montant), factures:factures(clients(nom))')
        .order('date_envoi', { ascending: false });

    if (error) return res.status(400).json({ error: error.message });
    res.json({ historique: data });
});

// 5. Récupérer les clients (GET /clients)
app.get('/clients', async (req, res) => {
    const { data, error } = await supabase
        .from('clients')
        .select('*')
        .order('nom', { ascending: true });

    if (error) return res.status(400).json({ error: error.message });
    res.json(data);
});

// 5.b Ajouter un Client (POST /clients)
app.post('/clients', async (req, res) => {
    const { nom, email } = req.body;
    if (!nom || !email) return res.status(400).json({ error: "Nom et Email requis" });

    const { data, error } = await supabase
        .from('clients')
        .insert([{
            nom,
            email,
            date_creation: new Date()
        }])
        .select();

    if (error) return res.status(400).json({ error: error.message });
    res.json({ message: "Client ajouté !", client: data[0] });
});

// 6. Lancer le robot manuellement (POST /run-robot)
app.post('/run-robot', async (req, res) => {
    console.log("🤖 Lancement manuel du robot depuis le web...");
    try {
        await lancerLeRobot();
        res.json({ message: "Robot lancé avec succès ! Vérifiez les logs serveur." });
    } catch (error) {
        console.error("Erreur robot:", error);
        res.status(500).json({ error: "Le robot a planté..." });
    }
});

// 7. Paramètres (GET & POST)
app.get('/parametres', async (req, res) => {
    // On prend la première ligne de config
    const { data, error } = await supabase
        .from('parametres')
        .select('*')
        .limit(1)
        .single(); // .single() renvoie un objet direct, pas un tableau

    if (error) {
        // Si aucune config n'existe, on renvoie une erreur ou des valeurs par défaut
        return res.status(400).json({ error: error.message });
    }
    res.json(data);
});

app.post('/parametres', async (req, res) => {
    const { id, nom_entreprise, email_robot, seuil_relance } = req.body;

    const { data, error } = await supabase
        .from('parametres')
        .update({ nom_entreprise, email_robot, seuil_relance })
        .eq('id', id)
        .select();

    if (error) return res.status(400).json({ error: error.message });
    res.json({ message: "Paramètres mis à jour !", parametres: data[0] });
});

// Lancement du serveur
app.listen(PORT, () => {
    console.log(`Serveur démarré sur http://localhost:${PORT}`);
});
