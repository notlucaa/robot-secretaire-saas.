const { createClient } = require('@supabase/supabase-js');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cors = require('cors');
const { body, validationResult } = require('express-validator');
const { lancerLeRobot } = require('./robot');
require('dotenv').config();

const app = express();

// --- SECURITE 1 : Protection des en-têtes HTTP (Helmet) ---
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com", "https://cdn.jsdelivr.net"],
            connectSrc: ["'self'", "https://*.supabase.co", "https://*.supabase.in", "https://cdn.jsdelivr.net"],
            imgSrc: ["'self'", "data:", "https://placehold.co"], // Autorise les images Placeholder
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "*"],
            fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdn.jsdelivr.net"],
        },
    },
}));

// --- SECURITE 2 : Limitation du débit (Rate Limiting) ---
// Bloque les IP qui font plus de 100 requêtes en 15 minutes
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limite chaque IP à 100 requêtes par fenêtre
    standardHeaders: true, // Retourne les infos de limite dans les headers `RateLimit-*`
    legacyHeaders: false, // Désactive les headers `X-RateLimit-*`
    message: "Trop de requêtes depuis cette IP, veuillez réessayer plus tard."
});
app.use(limiter);

// --- SECURITE 3 : CORS (Cross-Origin Resource Sharing) ---
// Autorise uniquement votre domaine (pour l'instant localhost et null pour les tests locaux)
// A changer en PROD avec votre vrai domaine
app.use(cors({
    origin: '*', // A REMPLACER PAR VOTRE DOMAINE EN PROD : ['https://monsuper-saas.com']
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());
app.use(express.static('public'));

const PORT = 3000;

// --- Middleware pour Supabase RLS ---
function getAuthenticatedClient(req) {
    const authHeader = req.headers.authorization;
    if (!authHeader) return null;

    return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
        global: { headers: { Authorization: authHeader } }
    });
}

// 0. Configuration pour le Frontend (Login)
app.get('/api/config', (req, res) => {
    // On ne renvoie que la clé publique, jamais la clé admin ou SMTP !
    res.json({
        url: process.env.SUPABASE_URL,
        key: process.env.SUPABASE_KEY
    });
});

// La route '/' est gérée par express.static('public') qui renvoie index.html (Landing Page)

// 1. Ajouter une facture (AVEC VALIDATION)
app.post('/facture', [
    // Validation des entrées
    body('client_id').isInt().withMessage('ID Client invalide'),
    body('montant').isFloat({ min: 0 }).withMessage('Le montant doit être un nombre positif'),
    body('date_limite').isISO8601().toDate().withMessage('Date invalide (Format YYYY-MM-DD requis)')
], async (req, res) => {
    // Vérification des erreurs de validation
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }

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

// 2. Marquer comme payé (AVEC VALIDATION)
app.post('/paiement', [
    body('facture_id').isInt().withMessage('ID Facture invalide')
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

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

// 5.b Ajouter Client (AVEC VALIDATION)
app.post('/clients', [
    body('nom').trim().escape().notEmpty().withMessage('Le nom est requis'),
    body('email').isEmail().normalizeEmail().withMessage('Email invalide')
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const supabaseUser = getAuthenticatedClient(req);
    if (!supabaseUser) return res.status(401).json({ error: "Non connecté" });

    const { nom, email } = req.body;

    const { data, error } = await supabaseUser
        .from('clients')
        .insert([{ nom, email, date_creation: new Date() }])
        .select();

    if (error) return res.status(400).json({ error: error.message });
    res.json({ message: "Client ajouté !", client: data[0] });
});

// 6. Lancer Robot (Manuel)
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

app.post('/parametres', [
    body('nom_entreprise').trim().escape().optional(),
    body('email_robot').isEmail().normalizeEmail().optional(),
    body('seuil_relance').isInt({ min: 1 }).optional()
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const supabaseUser = getAuthenticatedClient(req);
    if (!supabaseUser) return res.status(401).json({ error: "Non connecté" });

    const { id, nom_entreprise, email_robot, seuil_relance } = req.body;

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
