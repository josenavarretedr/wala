/* eslint-disable */

/**
 * Import function triggers from their respective submodules:
 *
 * const {onCall} = require("firebase-functions/v2/https");
 * const {onDocumentWritten} = require("firebase-functions/v2/firestore");
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */

const { onRequest } = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");


exports.scheduledAutoClose = require('./src/AccountsBalance/scheduledAutoClose');
exports.onTransactionWrite = require('./src/AccountsBalance/onTransactionWrite');
exports.lazyCloseIfNeeded = require('./src/AccountsBalance/lazyCloseIfNeeded');

// 💰 TRANSACTIONS - Procesamiento en background y eliminación/reversión de ventas
exports.processTransactionBackground = require('./src/Transaction/processTransactionBackground').processTransactionBackground;
exports.deleteSale = require('./src/Transaction/deleteSale').deleteSale;

// 🤖 CLASIFICACIÓN IA - Sistema de 3 Capas
exports.classifyProductRequest = require('./src/Inventory/classifyProductRequest').classifyProductRequest;
exports.onProductCorrected = require('./src/Inventory/onProductCorrected').onProductCorrected;
exports.classifyExpenseOnCreate = require('./src/Expense/classifyExpenseOnCreate').classifyExpenseOnCreate;

// 🏢 BUSINESS - Detección automática de industria
exports.onBusinessCreated = require('./src/Business/onBusinessCreated').onBusinessCreated;

// 📚 TAXONOMY - Generación de taxonomías base
exports.generateInitialTaxonomies = require('./src/Taxonomy/generateInitialTaxonomies').generateInitialTaxonomies;

// ⚙️ SETUP - Inicialización de taxonomías (ejecutar una sola vez)
exports.initializeTaxonomies = require('./src/Setup/initializeTaxonomies').initializeTaxonomies;

// INVENTORY AI CLASSIFICATION (Legacy - comentado)
// exports.onProductCreatedClassify = require('./src/Inventory/onProductCreatedClassify');
// exports.classifyProduct = require('./src/Inventory/classifyProductCallable');

// ✨ PROGRAMAS (MÓDULO JUNTOS)
exports.joinProgramByCode = require('./src/Programs/joinProgramByCode').joinProgramByCode;

// 📤 STORAGE - Procesamiento de archivos subidos
exports.processFileUpload = require('./src/Storage/processFileUpload').processFileUpload;

// 🖼️ SHARE - Renderizado de imágenes server-side (Gen2)
exports.renderToImageV2 = require('./src/Share/renderToImage').renderToImage;

// 💳 PAYMENTS - Mercado Pago Integration
const paymentApp = require("./src/Payments/paymentEndpoints");
exports.payments = onRequest(
  {
    cors: true,
    region: "southamerica-east1",
    timeoutSeconds: 60,
    memory: "256MiB",
  },
  paymentApp
);

// 🤖 AI PROXY - Proxy para llamadas a Grok/xAI (evita CORS)
exports.grokProxy = require('./src/AI/grokProxy').grokProxy;

// 🎙️ VOICE TRANSACTIONS - Procesamiento multimodal con Gemini (Gen2)
exports.processVoiceTransaction = require('./src/AI/processVoiceTransaction').processVoiceTransaction;

// 📧 ONBOARDING - Emails de onboarding via Resend
const onboarding = require('./src/Onboarding/index');
exports.onBusinessCreatedOnboarding = onboarding.onBusinessCreatedOnboarding;
exports.onStreakUpdated = onboarding.onStreakUpdated;
exports.activateBusinessFromPlan = onboarding.activateBusinessFromPlan;

// FUNCIÓN DE PRUEBA (remover en producción)
// exports.testScheduledAutoClose = require('./src/AccountsBalance/testScheduledAutoClose');



// 👑 ADMIN PANEL - Panel de administradores
const adminModule = require('./src/Admin/getAllUsersAdmin');
exports.adminGetAllBusinesses = adminModule.adminGetAllBusinesses;
exports.adminGetAllPrograms = adminModule.adminGetAllPrograms;
exports.adminUpdateSubscription = adminModule.adminUpdateSubscription;
exports.adminEnrollBusinessInProgram = adminModule.adminEnrollBusinessInProgram;

// 🎁 SUBSCRIPTIONS - Expiración de trials
exports.checkTrialExpiration = require('./src/Subscriptions/trialExpiration');
