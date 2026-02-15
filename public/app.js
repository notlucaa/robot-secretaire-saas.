// app.js - Version Sécurisée avec Authentification (Multi-Tenant)

// --- 0. AUTHENTIFICATION & CONFIGURATION ---
// IMPORTANT: On renomme la variable pour éviter le conflit avec le script global de Supabase
let mySupabaseClient = null;
let userSession = null;

// Initialisation de l'application
document.addEventListener('DOMContentLoaded', async () => {

    // 1. Récupérer la config du serveur
    try {
        const configRes = await fetch('/api/config');
        if (!configRes.ok) throw new Error("Erreur config");
        const config = await configRes.json();

        // 2. Init Supabase
        mySupabaseClient = window.supabase.createClient(config.url, config.key);

        // 3. Vérifier la session
        const { data: { session } } = await mySupabaseClient.auth.getSession();

        if (!session) {
            // Pas connecté ? -> Dehors !
            window.location.href = '/login.html';
            return;
        }

        userSession = session;
        console.log("Connecté en tant que :", userSession.user.email);

        // Afficher l'email dans la sidebar
        document.querySelector('.user-details .name').textContent = "Utilisateur";
        document.querySelector('.user-details .role').textContent = userSession.user.email;

        // 4. Lancer l'appli normalement
        initTheme();
        loadClientsIntoSelect();
        loadRetards();

        // 5. Gestionnaire Déconnexion
        const btnLogout = document.getElementById('btn-logout'); // On va devoir l'ajouter au HTML
        if (btnLogout) {
            btnLogout.addEventListener('click', async () => {
                await mySupabaseClient.auth.signOut();
                window.location.href = '/login.html';
            });
        }

    } catch (e) {
        console.error("Erreur critique auth:", e);
        document.body.innerHTML = "<h1>Erreur chargement application. Vérifiez la console.</h1>";
    }
});

// --- HELPER : Appel Sécurisé (AJOUTE LE TOKEN) ---
async function authenticatedFetch(url, options = {}) {
    if (!userSession) return null;

    const headers = options.headers || {};
    // On ajoute le token JWT
    headers['Authorization'] = `Bearer ${userSession.access_token}`;

    // On fusionne tout
    const newOptions = { ...options, headers };

    return fetch(url, newOptions);
}


// --- RESTE DU CODE (ADAPTÉ) ---

// DOM Elements
const tableBody = document.querySelector('#table-retards tbody');
const countElement = document.getElementById('count-retards');
const btnRefresh = document.getElementById('btn-refresh');
const btnRunRobot = document.getElementById('btn-run-robot');
const formFacture = document.getElementById('form-facture');
const btnThemeToggle = document.getElementById('theme-toggle');

// --- 0. Gestion du Thème (Sombre / Clair) ---
function initTheme() {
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

    const icon = btnThemeToggle.querySelector('i');
    if (newTheme === 'dark') {
        icon.classList.replace('ph-moon', 'ph-sun');
    } else {
        icon.classList.replace('ph-sun', 'ph-moon');
    }
});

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
        // [MODIF] Utilisation de authenticatedFetch
        const response = await authenticatedFetch('/retards');
        const data = await response.json();
        const factures = data.mauvais_payeurs || [];

        countElement.textContent = factures.length;

        const totalAmount = factures.reduce((acc, curr) => acc + (parseFloat(curr.montant) || 0), 0);
        document.getElementById('total-amount').textContent = totalAmount.toLocaleString('fr-FR') + ' €';

        tableBody.innerHTML = '';
        if (factures.length === 0) {
            tableBody.innerHTML = '<tr class="empty-message"><td colspan="5">Tout est calme... Aucun retard ! 🎉</td></tr>';
            document.getElementById('total-amount').textContent = '0 €';
            return;
        }

        factures.forEach(f => {
            const dateLimite = new Date(f.date_limite).toLocaleDateString('fr-FR');
            const diffTime = Math.abs(new Date() - new Date(f.date_limite));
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
        tableBody.innerHTML = '<tr class="empty-message"><td colspan="5" style="color:var(--tag-text-danger)">Erreur de connexion (ou session expirée).</td></tr>';
    }
}

