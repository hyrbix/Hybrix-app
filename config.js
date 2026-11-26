/* ============================================================
   CONFIGURACIÓN DE LA APP HYBRIX
   Aquí pegas los datos de tu proyecto de Firebase.
   Mientras "apiKey" esté vacío, la app guarda todo solo en el celular.
   ============================================================ */
window.HX_CONFIG = {

  // 1) Pega aquí lo que te da Firebase (Configuración del proyecto → Tus apps → Web)
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: ""
  },

  // 2) Tu correo de administrador (con el que te vas a registrar en la app)
  adminEmail: "",

  // 3) Cobro: link de pago (Mercado Pago, Stripe, Buq…). Déjalo vacío si cobras en recepción.
  payUrl: "",
  priceText: "",            // ejemplo: "$299 al mes"

  // 4) WhatsApp del gym para avisar "ya pagué" (solo números, con 52 y lada). Ejemplo: "529991234567"
  whatsapp: ""
};
