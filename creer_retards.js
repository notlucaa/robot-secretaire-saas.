const supabase = require('./supabaseClient');

async function genererMauvaisPayeurs() {
    console.log("😈 Création de faux mauvais payeurs...");

    // On a besoin d'un ID client valide (le fameux ID 7)
    const CLIENT_ID = 7;

    const aujourdhui = new Date();

    // 1. Un retard moyen (4 jours) -> Doit déclencher "Rappel Gentil"
    const dateMoyenne = new Date(aujourdhui);
    dateMoyenne.setDate(aujourdhui.getDate() - 4); // Il y a 4 jours

    // 2. Un gros retard (15 jours) -> Doit déclencher "Email Menaçant"
    const dateGrosRetard = new Date(aujourdhui);
    dateGrosRetard.setDate(aujourdhui.getDate() - 15); // Il y a 15 jours

    // 3. Un petit retard (1 jour) -> Pas d'action
    const datePetitRetard = new Date(aujourdhui);
    datePetitRetard.setDate(aujourdhui.getDate() - 1); // Hier

    const factures = [
        { client_id: CLIENT_ID, montant: 100, date_limite: dateMoyenne, reference: `RETARD-MOYEN-${Date.now()}` },
        { client_id: CLIENT_ID, montant: 2000, date_limite: dateGrosRetard, reference: `GROS-RETARD-${Date.now()}` },
        { client_id: CLIENT_ID, montant: 50, date_limite: datePetitRetard, reference: `PETIT-RETARD-${Date.now()}` }
    ];

    for (const f of factures) {
        const { error } = await supabase
            .from('factures')
            .insert([{
                ...f,
                date_emission: new Date()
            }]);

        if (error) console.error("Erreur création :", error.message);
        else console.log(`Facture ${f.reference} créée (Date limite : ${f.date_limite.toISOString().split('T')[0]})`);
    }

    console.log("✅ C'est fait ! Lance 'node robot.js' pour voir la réaction.");
}

genererMauvaisPayeurs();
