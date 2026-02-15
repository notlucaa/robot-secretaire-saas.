const nodemailer = require('nodemailer');

async function configurerMailer() {
    // On crée un compte de test "Ethereal" automatiquement
    // C'est une fausse boîte mail parfaite pour les développeurs
    let testAccount = await nodemailer.createTestAccount();

    // On configure le transporteur (le facteur)
    let transporter = nodemailer.createTransport({
        host: "smtp.ethereal.email",
        port: 587,
        secure: false,
        auth: {
            user: testAccount.user,
            pass: testAccount.pass,
        },
    });

    return { transporter, testAccount };
}

async function envoyerEmail(destinataire, objet, message, emailExpediteur = 'robot@mon-saas.com') {
    const { transporter } = await configurerMailer();

    // On envoie le mail
    let info = await transporter.sendMail({
        from: `"Robot Secrétaire" <${emailExpediteur}>`,
        to: destinataire,
        subject: objet,
        text: message,
        html: `<p>${message.replace(/\n/g, '<br>')}</p>` // Version HTML simple (avec retours à la ligne)
    });

    console.log(`   📨 Email envoyé ! ID: ${info.messageId}`);
    // C'est la magie d'Ethereal : il te donne une URL pour voir le mail dans ton navigateur
    console.log(`   👀 Voir le mail (Cliquer ici) : ${nodemailer.getTestMessageUrl(info)}`);
}

module.exports = { envoyerEmail };
