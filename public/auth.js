
// auth.js - Gestion de l'authentification (Login/Sign Up)

// On attend que la page soit chargée
document.addEventListener('DOMContentLoaded', async () => {

    // 1. Récupérer la config Supabase depuis le serveur
    const configRes = await fetch('/api/config');
    const config = await configRes.json();

    if (!config.url || !config.key) {
        console.error("Impossible de charger la configuration Supabase");
        return;
    }

    // 2. Initialiser Supabase
    const supabase = window.supabase.createClient(config.url, config.key);

    // 3. Vérifier si déjà connecté
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
        // Déjà connecté -> Hop on va sur l'app
        window.location.href = '/dashboard.html';
        return;
    }

    // --- DOM Elements ---
    const authForm = document.getElementById('auth-form');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    const btnLogin = document.getElementById('btn-login');
    const btnSignup = document.getElementById('btn-signup');
    const msgElement = document.getElementById('error-msg');

    function showMessage(msg, type = 'error') {
        if (!msgElement) return;
        msgElement.textContent = msg;
        msgElement.style.display = 'block';

        // Reset classes
        msgElement.classList.remove('error', 'success');
        msgElement.classList.add(type);
    }

    // --- LOGIN ---
    if (authForm) {
        authForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            msgElement.style.display = 'none';
            btnLogin.disabled = true;
            btnLogin.textContent = "Connexion...";

            const email = emailInput.value;
            const password = passwordInput.value;

            const { data, error } = await supabase.auth.signInWithPassword({
                email,
                password
            });

            if (error) {
                showMessage("Erreur : " + error.message, 'error');
                btnLogin.disabled = false;
                btnLogin.textContent = "Se connecter";
            } else {
                // Succès
                window.location.href = '/dashboard.html';
            }
        });
    }

    // --- SIGN UP ---
    if (btnSignup) {
        btnSignup.addEventListener('click', async () => {
            const email = emailInput.value;
            const password = passwordInput.value;

            if (!email || !password) {
                showMessage("Merci de remplir l'email et le mot de passe pour créer un compte.", 'error');
                return;
            }

            if (password.length < 6) {
                showMessage("Le mot de passe doit faire au moins 6 caractères.", 'error');
                return;
            }

            msgElement.style.display = 'none'; // Reset before trying
            btnSignup.disabled = true;
            btnSignup.textContent = "Création...";

            const { data, error } = await supabase.auth.signUp({
                email,
                password
            });

            if (error) {
                showMessage("Erreur inscription : " + error.message, 'error');
                btnSignup.disabled = false;
                btnSignup.textContent = "Créer un compte";
            } else {
                showMessage("Compte créé ! Vérifiez vos emails et connectez-vous.", 'success');

                if (data.session) {
                    // Auto-redirect if session is active
                    setTimeout(() => {
                        window.location.href = '/dashboard.html';
                    }, 2000);
                } else {
                    btnSignup.disabled = false;
                    btnSignup.textContent = "Créer un compte";
                }
            }
        });
    }
});
