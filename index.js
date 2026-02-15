const { createClient } = require('@supabase/supabase-js');
const express = require('express');
const { lancerLeRobot } = require('./robot');
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(express.static('public'));

const PORT = 3000;

// --- Middleware pour Supabase RLS ---
// Cette fonction crée un petit client Supabase pour CHAQUE requête
// en utilisant le jeton (Token) de l'utilisateur connecté.
// Comme ça, Supabase sait QUI fait la demande et applique les règles de sécurité.
function getAuthenticatedClient(req) {
    const authHeader = req.headers.authorization;
    if (!authHeader) return null;

    return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
        global: { headers: { Authorization: authHeader } }
    });
}

// 0. Configuration pour le Frontend (Login)
app.get('/api/config', (req, res) => {
    res.json({
        url: process.env.SUPABASE_URL,
        key: process.env.SUPABASE_KEY
    });
});

// route test
app.get('/', (req, res) => {
    res.send('🤖 Le Robot Secrétaire est en ligne (et sécurisé) !');
});

// 1. Ajouter une facture
app.post('/facture', async (req, res) => {
    const supabaseUser = getAuthenticatedClient(req);
    if (!supabaseUser) return res.status(401).json({ error: "Non connecté" });

    const { client_id, montant, date_limite } = req.body;
    const reference = `REF-${Date.now()}`;

    const { data, error } = await supabaseUser
        .from('factures')
        .insert([{
            client_id,
            montant,
            date_limite,
            reference,
            date_emission: new Date()
        }])
        .select();

    if (error) return res.status(400).json({ error: error.message });
    res.json({ message: "Facture ajoutée !", facture: data[0] });
});

// 2. Marquer comme payé
app.post('/paiement', async (req, res) => {
    const supabaseUser = getAuthenticatedClient(req);
    if (!supabaseUser) return res.status(401).json({ error: "Non connecté" });

    const { facture_id } = req.body;

    const { data, error } = await supabaseUser
        .from('factures')
        .update({ statut: 'PAYE' })
        .eq('id', facture_id)
        .select();

    if (error) return res.status(400).json({ error: error.message });
    res.json({ message: "Paiement enregistré !", facture: data[0] });
});

// 3. Trouver les retards
app.get('/retards', async (req, res) => {
    const supabaseUser = getAuthenticatedClient(req);
    if (!supabaseUser) return res.status(401).json({ error: "Non connecté" });

    const aujourdhui = new Date().toISOString().split('T')[0];

    const { data, error } = await supabaseUser
        .from('factures')
        .select(`*, clients (nom, email)`)
        .eq('statut', 'EN_ATTENTE')
        .lt('date_limite', aujourdhui);

    if (error) return res.status(400).json({ error: error.message });

    res.json({
        message: `${data.length} retard(s) trouvé(s)`,
        mauvais_payeurs: data
    });
});

// 4. Historique
app.get('/historique', async (req, res) => {
    const supabaseUser = getAuthenticatedClient(req);
    if (!supabaseUser) return res.status(401).json({ error: "Non connecté" });

    const { data, error } = await supabaseUser
        .from('historique')
        .select('*, factures(reference, montant), factures:factures(clients(nom))')
        .order('date_envoi', { ascending: false });

    if (error) return res.status(400).json({ error: error.message });
    res.json({ historique: data });
});

// 5. Clients
app.get('/clients', async (req, res) => {
    const supabaseUser = getAuthenticatedClient(req);
    if (!supabaseUser) return res.status(401).json({ error: "Non connecté" });

    const { data, error } = await supabaseUser
        .from('clients')
        .select('*')
        .order('nom', { ascending: true });

    if (error) return res.status(400).json({ error: error.message });
    res.json(data);
});

// 5.b Ajouter Client
app.post('/clients', async (req, res) => {
    const supabaseUser = getAuthenticatedClient(req);
    if (!supabaseUser) return res.status(401).json({ error: "Non connecté" });

    const { nom, email } = req.body;
    if (!nom || !email) return res.status(400).json({ error: "Champs requis" });

    const { data, error } = await supabaseUser
        .from('clients')
        .insert([{ nom, email, date_creation: new Date() }])
        .select();

    if (error) return res.status(400).json({ error: error.message });
    res.json({ message: "Client ajouté !", client: data[0] });
});

// 6. Lancer Robot (Manuel)
// Note: Le robot a besoin de tourner pour TOUS les utilisateurs.
// Ici, si on le lance manuellement, on peut soit le lancer pour l'utilisateur courant, soit global.
// Pour simplifier, on garde le lancement global via robot.js (qui devra être adapté plus tard pour le multi-tenant batch)
// MAIS pour l'instant via le web, on va appeler la fonction existante robot.js qui est globale.
app.post('/run-robot', async (req, res) => {
    const supabaseUser = getAuthenticatedClient(req);
    // On autorise le lancement que si connecté
    if (!supabaseUser) return res.status(401).json({ error: "Non connecté" });

    console.log("🤖 Lancement robot par utilisateur...");
    try {
        // On passe le client authentifié : le robot ne verra que SA data
        const result = await lancerLeRobot(supabaseUser);
        res.json({ message: result.message || "Robot terminé." });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Erreur robot" });
    }
});

// 7. Paramètres
app.get('/parametres', async (req, res) => {
    const supabaseUser = getAuthenticatedClient(req);
    if (!supabaseUser) return res.status(401).json({ error: "Non connecté" });

    const { data, error } = await supabaseUser
        .from('parametres')
        .select('*')
        .limit(1)
        .single();

    if (error) return res.status(400).json({ error: error.message });
    res.json(data || {});
});

app.post('/parametres', async (req, res) => {
    const supabaseUser = getAuthenticatedClient(req);
    if (!supabaseUser) return res.status(401).json({ error: "Non connecté" });

    const { id, nom_entreprise, email_robot, seuil_relance } = req.body;

    // On utilise UPSERT (insert ou update) car la config peut ne pas exister
    // Et on force user_id via RLS ou défaut DB, mais Supabase l'ajoute souvent.
    // Mieux vaut laisser Supabase gérer le user_id via default auth.uid()
    const payload = { nom_entreprise, email_robot, seuil_relance };
    if (id) payload.id = id;

    const { data, error } = await supabaseUser
        .from('parametres')
        .upsert(payload)
        .select();

    if (error) return res.status(400).json({ error: error.message });
    res.json({ message: "Sauvegardé !", parametres: data[0] });
});


// Lancement du serveur
app.listen(PORT, () => {
    console.log(`Serveur démarré sur http://localhost:${PORT}`);
});
