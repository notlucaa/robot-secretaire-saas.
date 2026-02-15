const API_URL = '';

// DOM Elements
const tableBody = document.querySelector('#table-retards tbody');
const countElement = document.getElementById('count-retards');
const btnRefresh = document.getElementById('btn-refresh');
const btnRunRobot = document.getElementById('btn-run-robot');
const formFacture = document.getElementById('form-facture');
const btnThemeToggle = document.getElementById('theme-toggle');

// --- 0. Gestion du Thème (Sombre / Clair) ---
function initTheme() {
    // Vérifie si un thème est sauvegardé ou si l'utilisateur préfère le mode sombre
    const savedTheme = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

    if (savedTheme === 'dark' || (!savedTheme && prefersDark)) {
        document.documentElement.setAttribute('data-theme', 'dark');
        updateThemeIcon('dark');
    } else {
        document.documentElement.setAttribute('data-theme', 'light');
        updateThemeIcon('light');
    }
}

btnThemeToggle.addEventListener('click', () => {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';

    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);

    // Change l'icône (Phosphor Icons)
    const icon = btnThemeToggle.querySelector('i');
    if (newTheme === 'dark') {
        icon.classList.replace('ph-moon', 'ph-sun');
    } else {
        icon.classList.replace('ph-sun', 'ph-moon');
    }
});

// Initialiser le thème au chargement
initTheme();
// Helper pour l'initTheme aussi
function updateThemeIcon(theme) {
    const icon = btnThemeToggle.querySelector('i');
    if (theme === 'dark') {
        icon.classList.remove('ph-moon'); icon.classList.add('ph-sun');
    } else {
        icon.classList.remove('ph-sun'); icon.classList.add('ph-moon');
    }
}

// --- 1. Charger les retards ---
async function loadRetards() {
    tableBody.innerHTML = '<tr class="empty-message"><td colspan="5">Chargement...</td></tr>';

    try {
        const response = await fetch('/retards');
        const data = await response.json();
        const factures = data.mauvais_payeurs || [];

        countElement.textContent = factures.length;

        // Calcul du montant total
        const totalAmount = factures.reduce((acc, curr) => acc + (parseFloat(curr.montant) || 0), 0);
        document.getElementById('total-amount').textContent = totalAmount.toLocaleString('fr-FR') + ' €';

        tableBody.innerHTML = '';
        if (factures.length === 0) {
            tableBody.innerHTML = '<tr class="empty-message"><td colspan="5">Tout est calme... Aucun retard ! 🎉</td></tr>';
            // Reset stats
            document.getElementById('total-amount').textContent = '0 €';
            return;
        }

        factures.forEach(f => {
            const dateLimite = new Date(f.date_limite).toLocaleDateString('fr-FR');
            const today = new Date();
            const diffTime = Math.abs(today - new Date(f.date_limite));
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            let statusBadge = '<span class="tag tag-warning">Retard léger</span>';
            if (diffDays > 10) statusBadge = '<span class="tag tag-danger">Critique 🔥</span>';

            const row = `
                <tr>
                    <td>
                        <div style="display:flex; align-items:center; gap:0.5rem">
                            <div class="avatar" style="width:30px;height:30px;font-size:0.8rem">${f.clients.nom.charAt(0)}</div>
                            <strong>${f.clients.nom}</strong>
                        </div>
                    </td>
                    <td style="font-weight:700">${f.montant} €</td>
                    <td>${dateLimite}</td>
                    <td>${diffDays} jours</td>
                    <td>${statusBadge}</td>
                </tr>
            `;
            tableBody.innerHTML += row;
        });

    } catch (error) {
        console.error("Erreur chargement:", error);
        tableBody.innerHTML = '<tr class="empty-message"><td colspan="5" style="color:var(--tag-text-danger)">Erreur de connexion au serveur.</td></tr>';
    }
}

// --- 2. Lancer le robot ---
btnRunRobot.addEventListener('click', async () => {
    const originalText = btnRunRobot.textContent;
    btnRunRobot.textContent = "⚙️ Analyse en cours...";
    btnRunRobot.disabled = true;

    try {
        const res = await fetch('/run-robot', { method: 'POST' });
        const data = await res.json();

        // Petit délai pour simuler le travail et voir l'animation
        setTimeout(() => {
            alert("🤖 Rapport du robot : \n" + (data.message || "Terminé !"));
            loadRetards();
        }, 500);

    } catch (error) {
        alert("Erreur lors du lancement du robot.");
    } finally {
        setTimeout(() => {
            btnRunRobot.textContent = originalText;
            btnRunRobot.disabled = false;
        }, 500);
    }
});

