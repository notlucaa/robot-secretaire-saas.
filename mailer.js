const nodemailer = require('nodemailer');

async function configurerMailer() {
    // Si on a les variables dans le .env, on les utilise (PROD)
    if (process.env.SMTP_HOST && process.env.SMTP_USER) {
        return nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: process.env.SMTP_PORT || 587,
            secure: false, // true pour 465, false pour les autres ports
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
            },
        });
    }

    // Sinon, on garde le mode test (DEV)
    console.log("⚠️  Aucune config SMTP trouvée, utilisation du mode TEST (Ethereal)...");
    let testAccount = await nodemailer.createTestAccount();
    return nodemailer.createTransport({
        host: "smtp.ethereal.email",
        port: 587,
        secure: false,
        auth: {
            user: testAccount.user,
            pass: testAccount.pass,
        },
    });
}

async function envoyerEmail(destinataire, objet, message, emailExpediteur = process.env.SMTP_FROM || 'robot@mon-saas.com') {
    const transporter = await configurerMailer();

    // On envoie le mail
    let info = await transporter.sendMail({
        from: `"Robot Secrétaire" <${emailExpediteur}>`,
        to: destinataire,
        subject: objet,
        text: message,
        html: `<div style="font-family: sans-serif; line-height: 1.6;">
                <p>${message.replace(/\n/g, '<br>')}</p>
                <hr>
                <small>Ce message a été envoyé automatiquement par votre Robot Secrétaire.</small>
               </div>`
    });

    console.log(`   📨 Email envoyé à ${destinataire} ! ID: ${info.messageId}`);

    // Si on est encore en mode test, on affiche le lien
    if (info.messageId && !process.env.SMTP_HOST) {
        console.log(`   👀 Voir le mail (Mode Test) : ${nodemailer.getTestMessageUrl(info)}`);
    }
}

module.exports = { envoyerEmail };
