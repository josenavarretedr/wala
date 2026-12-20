// apps/web/src/services/transactions/firestoreTransactionAdapters.js

import {
  getFirestore,
  collection,
  query,
  where,
  limit,
  getDocs,
  Timestamp,
} from 'firebase/firestore';
import appFirebase from '@/firebaseInit';
import { ensureBusinessId } from '@/composables/useBusinessUtils';
import { useTransaccion } from '@/composables/useTransaction';
import { useInventory } from '@/composables/useInventory';
import { useExpenses } from '@/composables/useExpenses';

/**
 * Crea adaptadores Firestore compatibles con el motor headless de transacciones.
 *
 * @param {Object} [params={}]
 * @param {string} [params.businessId] - Business ID explícito (fallback a ensureBusinessId())
 * @param {Object|null} [params.user] - Usuario ejecutor opcional (reservado para contexto/auditoría)
 * @param {Object} [params.db] - Instancia de Firestore opcional (fallback a getFirestore(appFirebase))
 * @param {Object} [params.hooks={}] - Hooks opcionales de integración/telemetría
 * @param {Object} [params.composables={}] - Overrides opcionales: { transaction, inventory, expenses }
 * @returns {Object} Contrato de adaptadores para transactionRunner
 */
export function createFirestoreTransactionAdapters({
  businessId,
  user = null,
  db,
  hooks = {},
  composables = {},
} = {}) {
  const resolvedBusinessId = businessId || ensureBusinessId();
  const firestoreDb = db || getFirestore(appFirebase);

  const transactionApi = composables.transaction || useTransaccion({ businessId: resolvedBusinessId });
  const inventoryApi = composables.inventory || useInventory({ businessId: resolvedBusinessId });
  const expensesApi = composables.expenses || useExpenses({ businessId: resolvedBusinessId });

  // Mantiene referencia explícita opcional para integraciones futuras sin alterar el contrato.
  void user;

  const findExpenseByDescription = async (description) => {
    const q = query(
      collection(firestoreDb, 'businesses', resolvedBusinessId, 'expenses'),
      where('description', '==', description),
      limit(1)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      return null;
    }
    const docSnap = snapshot.docs[0];
    return {
      id: docSnap.id,
      ...docSnap.data(),
    };
  };

  return {
    createTransaction: async (cleanTransaction) => transactionApi.createTransaction(cleanTransaction),
    createStockLog: async (item, typeStockLog) => inventoryApi.createStockLog(item, typeStockLog),
    getProductById: async (productId) => inventoryApi.getProductById(productId),
    createProductItem: async (newProduct, materialType) => inventoryApi.createItem(newProduct, materialType),
    updateProduct: async (productId, updatedData) => inventoryApi.updateProduct(productId, updatedData),
    createExpenseWithLog: async (expenseData, logData) => expensesApi.createExpenseWithLog(expenseData, logData),
    addLogToExpense: async (expenseId, logData) => expensesApi.addLogToExpense(expenseId, logData),
    updateExpenseMetadata: async (expenseId) => expensesApi.updateExpenseMetadata(expenseId),
    getExpenseById: async (expenseId) => expensesApi.getExpenseById(expenseId),
    findExpenseByDescription,
    createTimestamp: () => Timestamp.now(),
    ...(hooks.processMaterialPurchases ? { processMaterialPurchases: hooks.processMaterialPurchases } : {}),
    startOperationChain: hooks.startOperationChain || (() => ({ addStep: async () => {}, finish: async () => {} })),
    logTransactionOperation: hooks.logTransactionOperation || (async () => null),
    updateSupplierMetadata: hooks.updateSupplierMetadata || (async () => {}),
    trackTransactionCreated: hooks.trackTransactionCreated || (() => {}),
    onExpenseStoreReset: hooks.onExpenseStoreReset || (() => {}),
  };
}