// --- 3. Ajouter une facture ---
formFacture.addEventListener('submit', async (e) => {
    e.preventDefault();

    // On récupère l'ID depuis le SELECT maintenant
    const client_id = document.getElementById('select-client').value;
    const montant = document.getElementById('input-montant').value;
    const date_limite = document.getElementById('input-date').value;

    try {
        const res = await fetch('/facture', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ client_id, montant, date_limite })
        });

        if (res.ok) {
            // Effet visuel de succès
            const btn = formFacture.querySelector('button');
            const originalContent = btn.innerHTML;
            btn.innerHTML = "✅ Ajouté !";
            btn.style.background = "var(--success)"; // Assure-toi que cette variable existe ou utilise une couleur

            setTimeout(() => {
                btn.innerHTML = originalContent;
                btn.style.background = ""; // Reset
            }, 2000);

            formFacture.reset();
            // Recharger le select pour remettre l'option par défaut proprement si besoin, ou juste loadRetards
            loadRetards();
        } else {
            alert("Erreur lors de l'ajout.");
        }
    } catch (error) {
        console.error(error);
        alert("Erreur réseau.");
    }
});

// Charger la liste des clients dans le SELECT
async function loadClientsIntoSelect() {
    const select = document.getElementById('select-client');
    try {
        const res = await fetch('/clients');
        const clients = await res.json();

        // Garder l'option par défaut
        select.innerHTML = '<option value="" disabled selected>Choisir un client...</option>';

        clients.forEach(c => {
            const option = document.createElement('option');
            option.value = c.id;
            option.textContent = `${c.nom}`;
            select.appendChild(option);
        });
    } catch (error) {
        console.error("Erreur chargement clients select:", error);
        select.innerHTML = '<option disabled>Erreur chargement</option>';
    }
}

// --- 4. Navigation & Fonctions UX ---

// Navigation entre les onglets
window.switchTab = function (tabName) {
    // 1. Gérer les classes active du menu
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    document.getElementById(`nav-${tabName}`).classList.add('active');

    // 2. Gérer l'affichage des sections
    document.querySelectorAll('.section-view').forEach(el => el.classList.remove('active'));
    document.getElementById(`view-${tabName}`).classList.add('active');

    // 3. Charger les données si besoin
    if (tabName === 'history') loadHistory();
    if (tabName === 'clients') loadClients();
};

// Recherche / Filtre (Dashboard)
window.filterTable = function () {
    // Détecte quelle table filtrer selon la vue active
    const activeView = document.querySelector('.section-view.active').id;
    const query = document.getElementById('search-input').value.toLowerCase();

    let selector = '#table-retards tbody tr:not(.empty-message)';
    if (activeView === 'view-clients') selector = '#table-clients tbody tr';

    const rows = document.querySelectorAll(selector);
    rows.forEach(row => {
        const text = row.innerText.toLowerCase();
        row.style.display = text.includes(query) ? '' : 'none';
    });
};

// Notification Toggle
document.getElementById('btn-notif').addEventListener('click', (e) => {
    e.stopPropagation();
    const dropdown = document.getElementById('notif-dropdown');
    dropdown.classList.toggle('active');
});

// Fermer le dropdown si on clique ailleurs
document.addEventListener('click', () => {
    document.getElementById('notif-dropdown').classList.remove('active');
});

// --- 5. Charger l'Historique ---
async function loadHistory() {
    const tbody = document.getElementById('history-body');
    tbody.innerHTML = '<tr><td colspan="4">Chargement...</td></tr>';

    try {
        const res = await fetch('/historique');
        const data = await res.json();

        if (!data.historique || data.historique.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:2rem">Aucune activité enregistrée.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        data.historique.forEach(h => {
            const date = new Date(h.date_envoi).toLocaleString('fr-FR');
            const clientNom = h.factures?.clients?.nom || "Client inconnu";
            const montant = h.factures?.montant ? `${h.factures.montant} €` : "-";

            tbody.innerHTML += `
                <tr>
                    <td>${date}</td>
                    <td><strong>${clientNom}</strong></td>
                    <td><span class="history-type-badge type-${h.type_message}">${h.type_message}</span></td>
                    <td>${montant}</td>
                </tr>
            `;
        });

    } catch (e) {
        console.error(e);
        tbody.innerHTML = '<tr><td colspan="4" style="color:red">Erreur chargement</td></tr>';
    }
}

