//  @/src/stores/transaction/transactionStore.js 

import { ref, computed } from 'vue';

import { useTransaccion } from '@/composables/useTransaction';
import { useInventory } from '@/composables/useInventory';
import { useTraceability } from '@/composables/useTraceability';
import { useExpenses } from '@/composables/useExpenses';
import { round2, multiplyMoney, addMoney, parseMoneyFloat, roundStock } from '@/utils/mathUtils';
import { normalizePresentationFactor, toBaseQuantity } from '@/utils/presentationMath';
import { serverTimestamp, Timestamp, getFirestore, doc, writeBatch, collection, query, where, getDocs } from 'firebase/firestore';
import { calculatePaymentStatus, validateNewPayment } from '@/utils/paymentCalculator';
import { ANONYMOUS_CLIENT_ID } from '@/types/client';
import { trackTransactionCreated, isValidTransactionForStreak } from '@/analytics';
import { ensureBusinessId } from '@/composables/useBusinessUtils';
import { useDailySummary } from '@/composables/useDailySummary';
// ⚡ FASE 3: Optimistic UI
import { useOptimisticSync } from '@/composables/useOptimisticSync';
import { useProductCache } from '@/composables/useProductCache';

import { v4 as uuidv4 } from "uuid";

import { useExpensesStore } from "@/stores/expensesStore"; // Importa el store de expenses
import { useInventoryStore } from "@/stores/inventoryStore"; // Importa el store de inventario
import { classifyStatementLine } from '@/utils/statementLineClassifier';
import {
  createTransactionExecutionState,
  ensureCheckpointEntry,
  runIdempotentStep
} from '@/domain/transactions/transactionIdempotency';
const expensesStore = useExpensesStore(); // Usa el store

const cloneSnapshotValue = (value) => {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Timestamp) {
    return new Timestamp(value.seconds, value.nanoseconds);
  }
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (Array.isArray(value)) {
    return value.map(cloneSnapshotValue);
  }
  const cloned = {};
  for (const [key, entry] of Object.entries(value)) {
    cloned[key] = cloneSnapshotValue(entry);
  }
  return cloned;
};



const status = ref(null);
const transactionsInStore = ref([]);

const transactionToAdd = ref({
  uuid: null,
  type: null,      // 'income' o 'expense'
  account: null,
  // Campos para transacciones de ingreso:
  items: [],
  /**
   * itemsAndStockLogs: Relación entre items vendidos y sus stockLogs
   * Estructura extendida para soportar afectación de materiales en composición:
   * [
   *   {
   *     itemUuid: "prod-123",           // UUID del producto vendido
   *     stockLogUuid: "log-456",        // UUID del stockLog del producto
   *     materialStockLogs: [             // NUEVO: StockLogs de materiales en composición
   *       {
   *         materialId: "mat-001",       // UUID del material
   *         stockLogUuid: "log-789",     // UUID del stockLog del material
   *         quantityUsed: 0.15,          // Cantidad usada por unidad
   *         description: "CARNE MOLIDA"  // Nombre del material (denormalizado)
   *       }
   *     ]
   *   }
   * ]
   */
  itemsAndStockLogs: [],
  // NUEVOS CAMPOS PARA PAGOS PARCIALES Y CLIENTES:
  payments: [],           // Array de pagos realizados
  paymentStatus: 'completed',  // 'pending' | 'partial' | 'completed' | 'written_off'
  promisedPaymentDate: null,
  receivableNote: null,
  totalPaid: 0,           // Calculado automáticamente
  balance: 0,             // Calculado automáticamente
  clientId: null,         // UUID del cliente o null para anónimo
  clientName: 'Cliente Anónimo', // Nombre denormalizado
  clientRucOrDni: null,   // DNI o RUC del cliente denormalizado
  supplierRucOrDni: null, // DNI o RUC del proveedor denormalizado
  supplierId: null,       // UUID del proveedor o socio
  supplierName: null,     // Nombre denormalizado del proveedor o socio
  supplierPhone: null,    // Teléfono del proveedor o socio
  acopioId: null,         // UUID de acopio asociado (si aplica)
  // Campos para transacciones de egreso:
  description: null,
  category: null,
  subcategory: null,
  subsubcategory: null,
  expensePreset: null,
  statementLine: null,
  amount: 0,
  notes: null, // Notas adicionales sobre el gasto
  expenseId: null, // ID del expense individual en Firestore
  oldOrNewExpense: null, // 'new' o 'old'
  // Campos para transacciones de egreso tipo 'materials':
  materialItems: [], // Array de materiales/insumos comprados
  materialItemsAndStockLogs: [], // Relación entre items y stockLogs
  // Campos para clasificación contable:
  paylabor: null,        // 'DIRECT_SERVICE' | 'PRODUCTION_SUPPORT' | 'ADMIN_SUPPORT'
  overheadUsage: null,   // 'PRODUCE' | 'ADMIN' | 'MIXED'
  bucket: null,          // 'DIRECT_MATERIAL' | 'COGS_RESALE' | 'DIRECT_LABOR' | 'MANUFACTURING_OH' | 'OVERHEAD'
  splits: null,          // Array de { bucket, amount, percentage } para overhead MIXED
  paymentDecision: null, // Decisión de pago en flujo de egreso
  expirationDays: null,  // Días de validez para cotizaciones
  orderId: null,         // UUID de orden vinculada (si aplica)
  // Campos para transfers:
  fromAccount: null,
  toAccount: null,
  // Campos para canal de venta y delivery:
  salesChannel: 'LOCAL',              // 'LOCAL' | 'TAKEAWAY' | 'DELIVERY'
  deliveryPlatform: null,             // 'rappi' | 'pedidosya' | 'ubereats' | etc.
  deliveryPlatformName: null,         // Nombre display (para customs)
  platformCommissionPct: null,        // % de comisión (ej: 30)
  platformCommissionAmount: 0,        // Monto calculado (metadata, no reduce amount)
  deliveryCost: 0,                    // Costo de envío cobrado al cliente (WhatsApp Directo)
  deliveryAddress: '',                // Dirección de envío / entrega
  isDeliveryFree: false,              // Toggle si el delivery es gratis para el cliente
  packagingItems: [],                 // Items de envase aplicados [{productId, description, quantity, unit, costPerUnit, subtotal}]
  packagingCost: 0,                   // Costo total de envases
  packagingStockLogs: [],             // StockLogs generados para envases
  // Campos para Detracciones (SPOT SUNAT - Cooperativa Agrícola):
  isSubjectToDetraction: false,
  detractionRate: null,
  detractionAmount: 0,
  netAmount: 0,
  detractionAccount: 'detraction',
  // Trazabilidad Compras / Pagos fijos (BA):
  quoteId: null,
  deliveryCheck: null,
  recurringId: null,
  recurringPeriod: null,
});

const itemToAddInTransaction = ref({
  description: null,
  quantity: null,
  price: null,
  oldOrNewProduct: null,
  selectedProductUuid: null,
  unit: null,
  stock: null,
  trackStock: true, // ✅ true por defecto para productos MERCH
  proceedAnyway: false, // Flag para indicar que se procedió con stock insuficiente
  composition: null, // Composición de materiales del producto (si aplica)
  compositionStockValidation: null, // Resultado de validación de stock de materiales
  type: null, // Tipo de producto: MERCH, PRODUCT, SERVICE, RAW_MATERIAL
  hasVariants: false,
  variantId: null,
  variantLabel: null,
  variantSku: null,
  variantStock: null,
});

const itemToAddInExpenseMaterial = ref({
  description: null,
  quantity: null,
  cost: null, // Para gastos usamos 'cost' en lugar de 'price'
  oldOrNewProduct: null,
  selectedProductUuid: null,
  productType: 'RAW_MATERIAL', // 'RAW_MATERIAL' | 'MERCH'
  unit: null,
  stock: null,
  trackStock: true, // Por defecto los materiales tienen seguimiento
  hasVariants: false,
  variantId: null,
  variantLabel: null,
  variantSku: null,
  variantStock: null,
  hasPresentations: false,
  presentations: [],
  presentationId: null,
  presentationName: null,
  conversionFactor: 1,
  isNewPresentationOnTheFly: false,
  presentationUsage: ['buy'],
  baseQuantity: null,
  baseUnitCost: null,
  baseCost: null,
});


const currentStepOfAddTransaction = ref(0);

