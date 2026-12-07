/* ============================================================
   CONFIGURACIÓN DE LA APP HYBRIX
   Aquí pegas los datos de tu proyecto de Firebase.
   Mientras "apiKey" esté vacío, la app guarda todo solo en el celular.
   ============================================================ */
window.HX_CONFIG = {

  // 1) Pega aquí lo que te da Firebase (Configuración del proyecto → Tus apps → Web)
  firebase: {
    apiKey: "AIzaSyC0NrvODX_Yw0oLiuaAtBCayPjyBmRwYTA",
    authDomain: "hybrix-app.firebaseapp.com",
    projectId: "hybrix-app",
    storageBucket: "hybrix-app.firebasestorage.app",
    messagingSenderId: "703014724397",
    appId: "1:703014724397:web:b33f4413b2d5f8b47729a4"
  },

  // 2) Tu correo de administrador (con el que te vas a registrar en la app)
  adminEmail: "arma_felice@hotmail.com",

  // 3) Cobro: link de pago (Mercado Pago, Stripe, Buq…). Déjalo vacío si cobras en recepción.
  payUrl: "",
  priceText: "",            // ejemplo: "$299 al mes"

  // 4) WhatsApp del gym para avisar "ya pagué" (solo números, con 52 y lada). Ejemplo: "529991234567"
  whatsapp: "529381526705",

  // 5) Servidor (Cloudflare Worker) para IA y Strava. Ejemplo: "https://hybrix.tu-cuenta.workers.dev"
  workerUrl: "https://hybrix.afrex-carmen.workers.dev",

  // 6) Strava: el "Client ID" de tu app en https://www.strava.com/settings/api
  stravaClientId: "304634"
};
