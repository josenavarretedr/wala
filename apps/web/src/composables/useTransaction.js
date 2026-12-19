// src/composables/useTransaction.js

import { getFirestore, collection, setDoc, doc, updateDoc, serverTimestamp, getDocs, getDoc, query, where, deleteDoc, orderBy, limit as firestoreLimit } from 'firebase/firestore';
import appFirebase from '@/firebaseInit';

import { ensureBusinessId } from "@/composables/useBusinessUtils";


const db = getFirestore(appFirebase);

export function useTransaccion(options = {}) {
  const defaultBusinessId = typeof options === 'string'
    ? options
    : (options?.businessId || null);

  const resolveBusinessId = (explicitBusinessId = null) => (
    explicitBusinessId || defaultBusinessId || ensureBusinessId()
  );

  const createTransaction = async (transaction, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);

      // ✅ IMPORTANTE: Validar que uuid existe
      if (!transaction.uuid) {
        console.error('❌ Transaction must have a uuid');
        throw new Error('Transaction must have a uuid');
      }

      // ✅ IMPORTANTE: Establecer id = uuid para consistencia total
      transaction.id = transaction.uuid;

      const transactionRef = doc(db, 'businesses', businessId, 'transactions', transaction.uuid);

      await setDoc(transactionRef, {
        ...transaction,
        id: transaction.uuid, // Garantizar consistencia
        createdAt: serverTimestamp(),
      });

      console.log('✅ Transaction created with uuid:', transaction.uuid);
    } catch (error) {
      console.error('Error creating transaction: ', error);
      throw error;
    }
  };

  const updateTransaction = async (transactionId, updatedData, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);


      const transactionRef = doc(db, 'businesses', businessId, 'transactions', transactionId);
      await updateDoc(transactionRef, {
        ...updatedData,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('Error updating transaction: ', error);
      throw error;
    }
  };

  const getAllTransactions = async (explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);


      console.log('El id del negocio es, desde el useTransactions: ', businessId);

      const transactionsSnapshot = await getDocs(collection(db, 'businesses', businessId, 'transactions'));

      const transactions = [];

      transactionsSnapshot.forEach(doc => {
        transactions.push({
          id: doc.id,
          ...doc.data(),
        });

        console.log(doc.id, " => ", doc.data());
      });

      return transactions
    } catch (error) {
      console.error('Error fetching transactions: ', error);
      throw error;
    }
  };

  const getTransactionByID = async (transactionID, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);
      console.log('El id del negocio es, desde el useTransactions: ', businessId);
      const transactionRef = doc(db, `businesses/${businessId}/transactions`, transactionID);
      const docSnap = await getDoc(transactionRef);
      if (docSnap.exists()) {
        return {
          id: docSnap.id,
          ...docSnap.data()
        };
      } else {
        console.log('No such document!');
        return null;
      }
    } catch (error) {
      console.error('Error fetching transaction by ID: ', error);
      throw error;
    }
  };

  const getTransactionsTodayCmps = async (explicitBusinessId = null) => {
    const businessId = resolveBusinessId(explicitBusinessId);
    console.log('El id del negocio es, desde el useTransactions: ', businessId);


    let transactions = [];
    // Obtén el inicio del día actual (00:00:00)
    const today = new Date();
    const startOfDay = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate()
    );

    // Obtén el final del día actual (23:59:59)
    const endOfDay = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + 1
    );
    const q = query(
      collection(db, `businesses/${businessId}/transactions`),
      where("createdAt", ">=", startOfDay),
      where("createdAt", "<", endOfDay)
    );

    // Ejecuta la consulta y almacena los resultados en `dailyData`
    const querySnapshot = await getDocs(q);
    querySnapshot.forEach((doc) => {
      transactions.push(doc.data());
    });

    console.log('Se obtuvieron las transacciones de hoy, desde cpmposbale: ', transactions);

    return transactions;
  };

  /**
   * Obtiene las transacciones de un día específico
   * @param {string} dayString - Fecha en formato 'yyyy-MM-dd'
   * @returns {Promise<Array>} - Array de transacciones del día
   */
  const getTransactionsByDay = async (dayString, explicitBusinessId = null) => {
    const businessId = resolveBusinessId(explicitBusinessId);
    console.log('Obteniendo transacciones del día:', dayString);

    let transactions = [];

    // Parsear la fecha del string yyyy-MM-dd
    const [year, month, day] = dayString.split('-').map(Number);

    // Inicio del día (00:00:00)
    const startOfDay = new Date(year, month - 1, day);

    // Final del día (23:59:59)
    const endOfDay = new Date(year, month - 1, day + 1);

    const q = query(
      collection(db, `businesses/${businessId}/transactions`),
      where("createdAt", ">=", startOfDay),
      where("createdAt", "<", endOfDay)
    );

    // Ejecutar la consulta
    const querySnapshot = await getDocs(q);
    querySnapshot.forEach((doc) => {
      transactions.push(doc.data());
    });

    console.log(`✅ Se obtuvieron ${transactions.length} transacciones del día ${dayString}`);

    return transactions;
  };

  const getTransactionsRange = async (startDate, endDate, explicitBusinessId = null) => {
    // Implementar función para obtener transacciones en un rango de fechas
    const businessId = resolveBusinessId(explicitBusinessId);
    console.log('El id del negocio es, desde el useTransactions: ', businessId);

    let transactions = [];

    const q = query(
      collection(db, `businesses/${businessId}/transactions`),
      where("createdAt", ">=", startDate),
      where("createdAt", "<=", endDate)
    );

    const querySnapshot = await getDocs(q);
    querySnapshot.forEach((doc) => {
      transactions.push({
        id: doc.id,
        ...doc.data()
      });
    });
    console.log('Se obtuvieron las transacciones del rango de fechas: ', transactions);
    return transactions;
  };

  const deleteTransactionByID = async (transactionID, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);
      console.log('Deleting transaction:', transactionID, 'from business:', businessId);

      const transactionRef = doc(db, `businesses/${businessId}/transactions`, transactionID);
      await deleteDoc(transactionRef);

      console.log('Transaction deleted successfully from Firebase');
    }
    catch (error) {
      console.error('Error deleting transaction: ', error);
      throw error;
    }
  }

  /**
   * Obtiene las últimas transacciones de tipo "closure"
   * @param {number} limit - Número máximo de transacciones a obtener (por defecto 5)
   * @returns {Array} Array de transacciones de cierre ordenadas de más reciente a más antigua
   */
  const getLastClosureTransactions = async (limit = 5, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);
      console.log('Buscando últimas transacciones de cierre para el negocio:', businessId);

      // OPTIMIZADO: Query directa con filtro + ordenamiento en Firestore
      // En vez de leer TODAS las transacciones y filtrar en memoria
      const q = query(
        collection(db, 'businesses', businessId, 'transactions'),
        where('type', '==', 'closure'),
        orderBy('createdAt', 'desc'),
        firestoreLimit(limit)
      );

      const closureSnap = await getDocs(q);
      const closureTransactions = [];

      closureSnap.forEach(doc => {
        closureTransactions.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      console.log(`Se encontraron ${closureTransactions.length} transacciones de cierre`);

      // Fallback: si no hay transacciones tipo 'closure', buscar cualquier última transacción
      if (closureTransactions.length === 0) {
        console.log('🔄 Fallback en useTransaction: buscando transacciones de referencia más recientes...');
        const fallbackQ = query(
          collection(db, 'businesses', businessId, 'transactions'),
          orderBy('createdAt', 'desc'),
          firestoreLimit(limit)
        );
        const fallbackSnap = await getDocs(fallbackQ);
        fallbackSnap.forEach(doc => {
          const data = doc.data();
          closureTransactions.push({
            id: doc.id,
            ...data,
            cashAmount: data.cashAmount ?? data.realCashBalance ?? data.initialCashBalance ?? 0,
            bankAmount: data.bankAmount ?? data.realBankBalance ?? data.initialBankBalance ?? 0,
            isFallbackTx: true,
          });
        });
        console.log(`Se encontraron ${closureTransactions.length} transacciones de referencia (fallback)`);
      }

      return closureTransactions;
    } catch (error) {
      console.error('Error obteniendo transacciones de cierre: ', error);
      throw error;
    }
  };

  return {
    createTransaction,
    updateTransaction,
    deleteTransactionByID,
    getTransactionsTodayCmps,
    getTransactionsByDay,
    getTransactionsRange,
    getAllTransactions,
    getTransactionByID,
    getLastClosureTransactions,
  };
}