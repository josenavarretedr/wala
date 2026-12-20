/* eslint-disable */

/**
 * Cargador paralelo del catalogo del negocio bajo `businesses/{businessId}`
 * para alimentar `buildVoiceBusinessContext`.
 *
 * No inicializa Firestore al importar el modulo (usa getter perezoso).
 */

const ANONYMOUS_CLIENT_ID = 'anonymous-client';
const ALLOWED_EXPENSE_CATEGORIES = Object.freeze(['overhead', 'labor']);

function getDefaultDb() {
  const admin = require('firebase-admin');
  if (!admin.apps.length) {
    admin.initializeApp();
  }
  return admin.firestore();
}

function getDocsFromSnap(snap) {
  return snap && Array.isArray(snap.docs) ? snap.docs : [];
}

function mapDocData(doc) {
  const data = doc && typeof doc.data === 'function' ? doc.data() || {} : {};
  const docId = doc && doc.id !== undefined ? doc.id : '';
  return {
    ...data,
    id: data.id || docId,
  };
}

/**
 * Carga en paralelo los documentos y colecciones del negocio y aplica
 * los filtros base compatibles con `buildVoiceBusinessContext`.
 *
 * @param {Object} params
 * @param {Object} [params.db]
 * @param {string} params.businessId
 * @param {Object|null} [params.existingBusinessData]
 * @param {Object|null} [params.existingConfigData]
 * @returns {Promise<{
 *   business: Object|null,
 *   config: Object|null,
 *   businessProfile: Object|null,
 *   products: Array<Object>,
 *   clients: Array<Object>,
 *   suppliers: Array<Object>,
 *   expenses: Array<Object>
 * }>}
 */
async function loadVoiceBusinessCatalog({
  db,
  businessId,
  existingBusinessData,
  existingConfigData,
} = {}) {
  if (!businessId || typeof businessId !== 'string' || !businessId.trim()) {
    throw new Error('businessId is required to load voice catalog');
  }

  const firestore = db || getDefaultDb();
  const basePath = `businesses/${businessId}`;

  const businessPromise =
    existingBusinessData !== undefined && existingBusinessData !== null
      ? Promise.resolve(existingBusinessData)
      : firestore
        .doc(basePath)
        .get()
        .then((snap) => (snap.exists ? snap.data() || {} : null));

  const configPromise =
    existingConfigData !== undefined && existingConfigData !== null
      ? Promise.resolve(existingConfigData)
      : firestore
        .doc(`${basePath}/settings/config`)
        .get()
        .then((snap) => (snap.exists ? snap.data() || {} : null));

  const profilePromise = firestore
    .doc(`${basePath}/settings/businessProfile`)
    .get()
    .then((snap) => (snap.exists ? snap.data() || {} : null));

  const productsPromise = firestore.collection(`${basePath}/products`).get();
  const clientsPromise = firestore.collection(`${basePath}/clients`).get();
  const suppliersPromise = firestore.collection(`${basePath}/suppliers`).get();
  const expensesPromise = firestore.collection(`${basePath}/expenses`).get();

  const [
    business,
    config,
    businessProfile,
    productsSnap,
    clientsSnap,
    suppliersSnap,
    expensesSnap,
  ] = await Promise.all([
    businessPromise,
    configPromise,
    profilePromise,
    productsPromise,
    clientsPromise,
    suppliersPromise,
    expensesPromise,
  ]);

  const products = getDocsFromSnap(productsSnap)
    .map(mapDocData)
    .filter((item) => item.type !== 'RAW_MATERIAL' && item.isActive !== false);

  const clients = getDocsFromSnap(clientsSnap)
    .filter((doc) => {
      const mapped = mapDocData(doc);
      return (
        doc.id !== ANONYMOUS_CLIENT_ID &&
        mapped.id !== ANONYMOUS_CLIENT_ID &&
        mapped.uuid !== ANONYMOUS_CLIENT_ID
      );
    })
    .map(mapDocData);

  const suppliers = getDocsFromSnap(suppliersSnap)
    .map(mapDocData)
    .filter((item) => item.isActive !== false);

  const expenses = getDocsFromSnap(expensesSnap)
    .map(mapDocData)
    .filter((item) => ALLOWED_EXPENSE_CATEGORIES.includes(item.category));

  return {
    business,
    config,
    businessProfile,
    products,
    clients,
    suppliers,
    expenses,
  };
}

module.exports = {
  loadVoiceBusinessCatalog,
};