// --- 6. Charger les Clients ---
async function loadClients() {
    const tbody = document.getElementById('clients-body');
    tbody.innerHTML = '<tr><td colspan="4">Chargement...</td></tr>';

    try {
        const res = await fetch('/clients');
        const data = await res.json();

        if (!data || data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4">Aucun client trouvé.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        data.forEach(c => {
            tbody.innerHTML += `
                <tr>
                    <td>#${c.id}</td>
                    <td><strong>${c.nom}</strong></td>
                    <td><a href="mailto:${c.email}" style="color:var(--primary)">${c.email}</a></td>
                    <td><button class="btn-ghost" title="Voir" aria-label="Voir"><i class="ph ph-eye"></i></button></td>
                </tr>
            `;
        });
    } catch (e) {
        console.error(e);
        tbody.innerHTML = '<tr><td colspan="4" style="color:red">Erreur chargement</td></tr>';
    }

}

// --- 7. Gestion du formulaire "Nouveau Client" ---
const formClient = document.getElementById('form-client');
if (formClient) {
    formClient.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nom = document.getElementById('client-nom').value;
        const email = document.getElementById('client-email').value;
        const btn = formClient.querySelector('button');
        const originalText = btn.innerHTML;

        try {
            btn.disabled = true;
            btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Création...';

            const res = await fetch('/clients', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nom, email })
            });

            if (res.ok) {
                // Succès visuel
                btn.innerHTML = '✅ Client Créé !';
                btn.style.background = 'var(--accent-success)';

                formClient.reset();
                loadClients(); // Rafraîchir la liste affichée
                loadClientsIntoSelect(); // Rafraîchir le select du dashboard

                setTimeout(() => {
                    btn.innerHTML = originalText;
                    btn.style.background = '';
                    btn.disabled = false;
                }, 2000);
            } else {
                alert("Erreur serveur lors de la création.");
                btn.disabled = false;
                btn.innerHTML = originalText;
            }
        } catch (error) {
            console.error(error);
            alert("Erreur réseau.");
            btn.disabled = false;
            btn.innerHTML = originalText;
        }
    });
}

// --- 8. Gestion des Paramètres ---
const formSettings = document.getElementById('form-settings');

async function loadSettings() {
    try {
        const res = await fetch('/parametres');
        if (!res.ok) return; // Pas encore configuré ou erreur

        const data = await res.json();

        // Remplir le formulaire
        document.getElementById('setting-id').value = data.id;
        document.getElementById('setting-nom').value = data.nom_entreprise || "";
        document.getElementById('setting-email').value = data.email_robot || "";
        document.getElementById('setting-seuil').value = data.seuil_relance || 3;

    } catch (e) {
        console.error("Erreur chargement paramètres", e);
    }
}

if (formSettings) {
    formSettings.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = formSettings.querySelector('button');
        const originalText = btn.innerHTML;

        const id = document.getElementById('setting-id').value;
        const nom_entreprise = document.getElementById('setting-nom').value;
        const email_robot = document.getElementById('setting-email').value;
        const seuil_relance = document.getElementById('setting-seuil').value;

        btn.disabled = true;
        btn.textContent = "Sauvegarde...";

        try {
            const res = await fetch('/parametres', {
                method: 'POST', // On utilise POST pour update ici simplifé
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, nom_entreprise, email_robot, seuil_relance })
            });

            if (res.ok) {
                alert("Paramètres mis à jour !");
            } else {
                alert("Erreur lors de la sauvegarde.");
            }
        } catch (e) {
            console.error(e);
            alert("Erreur réseau");
        } finally {
            btn.disabled = false;
            btn.innerHTML = originalText;
        }
    });
}

// Charger les paramètres au démarrage
loadSettings();

btnRefresh.addEventListener('click', loadRetards);

// Charger au démarrage
loadClientsIntoSelect();
loadRetards();