// --- 2. Lancer le robot ---
btnRunRobot.addEventListener('click', async () => {
    const originalText = btnRunRobot.textContent;
    btnRunRobot.textContent = "⚙️ Analyse en cours...";
    btnRunRobot.disabled = true;

    try {
        // [MODIF] Authenticated
        const res = await authenticatedFetch('/run-robot', { method: 'POST' });
        const data = await res.json();

        setTimeout(() => {
            showToast("🤖 " + (data.message || "Terminé !"), 'success');
            loadRetards();
        }, 500);

    } catch (error) {
        showToast("Erreur lors du lancement du robot.", 'error');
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

    const client_id = document.getElementById('select-client').value;
    const montant = document.getElementById('input-montant').value;
    const date_limite = document.getElementById('input-date').value;

    try {
        // [MODIF] Authenticated
        const res = await authenticatedFetch('/facture', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ client_id, montant, date_limite })
        });

        if (res.ok) {
            const btn = formFacture.querySelector('button');
            const originalContent = btn.innerHTML;
            btn.innerHTML = "✅ Ajouté !";
            btn.style.background = "var(--success)";

            setTimeout(() => {
                btn.innerHTML = originalContent;
                btn.style.background = "";
            }, 2000);

            formFacture.reset();
            loadRetards();
        } else {
            showToast("Erreur lors de l'ajout.", 'error');
        }
    } catch (error) {
        console.error(error);
        showToast("Erreur réseau.", 'error');
    }
});

// Charger la liste des clients dans le SELECT
async function loadClientsIntoSelect() {
    const select = document.getElementById('select-client');
    try {
        // [MODIF] Authenticated
        const res = await authenticatedFetch('/clients');
        const clients = await res.json();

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
// --- 4. Navigation & Fonctions UX ---
function switchTab(tabName) {
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    document.getElementById(`nav-${tabName}`).classList.add('active');

    document.querySelectorAll('.section-view').forEach(el => el.classList.remove('active'));
    document.getElementById(`view-${tabName}`).classList.add('active');

    if (tabName === 'history') loadHistory();
    if (tabName === 'clients') loadClients();
    if (tabName === 'settings') loadSettings();
};

// Attacher les événements proprement (CSP Friendly)
document.getElementById('nav-dashboard').addEventListener('click', () => switchTab('dashboard'));
document.getElementById('nav-history').addEventListener('click', () => switchTab('history'));
document.getElementById('nav-clients').addEventListener('click', () => switchTab('clients'));
document.getElementById('nav-settings').addEventListener('click', () => switchTab('settings'));

window.filterTable = function () {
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

document.getElementById('btn-notif').addEventListener('click', (e) => {
    e.stopPropagation();
    const dropdown = document.getElementById('notif-dropdown');
    dropdown.classList.toggle('active');
});

document.addEventListener('click', () => {
    document.getElementById('notif-dropdown').classList.remove('active');
});

// --- 5. Charger l'Historique ---
async function loadHistory() {
    const tbody = document.getElementById('history-body');
    tbody.innerHTML = '<tr><td colspan="4">Chargement...</td></tr>';

    try {
        // [MODIF] Authenticated
        const res = await authenticatedFetch('/historique');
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
        // [MODIF] Authenticated
        const res = await authenticatedFetch('/clients');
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

            // [MODIF] Authenticated
            const res = await authenticatedFetch('/clients', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nom, email })
            });

            if (res.ok) {
                btn.innerHTML = '✅ Client Créé !';
                btn.style.background = 'var(--accent-success)';

                formClient.reset();
                loadClients();
                loadClientsIntoSelect();

                setTimeout(() => {
                    btn.innerHTML = originalText;
                    btn.style.background = '';
                    btn.disabled = false;
                }, 2000);
            } else {
                showToast("Erreur serveur lors de la création client.", 'error');
                btn.disabled = false;
                btn.innerHTML = originalText;
            }
        } catch (error) {
            console.error(error);
            showToast("Erreur réseau.", 'error');
            btn.disabled = false;
            btn.innerHTML = originalText;
        }
    });
}

// --- 8. Gestion des Paramètres ---
const formSettings = document.getElementById('form-settings');

async function loadSettings() {
    try {
        // [MODIF] Authenticated
        const res = await authenticatedFetch('/parametres');
        const data = await res.json();

        // Remplir le formulaire
        document.getElementById('setting-id').value = data.id || "";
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
            // [MODIF] Authenticated
            const res = await authenticatedFetch('/parametres', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, nom_entreprise, email_robot, seuil_relance })
            });

            if (res.ok) {
                showToast("Paramètres mis à jour !", 'success');
            } else {
                showToast("Erreur lors de la sauvegarde.", 'error');
            }
        } catch (e) {
            console.error(e);
            showToast("Erreur réseau", 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = originalText;
        }
    });
}
// Note: loadSettings est maintenant appelé via switchTab('settings') ou manuellement si nécessaire

btnRefresh.addEventListener('click', loadRetards);

// --- 9. Toast Notifications ---
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return; // Sécurité

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <i class="ph ${type === 'success' ? 'ph-check-circle' : type === 'error' ? 'ph-warning-circle' : 'ph-info'}"></i>
        <span>${message}</span>
    `;

    container.appendChild(toast);

    // Auto remove via CSS animation timing (3s total)
    setTimeout(() => {
        toast.remove();
    }, 3000);
}