export function useTransactionStore() {
  const { createTransaction, updateTransaction, getAllTransactions, deleteTransactionByID, getTransactionsTodayCmps, getTransactionsByDay, getLastClosureTransactions, getTransactionByID } = useTransaccion();
  const { createStockLog, deleteStockLog, getProductById } = useInventory();
  const { logTransactionOperation, logInventoryOperation, startOperationChain } = useTraceability();

  // ⚡ FASE 3: Optimistic UI
  const { executeOptimistically } = useOptimisticSync();
  const { getProductCached, preloadProducts } = useProductCache();

  /**
   * Procesa los stockLogs de materiales en la composición de un producto
   * @param {string} productId - UUID del producto que contiene la composición
   * @param {number} quantitySold - Cantidad vendida del producto final
   * @param {string} transactionId - UUID de la transacción
   * @returns {Promise<Array>} Array de materialStockLogs creados
   */
  const processCompositionStockLogs = async (productId, quantitySold, transactionId, variantId = null, materialLogUuids = null) => {
    try {
      // Obtener el producto completo
      const product = await getProductById(productId);

      if (!product) {
        console.warn('⚠️ [COMPOSITION] Producto no encontrado:', productId);
        return [];
      }

      // Verificar si tiene composición
      if (!product.composition || !Array.isArray(product.composition) || product.composition.length === 0) {
        return [];
      }

      // Calcular la cantidad real a producir
      let quantityToProduce = quantitySold;
      if (product.trackStock) {
        let productStock = product.stock ?? 0;
        if (variantId && Array.isArray(product.variantCombos)) {
          const variant = product.variantCombos.find(v => v.id === variantId);
          if (variant) {
            productStock = Number(variant.stock || 0);
          }
        }
        
        if (quantitySold > productStock) {
          quantityToProduce = quantitySold - productStock;
        } else {
          quantityToProduce = 0;
        }
      }

      // Si no es necesario producir nada (el stock cubre la venta), no se descuentan insumos
      if (quantityToProduce <= 0) {
        console.log('🧩 [COMPOSITION] No es necesario producir. Stock del producto terminado es suficiente:', {
          productId,
          productName: product.description,
          quantitySold,
          variantId
        });
        return [];
      }

      console.log('🧩 [COMPOSITION] Procesando stock de composición:', {
        productId,
        productName: product.description,
        quantitySold,
        quantityToProduce,
        variantId,
        materialsCount: product.composition.length
      });

      // ⚡ OPTIMIZACIÓN: Procesar materiales en paralelo
      const materialPromises = product.composition.map(async (material) => {
        try {
          const materialProductId = material.productId;
          const quantityPerUnit = parseFloat(material.quantity) || 0;
          const yieldRatio = material.yieldFactor ? material.yieldFactor / 100 : 1;
          const grossQuantityPerUnit = quantityPerUnit / yieldRatio;
          // ✅ Aplicar redondeo para evitar decimales excesivos
          const totalQuantityNeeded = roundStock(grossQuantityPerUnit * quantityToProduce);

          // Validar que el material existe
          const materialProduct = await getProductById(materialProductId);

          if (!materialProduct) {
            console.warn('⚠️ [COMPOSITION] Material no encontrado, saltando:', {
              materialId: materialProductId,
              description: material.description
            });
            return null; // Retornar null para filtrar después
          }

          // Solo procesar si el material tiene trackStock activado
          if (!materialProduct.trackStock) {
            console.log('ℹ️ [COMPOSITION] Material sin trackStock, saltando:', {
              materialId: materialProductId,
              description: materialProduct.description
            });
            return null; // Retornar null para filtrar después
          }

          // Crear el item para createStockLog
          const deterministicMaterialLogUuid = materialLogUuids
            ? (materialLogUuids[materialProductId] = materialLogUuids[materialProductId] || uuidv4())
            : null;
          const materialItem = {
            uuid: materialProductId,
            ...(deterministicMaterialLogUuid ? { stockLogUuid: deterministicMaterialLogUuid } : {}),
            quantity: roundStock(totalQuantityNeeded), // ✅ Redondeo con mathUtils
            transactionId: transactionId,
            oldOrNewProduct: 'old', // Los materiales siempre deben existir
            description: materialProduct.description,
            unit: materialProduct.unit || 'uni',
            trackStock: true,
            cost: materialProduct.cost,
            price: materialProduct.price,
            relatedProductId: productId, // Vincular con el producto padre
            relatedTransactionType: 'income_composition' // Tipo especial para materiales de composición
          };

          console.log('  📦 Descontando material:', {
            material: materialProduct.description,
            quantityPerUnit,
            quantityToProduce,
            totalQuantity: materialItem.quantity,
            currentStock: materialProduct.stock
          });

          // Crear stockLog para el material como production_out
          const stockLogUuid = await createStockLog(materialItem, 'production_out');

          console.log('  ✅ StockLog creado para material:', stockLogUuid);

          // Retornar objeto con información del material procesado
          return {
            materialId: materialProductId,
            stockLogUuid: stockLogUuid,
            quantityUsed: materialItem.quantity,
            description: materialProduct.description
          };

        } catch (materialError) {
          console.error('❌ [COMPOSITION] Error procesando material:', {
            materialId: material.productId,
            error: materialError.message
          });
          return null; // Continuar con otros materiales
        }
      });

      // Ejecutar en paralelo y filtrar resultados nulos
      const results = await Promise.all(materialPromises);
      const materialStockLogs = results.filter(result => result !== null);

      console.log(`✅ [COMPOSITION] Procesados ${materialStockLogs.length} materiales`);
      return materialStockLogs;

    } catch (error) {
      console.error('❌ [COMPOSITION] Error procesando composición:', error);
      return [];
    }
  };

  /**
   * Guarda directamente una transacción de sistema (opening, closure, adjustment)
   * en Firestore sin generar un nuevo UUID ni pasar por la lógica de income/expense/optimistic UI.
   * @param {Object} transaction - Transacción ya construida con uuid propio
   */
  const saveSystemTransaction = async (transaction) => {
    if (!transaction || !transaction.uuid) {
      throw new Error('saveSystemTransaction: la transacción debe tener un uuid');
    }
    console.log(`💾 [SYSTEM] Guardando transacción de sistema: ${transaction.type} (uuid: ${transaction.uuid})`);
    await createTransaction(transaction);
    console.log(`✅ [SYSTEM] Transacción guardada: ${transaction.type} (uuid: ${transaction.uuid})`);
  };

  const addTransaction = async (options = {}) => {
    const { useAuthStore } = await import('@/stores/authStore');
    const { useUserStore } = await import('@/stores/useUserStore');
    const authStore = useAuthStore();
    const userStore = useUserStore();
    const currentUser = authStore.user;

    // Stamp creator and user details
    transactionToAdd.value.userId = currentUser?.uid || 'unknown';
    transactionToAdd.value.registeredBy = {
      uid: currentUser?.uid || 'unknown',
      displayName: currentUser?.displayName || userStore.userProfile?.nombre || 'Desconocido',
      rol: userStore.currentRolNombre || 'Gerente'
    };

    // ⚡ Pre-calcular monto y estado de pago ANTES de capturar el snapshot inmutable
    if (transactionToAdd.value.type === 'income') {
      const itemsTotal = (transactionToAdd.value.items || []).reduce((sum, item) => {
        return addMoney(sum, multiplyMoney(item.price || 0, item.quantity || 0));
      }, 0);
      const packagingTotal = transactionToAdd.value.packagingCost || 0;
      const isFree = transactionToAdd.value.isDeliveryFree === true;
      const deliveryTotal = (transactionToAdd.value.salesChannel === 'DELIVERY' && transactionToAdd.value.deliveryPlatform === 'whatsapp' && !isFree) ? (transactionToAdd.value.deliveryCost || 0) : 0;
      const calculatedAmount = addMoney(addMoney(itemsTotal, packagingTotal), deliveryTotal);
      transactionToAdd.value.amount = calculatedAmount;

      if (!transactionToAdd.value.payments || transactionToAdd.value.payments.length === 0) {
        transactionToAdd.value.payments = [{
          uuid: crypto.randomUUID(),
          amount: calculatedAmount,
          isInitial: true,
          date: Timestamp.now(),
          account: transactionToAdd.value.account || 'cash',
          notes: 'Pago completo al registrar',
          registeredBy: transactionToAdd.value.userId || 'unknown'
        }];
      }

      const calculatedFields = calculatePaymentStatus({
        ...transactionToAdd.value,
        total: calculatedAmount,
        amount: calculatedAmount
      });

      transactionToAdd.value.paymentStatus = calculatedFields.paymentStatus;
      transactionToAdd.value.totalPaid = calculatedFields.totalPaid;
      transactionToAdd.value.balance = calculatedFields.balance;

      if (!transactionToAdd.value.clientId) {
        transactionToAdd.value.clientId = ANONYMOUS_CLIENT_ID;
        transactionToAdd.value.clientName = 'Cliente Anónimo';
      }
    } else if (transactionToAdd.value.type === 'expense') {
      if (transactionToAdd.value.category === 'materials') {
        const materialTotal = (transactionToAdd.value.materialItems || []).reduce((sum, material) => {
          const cost = parseFloat(material.cost) || 0;
          const quantity = parseFloat(material.quantity) || 0;
          return addMoney(sum, multiplyMoney(cost, quantity));
        }, 0);
        transactionToAdd.value.amount = round2(materialTotal);
      } else {
        transactionToAdd.value.amount = round2(transactionToAdd.value.amount || 0);
      }

      if (
        (!transactionToAdd.value.payments || transactionToAdd.value.payments.length === 0) &&
        !transactionToAdd.value.acopioId
      ) {
        transactionToAdd.value.payments = [{
          uuid: crypto.randomUUID(),
          amount: transactionToAdd.value.amount || 0,
          isInitial: true,
          date: Timestamp.now(),
          account: transactionToAdd.value.account || 'cash',
          notes: 'Pago completo al registrar',
          registeredBy: transactionToAdd.value.userId || 'unknown'
        }];
      }
    }

    // ⚡ FASE 3: OPTIMISTIC UI - Asignar UUID antes de capturar snapshot inmutable
    const transactionId = uuidv4();
    transactionToAdd.value.uuid = transactionId;

    // 🔒 CRÍTICO: Capturar snapshot síncrono inmutable ANTES de encolar en executeOptimistically.
    // A partir de este punto, remoteUpdate() y metadata no leen ni mutan transactionToAdd.value.
    const initialSnapshot = cloneSnapshotValue(transactionToAdd.value);
    const executionState = createTransactionExecutionState(initialSnapshot, {
      idGenerator: uuidv4
    });

    // Crear snapshot de la transacción para local update
    const optimisticTransaction = {
      ...cloneSnapshotValue(initialSnapshot),
      uuid: transactionId,
      createdAt: new Date(),
      isOptimistic: true, // ⚡ Flag para indicar que es optimista
      processingStatus: 'pending'
    };

    // ⚡ FASE 3: Local Update - Agregar transacción inmediatamente a la UI
    const localUpdate = () => {
      console.log('⚡ [OPTIMISTIC] Agregando transacción a UI:', transactionId);
      transactionsInStore.value.unshift(optimisticTransaction);
    };

    // ⚡ FASE 3: Remote Update - Toda la lógica de Firestore (100% sobre initialSnapshot + checkpoint)
    const remoteUpdate = async (retryContext = {}) => {
      let traceId = null;
      const checkpoint = retryContext?.checkpoint || executionState;

      try {
        // 🔒 CRÍTICO: Partir siempre de una copia limpia del snapshot síncrono inicial
        const transactionSnapshot = cloneSnapshotValue(initialSnapshot);

        console.log('🔒 [SNAPSHOT] Creada copia inmutable de transactionToAdd:', {
          type: transactionSnapshot.type,
          itemsCount: transactionSnapshot.items?.length || 0,
          materialItemsCount: transactionSnapshot.materialItems?.length || 0,
          amount: transactionSnapshot.amount,
          hasItems: !!transactionSnapshot.items && transactionSnapshot.items.length > 0,
          hasMaterialItems:
            !!transactionSnapshot.materialItems &&
            transactionSnapshot.materialItems.length > 0
        });

        // === TRAZABILIDAD: Iniciar operación compleja ===
        const operationChain = startOperationChain('add_transaction');

        // Preparar datos para trazabilidad
        const relatedEntities = [];

        if (transactionSnapshot.type === 'income') {
          // Procesar transacción de ingreso:
          // 🔒 Calcular amount desde el snapshot
          const itemsTotal = transactionSnapshot.items.reduce((sum, item) => {
            return addMoney(sum, multiplyMoney(item.price, item.quantity));
          }, 0);
          const packagingTotal = transactionSnapshot.packagingCost || 0;
          const isFree = transactionSnapshot.isDeliveryFree === true;
          const deliveryTotal = (transactionSnapshot.salesChannel === 'DELIVERY' && transactionSnapshot.deliveryPlatform === 'whatsapp' && !isFree) ? (transactionSnapshot.deliveryCost || 0) : 0;
          transactionSnapshot.amount = addMoney(addMoney(itemsTotal, packagingTotal), deliveryTotal);

          // === TRAZABILIDAD: Log de items relacionados ===
          for (const item of transactionSnapshot.items) {
            relatedEntities.push({
              type: 'inventory',
              id: item.uuid || item.selectedProductUuid,
              relationship: 'stock_affected',
              impact: 'high'
            });
          }

          // ⚡ OPTIMIZACIÓN: Procesar items en paralelo
          console.log(`🚀 Procesando ${transactionSnapshot.items.length} items en paralelo...`);

          const itemsPromises = transactionSnapshot.items.map(async (item, itemIndex) => {
            const itemCheckpoint = ensureCheckpointEntry(
              checkpoint.stockLogsByItemIndex,
              itemIndex,
              () => ({
                stockLogUuid: uuidv4(),
                stockLogDone: false,
                materialLogUuids: {},
                materialStockLogs: null,
                completed: false,
                result: null,
              })
            );

            if (itemCheckpoint.completed && itemCheckpoint.result) {
              return itemCheckpoint.result;
            }

            // === TRAZABILIDAD: Log antes de crear stock log (fire-and-forget) ===
            operationChain.addStep('update', 'inventory', item.uuid || item.selectedProductUuid, {
              previousState: { stock: item.currentStock || 0 },
              newState: { stock: (item.currentStock || 0) + item.quantity },
              reason: 'stock_increase_from_income_transaction',
              severity: 'high',
              tags: ['stock_update', 'income_transaction']
            }).catch(err => console.warn('⚠️ Traceability log failed:', err));

            // Agregar transactionId al item para registrarlo en el stockLog
            const factor = normalizePresentationFactor(item.conversionFactor || 1);
            const isPres = factor !== 1;
            const baseQty =
              item.baseQuantity !== undefined && item.baseQuantity !== null
                ? Number(item.baseQuantity)
                : toBaseQuantity(item.quantity, factor);
            const baseUnitCost = Number(item.baseUnitCost ?? (isPres ? item.cost / factor : item.cost) ?? 0);
            const baseUnitPrice = (item.price || 0) / factor;
            const resolvedType = item.type || 'MERCH';
            const resolvedTrackStock =
              resolvedType === 'SERVICE'
                ? false
                : resolvedType === 'MERCH'
                  ? true
                  : (item.trackStock !== undefined ? Boolean(item.trackStock) : false);

            const itemWithTransaction = {
              ...item,
              stockLogUuid: itemCheckpoint.stockLogUuid,
              transactionId: transactionId,
              // En el stockLog, la cantidad siempre va en UNIDAD BASE
              quantity: baseQty,
              quantityForStock: item.quantityForStock !== undefined ? item.quantityForStock : baseQty,
              cost: baseUnitCost,
              price: baseUnitPrice,
              presentationId: item.presentationId || null,
              presentationName: item.presentationName || null,
              conversionFactor: factor,
              presentationQty: item.quantity,
              oldOrNewProduct: item.oldOrNewProduct,
              description: item.description,
              unit: resolvedType === 'SERVICE' ? 'service' : item.unit,
              trackStock: resolvedTrackStock,
              productType: resolvedType
            };

            console.log('📦 Procesando item para stockLog:', {
              uuid: itemWithTransaction.uuid,
              stockLogUuid: itemWithTransaction.stockLogUuid,
              description: itemWithTransaction.description,
              oldOrNewProduct: itemWithTransaction.oldOrNewProduct,
              quantity: itemWithTransaction.quantity,
              price: itemWithTransaction.price,
              trackStock: itemWithTransaction.trackStock
            });

            // Log de advertencia si se vendió con stock insuficiente
            if (item.proceedAnyway && item.requestedQuantity > item.actualQuantity) {
              console.warn('⚠️ Venta con stock insuficiente:', {
                producto: item.description,
                cantidadSolicitada: item.requestedQuantity,
                cantidadRealDescontada: item.actualQuantity,
                stockDisponible: item.stock,
                mensaje: 'StockLog registrará la cantidad solicitada, pero el stock solo se reducirá según disponibilidad'
              });
            }

            const itemUuid = item.uuid;

            // ⚡ Ejecutar stockLog y composición EN PARALELO respetando checkpoints
            console.log('🔍 Procesando stockLog y composición en paralelo para:', itemUuid);
            const [stockLogUuid, materialStockLogs] = await Promise.all([
              itemCheckpoint.stockLogDone
                ? Promise.resolve(itemCheckpoint.stockLogUuid)
                : createStockLog(itemWithTransaction).then((uuid) => {
                    itemCheckpoint.stockLogUuid = uuid || itemCheckpoint.stockLogUuid;
                    itemCheckpoint.stockLogDone = true;
                    return itemCheckpoint.stockLogUuid;
                  }),
              itemCheckpoint.materialStockLogs !== null
                ? Promise.resolve(itemCheckpoint.materialStockLogs)
                : processCompositionStockLogs(
                    itemUuid,
                    baseQty,
                    transactionId,
                    item.variantId,
                    itemCheckpoint.materialLogUuids
                  ).then((logs) => {
                    itemCheckpoint.materialStockLogs = logs;
                    return logs;
                  })
            ]);

            if (materialStockLogs.length > 0) {
              console.log(`✅ Afectados ${materialStockLogs.length} materiales en composición`);
            }

            // Retornar el registro con stockLogs de producto y materiales
            const result = {
              itemUuid,
              stockLogUuid,
              materialStockLogs // Array de stockLogs de materiales (puede estar vacío)
            };
            itemCheckpoint.result = result;
            itemCheckpoint.completed = true;
            return result;
          });

          // Ejecutar todos los items en paralelo
          transactionSnapshot.itemsAndStockLogs = await Promise.all(itemsPromises);
          console.log(`✅ ${transactionSnapshot.items.length} items procesados exitosamente`);

          // === PROCESAMIENTO DE ENVASES PARA DELIVERY/TAKEAWAY ===
          if (
            (transactionSnapshot.salesChannel === 'DELIVERY' || transactionSnapshot.salesChannel === 'TAKEAWAY') &&
            transactionSnapshot.packagingItems &&
            transactionSnapshot.packagingItems.length > 0
          ) {
            console.log('📦 [PACKAGING] Procesando stock de envases...');

            const packagingPromises = transactionSnapshot.packagingItems.map(async (pkg) => {
              const pkgCheckpoint = ensureCheckpointEntry(
                checkpoint.packagingLogsByProductId,
                pkg.productId,
                () => ({
                  stockLogUuid: uuidv4(),
                  completed: false,
                  result: null,
                })
              );

              if (pkgCheckpoint.completed) {
                return pkgCheckpoint.result;
              }

              try {
                const packagingProduct = await getProductById(pkg.productId);

                if (!packagingProduct) {
                  console.log(`ℹ️ [PACKAGING] Envase no encontrado en el inventario, saltando: ${pkg.description}`);
                  pkgCheckpoint.completed = true;
                  pkgCheckpoint.result = null;
                  return null;
                }

                console.log(`📦 [PACKAGING] Deduciendo stock para envase: ${pkg.description} (trackStock original: ${packagingProduct.trackStock})`);

                const packagingItem = {
                  uuid: pkg.productId,
                  stockLogUuid: pkgCheckpoint.stockLogUuid,
                  quantity: roundStock(pkg.quantity),
                  transactionId: transactionId,
                  oldOrNewProduct: 'old',
                  description: pkg.description,
                  unit: pkg.unit || 'uni',
                  trackStock: true,
                };

                const stockLogUuid = await createStockLog(packagingItem, 'sell');

                console.log(`  ✅ StockLog envase creado: ${pkg.description} x${pkg.quantity}`);

                const result = {
                  materialId: pkg.productId,
                  stockLogUuid,
                  quantityUsed: pkg.quantity,
                  description: pkg.description
                };
                pkgCheckpoint.result = result;
                pkgCheckpoint.completed = true;
                return result;
              } catch (error) {
                console.error(`❌ [PACKAGING] Error procesando envase ${pkg.description}:`, error);
                return null;
              }
            });

            const packagingResults = await Promise.all(packagingPromises);
            transactionSnapshot.packagingStockLogs = packagingResults.filter(r => r !== null);

            console.log(`✅ [PACKAGING] ${transactionSnapshot.packagingStockLogs.length} envases procesados`);
          }

          // === CALCULAR COMISIÓN DE PLATAFORMA (METADATA) ===
          if (
            transactionSnapshot.salesChannel === 'DELIVERY' &&
            transactionSnapshot.platformCommissionPct > 0
          ) {
            // Calcular la comisión basada solo en la venta de productos (itemsTotal)
            transactionSnapshot.platformCommissionAmount = round2(
              itemsTotal * transactionSnapshot.platformCommissionPct / 100
            );

            console.log('💰 [COMMISSION] Comisión calculada:', {
              platform: transactionSnapshot.deliveryPlatformName || transactionSnapshot.deliveryPlatform,
              percentage: transactionSnapshot.platformCommissionPct,
              amount: transactionSnapshot.platformCommissionAmount,
              totalSale: transactionSnapshot.amount
            });
          }

        } else if (transactionSnapshot.type === 'expense') {
          // Importar funciones de useExpenses para gestionar expenses
          const { createExpenseWithLog, addLogToExpense, updateExpenseMetadata, getExpenseById } = useExpenses();

          // Instanciar inventoryStore para gestionar productos y stockLogs
          const inventoryStore = useInventoryStore();

          // Declarar expenseId al inicio para que esté disponible en todo el bloque
          let expenseId = null;

          // Para materials, calcular el total desde materialItems
          if (transactionSnapshot.category === 'materials') {
            // 🛒 GESTIÓN DE INVENTARIO: Procesar materials en la colección 'products'
            console.log('🛒 Iniciando procesamiento de materials en inventario...');

            const materialsList = transactionSnapshot.materialItems || [];
            const pendingMaterials = [];

            materialsList.forEach((material, idx) => {
              const matKey = String(material.uuid || idx);
              const matCheckpoint = ensureCheckpointEntry(
                checkpoint.materialPurchaseMap,
                matKey,
                () => ({
                  stockLogUuid: uuidv4(),
                  completed: false,
                  productId: null,
                  stockLogId: null,
                })
              );

              if (!matCheckpoint.completed) {
                pendingMaterials.push({
                  ...material,
                  uuid: material.uuid || matKey,
                  stockLogUuid: matCheckpoint.stockLogUuid,
                });
              }
            });

            if (pendingMaterials.length > 0) {
              // Llamar a inventoryStore solo con materiales pendientes e IDs pre-generados
              const partialMap = await inventoryStore.addMaterialItemsToInventoryForPurchase(
                pendingMaterials,
                transactionId // Pasar el UUID de la transacción
              );

              if (Array.isArray(partialMap)) {
                partialMap.forEach((mapping) => {
                  const key = String(mapping.materialUuid);
                  const matCheckpoint = ensureCheckpointEntry(
                    checkpoint.materialPurchaseMap,
                    key,
                    () => ({
                      stockLogUuid: mapping.stockLogId,
                      completed: false,
                      productId: null,
                      stockLogId: null,
                    })
                  );
                  matCheckpoint.productId = mapping.productId;
                  matCheckpoint.stockLogId = mapping.stockLogId;
                  matCheckpoint.completed = true;
                });
              }
            }

            const materialStockLogMap = materialsList
              .map((material, idx) => {
                const matKey = String(material.uuid || idx);
                const matCheckpoint = checkpoint.materialPurchaseMap[matKey];
                if (!matCheckpoint?.completed) return null;
                return {
                  materialUuid: material.uuid || matKey,
                  productId: matCheckpoint.productId,
                  stockLogId: matCheckpoint.stockLogId,
                };
              })
              .filter(Boolean);

            // Actualizar materialItems con los stockLogIds y productIds generados
            if (materialStockLogMap.length > 0) {
              transactionSnapshot.materialItems = materialsList.map((material, idx) => {
                const matKey = String(material.uuid || idx);
                const mapping = materialStockLogMap.find(m => m.materialUuid === matKey);
                if (mapping) {
                  return {
                    ...material,
                    productId: mapping.productId, // ✅ Agregar productId
                    stockLogId: mapping.stockLogId
                  };
                }
                return material;
              });

              // ✅ GUARDAR materialItemsAndStockLogs para reversión futura
              transactionSnapshot.materialItemsAndStockLogs = materialStockLogMap.map(m => ({
                itemUuid: m.productId, // ID del producto en la colección products
                stockLogUuid: m.stockLogId // ID del stockLog
              }));

              console.log('✅ Materials procesados en inventario con stockLogIds:', materialStockLogMap);
              console.log('✅ materialItemsAndStockLogs guardado:', transactionSnapshot.materialItemsAndStockLogs);
            }

            const materialTotal = (transactionSnapshot.materialItems || []).reduce((sum, material) => {
              const cost = parseFloat(material.cost) || 0;
              const quantity = parseFloat(material.quantity) || 0;
              return addMoney(sum, multiplyMoney(cost, quantity));
            }, 0);
            transactionSnapshot.amount = round2(materialTotal);

            console.log('🛒 Expense de materials detectado:', {
              totalMaterials: transactionSnapshot.materialItems?.length || 0,
              amount: transactionSnapshot.amount
            });

            // ✅ NUEVA ESTRUCTURA: Crear expense separado por cada compra (con UUID e ID de log deterministas)
            const expenseData = {
              uuid: checkpoint.expenseId,
              description: transactionSnapshot.description || 'Compra de materiales',
              category: 'materials',
              bucket: transactionSnapshot.bucket || null, // DIRECT_MATERIAL o COGS_RESALE
            };

            // Preparar log data con materialItems incluidos
            const logData = {
              logId: checkpoint.expenseLogId,
              amount: transactionSnapshot.amount,
              date: new Date(),
              transactionRef: transactionId,
              account: transactionSnapshot.account,
              notes: transactionSnapshot.notes || null,
              // Incluir materialItems con totalCost calculado
              materialItems: transactionSnapshot.materialItems.map(item => ({
                ...item,
                totalCost: round2((item.cost || 0) * (item.quantity || 0))
              }))
            };

            console.log('✨ Creando expense individual para compra de materials');

            expenseId = await runIdempotentStep(
              checkpoint,
              'expenseWritten',
              () => createExpenseWithLog(expenseData, logData),
              'expenseId'
            );

            // Actualizar el expenseId en la transacción
            transactionSnapshot.expenseId = expenseId;
            transactionSnapshot.oldOrNewExpense = 'new';

            console.log('✅ Expense de materials creado con ID:', expenseId);
          } else {
            // Para otros tipos de gastos (labor, overhead)
            transactionSnapshot.amount = round2(transactionSnapshot.amount || 0);

            // Preparar log data (usar new Date() en lugar de serverTimestamp para arrays)
            const logData = {
              logId: checkpoint.expenseLogId,
              amount: transactionSnapshot.amount,
              date: new Date(),
              transactionRef: transactionId,
              account: transactionSnapshot.account,
              notes: transactionSnapshot.notes || null
            };

            // Verificar si es expense nuevo o existente
            if (transactionSnapshot.oldOrNewExpense === 'old' && transactionSnapshot.expenseId) {
              // Expense existente: agregar log (idempotente con checkpoint + logId)
              expenseId = transactionSnapshot.expenseId;
              checkpoint.expenseId = expenseId;

              console.log('📊 Agregando log a expense existente:', {
                expenseId,
                logId: logData.logId,
                amount: logData.amount,
                description: transactionSnapshot.description
              });

              await runIdempotentStep(
                checkpoint,
                'expenseLogAdded',
                () => addLogToExpense(expenseId, logData)
              );
              await runIdempotentStep(
                checkpoint,
                'expenseMetadataUpdated',
                () => updateExpenseMetadata(expenseId)
              );

              // 🌟 TRAZABILIDAD: Obtener subcategoría y clasificación contable del expense existente
              try {
                const expenseDocData = checkpoint.existingExpenseData || await getExpenseById(expenseId);
                if (expenseDocData) {
                  checkpoint.existingExpenseData = expenseDocData;
                  transactionSnapshot.subcategory = expenseDocData.subcategory || null;
                  transactionSnapshot.subsubcategory = expenseDocData.subsubcategory || null;
                  if (!transactionSnapshot.paylabor && expenseDocData.paylabor) {
                    transactionSnapshot.paylabor = expenseDocData.paylabor;
                  }
                  if (!transactionSnapshot.overheadUsage && expenseDocData.overheadUsage) {
                    transactionSnapshot.overheadUsage = expenseDocData.overheadUsage;
                  }
                  if (!transactionSnapshot.statementLine && expenseDocData.statementLine) {
                    transactionSnapshot.statementLine = expenseDocData.statementLine;
                  }
                  if (!transactionSnapshot.bucket && expenseDocData.bucket) {
                    transactionSnapshot.bucket = expenseDocData.bucket;
                  }
                  if (!transactionSnapshot.splits && expenseDocData.splits) {
                    transactionSnapshot.splits = expenseDocData.splits;
                  }
                }
              } catch (e) {
                console.warn('⚠️ Error al copiar clasificación contable del expense existente:', e);
              }

              console.log('✅ Log agregado y metadata actualizada para expense:', expenseId);
            } else {
              // Si es un nuevo expense de tipo overhead, pre-clasificar localmente
              if (transactionSnapshot.category === 'overhead') {
                try {
                  const { classifyOverhead } = await import('@/utils/overheadClassifier');
                  const classification = classifyOverhead(transactionSnapshot.description);
                  if (classification) {
                    transactionSnapshot.subcategory = classification.subcategory;
                    transactionSnapshot.subsubcategory = classification.subsubcategory || null;
                  }
                } catch (e) {
                  console.warn('⚠️ Error al pre-clasificar nuevo expense overhead:', e);
                }
              }

              // Expense nuevo: crear con primer log y UUID determinista
              const expenseData = {
                uuid: checkpoint.expenseId,
                description: transactionSnapshot.description,
                category: transactionSnapshot.category,
                subcategory: transactionSnapshot.subcategory || null,
                subsubcategory: transactionSnapshot.subsubcategory || null,
                // Campos de clasificación contable
                bucket: transactionSnapshot.bucket || null,
                paylabor: transactionSnapshot.paylabor || null,
                overheadUsage: transactionSnapshot.overheadUsage || null,
                splits: transactionSnapshot.splits || null,
              };

              console.log('✨ Creando nuevo expense con primer log:', expenseData);

              expenseId = await runIdempotentStep(
                checkpoint,
                'expenseWritten',
                () => createExpenseWithLog(expenseData, logData),
                'expenseId'
              );

              // Actualizar el expenseId en la transacción
              transactionSnapshot.expenseId = expenseId;

              console.log('✅ Nuevo expense creado con ID:', expenseId);
            }
          }

          // === TRAZABILIDAD: Log de gasto relacionado ===
          relatedEntities.push({
            type: 'expense',
            id: expenseId,
            relationship: 'generates_expense_log',
            impact: 'medium',
            metadata: {
              isNew: transactionSnapshot.oldOrNewExpense === 'new',
              category: transactionSnapshot.category,
              amount: transactionSnapshot.amount,
              isMaterialPurchase: transactionSnapshot.category === 'materials',
              materialItemsCount: transactionSnapshot.materialItems?.length || 0
            }
          });

          // Mantener compatibilidad con expensesStore (legacy) sin interferir en reintentos
          if (!checkpoint.expenseStoreReset) {
            expensesStore.resetExpenseToAdd();
            checkpoint.expenseStoreReset = true;
          }
        }

        // === PROCESAMIENTO DE PAGOS PARA INGRESOS ===
        if (transactionSnapshot.type === 'income') {
          // 🔒 Calcular el total desde el snapshot (no usar transactionToAdd.value)
          // 🔒 Calcular el total incluyendo envases y delivery propio desde el snapshot
          const itemsTotalForPayment = transactionSnapshot.items.reduce((sum, item) => {
            return addMoney(sum, multiplyMoney(item.price, item.quantity));
          }, 0);
          const packagingTotalForPayment = transactionSnapshot.packagingCost || 0;
          const isFreeForPayment = transactionSnapshot.isDeliveryFree === true;
          const deliveryTotalForPayment = (transactionSnapshot.salesChannel === 'DELIVERY' && transactionSnapshot.deliveryPlatform === 'whatsapp' && !isFreeForPayment) ? (transactionSnapshot.deliveryCost || 0) : 0;
          const totalAmount = addMoney(addMoney(itemsTotalForPayment, packagingTotalForPayment), deliveryTotalForPayment);

          // Si payments está vacío, crear payment inicial con el monto total
          if (!transactionSnapshot.payments || transactionSnapshot.payments.length === 0) {
            // Pago completo: crear payment con el monto total
            transactionSnapshot.payments = [{
              uuid: crypto.randomUUID(),
              amount: totalAmount,
              isInitial: true,
              date: Timestamp.now(),
              account: transactionSnapshot.account || 'cash',
              notes: 'Pago completo al registrar',
              registeredBy: transactionSnapshot.userId || 'unknown'
            }];
          }

          // Calcular y agregar campos calculados de pago
          // Asegurarse de pasar total explícitamente
          const calculatedFields = calculatePaymentStatus({
            ...transactionSnapshot,
            total: totalAmount,
            amount: totalAmount
          });

          transactionSnapshot.paymentStatus = calculatedFields.paymentStatus;
          transactionSnapshot.totalPaid = calculatedFields.totalPaid;
          transactionSnapshot.balance = calculatedFields.balance;

          // Asegurar que clientId tenga un valor
          if (!transactionSnapshot.clientId) {
            transactionSnapshot.clientId = ANONYMOUS_CLIENT_ID;
            transactionSnapshot.clientName = 'Cliente Anónimo';
          }

          console.log('💰 Información de pago procesada:', {
            totalAmount,
            amount: transactionSnapshot.amount,
            payments: transactionSnapshot.payments.length,
            totalPaid: transactionSnapshot.totalPaid,
            balance: transactionSnapshot.balance,
            paymentStatus: transactionSnapshot.paymentStatus,
            clientId: transactionSnapshot.clientId
          });
        }

        // === PROCESAMIENTO DE PAGOS PARA EGRESOS ===
        if (transactionSnapshot.type === 'expense') {
          const totalAmount = transactionSnapshot.amount || 0;

          // Si payments está vacío y no es un acopio, crear payment inicial con el monto total
          if ((!transactionSnapshot.payments || transactionSnapshot.payments.length === 0) && !transactionSnapshot.acopioId) {
            // Pago completo: crear payment con el monto total
            transactionSnapshot.payments = [{
              uuid: crypto.randomUUID(),
              amount: totalAmount,
              isInitial: true,
              date: Timestamp.now(),
              account: transactionSnapshot.account || 'cash',
              notes: 'Pago completo al registrar',
              registeredBy: transactionSnapshot.userId || 'unknown'
            }];
          }

          // Calcular y agregar campos calculados de pago
          const calculatedFields = calculatePaymentStatus({
            ...transactionSnapshot,
            total: totalAmount,
            amount: totalAmount
          });

          transactionSnapshot.paymentStatus = calculatedFields.paymentStatus;
          transactionSnapshot.totalPaid = calculatedFields.totalPaid;
          transactionSnapshot.balance = calculatedFields.balance;

          console.log('💰 Información de pago de egreso procesada:', {
            totalAmount,
            payments: transactionSnapshot.payments.length,
            totalPaid: transactionSnapshot.totalPaid,
            balance: transactionSnapshot.balance,
            paymentStatus: transactionSnapshot.paymentStatus,
            supplierId: transactionSnapshot.supplierId,
            supplierName: transactionSnapshot.supplierName
          });
        }

        // === TRAZABILIDAD: Log de creación de transacción (fire-and-forget) ===
        logTransactionOperation(
          'create',
          transactionId,
          transactionSnapshot,  // 🔒 Usar snapshot en lugar de transactionToAdd.value
          {
            reason: 'user_transaction_creation',
            severity: transactionSnapshot.amount > 10000 ? 'high' : 'medium',
            tags: [
              'transaction_creation',
              `transaction_${transactionSnapshot.type}`,
              `payment_${transactionSnapshot.account}`,
              transactionSnapshot.amount > 10000 ? 'high_value' : 'standard_value'
            ],
            relatedEntities,
            component: 'TransactionStore.addTransaction'
          }
        ).then(id => { traceId = id; }).catch(err => console.warn('⚠️ Traceability log failed:', err));

        // ✅ DEBUG PASO 1: Verificar datos ANTES de limpiar (usando snapshot)
        console.log('🔍 [DEBUG PASO 1] transactionSnapshot ANTES de limpiar:', {
          uuid: transactionSnapshot.uuid,
          type: transactionSnapshot.type,
          account: transactionSnapshot.account,
          amount: transactionSnapshot.amount,
          description: transactionSnapshot.description,
          category: transactionSnapshot.category,
          items: transactionSnapshot.items?.length || 0,
          payments: transactionSnapshot.payments?.length || 0,
          itemsAndStockLogs: transactionSnapshot.itemsAndStockLogs?.length || 0,
          materialItems: transactionSnapshot.materialItems?.length || 0,
          materialItemsAndStockLogs: transactionSnapshot.materialItemsAndStockLogs?.length || 0,
          clientId: transactionSnapshot.clientId,
          clientName: transactionSnapshot.clientName,
          paymentStatus: transactionSnapshot.paymentStatus,
          balance: transactionSnapshot.balance,
          totalPaid: transactionSnapshot.totalPaid,
          fromAccount: transactionSnapshot.fromAccount,
          toAccount: transactionSnapshot.toAccount,
          bucket: transactionSnapshot.bucket,
          paylabor: transactionSnapshot.paylabor,
          overheadUsage: transactionSnapshot.overheadUsage,
          TODOS_LOS_CAMPOS: Object.keys(transactionSnapshot)
        });

        // ✅ PASO 2: Método NUEVO SEGURO - Limpiar solo undefined, mantener estructura
        // 🔒 USAR SNAPSHOT EN LUGAR DE transactionToAdd.value
        const cleanTransaction = Object.fromEntries(
          Object.entries(transactionSnapshot).map(([key, value]) => [
            key,
            value === undefined ? null : value
          ])
        );

        // ⚡ Asegurar que arrays se conserven correctamente (preservar estructura)
        if (transactionSnapshot.items) {
          cleanTransaction.items = transactionSnapshot.items.map(item => {
            const cost = item.cost !== undefined && item.cost !== null ? Number(item.cost) : 0;
            const costStructure = item.costStructure ? {
              materials: Number(item.costStructure.materials ?? cost ?? 0),
              mod: Number(item.costStructure.mod ?? 0),
              cif: Number(item.costStructure.cif ?? 0),
            } : {
              materials: cost,
              mod: 0,
              cif: 0,
            };
            return {
              ...item,
              cost,
              costStructure,
            };
          });
        }
        if (transactionSnapshot.payments) {
          cleanTransaction.payments = [...transactionSnapshot.payments];
        }
        if (transactionSnapshot.itemsAndStockLogs) {
          cleanTransaction.itemsAndStockLogs = [...transactionSnapshot.itemsAndStockLogs];
        }
        if (transactionSnapshot.materialItems) {
          cleanTransaction.materialItems = [...transactionSnapshot.materialItems];
        }
        if (transactionSnapshot.materialItemsAndStockLogs) {
          cleanTransaction.materialItemsAndStockLogs = [...transactionSnapshot.materialItemsAndStockLogs];
        }
        if (transactionSnapshot.splits) {
          cleanTransaction.splits = [...transactionSnapshot.splits];
        }
        if (transactionSnapshot.packagingItems) {
          cleanTransaction.packagingItems = [...transactionSnapshot.packagingItems];
        }
        if (transactionSnapshot.packagingStockLogs) {
          cleanTransaction.packagingStockLogs = [...transactionSnapshot.packagingStockLogs];
        }

        // ✅ DEBUG PASO 1: Verificar datos DESPUÉS de limpiar
        console.log('🔍 [DEBUG PASO 1] cleanTransaction DESPUÉS de limpiar:', {
          uuid: cleanTransaction.uuid,
          type: cleanTransaction.type,
          account: cleanTransaction.account,
          amount: cleanTransaction.amount,
          description: cleanTransaction.description,
          category: cleanTransaction.category,
          items: cleanTransaction.items?.length || 0,
          payments: cleanTransaction.payments?.length || 0,
          itemsAndStockLogs: cleanTransaction.itemsAndStockLogs?.length || 0,
          materialItems: cleanTransaction.materialItems?.length || 0,
          materialItemsAndStockLogs: cleanTransaction.materialItemsAndStockLogs?.length || 0,
          clientId: cleanTransaction.clientId,
          clientName: cleanTransaction.clientName,
          paymentStatus: cleanTransaction.paymentStatus,
          balance: cleanTransaction.balance,
          totalPaid: cleanTransaction.totalPaid,
          fromAccount: cleanTransaction.fromAccount,
          toAccount: cleanTransaction.toAccount,
          bucket: cleanTransaction.bucket,
          paylabor: cleanTransaction.paylabor,
          overheadUsage: cleanTransaction.overheadUsage,
          TODOS_LOS_CAMPOS: Object.keys(cleanTransaction)
        });

        // ⚡ FASE 3: Asegurar que el UUID esté presente (crítico para optimistic UI)
        cleanTransaction.uuid = transactionId;

        // ☁️ FASE 2: Agregar estado de procesamiento para Cloud Function
        cleanTransaction.processingStatus = 'pending';

        // 📈 Clasificar automáticamente la línea del Estado de Resultados (P&L)
        cleanTransaction.statementLine = classifyStatementLine(cleanTransaction);

        // Crear la transacción en Firestore (OPERACIÓN CRÍTICA, idempotente por checkpoint)
        await runIdempotentStep(
          checkpoint,
          'mainTransactionWritten',
          () => createTransaction(cleanTransaction)
        );
        console.log('✅ Transaction added successfully to Firestore');

        // 🔄 Sincronizar metadata del proveedor/socio si el egreso está asociado a uno
        if (cleanTransaction.type === 'expense' && cleanTransaction.supplierId) {
          import('@/stores/supplierStore')
            .then(({ useSupplierStore }) =>
              useSupplierStore().updateSupplierMetadata(cleanTransaction.supplierId)
            )
            .catch(err =>
              console.warn('⚠️ Error actualizando metadata del proveedor:', err)
            );
        }
        console.log('📊 Transaction data saved:', {
          uuid: cleanTransaction.uuid,
          type: cleanTransaction.type,
          amount: cleanTransaction.amount,
          balance: cleanTransaction.balance,
          clientId: cleanTransaction.clientId,
          clientName: cleanTransaction.clientName,
          paymentStatus: cleanTransaction.paymentStatus
        });

        // === CREACIÓN DEL GASTO ENLAZADO DE COMISIÓN POR DELIVERY ===
        if (
          cleanTransaction.type === 'income' &&
          cleanTransaction.salesChannel === 'DELIVERY' &&
          cleanTransaction.platformCommissionAmount > 0 &&
          !checkpoint.commissionWritten
        ) {
          console.log('💰 [COMMISSION] Iniciando creación/reutilización de gasto enlazado para comisión por delivery');
          const commissionExpenseUuid = checkpoint.commissionExpenseUuid;
          const businessId = ensureBusinessId();
          const db = getFirestore();

          // 1. Obtener funciones de useExpenses
          const { createExpenseWithLog, addLogToExpense, updateExpenseMetadata } = useExpenses();

          const commissionDescription = `Comisión ${cleanTransaction.deliveryPlatformName || 'Plataforma'}`;

          const logData = {
            logId: checkpoint.commissionLogId,
            amount: cleanTransaction.platformCommissionAmount,
            date: cleanTransaction.createdAt || new Date(),
            transactionRef: commissionExpenseUuid,
            account: cleanTransaction.account || 'bank',
            notes: `Comisión asociada a la venta ${cleanTransaction.uuid}`
          };

          if (!checkpoint.commissionExpenseReady) {
            // Buscar si ya existe un expense con esta descripción
            const q = query(
              collection(db, `businesses/${businessId}/expenses`),
              where("description", "==", commissionDescription)
            );
            const querySnapshot = await getDocs(q);

            if (!querySnapshot.empty) {
              // Ya existe: reutilizar sin cambiar el ID si ya se había iniciado un checkpoint
              if (!checkpoint.commissionExpenseLogAdded && !checkpoint.commissionExpenseWritten) {
                checkpoint.commissionExpenseId = querySnapshot.docs[0].id;
              }
              console.log('📊 Reutilizando expense de comisión existente:', checkpoint.commissionExpenseId);
              await runIdempotentStep(
                checkpoint,
                'commissionExpenseLogAdded',
                () => addLogToExpense(checkpoint.commissionExpenseId, logData)
              );
              await runIdempotentStep(
                checkpoint,
                'commissionExpenseMetadataUpdated',
                () => updateExpenseMetadata(checkpoint.commissionExpenseId)
              );
            } else {
              // No existe: crear uno nuevo con UUID pre-generado
              const expenseData = {
                uuid: checkpoint.commissionExpenseId,
                description: commissionDescription,
                category: 'overhead',
                subcategory: 'platform_commission',
                bucket: 'OVERHEAD',
                overheadUsage: 'ADMIN'
              };
              await runIdempotentStep(
                checkpoint,
                'commissionExpenseWritten',
                () => createExpenseWithLog(expenseData, logData),
                'commissionExpenseId'
              );
              console.log('✅ Expense de comisión creado en colección expenses:', checkpoint.commissionExpenseId);
            }
            checkpoint.commissionExpenseReady = true;
          }

          // 2. Construir la transacción de egreso
          const commissionTransaction = {
            uuid: commissionExpenseUuid,
            type: 'expense',
            category: 'overhead',
            subcategory: 'platform_commission',
            bucket: 'OVERHEAD',
            amount: cleanTransaction.platformCommissionAmount,
            account: cleanTransaction.account || 'bank',
            description: commissionDescription,
            notes: `Comisión asociada a la venta ${cleanTransaction.uuid}`,
            relatedTransactionId: cleanTransaction.uuid,
            isDeliveryCommission: true,
            createdAt: cleanTransaction.createdAt || new Date(),
            userId: cleanTransaction.userId || null,
            businessId: businessId,
            expenseId: checkpoint.commissionExpenseId,
            statementLine: 'opex_sales',
            processingStatus: 'pending'
          };

          // 3. Escribir la transacción en Firestore (idempotente)
          await runIdempotentStep(
            checkpoint,
            'commissionWritten',
            () => createTransaction(commissionTransaction)
          );
          console.log('✅ Transacción de comisión enlazada creada con éxito:', commissionExpenseUuid);
        }

        // === CREACIÓN DEL GASTO ENLAZADO DE DELIVERY PROPIO (LOGÍSTICA - WHATSAPP DIRECTO) ===
        if (
          cleanTransaction.type === 'income' &&
          cleanTransaction.salesChannel === 'DELIVERY' &&
          cleanTransaction.deliveryPlatform === 'whatsapp' &&
          cleanTransaction.deliveryCost > 0 &&
          !checkpoint.deliveryWritten
        ) {
          console.log('🛵 [LOGISTICS] Iniciando creación/reutilización de gasto enlazado para delivery propio (WhatsApp Directo)');
          const deliveryExpenseUuid = checkpoint.deliveryExpenseUuid;
          const businessId = ensureBusinessId();
          const db = getFirestore();

          // 1. Obtener funciones de useExpenses
          const { createExpenseWithLog, addLogToExpense, updateExpenseMetadata } = useExpenses();

          const deliveryDescription = `Pago de Delivery (Logística)`;

          const logData = {
            logId: checkpoint.deliveryLogId,
            amount: cleanTransaction.deliveryCost,
            date: cleanTransaction.createdAt || new Date(),
            transactionRef: deliveryExpenseUuid,
            account: cleanTransaction.account || 'cash',
            notes: `Pago de delivery asociado a la venta ${cleanTransaction.uuid}`
          };

          if (!checkpoint.deliveryExpenseReady) {
            // Buscar si ya existe un expense con esta descripción
            const q = query(
              collection(db, `businesses/${businessId}/expenses`),
              where("description", "==", deliveryDescription)
            );
            const querySnapshot = await getDocs(q);

            if (!querySnapshot.empty) {
              // Ya existe: reutilizar sin cambiar el ID si ya se había iniciado un checkpoint
              if (!checkpoint.deliveryExpenseLogAdded && !checkpoint.deliveryExpenseWritten) {
                checkpoint.deliveryExpenseId = querySnapshot.docs[0].id;
              }
              console.log('🛵 Reutilizando expense de delivery propio existente:', checkpoint.deliveryExpenseId);
              await runIdempotentStep(
                checkpoint,
                'deliveryExpenseLogAdded',
                () => addLogToExpense(checkpoint.deliveryExpenseId, logData)
              );
              await runIdempotentStep(
                checkpoint,
                'deliveryExpenseMetadataUpdated',
                () => updateExpenseMetadata(checkpoint.deliveryExpenseId)
              );
            } else {
              // No existe: crear uno nuevo con UUID pre-generado
              const expenseData = {
                uuid: checkpoint.deliveryExpenseId,
                description: deliveryDescription,
                category: 'overhead',
                subcategory: 'delivery_cost',
                bucket: 'OVERHEAD',
                overheadUsage: 'LOGISTICS'
              };
              await runIdempotentStep(
                checkpoint,
                'deliveryExpenseWritten',
                () => createExpenseWithLog(expenseData, logData),
                'deliveryExpenseId'
              );
              console.log('✅ Expense de delivery propio creado en colección expenses:', checkpoint.deliveryExpenseId);
            }
            checkpoint.deliveryExpenseReady = true;
          }

          // 2. Construir la transacción de egreso
          const deliveryExpenseTransaction = {
            uuid: deliveryExpenseUuid,
            type: 'expense',
            category: 'overhead',
            subcategory: 'delivery_cost',
            bucket: 'OVERHEAD',
            overheadUsage: 'LOGISTICS',
            amount: cleanTransaction.deliveryCost,
            account: cleanTransaction.account || 'cash',
            description: deliveryDescription,
            notes: `Pago de delivery asociado a la venta ${cleanTransaction.uuid}`,
            relatedTransactionId: cleanTransaction.uuid,
            isDeliveryCostExpense: true,
            createdAt: cleanTransaction.createdAt || new Date(),
            userId: cleanTransaction.userId || null,
            businessId: businessId,
            expenseId: checkpoint.deliveryExpenseId,
            statementLine: 'opex_sales',
            processingStatus: 'pending'
          };

          // 3. Escribir la transacción en Firestore (idempotente)
          await runIdempotentStep(
            checkpoint,
            'deliveryWritten',
            () => createTransaction(deliveryExpenseTransaction)
          );
          console.log('✅ Transacción de egreso de delivery propio enlazada creada con éxito:', deliveryExpenseUuid);
        }

        // ⚡ Actualizar transacción optimista a confirmada
        const index = transactionsInStore.value.findIndex(t => t.uuid === transactionId);
        if (index !== -1) {
          transactionsInStore.value[index] = {
            ...transactionsInStore.value[index],
            ...cleanTransaction,
            isOptimistic: false // ⚡ Ya no es optimista
          };
          console.log('⚡ [OPTIMISTIC] Transacción confirmada en UI:', transactionId);
        }

        // ⚡ UI LISTA - Marcar como éxito inmediatamente
        status.value = 'success';

        // ☁️ FASE 2: OPERACIONES SECUNDARIAS AHORA EN CLOUD FUNCTION
        console.log('☁️ Operaciones secundarias delegadas a Cloud Function (processTransactionBackground)');

        // === ANALYTICS: Trackear transacción creada EN FRONTEND (para feedback inmediato) ===
        if (isValidTransactionForStreak(cleanTransaction.type)) {
          const businessId = ensureBusinessId();
          const today = new Date();
          const year = today.getFullYear();
          const month = String(today.getMonth() + 1).padStart(2, '0');
          const day = String(today.getDate()).padStart(2, '0');
          const dayId = `${year}-${month}-${day}`;

          // Fire-and-forget: no bloquear UI
          trackTransactionCreated({
            businessId,
            dayId,
            transactionType: cleanTransaction.type,
            amount: cleanTransaction.amount || cleanTransaction.total || 0,
            account: cleanTransaction.account,
            isFirstTransactionOfDay: false // Se recalcula en Cloud Function
          });
        }

        // === TRAZABILIDAD: Finalizar operación compleja (fire-and-forget) ===
        operationChain.finish({
          reason: 'transaction_creation_completed',
          metadata: {
            transactionId: transactionId,
            transactionType: cleanTransaction.type,
            totalValue: cleanTransaction.amount,
            itemsCount: cleanTransaction.items?.length || 0
          }
        }).catch(err => console.warn('⚠️ Traceability finish failed:', err));

      } catch (error) {
        console.error('❌ Error adding transaction:', error);

        // === TRAZABILIDAD: Log de error ===
        if (traceId) {
          await logTransactionOperation(
            'error',
            transactionId || 'unknown',
            { error: error.message },
            {
              reason: 'transaction_creation_failed',
              severity: 'critical',
              tags: ['transaction_error', 'creation_failure'],
              component: 'TransactionStore.addTransaction'
            }
          );
        }

        status.value = 'error';
        throw error;
      }
    };

    // ⚡ FASE 3: Rollback - Remover transacción de la UI si falla
    const rollback = () => {
      console.log('⚡ [OPTIMISTIC] Revirtiendo transacción de UI:', transactionId);
      const index = transactionsInStore.value.findIndex(t => t.uuid === transactionId);
      if (index !== -1) {
        transactionsInStore.value.splice(index, 1);
      }
      status.value = 'error';
    };

    // ⚡ FASE 3: Ejecutar con Optimistic UI
    const result = await executeOptimistically(
      localUpdate,
      remoteUpdate,
      rollback,
      {
        type: 'add_transaction',
        operationType: 'add_transaction',
        entityId: transactionId,
        entityType: 'transaction',
        description: initialSnapshot.type === 'income'
          ? 'Registrar venta'
          : 'Registrar gasto',
        checkpoint: executionState,
        awaitRemote: Boolean(options?.awaitRemote)
      }
    );

    if (!result.success) {
      console.error('❌ [OPTIMISTIC] Transaction failed after all retries');
      throw new Error('Failed to add transaction after retries');
    }

    console.log('✅ [OPTIMISTIC] Transaction completed successfully');

    // ✅ Retornar el UUID de la transacción creada
    return { success: true, transactionId: transactionId, transactionUuid: transactionId };
  };

  const getTransactions = async () => {
    try {
      // === TRAZABILIDAD: Log de acceso a datos ===
      await logTransactionOperation(
        'read',
        'all_transactions',
        { action: 'fetch_all_transactions' },
        {
          reason: 'data_access_all_transactions',
          severity: 'low',
          tags: ['data_read', 'transaction_list'],
          component: 'TransactionStore.getTransactions'
        }
      );

      transactionsInStore.value = await getAllTransactions();
      console.log('✅ Transactions fetched with traceability');

    } catch (error) {
      console.error('❌ Error fetching transactions:', error);

      // === TRAZABILIDAD: Log de error ===
      await logTransactionOperation(
        'error',
        'all_transactions',
        { error: error.message },
        {
          reason: 'fetch_transactions_failed',
          severity: 'medium',
          tags: ['data_error', 'fetch_failure'],
          component: 'TransactionStore.getTransactions'
        }
      );
    }
  };

  const getTransactionsToday = async () => {
    try {
      // === TRAZABILIDAD: Log de acceso a datos del día ===
      await logTransactionOperation(
        'read',
        'today_transactions',
        { action: 'fetch_today_transactions', date: new Date().toISOString().split('T')[0] },
        {
          reason: 'data_access_today_transactions',
          severity: 'low',
          tags: ['data_read', 'transaction_list', 'daily_data'],
          component: 'TransactionStore.getTransactionsToday'
        }
      );

      transactionsInStore.value = await getTransactionsTodayCmps();
      console.log('✅ Today transactions fetched with traceability');

    } catch (error) {
      console.error('❌ Error fetching today transactions:', error);

      // === TRAZABILIDAD: Log de error ===
      await logTransactionOperation(
        'error',
        'today_transactions',
        { error: error.message },
        {
          reason: 'fetch_today_transactions_failed',
          severity: 'medium',
          tags: ['data_error', 'fetch_failure', 'daily_data'],
          component: 'TransactionStore.getTransactionsToday'
        }
      );
    }
  }

  /**
   * Obtiene las transacciones de un día específico y las almacena en transactionsInStore
   * @param {string} dayString - Fecha en formato 'yyyy-MM-dd'
   */
  const getTransactionsByDayStore = async (dayString) => {
    try {
      // === TRAZABILIDAD: Log de acceso a datos del día específico ===
      await logTransactionOperation(
        'read',
        'day_transactions',
        { action: 'fetch_day_transactions', date: dayString },
        {
          reason: 'data_access_specific_day_transactions',
          severity: 'low',
          tags: ['data_read', 'transaction_list', 'daily_data', 'specific_date'],
          component: 'TransactionStore.getTransactionsByDayStore'
        }
      );

      transactionsInStore.value = await getTransactionsByDay(dayString);
      console.log(`✅ Transactions for ${dayString} fetched with traceability`);

    } catch (error) {
      console.error(`❌ Error fetching transactions for ${dayString}:`, error);

      // === TRAZABILIDAD: Log de error ===
      await logTransactionOperation(
        'error',
        'day_transactions',
        { error: error.message, date: dayString },
        {
          reason: 'fetch_day_transactions_failed',
          severity: 'medium',
          tags: ['data_error', 'fetch_failure', 'daily_data', 'specific_date'],
          component: 'TransactionStore.getTransactionsByDayStore'
        }
      );
    }
  }

  /**
   * Obtiene todas las transacciones con balance pendiente (para Cuentas por Cobrar)
   * Filtra transacciones de tipo 'income' con balance > 0
   */
  const fetchPendingTransactions = async () => {
    try {
      console.log('🔄 Cargando transacciones con balance pendiente...');

      // === TRAZABILIDAD: Log de acceso a datos ===
      await logTransactionOperation(
        'read',
        'pending_transactions',
        { action: 'fetch_pending_transactions' },
        {
          reason: 'data_access_pending_transactions',
          severity: 'low',
          tags: ['data_read', 'accounts_receivable', 'pending_balance'],
          component: 'TransactionStore.fetchPendingTransactions'
        }
      );

      // Cargar todas las transacciones de tipo income con balance pendiente
      const allTransactions = await getAllTransactions();

      // Filtrar las que tienen balance pendiente o fueron castigadas como incobrables
      const pendingTransactions = allTransactions.filter(t =>
        t.type === 'income' &&
        (
          (t.balance && t.balance > 0) ||
          t.paymentStatus === 'written_off' ||
          t.status === 'written_off' ||
          t.writtenOff === true
        )
      );

      transactionsInStore.value = pendingTransactions;

      console.log(`✅ ${pendingTransactions.length} transacciones con balance pendiente cargadas`);
      return pendingTransactions;

    } catch (error) {
      console.error('❌ Error cargando transacciones pendientes:', error);

      // === TRAZABILIDAD: Log de error ===
      await logTransactionOperation(
        'error',
        'pending_transactions',
        { error: error.message },
        {
          reason: 'fetch_pending_transactions_failed',
          severity: 'medium',
          tags: ['data_error', 'fetch_failure', 'accounts_receivable'],
          component: 'TransactionStore.fetchPendingTransactions'
        }
      );

      throw error;
    }
  };

  /**
   * Obtiene todas las transacciones de egreso con balance pendiente (para Cuentas por Pagar)
   * Filtra transacciones de tipo 'expense' con balance > 0
   */
  const fetchPendingPayables = async () => {
    try {
      console.log('🔄 Cargando egresos con balance pendiente (Cuentas por Pagar)...');

      // === TRAZABILIDAD: Log de acceso a datos ===
      await logTransactionOperation(
        'read',
        'pending_payables',
        { action: 'fetch_pending_payables' },
        {
          reason: 'data_access_pending_payables',
          severity: 'low',
          tags: ['data_read', 'accounts_payable', 'pending_balance'],
          component: 'TransactionStore.fetchPendingPayables'
        }
      );

      // Cargar todas las transacciones
      const allTransactions = await getAllTransactions();

      // Filtrar solo las de tipo 'expense' que tienen balance pendiente
      const pendingPayables = allTransactions.filter(t =>
        t.type === 'expense' &&
        t.balance &&
        t.balance > 0
      );

      transactionsInStore.value = pendingPayables;

      console.log(`✅ ${pendingPayables.length} egresos con balance pendiente cargados`);
      return pendingPayables;

    } catch (error) {
      console.error('❌ Error cargando egresos pendientes:', error);

      // === TRAZABILIDAD: Log de error ===
      await logTransactionOperation(
        'error',
        'pending_payables',
        { error: error.message },
        {
          reason: 'fetch_pending_payables_failed',
          severity: 'medium',
          tags: ['data_error', 'fetch_failure', 'accounts_payable'],
          component: 'TransactionStore.fetchPendingPayables'
        }
      );

      throw error;
    }
  };

  /**
   * Obtiene las últimas transacciones de tipo "closure" del negocio
   * @param {number} limit - Número de transacciones a obtener (por defecto 5)
   * @returns {Promise<Array>} Array de transacciones de cierre
   */
  const getLastClosures = async (limit = 5) => {
    try {
      // === TRAZABILIDAD: Log de acceso a datos ===
      await logTransactionOperation(
        'read',
        'last_closure_transactions',
        { action: 'fetch_last_closures', limit },
        {
          reason: 'data_access_last_closures',
          severity: 'low',
          tags: ['data_read', 'closure_list', 'historical_data'],
          component: 'TransactionStore.getLastClosures'
        }
      );

      const closures = await getLastClosureTransactions(limit);
      console.log(`✅ Last ${closures.length} closure transactions fetched with traceability`);

      return closures;

    } catch (error) {
      console.error('❌ Error fetching last closures:', error);

      // === TRAZABILIDAD: Log de error ===
      await logTransactionOperation(
        'error',
        'last_closure_transactions',
        { error: error.message },
        {
          reason: 'fetch_last_closures_failed',
          severity: 'medium',
          tags: ['data_error', 'fetch_failure', 'historical_data'],
          component: 'TransactionStore.getLastClosures'
        }
      );

      return [];
    }
  };

  const getOneTransactionDataByID = (transactionId) => {
    return transactionsInStore.value.filter(t => t.uuid === transactionId);
  };

  const getAllIncomeTransactionsInStore = () => {
    return transactionsInStore.value.filter(t => t.type === 'income');
  }

  const getAllExpenseTransactionsInStore = () => {
    return transactionsInStore.value.filter(t => t.type === 'expense');
  }

  const getAllCashTransactionsInStore = () => {
    return transactionsInStore.value.filter(t => t.account === 'cash');
  }

  const getAllBankTransactionsInStore = () => {
    return transactionsInStore.value.filter(t => t.account === 'bank');
  }

  const resetTransactionToAdd = () => {
    transactionToAdd.value = {
      uuid: null,
      type: null,
      account: null,
      items: [],
      itemsAndStockLogs: [],
      // CAMPOS PARA PAGOS PARCIALES Y CLIENTES:
      payments: [],
      paymentStatus: 'completed',
      promisedPaymentDate: null,
      receivableNote: null,
      totalPaid: 0,
      balance: 0,
      clientId: null,
      clientName: 'Cliente Anónimo',
      clientRucOrDni: null,
      supplierRucOrDni: null,
      supplierId: null,
      supplierName: null,
      supplierPhone: null,
      acopioId: null,
      description: null,
      category: null,
      subcategory: null,
      subsubcategory: null,
      expensePreset: null,
      statementLine: null,
      amount: 0,
      notes: null, // Resetear notas
      expenseId: null,
      oldOrNewExpense: null,
      // Campos para transacciones de egreso tipo 'materials':
      materialItems: [], // Array de materiales/insumos comprados
      materialItemsAndStockLogs: [], // Relación entre items y stockLogs
      // Campos para clasificación contable:
      paylabor: null,
      overheadUsage: null,
      bucket: null,
      splits: null,
      paymentDecision: null,
      expirationDays: null,
      orderId: null,
      fromAccount: null,
      toAccount: null,
      // Campos para canal de venta y delivery:
      salesChannel: 'LOCAL',
      deliveryPlatform: null,
      deliveryPlatformName: null,
      platformCommissionPct: null,
      platformCommissionAmount: 0,
      deliveryCost: 0,
      deliveryAddress: '',
      isDeliveryFree: false,
      packagingItems: [],
      packagingCost: 0,
      packagingStockLogs: [],
      // Campos para Detracciones:
      isSubjectToDetraction: false,
      detractionRate: null,
      detractionAmount: 0,
      netAmount: 0,
      detractionAccount: 'detraction',
      // Trazabilidad Compras / Pagos fijos (BA):
      quoteId: null,
      deliveryCheck: null,
      recurringId: null,
      recurringPeriod: null,
    };

    currentStepOfAddTransaction.value = getSteps()[0] === "CajaDiaria" ? 0 : 1;
    resetItemToAddInTransaction();


  };

  const modifyTransaction = async (transactionId, updatedData) => {
    try {
      // Obtener estado anterior
      const previousTransaction = transactionsInStore.value.find(t => t.uuid === transactionId);

      // === TRAZABILIDAD: Log de modificación ===
      const traceId = await logTransactionOperation(
        'update',
        transactionId,
        updatedData,
        {
          reason: 'user_transaction_modification',
          severity: 'medium',
          tags: ['transaction_update', 'data_modification'],
          component: 'TransactionStore.modifyTransaction',
          previousState: previousTransaction
        }
      );

      await updateTransaction(transactionId, updatedData);

      // Actualizar estado local
      const index = transactionsInStore.value.findIndex(t => t.uuid === transactionId);
      if (index !== -1) {
        transactionsInStore.value[index] = { ...transactionsInStore.value[index], ...updatedData };
      }

      console.log('✅ Transaction modified with traceId:', traceId);

    } catch (error) {
      console.error('❌ Error updating transaction:', error);

      // === TRAZABILIDAD: Log de error ===
      await logTransactionOperation(
        'error',
        transactionId,
        { error: error.message },
        {
          reason: 'transaction_modification_failed',
          severity: 'high',
          tags: ['transaction_error', 'update_failure'],
          component: 'TransactionStore.modifyTransaction'
        }
      );

      throw error;
    }
  };

  const modifyTransactionToAddType = (type) => {
    transactionToAdd.value.type = type;
  };


  const modifyTransactionExpenseDescriptionAndCost = (description, cost) => {
    transactionToAdd.value.description = description;
    transactionToAdd.value.cost = cost
  }

  const modifyTransactionExpenseDescription = (description) => {
    transactionToAdd.value.description = description;
  }

  const modifyTransactionExpenseCost = (cost) => {
    transactionToAdd.value.cost = cost;
  }

  const getTransactionToAddTotal = () => {
    const tx = transactionToAdd.value;

    // Egreso de materiales: sumar materialItems con precisión monetaria
    if (tx.type === 'expense' && tx.category === 'materials') {
      if (tx.materialItems && tx.materialItems.length > 0) {
        return round2(
          tx.materialItems.reduce((sum, material) => {
            const cost = parseFloat(material.cost) || 0;
            const quantity = parseFloat(material.quantity) || 0;
            return addMoney(sum, multiplyMoney(cost, quantity));
          }, 0)
        );
      }
      return round2(tx.amount || 0);
    }

    // Si no hay items o el array está vacío, devolver el amount o 0
    if (!tx.items || tx.items.length === 0) {
      return round2(tx.amount || 0);
    }

    // Calcular total basado en items + envases + delivery propio (WhatsApp Directo)
    const itemsTotal = tx.items.reduce((sum, item) => {
      return addMoney(sum, multiplyMoney(item.price || 0, item.quantity || 0));
    }, 0);
    const packagingTotal = Number(tx.packagingCost || 0);
    const isFree = tx.isDeliveryFree === true;
    const deliveryTotal =
      tx.salesChannel === 'DELIVERY' &&
      tx.deliveryPlatform === 'whatsapp' &&
      !isFree
        ? Number(tx.deliveryCost || 0)
        : 0;

    return round2(addMoney(addMoney(itemsTotal, packagingTotal), deliveryTotal));
  }

  const modifyTransactionToAddAccount = (account) => {
    transactionToAdd.value.account = account;
  }

  const nextStepToAddTransaction = () => {
    if (currentStepOfAddTransaction.value < totalSteps.value - 1) {
      currentStepOfAddTransaction.value++;
    }
  }

  const prevStepToAddTransaction = () => {
    if (currentStepOfAddTransaction.value > 0) {
      currentStepOfAddTransaction.value--;
    }
  }


  const modifyItemToAddInTransaction = (product) => {
    if (product.oldOrNewProduct === "old") {
      itemToAddInTransaction.value.uuid = product.selectedProductUuid;
    } else {
      itemToAddInTransaction.value.uuid = uuidv4();
    }
    itemToAddInTransaction.value.description = product.description;
    itemToAddInTransaction.value.quantity = product.quantity;
    itemToAddInTransaction.value.price = product.price;
    itemToAddInTransaction.value.cost = product.cost !== undefined && product.cost !== null ? Number(product.cost) : 0;
    itemToAddInTransaction.value.costStructure = product.costStructure ? {
      materials: Number(product.costStructure.materials ?? product.cost ?? 0),
      mod: Number(product.costStructure.mod ?? 0),
      cif: Number(product.costStructure.cif ?? 0),
    } : {
      materials: Number(product.cost ?? 0),
      mod: 0,
      cif: 0,
    };
    itemToAddInTransaction.value.oldOrNewProduct = product.oldOrNewProduct;
    itemToAddInTransaction.value.selectedProductUuid = product.selectedProductUuid;
    itemToAddInTransaction.value.unit = product.unit;
    itemToAddInTransaction.value.stock = product.stock ?? null;
    itemToAddInTransaction.value.trackStock = product.trackStock ?? true;
    itemToAddInTransaction.value.composition = product.composition ?? null;
    itemToAddInTransaction.value.compositionStockValidation = null; // Se validará reactivamente
    itemToAddInTransaction.value.type = product.type ?? null;
    itemToAddInTransaction.value.hasVariants = Boolean(product.hasVariants);
    itemToAddInTransaction.value.variantId = product.variantId ?? null;
    itemToAddInTransaction.value.variantLabel = product.variantLabel ?? null;
    itemToAddInTransaction.value.variantSku = product.variantSku ?? null;
    itemToAddInTransaction.value.variantStock =
      product.variantStock !== undefined && product.variantStock !== null
        ? Number(product.variantStock)
        : null;

    // Configurar presentaciones
    itemToAddInTransaction.value.hasPresentations = Boolean(product.hasPresentations);
    itemToAddInTransaction.value.presentations = product.presentations || [];

    const presentations = Array.isArray(product.presentations)
      ? product.presentations.filter((p) => p && p.isActive !== false)
      : [];
    const sellPres = presentations.filter((p) => !p.usage || p.usage.includes('sell'));
    const defaultPres = sellPres.find((p) => p.isBase) || sellPres[0] || (presentations.length > 0 ? presentations[0] : null);

    if (defaultPres) {
      itemToAddInTransaction.value.presentationId = defaultPres.id;
      itemToAddInTransaction.value.presentationName = defaultPres.name;
      itemToAddInTransaction.value.conversionFactor = Number(defaultPres.factor || 1);
      const chosenPrice = defaultPres.price !== undefined && defaultPres.price !== null ? Number(defaultPres.price) : Number(product.price || 0);
      itemToAddInTransaction.value.price = chosenPrice;
      itemToAddInTransaction.value.listPrice = chosenPrice;
    } else {
      itemToAddInTransaction.value.presentationId = 'pres_base';
      itemToAddInTransaction.value.presentationName = (product.unit || 'UNIDAD').toUpperCase();
      itemToAddInTransaction.value.conversionFactor = 1;
      itemToAddInTransaction.value.price = Number(product.price || 0);
      itemToAddInTransaction.value.listPrice = Number(product.price || 0);
    }

    itemToAddInTransaction.value.baseUnitCost = Number(product.cost || 0);
    itemToAddInTransaction.value.discount = null;
    itemToAddInTransaction.value.soldByAmount = null;
    itemToAddInTransaction.value.marginCheck = null;
  }

  const modifyItemToAddInExpenseMaterial = (material) => {
    if (material.oldOrNewProduct === "old") {
      itemToAddInExpenseMaterial.value.uuid = material.selectedProductUuid;
    } else {
      itemToAddInExpenseMaterial.value.uuid = uuidv4();
    }
    itemToAddInExpenseMaterial.value.description = material.description;
    itemToAddInExpenseMaterial.value.quantity = material.quantity;
    itemToAddInExpenseMaterial.value.cost = material.cost;
    itemToAddInExpenseMaterial.value.oldOrNewProduct = material.oldOrNewProduct;
    itemToAddInExpenseMaterial.value.selectedProductUuid = material.selectedProductUuid;
    itemToAddInExpenseMaterial.value.productType = material.productType || 'MERCH';
    itemToAddInExpenseMaterial.value.unit = material.unit;
    itemToAddInExpenseMaterial.value.stock = material.stock ?? null;
    itemToAddInExpenseMaterial.value.trackStock = material.trackStock ?? true;
    itemToAddInExpenseMaterial.value.hasVariants = Boolean(material.hasVariants);
    itemToAddInExpenseMaterial.value.variantId = material.variantId ?? null;
    itemToAddInExpenseMaterial.value.variantLabel = material.variantLabel ?? null;
    itemToAddInExpenseMaterial.value.variantSku = material.variantSku ?? null;
    itemToAddInExpenseMaterial.value.variantStock =
      material.variantStock !== undefined && material.variantStock !== null
        ? Number(material.variantStock)
        : null;
    itemToAddInExpenseMaterial.value.hasPresentations = Boolean(material.hasPresentations);
    itemToAddInExpenseMaterial.value.presentations = material.presentations || [];
    itemToAddInExpenseMaterial.value.presentationId = material.presentationId ?? null;
    itemToAddInExpenseMaterial.value.presentationName = material.presentationName ?? null;
    itemToAddInExpenseMaterial.value.conversionFactor = normalizePresentationFactor(material.conversionFactor || 1);
    itemToAddInExpenseMaterial.value.isNewPresentationOnTheFly = Boolean(material.isNewPresentationOnTheFly);
    itemToAddInExpenseMaterial.value.presentationUsage = Array.isArray(material.presentationUsage)
      ? material.presentationUsage
      : ['buy'];
    itemToAddInExpenseMaterial.value.baseQuantity = material.baseQuantity ?? null;
    itemToAddInExpenseMaterial.value.baseUnitCost = material.baseUnitCost ?? null;
    itemToAddInExpenseMaterial.value.baseCost = material.cost ?? null;
  }

  const resetItemToAddInTransaction = () => {
    itemToAddInTransaction.value = {
      description: null,
      quantity: null,
      price: null,
      cost: 0,
      costStructure: null,
      oldOrNewProduct: null,
      selectedProductUuid: null,
      unit: null,
      stock: null,
      trackStock: true,
      proceedAnyway: false,
      composition: null,
      compositionStockValidation: null,
      type: null,
      hasVariants: false,
      variantId: null,
      variantLabel: null,
      variantSku: null,
      variantStock: null,
      hasPresentations: false,
      presentations: [],
      presentationId: null,
      presentationName: null,
      conversionFactor: 1,
      baseQuantity: null,
      baseUnitCost: null,
      listPrice: null,
      discount: null,
      soldByAmount: null,
      marginCheck: null,
    };
  }

  const resetItemToAddInExpenseMaterial = () => {
    itemToAddInExpenseMaterial.value = {
      description: null,
      quantity: null,
      cost: null,
      oldOrNewProduct: null,
      selectedProductUuid: null,
      productType: 'RAW_MATERIAL',
      unit: null,
      stock: null,
      trackStock: true,
      hasVariants: false,
      variantId: null,
      variantLabel: null,
      variantSku: null,
      variantStock: null,
      hasPresentations: false,
      presentations: [],
      presentationId: null,
      presentationName: null,
      conversionFactor: 1,
      isNewPresentationOnTheFly: false,
      presentationUsage: ['buy'],
      baseQuantity: null,
      baseUnitCost: null,
      baseCost: null,
    };
  }

  const resetTransactionInStore = () => {
    transactionsInStore.value = [];
  }

  const setExpenseDescription = (description) => { transactionToAdd.value.description = description; };
  const setExpenseAmount = (amount) => { transactionToAdd.value.amount = parseMoneyFloat(amount); };
  const setExpenseCategory = (category) => { transactionToAdd.value.category = category; }; // 'materials'|'labor'|'overhead'
  const setExpenseSubcategory = (subcategory) => { transactionToAdd.value.subcategory = subcategory; }; // 'office'|'travel'|'utilities' etc.

  // Nuevos setters para clasificación contable
  const setPayLabor = (role) => { transactionToAdd.value.paylabor = role; }; // 'DIRECT_SERVICE'|'PRODUCTION_SUPPORT'|'ADMIN_SUPPORT'
  const setOverheadUsage = (usage) => { transactionToAdd.value.overheadUsage = usage; }; // 'PRODUCE'|'ADMIN'|'MIXED'
  const setBucket = (bucket) => { transactionToAdd.value.bucket = bucket; };
  const setSplits = (splits) => { transactionToAdd.value.splits = splits; };

  // Funciones para manejar transferencias
  const setTransferFromAccount = (fromAccount) => { transactionToAdd.value.fromAccount = fromAccount; };
  const setTransferToAccount = (toAccount) => { transactionToAdd.value.toAccount = toAccount; };

  const addItemToTransaction = () => {
    const item = { ...itemToAddInTransaction.value };

    if (item.oldOrNewProduct === 'new' && !item.selectedProductUuid) {
      item.uuid = uuidv4();
      item.selectedProductUuid = item.uuid;
    } else if (item.oldOrNewProduct === 'old' && item.selectedProductUuid) {
      item.uuid = item.selectedProductUuid;
    }

    // Cálculos de presentación y cantidad base
    // Regla de redondeo: item.baseQuantity usa toBaseQuantity() (3 decimales, p. ej. 0.125 kg o 3.785 lt)
    // para unificar precisión con StepAddIncomeDetails.vue.
    // En Kardex (useInventory.createStockLog), stockLog.quantity y stockLog.quantityDeducted
    // aplican roundStock() (2 decimales) para mantener paridad exacta con Firestore y deleteSale.js.
    const factor = Number(item.conversionFactor || 1);
    const presQty = Number(item.quantity || 0);
    const baseQuantity = toBaseQuantity(presQty, factor);
    item.baseQuantity = baseQuantity;

    // Si el producto tiene seguimiento de stock
    if (item.trackStock && item.proceedAnyway) {
      const requestedBaseQuantity = baseQuantity;
      const availableStock = item.variantId
        ? parseFloat(item.variantStock) || 0
        : parseFloat(item.stock) || 0;

      const actualBaseQuantity = Math.min(requestedBaseQuantity, availableStock);

      item.requestedQuantity = presQty;
      item.actualQuantity = factor > 0 ? Math.round((actualBaseQuantity / factor + Number.EPSILON) * 100) / 100 : actualBaseQuantity;
      item.quantityForStock = actualBaseQuantity;
    } else if (item.trackStock) {
      item.quantityForStock = baseQuantity;
    }

    // Congelar costo por presentación para P&L y reportes
    const baseUnitCost = Number(item.baseUnitCost ?? item.cost ?? 0);
    item.baseUnitCost = baseUnitCost;
    item.cost = Math.round((baseUnitCost * factor + Number.EPSILON) * 100) / 100;

    if (!item.costStructure) {
      item.costStructure = {
        materials: item.cost,
        mod: 0,
        cif: 0,
      };
    } else {
      item.costStructure = {
        materials: Math.round(((Number(item.costStructure.materials ?? baseUnitCost) * factor) + Number.EPSILON) * 100) / 100,
        mod: Math.round(((Number(item.costStructure.mod ?? 0) * factor) + Number.EPSILON) * 100) / 100,
        cif: Math.round(((Number(item.costStructure.cif ?? 0) * factor) + Number.EPSILON) * 100) / 100,
      };
    }

    // Calcular total de descuento de la línea
    if (item.discount && item.discount.amountPerUnit) {
      item.discount.total = Math.round((item.discount.amountPerUnit * presQty + Number.EPSILON) * 100) / 100;
    }

    transactionToAdd.value.items.push(item);

    // 🔍 DEBUG: Confirmar que el item se agregó
    console.log('✅ [addItemToTransaction] Item agregado con costo congelado:', {
      item,
      cost: item.cost,
      costStructure: item.costStructure,
      totalItems: transactionToAdd.value.items.length,
      allItems: transactionToAdd.value.items
    });

    // Resetear el item
    resetItemToAddInTransaction();
  }

  const addMaterialItemToExpense = () => {
    const material = { ...itemToAddInExpenseMaterial.value };
    const itemUuid = uuidv4();
    const productId = material.selectedProductUuid || uuidv4();

    // Asegurar que materialItems existe
    if (!transactionToAdd.value.materialItems) {
      transactionToAdd.value.materialItems = [];
    }

    // Homogeneizar estructura con campos consistentes
    const factor = normalizePresentationFactor(material.conversionFactor || 1);
    const qty = Number(material.quantity || 0);
    const unitCost = Number(material.cost || 0);
    const baseQty = material.baseQuantity ?? (qty * factor);
    const baseUnitCost = material.baseUnitCost ?? (factor !== 1 ? round2(unitCost / factor) : unitCost);

    const materialItem = {
      uuid: itemUuid,
      productId: productId, // ID del producto en la collection 'products'
      description: material.description,
      quantity: material.quantity,
      unit: material.unit,
      cost: material.cost,
      totalCost: round2(qty * unitCost),
      oldOrNewProduct: material.oldOrNewProduct,
      productType: material.productType || 'MERCH',
      variantId: material.variantId || null,
      variantLabel: material.variantLabel || null,
      variantSku: material.variantSku || null,
      presentationId: material.presentationId || null,
      presentationName: material.presentationName || null,
      conversionFactor: factor,
      isNewPresentationOnTheFly: Boolean(material.isNewPresentationOnTheFly),
      presentationUsage: Array.isArray(material.presentationUsage)
        ? material.presentationUsage
        : (material.productType === 'RAW_MATERIAL' ? ['buy'] : ['buy', 'sell']),
      baseQuantity: baseQty,
      baseUnitCost: baseUnitCost,
      stockLogId: null, // Se asignará después de crear el stockLog
    };

    // No hay validaciones de stock para compras de materiales
    // Solo agregamos el item al array
    transactionToAdd.value.materialItems.push(materialItem);

    console.log('📦 Material agregado a la compra:', {
      uuid: materialItem.uuid,
      productId: materialItem.productId,
      descripcion: materialItem.description,
      cantidad: materialItem.quantity,
      costo: materialItem.cost,
      unidad: materialItem.unit,
      tipo: materialItem.oldOrNewProduct,
      variantId: materialItem.variantId,
      variantLabel: materialItem.variantLabel,
      variantSku: materialItem.variantSku
    });

    // Resetear el item
    resetItemToAddInExpenseMaterial();
  }

  const removeItemToTransaction = (uuid) => {
    const index = transactionToAdd.value.items.findIndex(i => i.uuid === uuid);
    if (index !== -1) {
      transactionToAdd.value.items.splice(index, 1);
    }
  }

  const removeMaterialItemFromExpense = (uuid) => {
    const index = transactionToAdd.value.materialItems.findIndex(i => i.uuid === uuid);
    if (index !== -1) {
      transactionToAdd.value.materialItems.splice(index, 1);
    }
  }

  /**
   * Genera mensaje de advertencia para el modal de confirmación
   */
  const getDeleteWarningMessage = (transaction) => {
    const warnings = [];

    switch (transaction.type) {
      case 'income':
        warnings.push('⚠️ Esta acción revertirá el stock vendido');
        warnings.push(`📦 Se sumarán ${transaction.items?.length || 0} productos al inventario`);

        if (transaction.payments && transaction.payments.length > 1) {
          warnings.push(`💰 Esta venta tiene ${transaction.payments.length} pagos registrados`);
        }

        if (transaction.clientId && transaction.clientId !== ANONYMOUS_CLIENT_ID) {
          warnings.push(`👤 Se actualizará la información del cliente: ${transaction.clientName}`);
        }

        // Buscar payments relacionados
        const relatedPayments = transactionsInStore.value.filter(
          t => t.type === 'payment' && t.relatedTransactionId === transaction.uuid
        );

        if (relatedPayments.length > 0) {
          warnings.push(`🔗 Se eliminarán ${relatedPayments.length} pagos asociados`);
        }
        break;

      case 'expense':
        if (transaction.acopioId) {
          warnings.push('🌾 Esta acción eliminará el registro de ACOPIO');
        }
        if (transaction.category === 'materials') {
          warnings.push('⚠️ Esta acción revertirá el stock ingresado');
          warnings.push(`📦 Se restarán ${transaction.materialItems?.length || 0} productos del inventario`);
        }
        if (transaction.supplierName) {
          warnings.push(`👤 Se actualizará la deuda y datos del socio/proveedor: ${transaction.supplierName}`);
        }
        const relatedExpensePayments = transactionsInStore.value.filter(
          t => t.type === 'payment' && t.relatedTransactionId === transaction.uuid
        );
        if (relatedExpensePayments.length > 0) {
          warnings.push(`🔗 Se eliminarán ${relatedExpensePayments.length} abonos/liquidaciones asociadas`);
        }
        warnings.push(`📊 Se eliminará el log del gasto: ${transaction.description || 'Sin descripción'}`);
        break;

      case 'payment':
        warnings.push('⚠️ Esta acción modificará el balance de la venta original');
        warnings.push(`💰 Se recalcularán los pagos y el saldo pendiente`);
        break;

      case 'transfer':
        warnings.push('⚠️ Se eliminará el registro de transferencia entre cuentas');
        break;

      case 'closure':
        warnings.push('⚠️ Estás eliminando el CIERRE del día actual');
        warnings.push('📊 El día quedará abierto para registrar nuevas transacciones');
        warnings.push('🔄 El dailySummary se actualizará automáticamente');
        warnings.push('💡 Podrás realizar un nuevo cierre cuando lo necesites');
        break;

      case 'opening':
        // Este caso nunca debería llegar aquí por la validación previa
        warnings.push('❌ Las aperturas son inmutables y no se pueden eliminar');
        break;
    }

    warnings.push('');
    warnings.push('⏱️ El dailySummary se recalculará automáticamente');
    warnings.push('');
    warnings.push('❓ ¿Está seguro de eliminar esta transacción?');

    return warnings.join('\n');
  };

  /**
   * Normaliza Timestamps serializados provenientes de Cloud Functions (`_seconds`, ISO, etc.)
   * a una instancia real de `Timestamp` de Firestore Web SDK.
   */
  const normalizeCallableTimestamp = (ts) => {
    if (!ts) return Timestamp.now();
    if (ts instanceof Timestamp) return ts;
    if (typeof ts?.toMillis === 'function') return Timestamp.fromMillis(ts.toMillis());
    if (typeof ts?._seconds === 'number') {
      return new Timestamp(ts._seconds, ts._nanoseconds || 0);
    }
    if (typeof ts?.seconds === 'number') {
      return new Timestamp(ts.seconds, ts.nanoseconds || 0);
    }
    const parsed = new Date(ts);
    return Number.isNaN(parsed.getTime()) ? Timestamp.now() : Timestamp.fromDate(parsed);
  };

  /**
   * Elimina o revierte una transacción tipo income de forma atómica mediante la Cloud Function `deleteSale`.
   * Soporta modo dual:
   * - `DIRECT_DELETE`: Venta del día actual abierto -> eliminación física de venta, pagos, gastos delivery y stockLogs + restauración de stock.
   * - `REFUND_NOTE`: Venta de día cerrado -> marca venta como `refunded`, crea transacción `type: 'refund'` hoy, crea `stockLog` `type: 'return'` hoy y actualiza caja de hoy.
   */
  const deleteIncomeTransaction = async (transactionToDelete, options = {}) => {
    const { useClientStore } = await import('@/stores/clientStore');
    const { useBusinessStore } = await import('@/stores/businessStore');
    const { useAccountsBalanceStore } = await import('@/stores/AccountsBalanceApp/accountsBalanceStore');
    const { useAccountsBalanceFlowStore } = await import('@/stores/AccountsBalanceApp/accountsBalanceFlowStore');
    const { useSaleDeletion } = await import('@/composables/useSaleDeletion');

    const clientStore = useClientStore();
    const businessStore = useBusinessStore();
    const accountsBalanceStore = useAccountsBalanceStore();
    const accountsBalanceFlowStore = useAccountsBalanceFlowStore();
    const businessId = businessStore.getBusinessId;
    const { executeSaleDeletion } = useSaleDeletion();
    const saleUuid = transactionToDelete.uuid || transactionToDelete.id;

    console.log('🗑️ [DELETE INCOME] Procesando eliminación/reversión de venta vía Cloud Function deleteSale:', saleUuid);

    const result = await executeSaleDeletion({
      businessId,
      saleUuid,
      reason: options.reason || '',
    });

    // Sincronizar estado reactivo local en memoria
    if (Array.isArray(transactionsInStore.value)) {
      if (result.mode === 'DIRECT_DELETE') {
        transactionsInStore.value = transactionsInStore.value.filter(
          (t) =>
            t.uuid !== saleUuid &&
            t.id !== saleUuid &&
            t.relatedTransactionId !== saleUuid
        );
      } else if (result.mode === 'REFUND_NOTE') {
        transactionsInStore.value = transactionsInStore.value.map((t) => {
          if (t.uuid === saleUuid || t.id === saleUuid) {
            return {
              ...t,
              status: 'refunded',
              paymentStatus: 'refunded',
              balance: 0,
              refundTransactionId: result.refundTransactionId,
              refundReason: options.reason || 'Anulación de venta de día cerrado',
            };
          }
          if (t.type === 'payment' && t.relatedTransactionId === saleUuid) {
            return {
              ...t,
              status: 'refunded',
              paymentStatus: 'refunded',
              refundTransactionId: result.refundTransactionId,
            };
          }
          return t;
        });

        if (
          result.refundTransaction &&
          !transactionsInStore.value.some((t) => t.uuid === result.refundTransaction.uuid)
        ) {
          transactionsInStore.value.unshift({
            ...result.refundTransaction,
            createdAt: normalizeCallableTimestamp(result.refundTransaction.createdAt),
            updatedAt: normalizeCallableTimestamp(result.refundTransaction.updatedAt),
          });
        }
      }
    }

    // Invalidar caché del flujo de apertura/cierre para leer el dailySummary recalculado
    accountsBalanceFlowStore.resetDataLoadedFlag();

    // Refrescar resumen diario y metadata del cliente en background
    Promise.allSettled([
      accountsBalanceStore.loadFromDailySummary?.(),
      transactionToDelete.clientId && transactionToDelete.clientId !== ANONYMOUS_CLIENT_ID
        ? clientStore.updateClientMetadata(transactionToDelete.clientId)
        : Promise.resolve(),
    ]).catch((err) => console.warn('⚠️ [DELETE INCOME] Sync secundario post-deleteSale:', err));

    console.log(`✅ [DELETE INCOME] Venta procesada exitosamente en modo ${result.mode}`);
    return result;
  };

  /**
   * Elimina una transacción tipo expense (materials) y revierte stock
   */
  const deleteMaterialExpenseTransaction = async (transactionToDelete) => {
    const { getFirestore, doc, updateDoc, getDoc, deleteDoc, collection, query, where, getDocs } = await import('firebase/firestore');
    const { useBusinessStore } = await import('@/stores/businessStore');
    const { useExpenses } = await import('@/composables/useExpenses');

    const db = getFirestore();
    const businessStore = useBusinessStore();
    const businessId = businessStore.getBusinessId;
    const { getExpenseById, updateExpenseMetadata } = useExpenses();

    console.log('🗑️ [DELETE MATERIAL EXPENSE] Iniciando eliminación de compra/acopio de materiales:', transactionToDelete.uuid);

    // 1. REVERTIR STOCK DE MATERIALES - Restar lo que se compró/acopió
    const stockLogsToRevert = transactionToDelete.materialItemsAndStockLogs && transactionToDelete.materialItemsAndStockLogs.length > 0
      ? transactionToDelete.materialItemsAndStockLogs
      : (transactionToDelete.materialItems || []).map(item => ({
        itemUuid: item.productId || item.uuid,
        stockLogUuid: item.stockLogId
      })).filter(log => log.itemUuid);

    console.log(`  📦 StockLogs a revertir: ${stockLogsToRevert.length}`, stockLogsToRevert);

    if (stockLogsToRevert.length > 0) {
      for (const materialLog of stockLogsToRevert) {
        const { itemUuid, stockLogUuid } = materialLog;

        console.log(`  📦 Revirtiendo stock de material ${itemUuid}, stockLog ${stockLogUuid || 'desconocido'}`);

        try {
          const productRef = doc(db, `businesses/${businessId}/products`, itemUuid);
          const productDoc = await getDoc(productRef);

          if (!productDoc.exists()) {
            console.warn(`  ⚠️ Producto ${itemUuid} no encontrado, saltando...`);
            continue;
          }

          const productData = productDoc.data();
          let quantityReverted = 0;

          // a) Buscar en la subcolección products/{itemUuid}/stockLog/{stockLogUuid} (arquitectura moderna)
          if (stockLogUuid) {
            const stockLogRef = doc(db, `businesses/${businessId}/products/${itemUuid}/stockLog`, stockLogUuid);
            const stockLogDoc = await getDoc(stockLogRef);
            if (stockLogDoc.exists()) {
              const subLog = stockLogDoc.data();
              quantityReverted = Number(subLog.quantity || 0);
              await deleteDoc(stockLogRef);
              console.log(`  🗑️ StockLog ${stockLogUuid} eliminado de la subcolección`);
            }
          }

          // b) Buscar en el array legado del producto si existe
          const legacyStockLog = productData.stockLog?.find(log => log.uuid === stockLogUuid);
          if (legacyStockLog && !quantityReverted) {
            quantityReverted = Number(legacyStockLog.quantity || 0);
          }

          // c) Fallback: Obtener cantidad del array materialItems si no se encontró en subcolección/array
          if (!quantityReverted) {
            const materialItem = (transactionToDelete.materialItems || []).find(
              m => (m.productId === itemUuid || m.uuid === itemUuid)
            );
            if (materialItem && materialItem.quantity) {
              const factor = Number(materialItem.conversionFactor || 1);
              quantityReverted = Number(materialItem.baseQuantity ?? (materialItem.quantity * factor));
              console.log(`  ℹ️ Usando cantidad de materialItems como fallback: ${quantityReverted}`);
            }
          }

          if (quantityReverted > 0) {
            const currentStock = Number(productData.stock || 0);
            const newStock = Math.max(currentStock - quantityReverted, 0);

            const updatedStockLogs = (productData.stockLog || []).filter(log => log.uuid !== stockLogUuid);

            await updateDoc(productRef, {
              stock: newStock,
              stockLog: updatedStockLogs
            });

            console.log(`  ✅ Stock revertido: ${currentStock} - ${quantityReverted} = ${newStock}`);

            await logInventoryOperation('revert', itemUuid, {
              reason: transactionToDelete.acopioId ? 'acopio_deleted' : 'material_expense_deleted',
              stockLogId: stockLogUuid || null,
              quantityReverted,
              previousStock: currentStock,
              newStock
            });
          } else {
            console.warn(`  ⚠️ No se pudo determinar la cantidad a revertir para producto ${itemUuid}`);
          }
        } catch (itemError) {
          console.error(`  ❌ Error revirtiendo stock para ${itemUuid}:`, itemError);
        }
      }
    }

    // 2. ELIMINAR PAGOS ASOCIADOS (Abonos o liquidaciones de esta compra/acopio)
    let relatedPayments = transactionsInStore.value.filter(
      t => t.type === 'payment' && t.relatedTransactionId === transactionToDelete.uuid
    );

    try {
      const paymentsQuery = query(
        collection(db, 'businesses', businessId, 'transactions'),
        where('type', '==', 'payment'),
        where('relatedTransactionId', '==', transactionToDelete.uuid)
      );
      const paymentsSnap = await getDocs(paymentsQuery);
      paymentsSnap.docs.forEach(pDoc => {
        if (!relatedPayments.some(rp => rp.uuid === pDoc.id)) {
          relatedPayments.push({ uuid: pDoc.id, ...pDoc.data() });
        }
      });
    } catch (queryErr) {
      console.warn('⚠️ Error consultando payments asociados en Firestore:', queryErr);
    }

    if (relatedPayments.length > 0) {
      console.log(`  🔗 Eliminando ${relatedPayments.length} pagos asociados en cascada`);
      const paymentPromises = relatedPayments.map(payment =>
        deleteTransactionByID(payment.uuid)
          .then(() => {
            console.log(`    ✅ Payment ${payment.uuid} eliminado`);
            return { success: true, paymentId: payment.uuid };
          })
          .catch(err => {
            console.error(`    ❌ Error eliminando payment ${payment.uuid}:`, err);
            return { success: false, paymentId: payment.uuid, error: err.message };
          })
      );
      await Promise.allSettled(paymentPromises);
    }

    // 3. ELIMINAR LOG DEL EXPENSE (Si aplica a la colección expenses)
    const expenseId = transactionToDelete.expenseId;
    if (expenseId) {
      console.log(`  📊 Eliminando log del expense ${expenseId}`);
      try {
        const expense = await getExpenseById(expenseId);
        if (expense && expense.logs) {
          const updatedLogs = expense.logs.filter(
            log => log.transactionRef !== transactionToDelete.uuid
          );
          const expenseRef = doc(db, `businesses/${businessId}/expenses`, expenseId);
          if (updatedLogs.length === 0) {
            console.log(`  🗑️ No quedan logs, eliminando expense completo`);
            await deleteDoc(expenseRef);
          } else {
            await updateDoc(expenseRef, { logs: updatedLogs });
            await updateExpenseMetadata(expenseId);
          }
        }
      } catch (expenseError) {
        console.error(`  ❌ Error actualizando expense ${expenseId}:`, expenseError);
      }
    }

    // 4. SI ES UN ACOPIO, ELIMINAR EL DOCUMENTO DE ACOPIO EN businesses/{businessId}/acopios/{acopioId}
    const acopioId = transactionToDelete.acopioId;
    if (acopioId) {
      try {
        console.log(`  🌾 Eliminando documento de acopio sincronizado: ${acopioId}`);
        const acopioRef = doc(db, 'businesses', businessId, 'acopios', acopioId);
        const acopioSnap = await getDoc(acopioRef);
        if (acopioSnap.exists()) {
          await deleteDoc(acopioRef);
          console.log(`  ✅ Acopio ${acopioId} eliminado de Firestore`);
        }
      } catch (acopioErr) {
        console.warn(`  ⚠️ Error eliminando documento de acopio ${acopioId}:`, acopioErr);
      }
    }

    // 5. ELIMINAR LA TRANSACCIÓN DE FIRESTORE
    await deleteTransactionByID(transactionToDelete.uuid);

    // 6. ACTUALIZAR METADATA DEL PROVEEDOR / SOCIO
    if (transactionToDelete.supplierId) {
      try {
        console.log(`  👤 Actualizando metadata del socio/proveedor ${transactionToDelete.supplierId}`);
        const { useSupplierStore } = await import('@/stores/supplierStore');
        const supplierStore = useSupplierStore();
        await supplierStore.updateSupplierMetadata(transactionToDelete.supplierId);
        console.log('  ✅ Proveedor/Socio metadata actualizada exitosamente');
      } catch (supErr) {
        console.warn('  ⚠️ Error actualizando metadata del proveedor:', supErr);
      }
    }

    // 7. LOG DE TRAZABILIDAD
    await logTransactionOperation('delete', transactionToDelete.uuid, transactionToDelete, {
      reason: transactionToDelete.acopioId ? 'user_acopio_transaction_deletion' : 'user_expense_transaction_deletion',
      severity: 'high',
      tags: [
        'transaction_delete',
        'expense',
        'expense_materials',
        'stock_reverted',
        ...(transactionToDelete.acopioId ? ['acopio_delete', 'acopio_reverted'] : []),
        ...(transactionToDelete.supplierId ? ['supplier_affected'] : [])
      ],
      relatedEntities: [
        ...(expenseId ? [{
          type: 'expense',
          id: expenseId,
          relationship: 'log_removed_metadata_updated',
          impact: 'high'
        }] : []),
        ...(acopioId ? [{
          type: 'acopio',
          id: acopioId,
          relationship: 'acopio_deleted',
          impact: 'high'
        }] : []),
        ...(transactionToDelete.supplierId ? [{
          type: 'supplier',
          id: transactionToDelete.supplierId,
          relationship: 'metadata_recalculated',
          impact: 'high'
        }] : []),
        ...(transactionToDelete.materialItems || []).map(m => ({
          type: 'product',
          id: m.productId || m.uuid,
          relationship: 'stock_reverted',
          impact: 'high'
        }))
      ],
      component: 'TransactionStore.deleteMaterialExpenseTransaction'
    });

    console.log('✅ [DELETE MATERIAL EXPENSE] Compra/Acopio de materiales eliminado exitosamente');
  };

  /**
   * Elimina una transacción tipo expense (otros) sin stock
   */
  const deleteOtherExpenseTransaction = async (transactionToDelete) => {
    const { getFirestore, doc, updateDoc, deleteDoc, collection, query, where, getDocs } = await import('firebase/firestore');
    const { useBusinessStore } = await import('@/stores/businessStore');
    const { useExpenses } = await import('@/composables/useExpenses');

    const db = getFirestore();
    const businessStore = useBusinessStore();
    const businessId = businessStore.getBusinessId;
    const { getExpenseById, updateExpenseMetadata } = useExpenses();

    console.log('🗑️ [DELETE OTHER EXPENSE] Iniciando eliminación de gasto:', transactionToDelete.uuid);

    // 1. ELIMINAR PAGOS ASOCIADOS EN CASCADA
    let relatedPayments = transactionsInStore.value.filter(
      t => t.type === 'payment' && t.relatedTransactionId === transactionToDelete.uuid
    );

    try {
      const paymentsQuery = query(
        collection(db, 'businesses', businessId, 'transactions'),
        where('type', '==', 'payment'),
        where('relatedTransactionId', '==', transactionToDelete.uuid)
      );
      const paymentsSnap = await getDocs(paymentsQuery);
      paymentsSnap.docs.forEach(pDoc => {
        if (!relatedPayments.some(rp => rp.uuid === pDoc.id)) {
          relatedPayments.push({ uuid: pDoc.id, ...pDoc.data() });
        }
      });
    } catch (queryErr) {
      console.warn('⚠️ Error consultando payments asociados en Firestore:', queryErr);
    }

    if (relatedPayments.length > 0) {
      console.log(`  🔗 Eliminando ${relatedPayments.length} pagos asociados en cascada`);
      const paymentPromises = relatedPayments.map(payment =>
        deleteTransactionByID(payment.uuid)
      );
      await Promise.allSettled(paymentPromises);
    }

    // 2. ELIMINAR LOG DEL EXPENSE
    const expenseId = transactionToDelete.expenseId;

    if (expenseId) {
      console.log(`  📊 Eliminando log del expense ${expenseId}`);

      try {
        const expense = await getExpenseById(expenseId);

        if (expense && expense.logs) {
          const updatedLogs = expense.logs.filter(
            log => log.transactionRef !== transactionToDelete.uuid
          );

          const expenseRef = doc(db, `businesses/${businessId}/expenses`, expenseId);

          if (updatedLogs.length === 0) {
            console.log(`  🗑️ No quedan logs, eliminando expense completo`);
            await deleteDoc(expenseRef);
          } else {
            await updateDoc(expenseRef, { logs: updatedLogs });

            // ACTUALIZAR METADATA
            await updateExpenseMetadata(expenseId);
          }
        }
      } catch (expenseError) {
        console.error(`  ❌ Error actualizando expense ${expenseId}:`, expenseError);
      }
    }

    // 3. ELIMINAR TRANSACCIÓN
    await deleteTransactionByID(transactionToDelete.uuid);

    // 4. ACTUALIZAR METADATA DEL PROVEEDOR
    if (transactionToDelete.supplierId) {
      try {
        const { useSupplierStore } = await import('@/stores/supplierStore');
        const supplierStore = useSupplierStore();
        await supplierStore.updateSupplierMetadata(transactionToDelete.supplierId);
      } catch (supErr) {
        console.warn('  ⚠️ Error actualizando metadata del proveedor:', supErr);
      }
    }

    // 5. LOG DE TRAZABILIDAD
    await logTransactionOperation('delete', transactionToDelete.uuid, transactionToDelete, {
      reason: 'user_expense_transaction_deletion',
      severity: 'high',
      tags: ['transaction_delete', 'expense', `expense_${transactionToDelete.category}`, 'no_stock_impact'],
      relatedEntities: [
        {
          type: 'expense',
          id: expenseId,
          relationship: 'log_removed_metadata_updated',
          impact: 'high'
        }
      ],
      component: 'TransactionStore.deleteOtherExpenseTransaction'
    });

    console.log('✅ [DELETE OTHER EXPENSE] Gasto eliminado exitosamente');
  };

  /**
   * Elimina un payment específico del array payments[] de una transacción income
  /**
   * Elimina un payment específico del array payments[] de una transacción (income o expense)
   * Actualiza balances, estados de acopio, metadata de clientes/proveedores y elimina la transacción payment de Firestore
   * @param {string} paymentUuid - UUID del payment en el array payments[]
   * @param {string} relatedTransactionId - UUID de la transacción original (venta o egreso/acopio)
   */
  const deletePaymentFromTransaction = async (paymentUuid, relatedTransactionId) => {
    const { useClientStore } = await import('@/stores/clientStore');
    const { useBusinessStore } = await import('@/stores/businessStore');
    const { getFirestore, doc, updateDoc, serverTimestamp } = await import('firebase/firestore');
    const clientStore = useClientStore();
    const businessStore = useBusinessStore();

    console.log('🗑️ [DELETE PAYMENT] Iniciando eliminación de payment:', {
      paymentUuid,
      relatedTransactionId
    });

    const businessId = businessStore.getBusinessId || businessStore.business?.id;
    if (!businessId) {
      throw new Error('❌ No se pudo obtener el businessId');
    }

    // 1. OBTENER TRANSACCIÓN ORIGINAL
    let originalTransaction = (transactionsInStore.value || []).find(
      t => t.uuid === relatedTransactionId || t.id === relatedTransactionId
    );

    // Si no se encuentra en store, buscar en Firestore
    if (!originalTransaction) {
      console.log('⚠️ Transacción original no encontrada en store, buscando en Firestore...');
      try {
        const db = getFirestore();
        const transactionRef = doc(db, 'businesses', businessId, 'transactions', relatedTransactionId);
        const transactionSnap = await import('firebase/firestore').then(({ getDoc }) => getDoc(transactionRef));

        if (transactionSnap.exists()) {
          const data = transactionSnap.data();
          originalTransaction = {
            id: transactionSnap.id,
            ...data,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : data.createdAt,
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : data.updatedAt,
          };
          console.log('✅ Transacción original cargada desde Firestore:', originalTransaction.uuid || originalTransaction.id);
        } else {
          console.warn('⚠️ Transacción original no encontrada en Firestore, solo eliminando payment');
          await deleteTransactionByID(paymentUuid);
          return { success: true };
        }
      } catch (error) {
        console.error('❌ Error al cargar transacción desde Firestore:', error);
        await deleteTransactionByID(paymentUuid);
        return { success: true };
      }
    }

    console.log(`  📝 Transacción original encontrada: ${originalTransaction.uuid || originalTransaction.id}`);

    // 2. ELIMINAR PAYMENT DEL ARRAY payments[]
    const updatedPayments = (originalTransaction.payments || []).filter(
      p => p.uuid !== paymentUuid
    );

    console.log(`  🔄 Payments actualizados: ${originalTransaction.payments?.length || 0} → ${updatedPayments.length}`);

    // 3. RECALCULAR ESTADO DE PAGO
    const updatedStatus = calculatePaymentStatus({
      ...originalTransaction,
      payments: updatedPayments
    });

    console.log(`  💰 Estado recalculado:`, {
      paymentStatus: updatedStatus.paymentStatus,
      totalPaid: updatedStatus.totalPaid,
      balance: updatedStatus.balance
    });

    // 4. ACTUALIZAR TRANSACCIÓN ORIGINAL
    await updateTransaction(originalTransaction.uuid, {
      payments: updatedPayments,
      paymentStatus: updatedStatus.paymentStatus,
      totalPaid: updatedStatus.totalPaid,
      balance: updatedStatus.balance
    });

    console.log(`  ✅ Transacción original actualizada`);

    // 4.1 SI ES UN ACOPIO, RESTAURAR EL ESTADO EN businesses/{businessId}/acopios/{acopioId}
    if (originalTransaction.acopioId) {
      try {
        const db = getFirestore();
        const acopioRef = doc(db, 'businesses', businessId, 'acopios', originalTransaction.acopioId);
        const newAcopioStatus = updatedStatus.balance <= 0 ? 'completed' : (updatedStatus.totalPaid > 0 ? 'partial' : 'pending');
        await updateDoc(acopioRef, {
          status: newAcopioStatus,
          updatedAt: serverTimestamp()
        });
        console.log(`  🌾 [DELETE PAYMENT] Estado de acopio ${originalTransaction.acopioId} restaurado a: ${newAcopioStatus}`);
      } catch (acopioErr) {
        console.error('❌ Error actualizando estado del acopio tras eliminar pago:', acopioErr);
      }
    }

    // 4.5. ELIMINAR LA TRANSACCIÓN PAYMENT DE FIRESTORE
    await deleteTransactionByID(paymentUuid);
    console.log(`  🗑️ Payment eliminado de Firestore`);

    // 4.6. ACTUALIZAR ESTADO LOCAL EN MEMORIA
    if (Array.isArray(transactionsInStore.value)) {
      const pIdx = transactionsInStore.value.findIndex(t => t.uuid === paymentUuid || t.id === paymentUuid);
      if (pIdx !== -1) {
        transactionsInStore.value.splice(pIdx, 1);
      }
      const oIdx = transactionsInStore.value.findIndex(t => t.uuid === originalTransaction.uuid || t.id === originalTransaction.uuid);
      if (oIdx !== -1) {
        transactionsInStore.value[oIdx] = {
          ...transactionsInStore.value[oIdx],
          payments: updatedPayments,
          ...updatedStatus
        };
      }
    }

    // 5. ACTUALIZAR METADATA DEL CLIENTE O PROVEEDOR
    if (originalTransaction.type === 'income' && originalTransaction.clientId && originalTransaction.clientId !== ANONYMOUS_CLIENT_ID) {
      console.log(`  👤 Actualizando metadata del cliente ${originalTransaction.clientId}`);
      await clientStore.updateClientMetadata(originalTransaction.clientId);
    } else if (originalTransaction.type === 'expense' && originalTransaction.supplierId) {
      const { useSupplierStore } = await import('@/stores/supplierStore');
      const supplierStore = useSupplierStore();
      await supplierStore.updateSupplierMetadata(originalTransaction.supplierId);
      console.log(`  🏢 Actualizando metadata del proveedor/socio ${originalTransaction.supplierId}`);
    }

    // 6. LOG DE TRAZABILIDAD
    await logTransactionOperation('update', originalTransaction.uuid, originalTransaction, {
      reason: 'payment_removed_from_array',
      severity: 'high',
      tags: ['payment_delete', `${originalTransaction.type}_updated`, 'balance_recalculated'],
      relatedEntities: [
        {
          type: 'payment',
          id: paymentUuid,
          relationship: 'removed_from_payments_array',
          impact: 'high'
        },
        ...(originalTransaction.clientId ? [{
          type: 'client',
          id: originalTransaction.clientId,
          relationship: 'metadata_recalculated',
          impact: 'medium'
        }] : []),
        ...(originalTransaction.supplierId ? [{
          type: 'supplier',
          id: originalTransaction.supplierId,
          relationship: 'metadata_recalculated',
          impact: 'medium'
        }] : []),
        ...(originalTransaction.acopioId ? [{
          type: 'acopio',
          id: originalTransaction.acopioId,
          relationship: 'status_restored',
          impact: 'high'
        }] : [])
      ],
      component: 'TransactionStore.deletePaymentFromTransaction'
    });

    console.log('✅ [DELETE PAYMENT] Payment eliminado y balances/acopios restaurados exitosamente');

    return {
      success: true,
      updatedTransaction: {
        ...originalTransaction,
        payments: updatedPayments,
        ...updatedStatus
      }
    };
  };

  /**
   * Alias de compatibilidad hacia atrás
   */
  const deletePaymentFromIncomeTransaction = async (paymentUuid, incomeTransactionId) => {
    return await deletePaymentFromTransaction(paymentUuid, incomeTransactionId);
  };

  /**
   * Elimina una transacción tipo payment y actualiza la venta/gasto original
   */
  const deletePaymentTransaction = async (transactionToDelete) => {
    console.log('🗑️ [DELETE PAYMENT] Iniciando eliminación de pago:', transactionToDelete.uuid);
    return await deletePaymentFromTransaction(transactionToDelete.uuid, transactionToDelete.relatedTransactionId);
  };

  /**
   * Elimina una transacción tipo transfer
   */
  const deleteTransferTransaction = async (transactionToDelete) => {
    console.log('🗑️ [DELETE TRANSFER] Iniciando eliminación de transferencia:', transactionToDelete.uuid);

    // NO REQUIERE REVERSIÓN DE DATOS
    await deleteTransactionByID(transactionToDelete.uuid);

    // LOG DE TRAZABILIDAD
    await logTransactionOperation('delete', transactionToDelete.uuid, transactionToDelete, {
      reason: 'user_transfer_transaction_deletion',
      severity: 'medium',
      tags: ['transaction_delete', 'transfer'],
      component: 'TransactionStore.deleteTransferTransaction'
    });

    console.log('✅ [DELETE TRANSFER] Transferencia eliminada exitosamente');
  };

  /**
   * Elimina una transacción tipo closure (solo del día actual)
   * Opening es inmutable y nunca se puede eliminar
   */
  const deleteClosureTransaction = async (transactionToDelete) => {
    console.log('🗑️ [DELETE CLOSURE] Iniciando eliminación de cierre del día actual:', transactionToDelete.uuid);

    // ELIMINAR TRANSACCIÓN
    await deleteTransactionByID(transactionToDelete.uuid);

    // LOG DE TRAZABILIDAD CRÍTICA
    await logTransactionOperation('delete', transactionToDelete.uuid, transactionToDelete, {
      reason: 'user_closure_deletion_current_day',
      severity: 'critical',
      tags: ['transaction_delete', 'closure', 'same_day_operation', 'reopening_day'],
      component: 'TransactionStore.deleteClosureTransaction'
    });

    console.log('✅ [DELETE CLOSURE] Cierre eliminado exitosamente - El día queda abierto');
  };

  /**
   * Función principal de eliminación con integridad referencial
   * @param {string} transactionID - UUID de la transacción a eliminar
   * @param {Function} confirmCallback - Función callback que devuelve una promesa de confirmación
   * @returns {Promise<Object>} Resultado de la operación: { success: true } o { cancelled: true }
   */
  const deleteOneTransactionByID = async (transactionID, confirmCallback = null, options = {}) => {
    try {
      // 0. OBTENER TRANSACCIÓN
      let transactionToDelete = transactionsInStore.value.find(
        t => t.uuid === transactionID || t.id === transactionID
      );

      if (!transactionToDelete) {
        console.log(`🔍 Transacción ${transactionID} no encontrada en store local, buscando en Firestore...`);
        const { getFirestore, doc, getDoc } = await import('firebase/firestore');
        const { useBusinessStore } = await import('@/stores/businessStore');
        const businessStore = useBusinessStore();
        const businessId = businessStore.getBusinessId;
        const db = getFirestore();
        const txRef = doc(db, 'businesses', businessId, 'transactions', transactionID);
        const txSnap = await getDoc(txRef);
        if (txSnap.exists()) {
          const txData = txSnap.data();
          transactionToDelete = { ...txData, uuid: txData?.uuid || txSnap.id, id: txData?.uuid || txSnap.id };
        } else {
          throw new Error(`Transaction with ID ${transactionID} not found in store or database`);
        }
      }

      console.log('🗑️ [DELETE] Iniciando eliminación de transacción:', {
        uuid: transactionID,
        type: transactionToDelete.type,
        createdAt: transactionToDelete.createdAt?.toDate?.()?.toISOString?.() || 'unknown'
      });

      // 1. VALIDAR TIPO (opening inmutable, closure solo del día actual)
      if (transactionToDelete.type === 'opening') {
        throw new Error(
          '❌ No se pueden eliminar transacciones de tipo "opening".\n\n' +
          'Las aperturas son inmutables para mantener la integridad contable.'
        );
      }

      if (transactionToDelete.type === 'closure') {
        const isFromToday = isTransactionFromToday(transactionToDelete);

        if (!isFromToday) {
          throw new Error(
            '❌ No se pueden eliminar cierres de días anteriores.\n\n' +
            'Solo puedes eliminar el cierre del día actual para mantener la integridad contable.'
          );
        }

        console.log('⚠️ Eliminando cierre del día actual - Validación aprobada');
      }

      // 2. MOSTRAR MODAL DE CONFIRMACIÓN (si se proporciona callback)
      if (confirmCallback) {
        // Buscar payments relacionados para income o expense
        const relatedPayments = (transactionToDelete.type === 'income' || transactionToDelete.type === 'expense')
          ? transactionsInStore.value.filter(
            t => t.type === 'payment' && t.relatedTransactionId === transactionToDelete.uuid
          )
          : [];

        const confirmed = await confirmCallback({
          transaction: transactionToDelete,
          relatedPayments
        });

        if (!confirmed) {
          console.log('❌ Usuario canceló la eliminación');
          return { cancelled: true };
        }
      }

      // 3. EJECUTAR ELIMINACIÓN SEGÚN TIPO
      console.log(`🔄 Ejecutando eliminación para tipo: ${transactionToDelete.type}`);
      let incomeDeletionResult = null;

      switch (transactionToDelete.type) {
        case 'income':
          incomeDeletionResult = await deleteIncomeTransaction(transactionToDelete, options);
          break;

        case 'expense':
          if (transactionToDelete.category === 'materials') {
            await deleteMaterialExpenseTransaction(transactionToDelete);
          } else {
            await deleteOtherExpenseTransaction(transactionToDelete);
          }
          break;

        case 'payment':
          await deletePaymentTransaction(transactionToDelete);
          break;

        case 'transfer':
          await deleteTransferTransaction(transactionToDelete);
          break;

        case 'closure':
          // Solo se permite eliminar closure del día actual (validación ya hecha arriba)
          await deleteClosureTransaction(transactionToDelete);
          break;

        default:
          throw new Error(`Unknown transaction type: ${transactionToDelete.type}`);
      }

      // 4. LOG DE TRAZABILIDAD GENERAL
      await logTransactionOperation(
        'delete',
        transactionID,
        transactionToDelete,
        {
          reason: 'user_transaction_deletion_completed',
          severity: 'high',
          tags: ['transaction_delete', `type_${transactionToDelete.type}`, 'data_removal'],
          component: 'TransactionStore.deleteOneTransactionByID'
        }
      );

      console.log('✅ [DELETE] Transaction deleted successfully with data integrity maintained');

      // 5. REFRESCAR STORE LOCAL (solo transacciones de hoy para mantener limpio ResumenDay)
      await getTransactionsToday();

      try {
        const { useAccountsBalanceFlowStore } = await import('@/stores/AccountsBalanceApp/accountsBalanceFlowStore');
        useAccountsBalanceFlowStore().resetDataLoadedFlag();
      } catch (flowErr) {
        console.warn('⚠️ No se pudo resetear dataAlreadyLoaded en accountsBalanceFlowStore:', flowErr);
      }

      // 6. EL dailySummary SE RECALCULARÁ AUTOMÁTICAMENTE
      // por el onTransactionWrite de Firebase Functions

      return {
        success: true,
        ...(incomeDeletionResult || {})
      };

    } catch (error) {
      console.error('❌ [DELETE] Error deleting transaction: ', error);

      // Log de error
      await logTransactionOperation(
        'error',
        transactionID,
        { error: error.message },
        {
          reason: 'transaction_deletion_failed',
          severity: 'critical',
          tags: ['transaction_error', 'deletion_failure'],
          component: 'TransactionStore.deleteOneTransactionByID'
        }
      );

      throw error;
    }
  }; const getSteps = () => {
    const baseSteps = [
      "IncomeOrExpense",
      "CashOrBank",
      "AddIncomeOrExpense",
      "Summary",
    ];
    return transactionsInStore.value.length === 0
      ? ["CajaDiaria", ...baseSteps]
      : baseSteps;
  };

  const totalSteps = computed(() => getSteps().length);


  const hasCajaDiaria = computed(() => getSteps()[0] === "CajaDiaria");

  // Función helper para verificar si una transacción es de hoy
  const isTransactionFromToday = (transaction) => {
    if (!transaction.createdAt) return false;

    const today = new Date();
    const transactionDate = transaction.createdAt.toDate ? transaction.createdAt.toDate() : new Date(transaction.createdAt);

    return (
      transactionDate.getDate() === today.getDate() &&
      transactionDate.getMonth() === today.getMonth() &&
      transactionDate.getFullYear() === today.getFullYear()
    );
  };

  // Función para verificar si hay un cierre hoy
  const hasClosureToday = () => {
    return transactionsInStore.value.some(
      (transaction) => transaction.type === "closure" && isTransactionFromToday(transaction)
    );
  };

  /**
   * Agrega un nuevo pago a una transacción existente
   * @param {string} transactionId - UUID de la transacción
   * @param {Object} paymentData - Datos del nuevo pago
   */
  const addPayment = async (transactionId, paymentData) => {
    try {
      console.log('💰 Agregando pago a transacción:', transactionId);

      // Obtener la transacción del store
      const transaction = transactionsInStore.value.find(t => t.uuid === transactionId);

      if (!transaction) {
        throw new Error('Transacción no encontrada');
      }

      // Crear el objeto de pago completo
      const newPayment = {
        uuid: paymentData.uuid || crypto.randomUUID(),
        amount: paymentData.amount,
        date: paymentData.date || Timestamp.now(),
        method: paymentData.method,
        notes: paymentData.notes || '',
        registeredBy: paymentData.registeredBy
      };

      // Actualizar el array de payments
      const updatedPayments = [...(transaction.payments || []), newPayment];

      // Recalcular estado de pago
      const calculatedFields = calculatePaymentStatus({
        ...transaction,
        payments: updatedPayments
      });

      // Preparar actualización
      const updates = {
        payments: updatedPayments,
        paymentStatus: calculatedFields.paymentStatus,
        totalPaid: calculatedFields.totalPaid,
        balance: calculatedFields.balance
      };

      // Actualizar en Firestore
      const { updateTransaction } = useTransaccion();
      await updateTransaction(transactionId, updates);

      // Actualizar en el store local
      const index = transactionsInStore.value.findIndex(t => t.uuid === transactionId);
      if (index !== -1) {
        transactionsInStore.value[index] = {
          ...transactionsInStore.value[index],
          ...updates
        };
      }

      console.log('✅ Pago agregado exitosamente');
      return newPayment;
    } catch (error) {
      console.error('❌ Error agregando pago:', error);
      throw error;
    }
  };

  /**
   * Establece la información del cliente para la transacción
   */
  const setClientInfo = (clientId, clientName, clientRucOrDni = null) => {
    transactionToAdd.value.clientId = clientId;
    transactionToAdd.value.clientName = clientName;
    transactionToAdd.value.clientRucOrDni = clientRucOrDni;
  };

  /**
   * Establece la información de pago para la transacción
   */
  const setPaymentInfo = (paymentMethod, isPartialPayment, partialAmount = null, detractionData = null) => {
    console.log('💰 setPaymentInfo called:', {
      paymentMethod,
      isPartialPayment,
      partialAmount,
      detractionData,
      currentPaymentStatus: transactionToAdd.value.paymentStatus
    });

    // Guardar información de detracción si aplica
    if (detractionData && detractionData.isSubjectToDetraction) {
      transactionToAdd.value.isSubjectToDetraction = true;
      transactionToAdd.value.detractionRate = detractionData.detractionRate;
      transactionToAdd.value.detractionAmount = detractionData.detractionAmount;
      transactionToAdd.value.netAmount = detractionData.netAmount;
      transactionToAdd.value.detractionAccount = detractionData.detractionAccount || 'detraction';
    } else {
      transactionToAdd.value.isSubjectToDetraction = false;
      transactionToAdd.value.detractionRate = null;
      transactionToAdd.value.detractionAmount = 0;
      transactionToAdd.value.netAmount = 0;
      transactionToAdd.value.detractionAccount = 'detraction';
    }

    if (isPartialPayment && (partialAmount !== null && partialAmount !== undefined)) {
      // Sincronizar también la cuenta principal en pagos parciales / crédito total
      transactionToAdd.value.account = paymentMethod;

      // Pago parcial: crear payment con el monto parcial
      transactionToAdd.value.payments = [{
        uuid: crypto.randomUUID(),
        amount: partialAmount,
        isInitial: true,
        date: Timestamp.now(),
        account: paymentMethod,
        notes: partialAmount === 0 ? 'Crédito total (sin abono)' : 'Pago inicial',
        registeredBy: transactionToAdd.value.userId || 'unknown'
      }];

      // Calcular estado
      const total = getTransactionToAddTotal();
      const calculatedFields = calculatePaymentStatus({
        ...transactionToAdd.value,
        total
      });

      transactionToAdd.value.paymentStatus = calculatedFields.paymentStatus;
      transactionToAdd.value.totalPaid = calculatedFields.totalPaid;
      transactionToAdd.value.balance = calculatedFields.balance;

      console.log('✅ Pago parcial establecido:', {
        paymentStatus: transactionToAdd.value.paymentStatus,
        totalPaid: transactionToAdd.value.totalPaid,
        balance: transactionToAdd.value.balance,
        payments: transactionToAdd.value.payments
      });
    } else {
      // Pago completo: se manejará en addTransaction
      transactionToAdd.value.payments = [];
      transactionToAdd.value.paymentStatus = 'completed';
      transactionToAdd.value.account = paymentMethod; // Mantener compatibilidad

      console.log('✅ Pago completo establecido:', {
        paymentStatus: transactionToAdd.value.paymentStatus,
        account: transactionToAdd.value.account,
        isSubjectToDetraction: transactionToAdd.value.isSubjectToDetraction,
        detractionAmount: transactionToAdd.value.detractionAmount,
        netAmount: transactionToAdd.value.netAmount
      });
    }
  };

  /**
   * Crea una transacción tipo 'payment' y actualiza la venta original
   * @param {Object} paymentData
   * @param {string} paymentData.relatedTransactionId - UUID de la venta
   * @param {number} paymentData.amount - Monto del pago
   * @param {string} paymentData.account - Método: cash|bank|yape|plin
   * @param {string} [paymentData.notes] - Notas opcionales
   */
  const createPaymentTransaction = async (paymentData) => {
    try {
      // Importar stores necesarios
      const { useAuthStore } = await import('@/stores/authStore');
      const { useBusinessStore } = await import('@/stores/businessStore');
      const { useClientStore } = await import('@/stores/clientStore');

      const authStore = useAuthStore();
      const businessStore = useBusinessStore();
      const currentUser = authStore.user;
      const businessId = businessStore.getBusinessId;

      if (!businessId) {
        throw new Error('No hay negocio activo');
      }
      if (!currentUser) {
        throw new Error('Usuario no autenticado');
      }

      console.log('💰 [PAYMENT] Iniciando creación de pago:', {
        relatedTransactionId: paymentData.relatedTransactionId,
        amount: paymentData.amount,
        account: paymentData.account
      });

      // Validar si existe apertura de caja activa
      const { useAccountsBalanceStore } = await import('@/stores/AccountsBalanceApp/accountsBalanceStore');
      const accountsBalanceStore = useAccountsBalanceStore();
      let hasOpening = (transactionsInStore.value || []).some(t => t.type === 'opening') ||
                        Boolean(accountsBalanceStore.dailySummary?.hasOpening) ||
                        Boolean(accountsBalanceStore.openingTransaction);

      if (!hasOpening) {
        try {
          const loaded = await accountsBalanceStore.loadFromDailySummary();
          if (loaded && (accountsBalanceStore.dailySummary?.hasOpening || accountsBalanceStore.openingTransaction)) {
            hasOpening = true;
          } else {
            const { getFirestore, collection, query, where, getDocs, limit } = await import('firebase/firestore');
            const db = getFirestore();
            const q = query(
              collection(db, `businesses/${businessId}/transactions`),
              where('type', '==', 'opening'),
              limit(1)
            );
            const qSnap = await getDocs(q);
            if (!qSnap.empty) {
              hasOpening = true;
            }
          }
        } catch (e) {
          console.warn('⚠️ Error al verificar apertura en backend, permitiendo transacción:', e);
          hasOpening = true;
        }
      }

      if (!hasOpening) {
        throw new Error('Debes aperturar la caja antes de registrar un pago o liquidación.');
      }

      // 1. Obtener la transacción original (store local o fallback a Firestore)
      let originalTransaction = transactionsInStore.value.find(
        t => t.uuid === paymentData.relatedTransactionId || t.id === paymentData.relatedTransactionId
      );

      if (!originalTransaction) {
        console.log('🔍 [PAYMENT] Transacción original no encontrada en store local, buscando en Firestore:', paymentData.relatedTransactionId);
        const fetchedTransaction = await getTransactionByID(paymentData.relatedTransactionId);
        if (fetchedTransaction) {
          originalTransaction = {
            ...fetchedTransaction,
            uuid: fetchedTransaction.uuid || fetchedTransaction.id
          };
        }
      }

      if (!originalTransaction) {
        throw new Error('Transacción original no encontrada');
      }

      if (originalTransaction.type !== 'income' && originalTransaction.type !== 'expense') {
        throw new Error('Solo se pueden registrar pagos para ingresos o egresos');
      }

      console.log('📊 [PAYMENT] Transacción original encontrada:', {
        uuid: originalTransaction.uuid,
        type: originalTransaction.type,
        createdAt: originalTransaction.createdAt,
        balance: originalTransaction.balance
      });

      // 2. Validar el pago
      const validation = validateNewPayment(originalTransaction, paymentData.amount);
      if (!validation.valid) {
        throw new Error(validation.message);
      }

      // 3. Calcular balances
      const currentStatus = calculatePaymentStatus(originalTransaction);
      const previousBalance = currentStatus.balance;
      const newBalance = Math.max(previousBalance - paymentData.amount, 0);


      const paymentTransactionUuid = crypto.randomUUID(); // ✅ UUID único

      // 4. Crear el objeto payment para agregar al array
      const newPaymentEntry = {
        uuid: paymentTransactionUuid,
        amount: paymentData.amount,
        isInitial: false,
        date: Timestamp.now(),
        account: paymentData.account,
        notes: paymentData.notes || `Pago registrado el ${new Date().toLocaleDateString('es-PE')}`,
        registeredBy: currentUser.uid
      };

      // 5. Crear la transacción tipo 'payment'

      const paymentTransaction = {
        uuid: paymentTransactionUuid,
        type: 'payment',
        amount: paymentData.amount,
        account: paymentData.account,
        createdAt: Timestamp.now(),

        // Referencia
        relatedTransactionId: originalTransaction.uuid,
        relatedTransactionTotal: originalTransaction.total || originalTransaction.amount || 0,

        // Cliente o Proveedor según tipo de transacción
        ...(originalTransaction.type === 'income' ? {
          clientId: originalTransaction.clientId || ANONYMOUS_CLIENT_ID,
          clientName: originalTransaction.clientName || 'Cliente Anónimo',
        } : {
          supplierId: originalTransaction.supplierId || null,
          supplierName: originalTransaction.supplierName || null,
        }),

        // Cálculos
        previousBalance,
        newBalance,

        // Metadata
        notes: paymentData.notes || '',
        registeredBy: currentUser.uid,
        businessId,
        userId: currentUser.uid
      };

      console.log('🆕 [PAYMENT] Nueva transacción payment creada:', {
        uuid: paymentTransaction.uuid,
        type: paymentTransaction.type,
        createdAt: paymentTransaction.createdAt,
        relatedTo: paymentTransaction.relatedTransactionId,
        amount: paymentTransaction.amount
      });

      // 6. Actualizar la transacción original
      const updatedPayments = [...(originalTransaction.payments || []), newPaymentEntry];
      const updatedStatus = calculatePaymentStatus({
        ...originalTransaction,
        payments: updatedPayments,
        total: originalTransaction.total || originalTransaction.amount || 0
      });

      console.log('🔄 [PAYMENT] Actualizando venta/compra original:', {
        uuid: originalTransaction.uuid,
        newPaymentsCount: updatedPayments.length,
        newStatus: updatedStatus.paymentStatus,
        newBalance: updatedStatus.balance
      });

      // 7. Batch update en Firestore
      const db = getFirestore();
      const batch = writeBatch(db);

      // Crear payment transaction
      const paymentRef = doc(db, 'businesses', businessId, 'transactions', paymentTransactionUuid);
      batch.set(paymentRef, paymentTransaction);

      console.log('📝 [PAYMENT] Agregando payment transaction al batch:', {
        path: `businesses/${businessId}/transactions/${paymentTransactionUuid}`,
        type: paymentTransaction.type,
        createdAt: paymentTransaction.createdAt
      });

      // Actualizar transacción original
      const originalRef = doc(db, 'businesses', businessId, 'transactions', originalTransaction.uuid);
      batch.update(originalRef, {
        payments: updatedPayments,
        paymentStatus: updatedStatus.paymentStatus,
        totalPaid: updatedStatus.totalPaid,
        balance: updatedStatus.balance,
        updatedAt: Timestamp.now()
      });

      // Si la transacción proviene de un acopio, actualizar el estado del documento de acopio
      if (originalTransaction.acopioId) {
        const acopioRef = doc(db, 'businesses', businessId, 'acopios', originalTransaction.acopioId);
        const newAcopioStatus = updatedStatus.balance <= 0 ? 'completed' : 'partial';
        batch.update(acopioRef, {
          status: newAcopioStatus,
          updatedAt: Timestamp.now()
        });
        console.log(`📝 [PAYMENT] Actualizando acopio ${originalTransaction.acopioId} a status: ${newAcopioStatus}`);
      }

      console.log('📝 [PAYMENT] Actualizando venta/compra original en batch:', {
        path: `businesses/${businessId}/transactions/${originalTransaction.uuid}`,
        paymentsCount: updatedPayments.length,
        paymentStatus: updatedStatus.paymentStatus
      });

      await batch.commit();
      console.log('✅ [PAYMENT] Batch commit exitoso');

      // 8. Actualizar metadata del cliente o proveedor si existe
      if (originalTransaction.type === 'income' && originalTransaction.clientId && originalTransaction.clientId !== ANONYMOUS_CLIENT_ID) {
        const clientStore = useClientStore();
        await clientStore.updateClientMetadata(originalTransaction.clientId);
        console.log('✅ [PAYMENT] Metadata del cliente actualizada');
      } else if (originalTransaction.type === 'expense' && originalTransaction.supplierId) {
        const { useSupplierStore } = await import('@/stores/supplierStore');
        const supplierStore = useSupplierStore();
        await supplierStore.updateSupplierMetadata(originalTransaction.supplierId);
        console.log('✅ [PAYMENT] Metadata del proveedor actualizada');
      }

      // 9. Actualizar state local
      transactionsInStore.value.push(paymentTransaction);
      const index = transactionsInStore.value.findIndex(t => t.uuid === originalTransaction.uuid);
      if (index !== -1) {
        transactionsInStore.value[index] = {
          ...transactionsInStore.value[index],
          payments: updatedPayments,
          ...updatedStatus
        };
      }

      console.log('✅ [PAYMENT] Pago registrado exitosamente:', {
        paymentId: paymentTransaction.uuid,
        amount: paymentTransaction.amount,
        newBalance: updatedStatus.balance,
        newStatus: updatedStatus.paymentStatus,
        createdAt: 'HOY (Timestamp.now())'
      });

      return { success: true, paymentTransaction };

    } catch (error) {
      console.error('❌ Error creando pago:', error);
      throw error;
    }
  };

  /**
   * Genera el próximo número de cotización automáticamente
   * Formato: COT-YYYY-####
   */
  const getNextQuoteNumber = async () => {
    try {
      const businessId = ensureBusinessId();
      const db = getFirestore();
      const currentYear = new Date().getFullYear();

      // Buscar todas las cotizaciones del año actual
      const { collection, query, where, getDocs, orderBy, limit } = await import('firebase/firestore');
      const quotesRef = collection(db, 'businesses', businessId, 'quotes');
      const q = query(
        quotesRef,
        where('year', '==', currentYear),
        orderBy('quoteNumber', 'desc'),
        limit(1)
      );

      const snapshot = await getDocs(q);

      if (snapshot.empty) {
        // Primera cotización del año
        return `COT-${currentYear}-0001`;
      }

      // Obtener el último número y sumar 1
      const lastQuote = snapshot.docs[0].data();
      const lastNumber = parseInt(lastQuote.quoteNumber.split('-')[2]) || 0;
      const nextNumber = lastNumber + 1;

      return `COT-${currentYear}-${String(nextNumber).padStart(4, '0')}`;

    } catch (error) {
      console.error('❌ Error generando número de cotización:', error);
      // Fallback
      const currentYear = new Date().getFullYear();
      return `COT-${currentYear}-${String(Math.floor(Math.random() * 9999) + 1).padStart(4, '0')}`;
    }
  };

  /**
   * Guarda una cotización en Firestore
   * Las cotizaciones NO afectan inventario ni cuentas, solo se guardan para referencia
   * @param {number} expirationDays - Días de validez de la cotización
   */
  const addQuote = async (expirationDays = 15) => {
    try {
      console.log('📋 Iniciando guardado de cotización...');

      // Validaciones básicas
      if (!transactionToAdd.value.items || transactionToAdd.value.items.length === 0) {
        throw new Error('La cotización debe tener al menos un producto');
      }

      // Generar UUID y número de cotización
      const quoteUuid = uuidv4();
      const quoteNumber = await getNextQuoteNumber();
      const businessId = ensureBusinessId();
      const currentUser = await import('@/composables/useAuth').then(m => m.useAuth().getCurrentUser());

      // Calcular total
      const total = getTransactionToAddTotal();

      // Calcular fecha de expiración
      const expirationDate = new Date();
      expirationDate.setDate(expirationDate.getDate() + expirationDays);

      // Crear objeto de cotización
      const quote = {
        uuid: quoteUuid,
        quoteNumber: quoteNumber,
        type: 'quote',
        status: 'pending', // pending | converted | cancelled | expired

        // Fechas
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromDate(expirationDate),
        year: new Date().getFullYear(),
        expirationDays: expirationDays,

        // Cliente
        clientId: transactionToAdd.value.clientId || ANONYMOUS_CLIENT_ID,
        clientName: transactionToAdd.value.clientName || 'Cliente Anónimo',

        // Productos
        items: transactionToAdd.value.items.map(item => ({
          uuid: item.uuid || item.selectedProductUuid,
          name: item.name || item.description,
          description: item.description,
          quantity: item.quantity,
          unit: item.unit || 'unidad',
          price: item.price,
          totalItemPrice: item.price * item.quantity
        })),

        // Totales
        total: total,
        amount: total,
        itemsCount: transactionToAdd.value.items.length,

        // Metadata
        businessId: businessId,
        userId: currentUser?.uid || 'unknown',
        convertedToTransactionId: null, // Se llenará cuando se convierta a venta
        convertedAt: null,

        // Notas
        notes: transactionToAdd.value.notes || ''
      };

      console.log('📋 Guardando cotización:', {
        quoteNumber: quote.quoteNumber,
        total: quote.total,
        itemsCount: quote.itemsCount,
        clientName: quote.clientName,
        expiresAt: expirationDate
      });

      // Guardar en Firestore en colección separada 'quotes'
      const db = getFirestore();
      const { doc, setDoc } = await import('firebase/firestore');
      const quoteRef = doc(db, 'businesses', businessId, 'quotes', quoteUuid);

      await setDoc(quoteRef, quote);

      console.log('✅ Cotización guardada exitosamente:', quoteNumber);

      // Actualizar metadata del cliente si existe
      if (quote.clientId && quote.clientId !== ANONYMOUS_CLIENT_ID) {
        try {
          const { useClientStore } = await import('@/stores/clientStore');
          const clientStore = useClientStore();
          await clientStore.updateClientMetadata(quote.clientId);
          console.log('✅ Metadata del cliente actualizada');
        } catch (clientError) {
          console.warn('⚠️ No se pudo actualizar metadata del cliente:', clientError);
        }
      }

      status.value = 'success';
      return { success: true, quoteNumber: quote.quoteNumber, quoteUuid: quote.uuid };

    } catch (error) {
      console.error('❌ Error guardando cotización:', error);
      status.value = 'error';
      throw error;
    }
  };

  /**
   * Genera el próximo número de orden automáticamente
   * Formato: ORD-YYYY-####
   */
  const getNextOrderNumber = async () => {
    try {
      const businessId = ensureBusinessId();
      const db = getFirestore();
      const currentYear = new Date().getFullYear();

      // Buscar todas las órdenes del año actual
      const { collection, query, where, getDocs, orderBy, limit } = await import('firebase/firestore');
      const ordersRef = collection(db, 'businesses', businessId, 'orders');
      const q = query(
        ordersRef,
        where('year', '==', currentYear),
        orderBy('orderNumber', 'desc'),
        limit(1)
      );

      const snapshot = await getDocs(q);

      if (snapshot.empty) {
        // Primera orden del año
        return `ORD-${currentYear}-0001`;
      }

      // Obtener el último número y sumar 1
      const lastOrder = snapshot.docs[0].data();
      const lastNumber = parseInt(lastOrder.orderNumber.split('-')[2]) || 0;
      const nextNumber = lastNumber + 1;

      return `ORD-${currentYear}-${String(nextNumber).padStart(4, '0')}`;

    } catch (error) {
      console.error('❌ Error generando número de orden:', error);
      // Fallback
      const currentYear = new Date().getFullYear();
      return `ORD-${currentYear}-${String(Math.floor(Math.random() * 9999) + 1).padStart(4, '0')}`;
    }
  };

  /**
   * Guarda un pedido en Firestore
   * Los pedidos NO afectan inventario ni cuentas de forma inmediata (solo cuando se cobran)
   */
  const addOrder = async () => {
    try {
      console.log('📋 Iniciando guardado de pedido...');

      // Validaciones básicas
      if (!transactionToAdd.value.items || transactionToAdd.value.items.length === 0) {
        throw new Error('El pedido debe tener al menos un producto');
      }

      // Generar UUID y número de orden
      const orderUuid = uuidv4();
      const orderNumber = await getNextOrderNumber();
      const businessId = ensureBusinessId();
      const currentUser = await import('@/composables/useAuth').then(m => m.useAuth().getCurrentUser());

      // Calcular total
      const total = getTransactionToAddTotal();

      // Crear objeto de orden
      const order = {
        uuid: orderUuid,
        orderNumber: orderNumber,
        type: 'order',
        status: 'inbox', // inbox | in_progress | completed | cancelled

        // Fechas
        createdAt: serverTimestamp(),
        year: new Date().getFullYear(),

        // Canal de venta y delivery
        salesChannel: transactionToAdd.value.salesChannel || 'LOCAL',
        deliveryAddress: transactionToAdd.value.deliveryAddress || '',
        deliveryPlatform: transactionToAdd.value.deliveryPlatform || null,
        deliveryPlatformName: transactionToAdd.value.deliveryPlatformName || null,
        deliveryCost: transactionToAdd.value.deliveryCost || 0,
        platformCommissionPct: transactionToAdd.value.platformCommissionPct || null,
        platformCommissionAmount: transactionToAdd.value.platformCommissionAmount || 0,
        isDeliveryFree: transactionToAdd.value.isDeliveryFree || false,
        packagingCost: transactionToAdd.value.packagingCost || 0,
        packagingItems: transactionToAdd.value.packagingItems || [],

        // Cliente
        clientId: transactionToAdd.value.clientId || ANONYMOUS_CLIENT_ID,
        clientName: transactionToAdd.value.clientName || 'Cliente Anónimo',

        // Productos
        items: transactionToAdd.value.items.map(item => ({
          uuid: item.uuid || item.selectedProductUuid,
          name: item.name || item.description,
          description: item.description,
          quantity: item.quantity,
          unit: item.unit || 'unidad',
          price: item.price,
          totalItemPrice: item.price * item.quantity
        })),

        // Totales
        total: total,
        amount: total,
        itemsCount: transactionToAdd.value.items.length,

        // Metadata
        businessId: businessId,
        userId: currentUser?.uid || 'unknown',

        // Notas
        notes: transactionToAdd.value.notes || ''
      };

      console.log('📋 Guardando pedido:', {
        orderNumber: order.orderNumber,
        total: order.total,
        itemsCount: order.itemsCount,
        clientName: order.clientName
      });

      // Guardar en Firestore en colección separada 'orders'
      const db = getFirestore();
      const { doc, setDoc } = await import('firebase/firestore');
      const orderRef = doc(db, 'businesses', businessId, 'orders', orderUuid);

      await setDoc(orderRef, order);

      console.log('✅ Pedido guardado exitosamente:', orderNumber);

      // Actualizar metadata del cliente si existe
      if (order.clientId && order.clientId !== ANONYMOUS_CLIENT_ID) {
        try {
          const { useClientStore } = await import('@/stores/clientStore');
          const clientStore = useClientStore();
          await clientStore.updateClientMetadata(order.clientId);
          console.log('✅ Metadata del cliente actualizada');
        } catch (clientError) {
          console.warn('⚠️ No se pudo actualizar metadata del cliente:', clientError);
        }
      }

      status.value = 'success';
      return { success: true, orderNumber: order.orderNumber, orderUuid: order.uuid };

    } catch (error) {
      console.error('❌ Error guardando pedido:', error);
      status.value = 'error';
      throw error;
    }
  };

  return {
    transactionsInStore,
    transactionToAdd,
    currentStepOfAddTransaction,
    itemToAddInTransaction,
    itemToAddInExpenseMaterial,
    status,
    addTransaction,
    saveSystemTransaction,
    addQuote,
    getNextQuoteNumber,
    addOrder,
    getNextOrderNumber,
    getTransactions,
    getTransactionsToday,
    getTransactionsByDayStore,
    fetchPendingTransactions,
    getLastClosures,
    getOneTransactionDataByID,
    getAllIncomeTransactionsInStore,
    getAllExpenseTransactionsInStore,
    getAllCashTransactionsInStore,
    getAllBankTransactionsInStore,
    deleteOneTransactionByID,
    resetTransactionToAdd,
    resetTransactionInStore,
    modifyTransaction,
    modifyTransactionToAddType,
    modifyTransactionExpenseDescriptionAndCost,
    modifyTransactionExpenseDescription,
    modifyTransactionExpenseCost,
    getTransactionToAddTotal,
    modifyTransactionToAddAccount,
    nextStepToAddTransaction,
    prevStepToAddTransaction,
    modifyItemToAddInTransaction,
    modifyItemToAddInExpenseMaterial,
    resetItemToAddInTransaction,
    resetItemToAddInExpenseMaterial,
    addItemToTransaction,
    addMaterialItemToExpense,
    setExpenseDescription,
    setExpenseAmount,
    setExpenseCategory,
    setExpenseSubcategory,
    setTransferFromAccount,
    setTransferToAccount,
    setPayLabor,
    setOverheadUsage,
    setBucket,
    setSplits,
    removeItemToTransaction,
    removeMaterialItemFromExpense,
    getSteps,
    totalSteps,
    hasCajaDiaria,
    hasClosureToday,
    isTransactionFromToday,
    // NUEVAS FUNCIONES PARA PAGOS Y CLIENTES
    addPayment,
    setClientInfo,
    setPaymentInfo,
    createPaymentTransaction,
    deletePaymentFromTransaction,
    deletePaymentFromIncomeTransaction,
    deletePaymentTransaction,
    fetchPendingPayables
  };
}