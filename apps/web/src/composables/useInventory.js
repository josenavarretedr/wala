// useInventory.js

import {
  getFirestore,
  collection,
  getDocs,
  getDoc,
  doc,
  serverTimestamp,
  Timestamp,
  setDoc,
  updateDoc,
  arrayUnion,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  increment,
} from "firebase/firestore";
import appFirebase, { functions } from "@/firebaseInit";
import { httpsCallable } from "firebase/functions";
import { useBusinessStore } from "@/stores/businessStore";

import { ensureBusinessId } from "@/composables/useBusinessUtils";
import { v4 as uuidv4 } from 'uuid';
import { round2, addMoney, roundStock, subtractStock, addStock } from '@/utils/mathUtils';
import {
  computeWeightedAverageCost,
  getPresentations,
  getBasePresentation,
  isFractionalUnit,
  normalizePresentationFactor,
} from '@/utils/presentationMath';

const db = getFirestore(appFirebase);

const createLocalId = (prefix = 'id') => {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
};

const hashString = (value = '') => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
};

const buildDeterministicVariantId = (optionIds = []) => {
  const normalizedOptionIds = [...optionIds]
    .map((optionId) => String(optionId || '').trim())
    .filter(Boolean)
    .sort();

  if (!normalizedOptionIds.length) {
    return null;
  }

  return `var_${hashString(normalizedOptionIds.join('|'))}`;
};

const normalizeVariantSchema = (schema) => {
  if (!schema || !Array.isArray(schema.attributes)) {
    return {
      combineAttributes: false,
      attributes: [],
    };
  }

  const attributes = schema.attributes
    .map((attribute) => {
      const options = Array.isArray(attribute?.options)
        ? attribute.options
          .map((option) => {
            const value = (option?.value || '').trim();
            if (!value) return null;
            return {
              id: option?.id || createLocalId('opt'),
              value,
            };
          })
          .filter(Boolean)
        : [];

      return {
        id: attribute?.id || createLocalId('attr'),
        name: (attribute?.name || '').trim(),
        options,
      };
    })
    .filter((attribute) => attribute.name && attribute.options.length > 0);

  return {
    combineAttributes: Boolean(schema?.combineAttributes),
    attributes,
  };
};

const normalizeVariantCombos = (combos) => {
  if (!Array.isArray(combos)) return [];

  return combos.map((combo) => ({
    id: buildDeterministicVariantId(combo?.optionIds) || combo?.id || createLocalId('var'),
    label: combo?.label || 'Variante',
    sku: (combo?.sku || '').trim() || null,
    optionIds: Array.isArray(combo?.optionIds) ? combo.optionIds : [],
    stock: roundStock(Number(combo?.stock || 0)),
    minStock: combo?.minStock === null || combo?.minStock === undefined || combo?.minStock === ''
      ? null
      : Number(combo.minStock),
    isActive: combo?.isActive !== false,
    createdAt: combo?.createdAt || null,
    updatedAt: combo?.updatedAt || null,
  }));
};

const computeTotalStockFromVariants = (variantCombos = []) => {
  return roundStock(
    variantCombos.reduce((total, variant) => total + Number(variant?.stock || 0), 0)
  );
};

const buildVariantStockSummary = (variantCombos = []) => {
  return {
    totalVariants: variantCombos.length,
    totalStock: computeTotalStockFromVariants(variantCombos),
    lastAggregatedAt: new Date().toISOString(),
  };
};

const validateUniqueVariantSku = (variantCombos = []) => {
  const skus = new Set();

  for (const combo of variantCombos) {
    const sku = (combo?.sku || '').trim().toUpperCase();
    if (!sku) continue;

    if (skus.has(sku)) {
      throw new Error(`SKU duplicado en variantes: ${sku}`);
    }

    skus.add(sku);
  }
};

const validateUniqueVariantCombination = (variantCombos = []) => {
  const combinations = new Set();

  for (const combo of variantCombos) {
    const key = Array.isArray(combo?.optionIds)
      ? [...combo.optionIds].sort().join('|')
      : '';

    if (!key) continue;

    if (combinations.has(key)) {
      throw new Error('Hay combinaciones de variantes duplicadas');
    }

    combinations.add(key);
  }
};

const validateUniqueVariantLabel = (variantCombos = []) => {
  const labels = new Set();

  for (const combo of variantCombos) {
    const normalizedLabel = String(combo?.label || '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();

    if (!normalizedLabel) continue;

    if (labels.has(normalizedLabel)) {
      throw new Error(`Hay etiquetas de variantes duplicadas: ${combo.label}`);
    }

    labels.add(normalizedLabel);
  }
};

const normalizePresentations = (presentations = [], baseUnit = 'uni', basePrice = 0) => {
  if (!Array.isArray(presentations)) {
    return [];
  }

  const normalized = [];
  const names = new Set();

  for (const pres of presentations) {
    if (!pres || pres.isActive === false) continue;
    const factor = normalizePresentationFactor(pres.factor || 1);
    const name = String(pres.name || '').trim();
    if (!name) continue;

    const lowerName = name.toLowerCase();
    if (names.has(lowerName)) {
      throw new Error(`Nombre de presentación duplicado: ${name}`);
    }

    names.add(lowerName);

    normalized.push({
      id: pres.id || createLocalId('pres'),
      name,
      factor,
      price: pres.price !== undefined && pres.price !== null ? Number(pres.price) : 0,
      minMarginPct:
        pres.minMarginPct !== null && pres.minMarginPct !== undefined && !isNaN(Number(pres.minMarginPct))
          ? Number(pres.minMarginPct)
          : null,
      usage: Array.isArray(pres.usage) && pres.usage.length > 0 ? pres.usage : ['buy', 'sell'],
      isBase: Boolean(pres.isBase) || factor === 1,
      isActive: pres.isActive !== false,
      sku: (pres.sku || '').trim() || null,
      allowSellByAmount: factor === 1 ? isFractionalUnit(baseUnit) : Boolean(pres.allowSellByAmount),
    });
  }

  let basePres = normalized.find((p) => p.isBase && p.factor === 1) || normalized.find((p) => p.factor === 1);
  if (!basePres) {
    basePres = {
      id: 'pres_base',
      name: (baseUnit || 'Unidad').toUpperCase(),
      factor: 1,
      price: Number(basePrice) || 0,
      isBase: true,
      isActive: true,
      usage: ['buy', 'sell'],
      minMarginPct: null,
      sku: null,
      allowSellByAmount: isFractionalUnit(baseUnit),
    };
    normalized.unshift(basePres);
  } else {
    basePres.isBase = true;
    basePres.allowSellByAmount = isFractionalUnit(baseUnit);
    if (basePrice !== undefined && basePrice !== null) {
      basePres.price = Number(basePrice);
    }
  }

  for (const p of normalized) {
    if (p !== basePres) {
      p.isBase = false;
    }
  }

  return normalized;
};

const getBusinessStoreSafe = () => {
  try {
    return useBusinessStore();
  } catch {
    return null;
  }
};

export function useInventory(options = {}) {
  const defaultBusinessId = typeof options === 'string'
    ? options
    : (options?.businessId || null);

  const resolveBusinessId = (explicitBusinessId = null) => (
    explicitBusinessId || defaultBusinessId || ensureBusinessId()
  );

  const adjustProductCount = async (businessId, amount) => {
    try {
      const businessRef = doc(db, 'businesses', businessId);
      await updateDoc(businessRef, {
        'usage.productCount': increment(amount),
        'usage.lastUpdated': serverTimestamp()
      });
      // Actualizar estado local del store de negocio si está disponible y es el negocio actual
      const businessStore = getBusinessStoreSafe();
      if (businessStore?.business && businessStore.business.id === businessId) {
        if (!businessStore.business.usage) {
          businessStore.business.usage = { productCount: 0 };
        }
        businessStore.business.usage.productCount = Math.max(
          0,
          (businessStore.business.usage.productCount || 0) + amount
        );
      }
    } catch (e) {
      console.warn('⚠️ Error al ajustar conteo de productos:', e);
    }
  };

  const createItem = async (item, type = 'MERCH', explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);

      if (!businessId) {
        console.warn('No se puede crear item sin businessId activo');
        return null;
      }

      let trackStock = item.trackStock !== undefined ? Boolean(item.trackStock) : false;

      if (type === 'MERCH' || type === 'RAW_MATERIAL') {
        trackStock = true;
      } else if (type === 'SERVICE') {
        trackStock = false;
      }

      const productRef = doc(collection(db, `businesses/${businessId}/products`), item.uuid);
      const itemDescriptionNormalized = item.description.trim().toUpperCase();
      const unit = item.unit || 'uni';
      const initialPrice = item.price !== undefined && item.price !== null ? Number(item.price) : 0;
      const initialCost = item.cost !== undefined && item.cost !== null ? Number(item.cost) : null;
      const initialStock = item.stock !== undefined && item.stock !== null ? Number(item.stock) : Number(item.quantity || 0);
      const hasPresentations = Boolean(item.hasPresentations);
      const presentations = hasPresentations
        ? normalizePresentations(item.presentations, unit, initialPrice)
        : [];

      await setDoc(productRef, {
        description: itemDescriptionNormalized,
        price: initialPrice,
        cost: initialCost,
        stock: initialStock,
        createdAt: serverTimestamp(),
        unit,
        type,
        trackStock,
        hasPresentations,
        presentations,
        costMethod: 'weighted_average',
      });
      await adjustProductCount(businessId, 1);
      console.log('BusinessId', businessId);
      console.log("Item created successfully", item);
    } catch (error) {
      console.error("Error creating item: ", error);
      throw error;
    }
  };

  /**
   * Crea un nuevo producto en el inventario con validaciones completas
   * @param {Object} productData - Datos del producto
   * @param {string} productData.description - Nombre del producto (obligatorio)
   * @param {number} productData.price - Precio de venta
   * @param {number} productData.cost - Costo de compra
   * @param {string} productData.unit - Unidad de medida (default: 'uni')
   * @param {string} productData.type - Tipo: MERCH, PRODUCT, RAW_MATERIAL, SERVICE (default: 'MERCH')
   * @param {boolean} productData.trackStock - Controlar stock (default: según tipo)
   * @returns {Promise<string>} UUID del producto creado
   */
  const createProduct = async (productData, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);

      if (!businessId) {
        throw new Error('No se puede crear producto sin businessId activo');
      }

      // Validaciones
      if (!productData.description || productData.description.trim() === '') {
        throw new Error('La descripción del producto es obligatoria');
      }

      // Validar que al menos precio o costo esté presente
      // Para RAW_MATERIAL, el costo es obligatorio
      if (productData.type === 'RAW_MATERIAL') {
        if (!productData.cost || productData.cost <= 0) {
          throw new Error('El costo es obligatorio para materias primas/insumos');
        }
      } else {
        if (!productData.price && !productData.cost) {
          throw new Error('Debes especificar al menos el precio de venta o el costo del producto');
        }
      }

      // Generar UUID para el nuevo producto
      const productId = uuidv4();

      const hasVariants = Boolean(productData.hasVariants);
      const normalizedVariantSchema = normalizeVariantSchema(productData.variantSchema);
      const normalizedVariantCombos = normalizeVariantCombos(productData.variantCombos);

      if (hasVariants) {
        validateUniqueVariantSku(normalizedVariantCombos);
        validateUniqueVariantCombination(normalizedVariantCombos);
        validateUniqueVariantLabel(normalizedVariantCombos);
      }

      const stockFromVariants = computeTotalStockFromVariants(normalizedVariantCombos);

      // Determinar trackStock según el tipo
      let trackStock = productData.trackStock ?? false;
      if (productData.type === 'MERCH' || productData.type === 'RAW_MATERIAL') {
        trackStock = true; // Siempre controlar stock para mercadería e insumos
      } else if (productData.type === 'SERVICE') {
        trackStock = false; // Servicios nunca tienen stock
      }

      // Preparar datos del producto
      const productRef = doc(db, `businesses/${businessId}/products`, productId);
      const productPayload = {
        description: productData.description.trim().toUpperCase(),
        price: productData.price !== undefined && productData.price !== null ? Number(productData.price) : 0,
        cost: productData.cost !== undefined && productData.cost !== null ? Number(productData.cost) : 0,
        stock: hasVariants ? stockFromVariants : 0,
        unit: productData.unit || 'uni',
        type: productData.type || 'MERCH',
        trackStock,
        hasVariants,
        variantSchema: hasVariants
          ? normalizedVariantSchema
          : { combineAttributes: false, attributes: [] },
        variantCombos: hasVariants ? normalizedVariantCombos : [],
        stockSummary: hasVariants ? buildVariantStockSummary(normalizedVariantCombos) : null,
        hasPresentations: Boolean(productData.hasPresentations),
        presentations: productData.hasPresentations
          ? normalizePresentations(productData.presentations, productData.unit, productData.price)
          : [],
        costMethod: 'weighted_average',
        stockLog: [], // Historial de stock vacío al crear
        createdAt: serverTimestamp(),
      };

      if (productData.type === 'RAW_MATERIAL' && productData.defaultYieldFactor) {
        productPayload.defaultYieldFactor = Number(productData.defaultYieldFactor);
      }

      // 🆕 Si viene clasificación del form, incluirla
      if (productData.classification && productData.classification.category) {
        productPayload.classification = {
          ...productData.classification,
          classifiedAt: serverTimestamp(),
          classifiedBy: 'user',
          humanReviewed: true
        };
        productPayload.needsReview = false;
      }

      // Crear producto en Firestore
      await setDoc(productRef, productPayload);
      await adjustProductCount(businessId, 1);

      console.log('✅ Producto creado exitosamente:', {
        id: productId,
        description: productPayload.description,
        type: productPayload.type,
        trackStock: productPayload.trackStock,
        price: productPayload.price,
        cost: productPayload.cost,
        hasClassification: !!productPayload.classification
      });

      return productId;

    } catch (error) {
      console.error('❌ Error creando producto:', error);
      throw error;
    }
  };

  const createService = async (serviceData, explicitBusinessId = null) => {
    return await createProduct({
      ...serviceData,
      type: 'SERVICE',
      trackStock: false,
    }, explicitBusinessId);
  }



  const createStockLog = async (item, typeStockLog = 'sell', explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);

      if (!businessId) {
        console.warn('No se puede crear stock log sin businessId activo');
        return null;
      }

      // Regla de redondeo: item.baseQuantity conserva 3 decimales vía toBaseQuantity().
      // En Kardex (stockLog.quantity y stockLog.quantityDeducted) se aplica roundStock() (2 decimales)
      // para mantener paridad exacta con el stock acumulado en Firestore y deleteSale.js.
      const stockLog = {
        uuid: item.stockLogUuid || uuidv4(),
        quantity: roundStock(Number(item.quantity || 0)),
        type: typeStockLog,
        variantId: item.variantId || null,
      };

      if (item.variantLabel) {
        stockLog.variantLabel = String(item.variantLabel).trim();
      }

      if (item.variantSku) {
        stockLog.variantSku = String(item.variantSku).trim();
      }

      if (item.presentationId) {
        stockLog.presentationId = String(item.presentationId);
      }
      if (item.presentationName) {
        stockLog.presentationName = String(item.presentationName);
      }
      if (item.presentationQty !== undefined && item.presentationQty !== null) {
        stockLog.presentationQty = Number(item.presentationQty);
      }
      if (item.conversionFactor !== undefined && item.conversionFactor !== null) {
        stockLog.conversionFactor = Number(item.conversionFactor);
      }

      // Siempre registrar cost y price para todos los movimientos
      // Esto permite tener histórico completo y análisis de rentabilidad

      // Registrar cost (costo del producto)
      if (item.cost !== undefined && item.cost !== null) {
        stockLog.cost = Number(item.cost);
      }

      // Registrar price (precio de venta/transacción)
      if (item.price !== undefined && item.price !== null) {
        stockLog.price = Number(item.price);
      }

      // Agregar referencia a la transacción si existe
      if (item.transactionId) {
        stockLog.transactionId = item.transactionId;
      }

      // Agregar proveedor si existe
      if (item.supplierId) {
        stockLog.supplierId = item.supplierId;
      }
      if (item.supplierName) {
        stockLog.supplierName = item.supplierName;
      }

      // Copiar datos de acopio si existen
      if (item.isAcopio) {
        stockLog.isAcopio = Boolean(item.isAcopio);
      }
      if (item.acopioId) {
        stockLog.acopioId = item.acopioId;
      }

      // Campos de mermas, bajas e incidencias (BA Área 4 y Área 3)
      if (item.wasteReason) {
        stockLog.wasteReason = String(item.wasteReason);
      }
      if (item.wasteResolution) {
        stockLog.wasteResolution = String(item.wasteResolution).trim();
      }
      if (item.estimatedLossCost !== undefined && item.estimatedLossCost !== null) {
        stockLog.estimatedLossCost = Number(item.estimatedLossCost);
      }
      if (item.linkedTxId) {
        stockLog.linkedTxId = String(item.linkedTxId);
      }

      // Para conteos de inventario, agregar campos adicionales
      if (typeStockLog === 'count') {
        if (item.physicalStock !== undefined && item.physicalStock !== null) {
          stockLog.physicalStock = Number(item.physicalStock);
        }
        if (item.digitalStock !== undefined && item.digitalStock !== null) {
          stockLog.digitalStock = Number(item.digitalStock);
        }
        if (item.difference !== undefined && item.difference !== null) {
          stockLog.difference = Number(item.difference);
        }
        if (item.adjustmentType) {
          stockLog.adjustmentType = item.adjustmentType;
        }
      }

      const productRef = doc(db, `businesses/${businessId}/products`, item.uuid);
      const stockLogRef = doc(db, `businesses/${businessId}/products/${item.uuid}/stockLog`, stockLog.uuid);

      // Idempotencia: si se proveyó stockLogUuid pre-generado y ya existe en Firestore,
      // omitir la escritura y no volver a descontar/sumar stock.
      if (item.stockLogUuid) {
        const existingStockLogDoc = await getDoc(stockLogRef);
        if (existingStockLogDoc.exists()) {
          console.log('ℹ️ [IDEMPOTENCY] StockLog ya existe, omitiendo duplicado y ajuste de stock:', {
            productId: item.uuid,
            stockLogUuid: stockLog.uuid,
            type: typeStockLog
          });
          return stockLog.uuid;
        }
      }

      // Verificar si el producto existe antes de actualizar
      const productDoc = await getDoc(productRef);

      if (!productDoc.exists()) {
        // ✅ CREACIÓN AUTOMÁTICA DE PRODUCTO NUEVO
        if (item.oldOrNewProduct === 'new') {
          console.log('🆕 Producto nuevo detectado, creando automáticamente:', {
            productId: item.uuid,
            description: item.description,
            type: typeStockLog
          });

          // Crear el producto antes de registrar el stockLog
          const resolvedType = item.productType || 'MERCH';
          const resolvedTrackStock =
            resolvedType === 'SERVICE'
              ? false
              : resolvedType === 'MERCH'
                ? true
                : (item.trackStock !== undefined ? Boolean(item.trackStock) : false);
          const resolvedUnit = resolvedType === 'SERVICE' ? 'service' : (item.unit || 'uni');

          const productPayload = {
            description: (item.description || '').trim().toUpperCase(),
            price: item.price !== undefined && item.price !== null ? Number(item.price) : 0,
            cost: item.cost !== undefined && item.cost !== null ? Number(item.cost) : 0,
            stock: 0, // Stock inicial es 0, se ajustará con el stockLog
            unit: resolvedUnit,
            type: resolvedType,
            trackStock: resolvedTrackStock,
            costMethod: 'weighted_average',
            stockLog: [],
            createdAt: serverTimestamp(),
          };

          await setDoc(productRef, productPayload);
          await adjustProductCount(businessId, 1);

          console.log('✅ Producto creado exitosamente antes del stockLog:', {
            id: item.uuid,
            description: productPayload.description,
            trackStock: productPayload.trackStock
          });
        } else {
          // ❌ ERROR: Producto marcado como "old" pero no existe
          console.error('❌ Error: El producto no existe en Firestore', {
            productId: item.uuid,
            businessId,
            productDescription: item.description || 'N/A',
            typeStockLog,
            oldOrNewProduct: item.oldOrNewProduct,
            itemData: item
          });
          throw new Error(
            `El producto "${item.description || item.uuid}" no existe en Firestore.\n` +
            `ID: ${item.uuid}\n` +
            `Business: ${businessId}\n` +
            `Marcado como: ${item.oldOrNewProduct || 'desconocido'}\n\n` +
            `Posibles causas:\n` +
            `1. El producto fue marcado como "old" pero nunca fue creado\n` +
            `2. El producto fue eliminado previamente\n` +
            `3. Error en la sincronización de datos\n\n` +
            `Solución: Verifica que el producto exista antes de crear stock logs, ` +
            `o márcalo como "new" si es la primera vez que se usa.`
          );
        }
      }

      // Calcular quantityDeducted real antes de persistir el stockLog (evita inflar stock al revertir ventas con stock insuficiente)
      const isOutflowLog = ['sell', 'waste', 'production_out', 'usage', 'return_to_supplier'].includes(typeStockLog);
      if (isOutflowLog) {
        const requestedForStock =
          item.quantityForStock !== undefined && item.quantityForStock !== null
            ? roundStock(Number(item.quantityForStock))
            : roundStock(Number(item.quantity || 0));

        if (productDoc.exists()) {
          const pData = productDoc.data() || {};
          let availableStock = roundStock(Number(pData.stock || 0));
          if (item.variantId && Array.isArray(pData.variantCombos)) {
            const matchedVariant = pData.variantCombos.find((v) => v.id === item.variantId);
            availableStock = roundStock(Number(matchedVariant?.stock || 0));
          }
          stockLog.quantityDeducted = roundStock(
            Math.min(Math.max(0, availableStock), Math.max(0, requestedForStock))
          );
        } else {
          stockLog.quantityDeducted = 0;
        }
      } else {
        stockLog.quantityDeducted = roundStock(Number(item.quantity || 0));
      }

      // ✅ CREAR STOCKLOG EN SUBCOLLECTION (nueva estructura)
      await setDoc(stockLogRef, {
        ...stockLog,
        createdAt: serverTimestamp(),
      });

      if (item.variantId) {
        const productData = productDoc.data();
        const currentVariants = Array.isArray(productData.variantCombos)
          ? [...productData.variantCombos]
          : [];

        const variantIndex = currentVariants.findIndex((variant) => variant.id === item.variantId);

        if (variantIndex === -1) {
          throw new Error(`Variante no encontrada: ${item.variantId}`);
        }

        const currentVariant = currentVariants[variantIndex];
        let newVariantStock = Number(currentVariant.stock || 0);

        if (stockLog.type === 'sell' || stockLog.type === 'waste' || stockLog.type === 'production_out' || stockLog.type === 'return_to_supplier') {
          const quantityToDeduct = item.quantityForStock !== undefined
            ? Number(item.quantityForStock)
            : Number(stockLog.quantity || 0);
          newVariantStock = quantityToDeduct > newVariantStock
            ? 0
            : subtractStock(newVariantStock, quantityToDeduct);
        }

        if (stockLog.type === 'buy' || stockLog.type === 'return' || stockLog.type === 'production_in') {
          newVariantStock = addStock(newVariantStock, Number(stockLog.quantity || 0));
        }

        if (stockLog.type === 'count') {
          if (item.physicalStock === undefined || item.physicalStock === null) {
            throw new Error('physicalStock no puede ser undefined o null para conteo de variante');
          }
          newVariantStock = roundStock(Number(item.physicalStock));
        }

        currentVariants[variantIndex] = {
          ...currentVariant,
          stock: roundStock(Number(newVariantStock)),
          updatedAt: new Date().toISOString(),
        };

        const variantProductUpdates = {
          variantCombos: currentVariants,
          stock: computeTotalStockFromVariants(currentVariants),
          stockSummary: buildVariantStockSummary(currentVariants),
          updatedAt: serverTimestamp(),
          ...(stockLog.type === 'sell' ? { lastSaleAt: serverTimestamp() } : {}),
        };

        if (stockLog.type === 'buy' && !stockLog.isAcopio && stockLog.cost !== undefined && stockLog.cost !== null) {
          const currentTotalStock = Number(productData.stock || 0);
          const newCPP = computeWeightedAverageCost({
            currentStock: currentTotalStock,
            currentCost: Number(productData.cost || 0),
            inQty: Number(stockLog.quantity || 0),
            inUnitCost: Number(stockLog.cost || 0),
          });
          variantProductUpdates.cost = newCPP;
          variantProductUpdates.costMethod = 'weighted_average';
          if (productData.type === 'MERCH' || productData.type === 'RAW_MATERIAL') {
            variantProductUpdates['costStructure.materials'] = newCPP;
          }
        }

        await updateDoc(productRef, variantProductUpdates);

        console.log('✅ Stock de variante actualizado:', {
          variantId: item.variantId,
          newVariantStock,
          totalStock: computeTotalStockFromVariants(currentVariants),
        });

        return stockLog.uuid;
      }

      // Pasar quantityForStock si existe para ajustar el stock correctamente
      await updateStock(productRef, stockLog, item.quantityForStock);

      console.log('✅ Stock log created successfully:', {
        uuid: stockLog.uuid,
        type: typeStockLog,
        quantity: item.quantity,
        cost: stockLog.cost,
        price: stockLog.price,
        transactionId: stockLog.transactionId,
        ...(typeStockLog === 'count' && {
          physicalStock: stockLog.physicalStock,
          digitalStock: stockLog.digitalStock,
          difference: stockLog.difference,
          adjustmentType: stockLog.adjustmentType
        })
      });

      return stockLog.uuid;

    } catch (error) {
      console.error('Error creating stock log: ', error);
      throw error;
    }
  };

  const deleteStockLog = async (transactionDataById, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);

      if (!businessId) {
        console.warn('No se puede eliminar stock log sin businessId activo');
        return null;
      }

      for (const pair of transactionDataById[0].itemsAndStockLogs) {
        const itemUuid = pair.itemUuid;
        const stockLogUuid = pair.stockLogUuid;

        const itemRef = doc(db, `businesses/${businessId}/products`, itemUuid);
        const itemDoc = await getDoc(itemRef);
        if (!itemDoc.exists()) {
          throw new Error(`Item with UUID ${itemUuid} does not exist`);
        }

        // ✅ OBTENER STOCKLOG DE SUBCOLLECTION
        const stockLogRef = doc(db, `businesses/${businessId}/products/${itemUuid}/stockLog`, stockLogUuid);
        const stockLogDoc = await getDoc(stockLogRef);

        if (!stockLogDoc.exists()) {
          console.warn(`StockLog ${stockLogUuid} no encontrado en subcollection`);
          continue;
        }

        const stockLog = stockLogDoc.data();
        stockLog.type = 'return';

        // ✅ ELIMINAR DE SUBCOLLECTION
        await deleteDoc(stockLogRef);

        // Actualizar stock del producto
        await updateStock(itemRef, stockLog);
      }

    } catch (error) {
      console.error('Error deleting stock log: ', error);
      throw error;
    }
  };

  /**
   * Obtiene todos los stockLogs de un producto con filtros opcionales
   * @param {string} productId - UUID del producto
   * @param {Object} filters - Filtros opcionales
   * @param {string} filters.type - Tipo de stockLog: 'sell', 'buy', 'return', 'waste', 'count'
   * @param {Date|Timestamp} filters.startDate - Fecha de inicio
   * @param {Date|Timestamp} filters.endDate - Fecha de fin
   * @returns {Promise<Array>} Array de stockLogs
   */
  const getStockLogsByProduct = async (productId, filters = {}, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);

      if (!businessId) {
        console.warn('No se puede obtener stockLogs sin businessId activo');
        return [];
      }

      const stockLogCollectionRef = collection(db, `businesses/${businessId}/products/${productId}/stockLog`);
      let stockLogQuery = stockLogCollectionRef;

      // Construir query con filtros
      const queryConstraints = [];

      if (filters.type) {
        queryConstraints.push(where('type', '==', filters.type));
      }

      if (filters.startDate) {
        const startTimestamp = filters.startDate instanceof Timestamp
          ? filters.startDate
          : Timestamp.fromDate(filters.startDate);
        queryConstraints.push(where('createdAt', '>=', startTimestamp));
      }

      if (filters.endDate) {
        const endTimestamp = filters.endDate instanceof Timestamp
          ? filters.endDate
          : Timestamp.fromDate(filters.endDate);
        queryConstraints.push(where('createdAt', '<=', endTimestamp));
      }

      // Ordenar por fecha descendente
      queryConstraints.push(orderBy('createdAt', 'desc'));

      if (queryConstraints.length > 0) {
        stockLogQuery = query(stockLogCollectionRef, ...queryConstraints);
      } else {
        stockLogQuery = query(stockLogCollectionRef, orderBy('createdAt', 'desc'));
      }

      const querySnapshot = await getDocs(stockLogQuery);

      if (querySnapshot.empty) {
        console.log('📋 No se encontraron stockLogs para este producto con los filtros aplicados');
        return [];
      }

      const stockLogs = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      }));

      console.log(`📋 StockLogs encontrados: ${stockLogs.length}`, {
        productId,
        filters,
        count: stockLogs.length
      });

      return stockLogs;

    } catch (error) {
      console.error('Error obteniendo stockLogs:', error);
      throw error;
    }
  };

  /**
   * Obtiene stockLogs de un producto filtrados por rango de fechas y tipo
   * Específico para análisis de períodos (útil para calcular ventas de un mes)
   * @param {string} productId - UUID del producto
   * @param {Date|Timestamp} startDate - Fecha de inicio
   * @param {Date|Timestamp} endDate - Fecha de fin
   * @param {string} type - Tipo de stockLog (default: 'sell')
   * @returns {Promise<Array>} Array de stockLogs filtrados
   */
  const getStockLogsByDateRange = async (productId, startDate, endDate, type = 'sell', explicitBusinessId = null) => {
    return await getStockLogsByProduct(productId, {
      type,
      startDate,
      endDate
    }, explicitBusinessId);
  };

  const updateStock = async (productRef, stockLog, quantityForStock = undefined) => {
    try {
      const itemDoc = await getDoc(productRef);
      const itemData = itemDoc.data();

      let newStock = null;
      const updateData = {};

      if (stockLog.type === 'sell' || stockLog.type === 'waste' || stockLog.type === 'production_out' || stockLog.type === 'return_to_supplier') {
        if (stockLog.type === 'sell') {
          updateData.lastSaleAt = serverTimestamp();
        }
        // Usar quantityForStock si está disponible (venta con stock insuficiente)
        // De lo contrario, usar la cantidad del stockLog
        const quantityToDeduct = quantityForStock !== undefined ? quantityForStock : stockLog.quantity;

        // Si la cantidad a deducir es mayor al stock, solo deducir lo disponible
        if (quantityToDeduct > itemData.stock) {
          newStock = 0; // Stock no puede ser negativo
          console.log('⚠️ Cantidad a deducir mayor al stock disponible:', {
            cantidadSolicitada: stockLog.quantity,
            cantidadADeducir: quantityToDeduct,
            stockDisponible: itemData.stock,
            stockFinal: 0
          });
        } else {
          // ✅ Aplicar redondeo para evitar decimales excesivos (12.600000000000009)
          newStock = subtractStock(itemData.stock, quantityToDeduct);
        }
      }

      if (stockLog.type === 'buy' || stockLog.type === 'return' || stockLog.type === 'production_in') {
        // ✅ Aplicar redondeo para evitar decimales excesivos
        newStock = addStock(itemData.stock, stockLog.quantity);

        // Si es una compra y viene un nuevo costo, recalcular con CPP (excepto en acopios)
        if (stockLog.type === 'buy' && !stockLog.isAcopio && stockLog.cost !== undefined && stockLog.cost !== null) {
          const incomingUnitCost = Number(stockLog.cost);
          const incomingQty = Number(stockLog.quantity);
          const currentStock = Number(itemData.stock || 0);
          const currentCost = Number(itemData.cost || 0);

          const newCPP = computeWeightedAverageCost({
            currentStock,
            currentCost,
            inQty: incomingQty,
            inUnitCost: incomingUnitCost,
          });

          updateData.cost = newCPP;
          updateData.costMethod = 'weighted_average';
          console.log(`💰 [CPP] Actualizando costo promedio ponderado a: S/ ${newCPP} (previo: S/ ${currentCost}, stock: ${currentStock}, entrante: ${incomingQty} @ S/ ${incomingUnitCost})`);

          const prodType = itemData.type || 'MERCH';
          if (prodType === 'MERCH' || prodType === 'RAW_MATERIAL') {
            updateData['costStructure.materials'] = newCPP;
            updateData['costStructure.updatedAt'] = serverTimestamp();
          }
        }
      }

      // Manejo especial para conteo de inventario (type: 'count')
      if (stockLog.type === 'count') {
        // Para conteos, el stock se establece directamente al valor físico contado
        if (stockLog.physicalStock === undefined || stockLog.physicalStock === null) {
          console.error('❌ Error: physicalStock es undefined o null', stockLog);
          throw new Error('physicalStock no puede ser undefined o null en un conteo de inventario');
        }

        // ✅ Aplicar redondeo para evitar decimales excesivos
        newStock = roundStock(Number(stockLog.physicalStock));
        console.log(`📊 Ajuste por conteo de inventario:`, {
          stockAnterior: itemData.stock,
          stockFisico: newStock,
          diferencia: stockLog.difference,
          tipoAjuste: stockLog.adjustmentType
        });
      }

      // Validar que newStock no sea null o undefined antes de actualizar
      if (newStock === null || newStock === undefined) {
        console.error('❌ Error: newStock es null o undefined', {
          type: stockLog.type,
          stockLog
        });
        throw new Error(`No se pudo calcular el nuevo stock para el tipo: ${stockLog.type}`);
      }

      // Actualizar stock (siempre) - Asegurar redondeo final
      updateData.stock = roundStock(Number(newStock));

      await updateDoc(productRef, updateData);
      console.log('✅ Stock updated successfully:', newStock);

      if (updateData.cost !== undefined) {
        console.log(`✅ Stock y costo actualizados: ${newStock} unidades, S/ ${updateData.cost}`);
      }
    } catch (error) {
      console.error('❌ Error updating stock: ', error);
      throw error;
    }
  };

  const getAllItemsInInventory = async (explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);

      if (!businessId) {
        console.warn('No se puede obtener inventario sin businessId activo');
        return [];
      }

      const querySnapshot = await getDocs(collection(db, 'businesses', businessId, 'products'));
      if (querySnapshot.empty) return [];

      return querySnapshot.docs.map(doc => ({
        uuid: doc.id,
        ...doc.data(),
      }));
    } catch (error) {
      console.error("Error fetching items: ", error);
      throw error;
    }
  };

  const getProductById = async (productId, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);

      if (!businessId) {
        console.warn('No se puede obtener producto sin businessId activo');
        return null;
      }

      const productRef = doc(db, 'businesses', businessId, 'products', productId);
      const productDoc = await getDoc(productRef);

      if (!productDoc.exists()) {
        console.warn(`Producto con ID ${productId} no encontrado`);
        return null;
      }

      const productData = {
        uuid: productDoc.id,
        ...productDoc.data(),
      };

      productData.hasVariants = Boolean(productData.hasVariants);
      productData.variantSchema = normalizeVariantSchema(productData.variantSchema);
      productData.variantCombos = normalizeVariantCombos(productData.variantCombos);

      if (productData.hasVariants) {
        productData.stock = computeTotalStockFromVariants(productData.variantCombos);
        productData.stockSummary = buildVariantStockSummary(productData.variantCombos);
      }

      // 📦 OBTENER STOCKLOGS DE LA SUBCOLLECTION
      try {
        const stockLogCollectionRef = collection(db, 'businesses', businessId, 'products', productId, 'stockLog');
        const stockLogSnapshot = await getDocs(stockLogCollectionRef);

        const stockLogs = [];
        stockLogSnapshot.forEach((doc) => {
          stockLogs.push({
            uuid: doc.id,
            ...doc.data(),
          });
        });

        // Ordenar por fecha (más reciente primero)
        stockLogs.sort((a, b) => {
          const dateA = a.createdAt?.seconds || 0;
          const dateB = b.createdAt?.seconds || 0;
          return dateB - dateA;
        });

        productData.stockLog = stockLogs;

        console.log(`📦 [getProductById] Producto ${productId} con ${stockLogs.length} stockLogs`);
      } catch (stockLogError) {
        console.error('⚠️ Error obteniendo stockLogs:', stockLogError);
        productData.stockLog = []; // Array vacío si hay error
      }

      return productData;
    } catch (error) {
      console.error("Error fetching product: ", error);
      throw error;
    }
  };

  const updateProduct = async (productId, updatedData, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);

      if (!businessId) {
        console.warn('No se puede actualizar producto sin businessId activo');
        return null;
      }

      const productRef = doc(db, 'businesses', businessId, 'products', productId);

      // Verificar si el producto existe
      const productDoc = await getDoc(productRef);
      if (!productDoc.exists()) {
        throw new Error(`Producto con ID ${productId} no existe`);
      }

      // Preparar datos de actualización
      const updatePayload = {};

      // Normalizar descripción si existe
      if (updatedData.description !== undefined) {
        updatePayload.description = updatedData.description.trim().toUpperCase();
      }

      // Actualizar precio si existe
      if (updatedData.price !== undefined && updatedData.price !== null) {
        updatePayload.price = Number(updatedData.price);
      }

      // Actualizar costo si existe
      if (updatedData.cost !== undefined && updatedData.cost !== null) {
        updatePayload.cost = Number(updatedData.cost);
      }

      // Actualizar stock si existe
      if (updatedData.stock !== undefined && updatedData.stock !== null) {
        updatePayload.stock = Number(updatedData.stock);
      }

      // Actualizar stock mínimo si existe (permite null para limpiar)
      if (updatedData.minStock !== undefined) {
        if (updatedData.minStock === null || updatedData.minStock === '') {
          updatePayload.minStock = null;
        } else {
          updatePayload.minStock = Number(updatedData.minStock);
        }
      }

      // Actualizar unidad si existe
      if (updatedData.unit !== undefined) {
        updatePayload.unit = updatedData.unit;
      }

      // Actualizar tipo si existe
      if (updatedData.type !== undefined) {
        updatePayload.type = updatedData.type;
      }

      // Actualizar defaultYieldFactor si existe
      if (updatedData.defaultYieldFactor !== undefined) {
        updatePayload.defaultYieldFactor = updatedData.defaultYieldFactor === null 
          ? null 
          : Number(updatedData.defaultYieldFactor);
      }

      // Actualizar si tiene presentaciones
      if (updatedData.hasPresentations !== undefined) {
        updatePayload.hasPresentations = Boolean(updatedData.hasPresentations);
      }

      // Actualizar presentaciones
      if (updatedData.presentations !== undefined) {
        const unitForPres = updatedData.unit || productDoc.data()?.unit || 'uni';
        const priceForPres = updatedData.price !== undefined ? Number(updatedData.price) : (productDoc.data()?.price || 0);
        const normalizedPres = Array.isArray(updatedData.presentations) && updatedData.presentations.length > 0
          ? normalizePresentations(updatedData.presentations, unitForPres, priceForPres)
          : [];
        updatePayload.presentations = normalizedPres;
        if (updatedData.hasPresentations === undefined) {
          updatePayload.hasPresentations = normalizedPres.some((p) => !p.isBase && p.factor !== 1);
        }
      } else if (updatedData.unit !== undefined) {
        // Sincronizar la presentación base si cambió la unidad mínima sin enviar presentaciones
        const existingData = productDoc.data() || {};
        if (Array.isArray(existingData.presentations) && existingData.presentations.length > 0) {
          const oldUnitUpper = String(existingData.unit || 'uni').toUpperCase();
          const newUnit = updatedData.unit || 'uni';
          const syncedPresentations = existingData.presentations.map((pres) => {
            if (pres && (pres.isBase || Number(pres.factor) === 1)) {
              const currentNameUpper = String(pres.name || '').trim().toUpperCase();
              const shouldRename = currentNameUpper === oldUnitUpper || currentNameUpper === 'UNIDAD';
              return {
                ...pres,
                name: shouldRename ? newUnit.toUpperCase() : pres.name,
                allowSellByAmount: isFractionalUnit(newUnit),
              };
            }
            return pres;
          });
          updatePayload.presentations = syncedPresentations;
        }
      }

      // Actualizar si tiene variantes
      if (updatedData.hasVariants !== undefined) {
        updatePayload.hasVariants = Boolean(updatedData.hasVariants);
      }

      // Actualizar esquema de variantes
      if (updatedData.variantSchema !== undefined) {
        updatePayload.variantSchema = normalizeVariantSchema(updatedData.variantSchema);
      }

      // Actualizar combinaciones de variantes
      if (updatedData.variantCombos !== undefined) {
        const normalizedVariantCombos = normalizeVariantCombos(updatedData.variantCombos);

        validateUniqueVariantSku(normalizedVariantCombos);
        validateUniqueVariantCombination(normalizedVariantCombos);
        validateUniqueVariantLabel(normalizedVariantCombos);

        updatePayload.variantCombos = normalizedVariantCombos;

        const hasVariantsInPayload = updatedData.hasVariants !== undefined
          ? Boolean(updatedData.hasVariants)
          : undefined;

        if (hasVariantsInPayload === true || (hasVariantsInPayload === undefined && normalizedVariantCombos.length > 0)) {
          updatePayload.stock = computeTotalStockFromVariants(normalizedVariantCombos);
          updatePayload.stockSummary = buildVariantStockSummary(normalizedVariantCombos);
          if (updatePayload.hasVariants === undefined) {
            updatePayload.hasVariants = true;
          }
        }
      }

      // Actualizar trackStock si existe
      if (updatedData.trackStock !== undefined) {
        updatePayload.trackStock = Boolean(updatedData.trackStock);
      }

      // Actualizar si es perecible
      if (updatedData.isPerishable !== undefined) {
        updatePayload.isPerishable = Boolean(updatedData.isPerishable);
      }

      // Actualizar fecha de vencimiento (string YYYY-MM-DD o null)
      if (updatedData.expirationDate !== undefined) {
        updatePayload.expirationDate = updatedData.expirationDate || null;
      }

      // Actualizar configuración de delivery si existe
      if (updatedData.deliveryEnabled !== undefined) {
        updatePayload.deliveryEnabled = Boolean(updatedData.deliveryEnabled);
      }

      if (updatedData.deliveryConfig !== undefined) {
        updatePayload.deliveryConfig = updatedData.deliveryConfig;
      } else {
        // Soporte para actualizar propiedades específicas de delivery usando dot notation
        if (updatedData['deliveryConfig.packaging'] !== undefined) {
          updatePayload['deliveryConfig.packaging'] = updatedData['deliveryConfig.packaging'];
        }
        if (updatedData['deliveryConfig.packagingTotalCost'] !== undefined) {
          updatePayload['deliveryConfig.packagingTotalCost'] = Number(updatedData['deliveryConfig.packagingTotalCost']);
        }
      }

      // Actualizar costStructure si existe (completo o campos específicos)
      if (updatedData.costStructure !== undefined) {
        // Si se pasa el objeto completo
        updatePayload.costStructure = updatedData.costStructure;
      } else {
        // Si se usan campos específicos con dot notation
        if (updatedData['costStructure.materials'] !== undefined) {
          updatePayload['costStructure.materials'] = Number(updatedData['costStructure.materials']);
        }
        if (updatedData['costStructure.materialsHistory'] !== undefined) {
          updatePayload['costStructure.materialsHistory'] = updatedData['costStructure.materialsHistory'];
        }
        if (updatedData['costStructure.mod'] !== undefined) {
          updatePayload['costStructure.mod'] = Number(updatedData['costStructure.mod']);
        }
        if (updatedData['costStructure.cif'] !== undefined) {
          updatePayload['costStructure.cif'] = Number(updatedData['costStructure.cif']);
        }
        if (updatedData['costStructure.overhead'] !== undefined) {
          updatePayload['costStructure.overhead'] = Number(updatedData['costStructure.overhead']);
        }
      }

      // Agregar timestamp de actualización
      updatePayload.updatedAt = serverTimestamp();

      await updateDoc(productRef, updatePayload);

      console.log('✅ Product updated successfully:', productId);
      console.log('📦 Update payload:', JSON.stringify(updatePayload, null, 2));
      return { success: true, productId, updatedFields: updatePayload };

    } catch (error) {
      console.error('❌ Error updating product:', error);
      throw error;
    }
  };

  /**
   * Elimina un producto del inventario y sus sub-colecciones asociadas (stockLog)
   * @param {string} productId - ID del producto a eliminar
   * @returns {Promise<boolean>}
   */
  const deleteProduct = async (productId, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);

      if (!businessId) {
        throw new Error('No se puede eliminar producto sin businessId activo');
      }

      console.log(`📦 [deleteProduct] Iniciando eliminación de producto ${productId} en business ${businessId}`);

      const productRef = doc(db, `businesses/${businessId}/products`, productId);

      // 1. Verificar si el producto existe
      const productSnap = await getDoc(productRef);
      if (!productSnap.exists()) {
        throw new Error(`El producto con ID ${productId} no existe`);
      }

      // 2. Eliminar todos los documentos de la sub-colección stockLog
      const stockLogsRef = collection(db, `businesses/${businessId}/products/${productId}/stockLog`);
      const stockLogsSnap = await getDocs(stockLogsRef);
      
      if (!stockLogsSnap.empty) {
        console.log(`📦 [deleteProduct] Eliminando ${stockLogsSnap.size} stockLogs del producto ${productId}`);
        const deletePromises = stockLogsSnap.docs.map(stockLogDoc => deleteDoc(stockLogDoc.ref));
        await Promise.all(deletePromises);
        console.log(`✅ [deleteProduct] ${stockLogsSnap.size} stockLogs eliminados correctamente`);
      }

      // 3. Eliminar el documento principal del producto
      await deleteDoc(productRef);
      await adjustProductCount(businessId, -1);
      console.log(`✅ [deleteProduct] Producto ${productId} eliminado exitosamente`);
      
      return true;
    } catch (error) {
      console.error('❌ Error en deleteProduct:', error);
      throw error;
    }
  };


  /**
   * 🤖 Clasificar producto usando IA (llamada a Cloud Function)
   * @param {string|Object} descriptionOrData - Descripción del producto o { description, type, businessId }
   * @returns {Promise<Object>} Clasificación sugerida
   */
  const classifyProduct = async (descriptionOrData, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);

      // Si se pasa solo string, construir objeto
      const data = typeof descriptionOrData === 'string'
        ? { description: descriptionOrData, businessId }
        : { ...descriptionOrData, businessId };

      const classifyFn = httpsCallable(functions, 'classifyProductRequest');
      const result = await classifyFn(data);
      return result.data;
    } catch (error) {
      console.error('Error clasificando producto:', error);
      throw error;
    }
  };

  /**
   * 📝 Corregir una clasificación existente
   * @param {string} productId 
   * @param {Object} newClassification 
   */
  const correctClassification = async (productId, newClassification, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);
      const productRef = doc(db, `businesses/${businessId}/products`, productId);

      const updateData = {
        'classification': {
          ...newClassification,
          humanReviewed: true,
          humanCorrectedAt: serverTimestamp(),
          source: 'manual'
        },
        'needsReview': false,
        'updatedAt': serverTimestamp()
      };

      await updateDoc(productRef, updateData);

      console.log('✅ Clasificación corregida:', productId);
    } catch (error) {
      console.error('Error corrigiendo clasificación:', error);
      throw error;
    }
  };

  /**
   * 📋 Obtener productos sin clasificar o pendientes de revisión
   * @returns {Promise<Array>} Lista de productos
   */
  const getUnclassifiedProducts = async (explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);
      const productsRef = collection(db, `businesses/${businessId}/products`);

      const q = query(
        productsRef,
        where('needsReview', '==', true),
        orderBy('createdAt', 'desc'),
        limit(50)
      );

      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      console.error('Error obteniendo productos sin clasificar:', error);
      return [];
    }
  };

  /**
   * Normaliza una descripción para matching consistente
   * @param {string} description - Descripción a normalizar
   * @returns {string} Descripción normalizada
   */
  const normalizeDescription = (description) => {
    if (!description) return '';

    return description
      .toString()
      .toUpperCase()
      .trim()
      // Remover tildes
      .replace(/[ÁÀÄÂ]/g, 'A')
      .replace(/[ÉÈËÊ]/g, 'E')
      .replace(/[ÍÌÏÎ]/g, 'I')
      .replace(/[ÓÒÖÔ]/g, 'O')
      .replace(/[ÚÙÜÛ]/g, 'U')
      .replace(/Ñ/g, 'N')
      // Remover caracteres especiales excepto espacios y números
      .replace(/[^A-Z0-9\s]/g, ' ')
      // Normalizar espacios múltiples
      .replace(/\s+/g, ' ')
      .trim();
  };

  /**
   * 📚 Carga taxonomía local del negocio
   * @param {string} businessId - ID del negocio
   * @returns {Promise<Object>} Taxonomía local o estructura vacía
   */
  const loadLocalTaxonomy = async (businessId) => {
    try {
      businessId = resolveBusinessId(businessId);

      const taxonomyRef = doc(db, 'businesses', businessId, 'settings', 'taxonomies');
      const taxonomySnap = await getDoc(taxonomyRef);

      if (taxonomySnap.exists()) {
        console.log('✅ Taxonomía local cargada para:', businessId);
        return taxonomySnap.data();
      } else {
        console.log('ℹ️ No existe taxonomía local, creando estructura vacía');
        // Crear estructura vacía inicial
        const emptyTaxonomy = {
          customCategories: [],
          customBrands: [],
          customPresentations: [],
          rules: [], // 🆕 Rules locales del negocio
          stats: {
            totalCustomItems: 0,
            customCategories: 0,
            customBrands: 0,
            avgConfidence: 0,
            lastUpdate: serverTimestamp()
          }
        };
        await setDoc(taxonomyRef, emptyTaxonomy);
        return emptyTaxonomy;
      }
    } catch (error) {
      console.error('❌ Error cargando taxonomía local:', error);
      return {
        customCategories: [],
        customBrands: [],
        customPresentations: [],
        rules: [],
        stats: {}
      };
    }
  };

  /**
   * 🌍 Actualiza taxonomía global (confidence >= 0.8)
   * - Agrega término a categories si no existe
   * - Crea regla automática si confidence >= 0.85
   * - Agrega marca a brands[] si es nueva
   * - Actualiza stats
   * @param {Object} classification - Clasificación de IA
   * @param {string} userInput - Descripción original del usuario
   * @param {number} confidence - Nivel de confianza
   * @param {string} industry - Industria del negocio
   */
  const updateGlobalTaxonomy = async (classification, userInput, confidence, industry) => {
    try {
      if (!industry) {
        console.warn('⚠️ No industry provided for global taxonomy update');
        return;
      }

      const taxonomyRef = doc(db, 'wala_global', 'taxonomies', industry, 'main');
      const taxonomySnap = await getDoc(taxonomyRef);

      let taxonomyData = taxonomySnap.exists() ? taxonomySnap.data() : {
        categories: {},
        brands: [],
        presentations: [],
        rules: [],
        stats: {
          totalProducts: 0,
          llmUsed: 0,
          localMatches: 0,
          rulesMatches: 0,
          totalLearnings: 0,
          manualCorrections: 0,
          avgConfidence: 0,
          lastLearningAt: null
        }
      };

      let hasChanges = false;

      // 1. Actualizar categorías
      if (classification.category) {
        if (!taxonomyData.categories[classification.category]) {
          taxonomyData.categories[classification.category] = {};
          hasChanges = true;
        }

        if (classification.subcategory) {
          if (!taxonomyData.categories[classification.category][classification.subcategory]) {
            taxonomyData.categories[classification.category][classification.subcategory] = [];
            hasChanges = true;
          }

          if (classification.subsubcategory) {
            const items = taxonomyData.categories[classification.category][classification.subcategory];
            if (!items.includes(classification.subsubcategory)) {
              items.push(classification.subsubcategory);
              hasChanges = true;
            }
          }
        }
      }

      // 2. Agregar marca si es nueva
      if (classification.brand) {
        if (!taxonomyData.brands) taxonomyData.brands = [];
        if (!taxonomyData.brands.includes(classification.brand)) {
          taxonomyData.brands.push(classification.brand);
          hasChanges = true;
        }
      }

      // 3. Agregar presentación si es nueva
      if (classification.presentation) {
        if (!taxonomyData.presentations) taxonomyData.presentations = [];
        if (!taxonomyData.presentations.includes(classification.presentation)) {
          taxonomyData.presentations.push(classification.presentation);
          hasChanges = true;
        }
      }

      // 4. Crear regla automática si confidence >= 0.8 (antes era 0.85)
      if (confidence >= 0.8) {
        await createAutoRule(industry, userInput, classification, confidence, taxonomyData);
        hasChanges = true;
      }

      // 5. Actualizar estadísticas
      if (!taxonomyData.stats) {
        taxonomyData.stats = {
          totalProducts: 0,
          llmUsed: 0,
          localMatches: 0,
          rulesMatches: 0,
          totalLearnings: 0,
          manualCorrections: 0,
          avgConfidence: 0,
          lastLearningAt: null
        };
      }

      taxonomyData.stats.totalLearnings = (taxonomyData.stats.totalLearnings || 0) + 1;
      taxonomyData.stats.lastLearningAt = serverTimestamp();

      // Actualizar promedio de confianza
      const currentAvg = taxonomyData.stats.avgConfidence || 0;
      const currentCount = taxonomyData.stats.totalLearnings || 1;
      taxonomyData.stats.avgConfidence = ((currentAvg * (currentCount - 1)) + confidence) / currentCount;

      if (hasChanges) {
        await setDoc(taxonomyRef, taxonomyData, { merge: true });
        console.log('🌍 ✅ TAXONOMÍA GLOBAL ACTUALIZADA:', {
          industry,
          category: classification.category,
          subcategory: classification.subcategory,
          confidence,
          totalLearnings: taxonomyData.stats.totalLearnings,
          totalRules: taxonomyData.rules?.length || 0,
          ruleCreated: confidence >= 0.85
        });
      } else {
        console.log('ℹ️ Taxonomía global sin cambios');
      }

      return taxonomyData;
    } catch (error) {
      console.error('❌ Error actualizando taxonomía global:', error);
      throw error;
    }
  };

  /**
   * 🏪 Actualiza taxonomía local del negocio (confidence < 0.8)
   * - Estructura: { customCategories: [], customBrands: [], customPresentations: [], stats: {} }
   * @param {string} businessId - ID del negocio
   * @param {Object} classification - Clasificación de IA o manual
   * @param {string} userInput - Descripción original del usuario
   * @param {number} confidence - Nivel de confianza
   */
  const updateLocalTaxonomy = async (businessId, classification, userInput, confidence) => {
    try {
      businessId = resolveBusinessId(businessId);

      const taxonomyRef = doc(db, 'businesses', businessId, 'settings', 'taxonomies');
      const taxonomySnap = await getDoc(taxonomyRef);

      console.log(`📊 Actualizando taxonomía local - Confidence: ${confidence}, Source: ${classification.source}`);

      let taxonomyData = taxonomySnap.exists() ? taxonomySnap.data() : {
        customCategories: [],
        customBrands: [],
        customPresentations: [],
        rules: [], // 🆕 Rules locales
        stats: {
          totalCustomItems: 0,
          customCategories: 0,
          customBrands: 0,
          avgConfidence: 0,
          lastUpdate: null
        }
      };

      let hasChanges = false;

      // 1. Agregar categoría personalizada si no existe
      if (classification.category) {
        const categoryExists = taxonomyData.customCategories.some(cat =>
          cat.category === classification.category &&
          cat.subcategory === classification.subcategory
        );

        if (!categoryExists) {
          const categoryEntry = {
            category: classification.category,
            subcategory: classification.subcategory || null,
            items: classification.subsubcategory ? [classification.subsubcategory] : [],
            createdBy: 'user',
            createdAt: new Date(),
            source: classification.source || 'manual',
            confidence: confidence,
            originalInput: userInput
          };

          taxonomyData.customCategories.push(categoryEntry);
          hasChanges = true;
        } else if (classification.subsubcategory) {
          // Agregar item a categoría existente
          const category = taxonomyData.customCategories.find(cat =>
            cat.category === classification.category &&
            cat.subcategory === classification.subcategory
          );

          if (category && !category.items.includes(classification.subsubcategory)) {
            category.items.push(classification.subsubcategory);
            hasChanges = true;
          }
        }
      }

      // 2. Agregar marca personalizada
      if (classification.brand) {
        if (!taxonomyData.customBrands.includes(classification.brand)) {
          taxonomyData.customBrands.push(classification.brand);
          hasChanges = true;
        }
      }

      // 3. Agregar presentación personalizada
      if (classification.presentation) {
        if (!taxonomyData.customPresentations.includes(classification.presentation)) {
          taxonomyData.customPresentations.push(classification.presentation);
          hasChanges = true;
        }
      }

      // 4. Crear rule local si confidence >= 0.5 (más permisivo que global que usa 0.85)
      if (confidence >= 0.5) {
        const ruleAdded = await createLocalRule(businessId, userInput, classification, confidence, taxonomyData);
        if (ruleAdded) {
          hasChanges = true;
          console.log('✅ Rule local creada, marcando cambios para guardar');
        }
      }

      // 5. Actualizar estadísticas
      if (hasChanges) {
        taxonomyData.stats.totalCustomItems = (taxonomyData.stats.totalCustomItems || 0) + 1;
        taxonomyData.stats.customCategories = taxonomyData.customCategories.length;
        taxonomyData.stats.customBrands = taxonomyData.customBrands.length;
        taxonomyData.stats.lastUpdate = serverTimestamp();

        // Actualizar promedio de confianza
        const currentAvg = taxonomyData.stats.avgConfidence || 0;
        const currentCount = taxonomyData.stats.totalCustomItems || 1;
        taxonomyData.stats.avgConfidence = ((currentAvg * (currentCount - 1)) + confidence) / currentCount;

        await setDoc(taxonomyRef, taxonomyData, { merge: true });

        console.log('🏪 ✅ TAXONOMÍA LOCAL ACTUALIZADA:', {
          businessId,
          category: classification.category,
          subcategory: classification.subcategory,
          confidence,
          totalCustomItems: taxonomyData.stats.totalCustomItems,
          totalCategories: taxonomyData.customCategories.length,
          totalRules: taxonomyData.rules?.length || 0
        });
      } else {
        console.log('ℹ️ Taxonomía local sin cambios');
      }

      return taxonomyData;
    } catch (error) {
      console.error('❌ Error actualizando taxonomía local:', error);
      throw error;
    }
  };

  /**
   * 🔧 Crea regla automática en taxonomía global
   * - Normaliza el input del usuario
   * - Genera patrón regex flexible
   * - Agrega a array rules[]
   * @param {string} industry - Industria
   * @param {string} userInput - Descripción original
   * @param {Object} classification - Clasificación resultante
   * @param {number} confidence - Nivel de confianza
   * @param {Object} taxonomyData - Datos actuales de taxonomía (opcional, para evitar re-fetch)
   */
  const createAutoRule = async (industry, userInput, classification, confidence, taxonomyData = null) => {
    try {
      const normalized = normalizeDescription(userInput);

      // Lista de palabras a ignorar (marcas comunes, medidas, tipos)
      const stopwords = ['SOL', 'SIKA', 'CEMEX', 'TIPO', 'PORTLAND', 'KG', 'MT', 'CM', 'MM', 'LT', 'GL', 'UN', 'UNI', 'UNIDAD', 'PACK', 'CAJA'];
      const numbersRegex = /^\d+\.?\d*$/;

      // Extraer solo palabras clave (ignorar stopwords, números y palabras muy cortas)
      const keywords = normalized
        .split(' ')
        .filter(word => {
          return word.length > 2 &&
            !stopwords.includes(word) &&
            !numbersRegex.test(word);
        })
        .slice(0, 2); // Tomar máximo 2 palabras clave

      // Si no hay keywords válidas, usar la primera palabra significativa
      if (keywords.length === 0) {
        keywords.push(normalized.split(' ').find(w => w.length > 2) || normalized);
      }

      // Generar patrón con alternancia (|) para mayor flexibilidad
      const pattern = keywords
        .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|');

      console.log('🌍 Pattern global generado:', {
        original: userInput,
        normalized,
        keywords,
        pattern: `(${pattern})`
      });

      const rule = {
        match: `(${pattern})`,
        category: classification.category,
        subcategory: classification.subcategory || null,
        subsubcategory: classification.subsubcategory || null,
        brand: classification.brand || null,
        presentation: classification.presentation || null,
        auto: true,
        confidence: confidence,
        createdAt: new Date(),
        timesUsed: 0,
        originalInput: userInput
      };

      const taxonomyRef = doc(db, 'wala_global', 'taxonomies', industry, 'main');

      // Si ya tenemos taxonomyData, usarla; si no, hacer fetch
      if (!taxonomyData) {
        const taxonomySnap = await getDoc(taxonomyRef);
        taxonomyData = taxonomySnap.exists() ? taxonomySnap.data() : { rules: [] };
      }

      if (!taxonomyData.rules) {
        taxonomyData.rules = [];
      }

      // Verificar que no exista una regla similar
      const ruleExists = taxonomyData.rules.some(r => r.match === rule.match);

      if (!ruleExists) {
        taxonomyData.rules.push(rule);

        console.log('🎯 Regla automática agregada al array:', {
          pattern: rule.match,
          category: classification.category,
          confidence,
          totalRules: taxonomyData.rules.length
        });
      } else {
        console.log('ℹ️ Regla ya existe:', rule.match);
      }

    } catch (error) {
      console.error('❌ Error creando regla automática:', error);
    }
  };

  /**
   * 🏪 Crea regla LOCAL en taxonomía del negocio
   * - Similar a createAutoRule pero guarda en taxonomía local
   * - Se usa cuando confidence < 0.8
   * @param {string} businessId - ID del negocio
   * @param {string} userInput - Descripción original
   * @param {Object} classification - Clasificación resultante
   * @param {number} confidence - Nivel de confianza
   * @param {Object} taxonomyData - Datos actuales de taxonomía local (opcional)
   */
  const createLocalRule = async (businessId, userInput, classification, confidence, taxonomyData = null) => {
    try {
      businessId = resolveBusinessId(businessId);

      const normalized = normalizeDescription(userInput);

      // Lista de palabras a ignorar (marcas comunes, medidas, tipos)
      const stopwords = ['SOL', 'SIKA', 'CEMEX', 'TIPO', 'PORTLAND', 'KG', 'MT', 'CM', 'MM', 'LT', 'GL', 'UN', 'UNI', 'UNIDAD', 'PACK', 'CAJA'];
      const numbersRegex = /^\d+\.?\d*$/;

      // Extraer solo palabras clave (ignorar stopwords, números y palabras muy cortas)
      const keywords = normalized
        .split(' ')
        .filter(word => {
          return word.length > 2 &&
            !stopwords.includes(word) &&
            !numbersRegex.test(word);
        })
        .slice(0, 2); // Tomar máximo 2 palabras clave

      // Si no hay keywords válidas, usar la primera palabra significativa
      if (keywords.length === 0) {
        keywords.push(normalized.split(' ').find(w => w.length > 2) || normalized);
      }

      // Generar patrón con alternancia (|) para mayor flexibilidad
      const pattern = keywords
        .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|');

      console.log('🎯 Pattern generado:', {
        original: userInput,
        normalized,
        keywords,
        pattern: `(${pattern})`
      });

      const rule = {
        match: `(${pattern})`,
        category: classification.category,
        subcategory: classification.subcategory || null,
        subsubcategory: classification.subsubcategory || null,
        brand: classification.brand || null,
        presentation: classification.presentation || null,
        auto: true,
        confidence: confidence,
        createdAt: new Date(),
        timesUsed: 0,
        originalInput: userInput,
        source: 'local'
      };

      const taxonomyRef = doc(db, 'businesses', businessId, 'settings', 'taxonomies');

      // Si ya tenemos taxonomyData, usarla; si no, hacer fetch
      if (!taxonomyData) {
        const taxonomySnap = await getDoc(taxonomyRef);
        taxonomyData = taxonomySnap.exists() ? taxonomySnap.data() : { rules: [] };
      }

      if (!taxonomyData.rules) {
        taxonomyData.rules = [];
      }

      // Verificar que no exista una regla similar
      const ruleExists = taxonomyData.rules.some(r => r.match === rule.match);

      if (!ruleExists) {
        taxonomyData.rules.push(rule);

        console.log('🏪 Rule local agregada al array:', {
          pattern: rule.match,
          category: classification.category,
          confidence,
          totalLocalRules: taxonomyData.rules.length
        });
        return true; // Rule agregada
      } else {
        console.log('ℹ️ Rule local ya existe:', rule.match);
        return false; // Rule ya existía
      }

    } catch (error) {
      console.error('❌ Error creando rule local:', error);
      return false;
    }
  };

  /**
   * 🎯 Actualiza taxonomía global o local según confianza
   * @param {Object} classification - Clasificación de IA o manual
   * @param {string} userInput - Descripción original del usuario
   * @param {boolean} isAccepted - Si el usuario aceptó o editó
   * @param {string} businessId - ID del negocio
   * @param {string} industry - Industria del negocio
   * @returns {Promise<Object>} Resultado de la actualización
   */
  const updateTaxonomyFromClassification = async (classification, userInput, isAccepted = true, businessId = null, industry = null) => {
    try {
      businessId = resolveBusinessId(businessId);

      const confidence = classification.confidence || 0;
      const source = classification.source || 'unknown';

      console.log('🔍 updateTaxonomyFromClassification DEBUG:', {
        confidence,
        source,
        isAccepted,
        hasIndustry: !!industry,
        conditionCheck: {
          'llm + high': source === 'llm' && confidence >= 0.8 && isAccepted,
          'llm + low': source === 'llm' && confidence < 0.8 && isAccepted,
          'manual': source === 'manual' || !isAccepted,
          'local_match': source === 'local_match' || source === 'rules'
        }
      });

      let result = {
        updated: false,
        type: null,
        message: ''
      };

      // LÓGICA DE ACTUALIZACIÓN
      if (source === 'llm' && confidence >= 0.8 && isAccepted) {
        // ✅ Alta confianza + aceptada → Taxonomía global
        await updateGlobalTaxonomy(classification, userInput, confidence, industry);
        result = {
          updated: true,
          type: 'global',
          message: '✅ Taxonomía global actualizada - Ayudará a otros usuarios'
        };

        // Si confidence >= 0.85, también se creó una regla automática
        if (confidence >= 0.85) {
          result.message += ' (Regla automática creada)';
        }

      } else if (source === 'llm' && confidence < 0.8 && isAccepted) {
        // ⚠️ Baja confianza pero aceptada → Taxonomía local
        await updateLocalTaxonomy(businessId, classification, userInput, confidence);
        result = {
          updated: true,
          type: 'local',
          message: '✅ Guardado en taxonomía local de tu negocio'
        };

      } else if (source === 'manual' || !isAccepted) {
        // ✋ Clasificación manual o editada → Taxonomía local con confidence 1.0
        await updateLocalTaxonomy(businessId, classification, userInput, 1.0);
        result = {
          updated: true,
          type: 'local',
          message: '✅ Categoría personalizada guardada'
        };

      } else if (source === 'local_match' || source === 'rules') {
        // 🎯 Coincidencia local o regla → No actualizar taxonomía
        result = {
          updated: false,
          type: 'none',
          message: '✅ Clasificación aplicada'
        };
      }

      console.log('📊 Taxonomía actualizada:', result);
      return result;

    } catch (error) {
      console.error('❌ Error actualizando taxonomía:', error);
      return {
        updated: false,
        type: 'error',
        message: '❌ Error al actualizar taxonomía'
      };
    }
  };

  /**
   * Obtiene productos candidatos para composición (con trackStock = true)
   * @param {string} excludeProductId - ID del producto a excluir (evitar recursión)
   * @returns {Promise<Array>} - Array de productos
   */
  const getMaterialCandidates = async (excludeProductId = null, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);
      if (!businessId) {
        throw new Error('No se puede obtener materiales sin businessId activo');
      }

      const productsRef = collection(db, `businesses/${businessId}/products`);
      const q = query(productsRef, where('trackStock', '==', true));

      const snapshot = await getDocs(q);
      const products = [];

      snapshot.forEach((doc) => {
        const productId = doc.id;

        // Excluir el producto actual
        if (excludeProductId && productId === excludeProductId) {
          return;
        }

        products.push({
          productId,
          ...doc.data()
        });
      });

      console.log(`📦 ${products.length} materiales candidatos obtenidos`);
      return products;

    } catch (error) {
      console.error('❌ Error obteniendo materiales candidatos:', error);
      throw error;
    }
  };

  /**
   * Obtiene solo el costo de un producto específico
   * @param {string} productId - ID del producto
   * @returns {Promise<number|null>} - Costo del producto o null
   */
  const getProductCostById = async (productId, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);
      if (!businessId) {
        throw new Error('No se puede obtener costo sin businessId activo');
      }

      const productRef = doc(db, `businesses/${businessId}/products`, productId);
      const productSnap = await getDoc(productRef);

      if (!productSnap.exists()) {
        console.warn('⚠️ Producto no encontrado:', productId);
        return null;
      }

      const cost = productSnap.data().cost || null;
      return cost;

    } catch (error) {
      console.error('❌ Error obteniendo costo del producto:', error);
      return null;
    }
  };

  /**
   * Guarda la composición de materiales de un producto
   * @param {string} productId - ID del producto
   * @param {Array} composition - Array de materiales
   * @param {number} totalCost - Costo total calculado
   * @returns {Promise<boolean>} - true si se guardó exitosamente
   */
  const saveProductComposition = async (productId, composition, totalCost, explicitBusinessId = null) => {
    try {
      const businessId = resolveBusinessId(explicitBusinessId);
      if (!businessId) {
        throw new Error('No se puede guardar composición sin businessId activo');
      }

      const productRef = doc(db, `businesses/${businessId}/products`, productId);

      // Verificar que el producto existe
      const productSnap = await getDoc(productRef);
      if (!productSnap.exists()) {
        throw new Error('Producto no encontrado');
      }

      const currentData = productSnap.data();
      const currentCostStructure = currentData.costStructure || {};

      // Crear entrada de historial
      // Nota: serverTimestamp() NO se puede usar dentro de arrays, usar Timestamp.now()
      const historyEntry = {
        date: Timestamp.now(),
        value: totalCost,
        reason: currentCostStructure.materials ? 'update' : 'initial'
      };

      // Preparar el historial actualizado
      const currentHistory = currentCostStructure.materialsHistory || [];
      const updatedHistory = [...currentHistory, historyEntry];

      // Calcular costo total del producto (materials + mod)
      const modValue = currentCostStructure.mod || 0;
      const totalProductCost = addMoney(totalCost, modValue);

      // Actualizar el producto
      await updateDoc(productRef, {
        composition: composition,
        'costStructure.materials': totalCost,
        'costStructure.materialsHistory': updatedHistory,
        'cost': totalProductCost, // Actualizar cost total
      });

      console.log('💾 Composición guardada exitosamente:', {
        productId,
        totalCost,
        materialsCount: composition.length,
        totalProductCost,
      });

      return true;

    } catch (error) {
      console.error('❌ Error guardando composición:', error);
      throw error;
    }
  };

  /**
   * Valida una composición antes de guardar
   * @param {Array} composition - Array de materiales a validar
   * @returns {Object} - { valid: boolean, errors: Array }
   */
  const validateComposition = (composition) => {
    const errors = [];

    if (!composition || composition.length === 0) {
      errors.push('La composición debe tener al menos un material');
      return { valid: false, errors };
    }

    composition.forEach((material, index) => {
      // Validar productId
      if (!material.productId) {
        errors.push(`Material ${index + 1}: productId es obligatorio`);
      }

      // Validar quantity
      if (!material.quantity || material.quantity <= 0) {
        errors.push(`Material ${index + 1}: La cantidad debe ser mayor a 0`);
      }

      // Validar que quantity tenga máximo 2 decimales
      if (material.quantity) {
        const decimals = (material.quantity.toString().split('.')[1] || '').length;
        if (decimals > 2) {
          errors.push(`Material ${index + 1}: La cantidad debe tener máximo 2 decimales`);
        }
      }

      // Validar unit
      if (!material.unit) {
        errors.push(`Material ${index + 1}: La unidad es obligatoria`);
      }

      // Validar yieldFactor si existe
      if (material.yieldFactor !== null && material.yieldFactor !== undefined) {
        if (material.yieldFactor < 1 || material.yieldFactor > 100) {
          errors.push(`Material ${index + 1}: El rendimiento debe estar entre 1% y 100%`);
        }
      }
    });

    const valid = errors.length === 0;

    if (!valid) {
      console.warn('⚠️ Validación de composición fallida:', errors);
    }

    return { valid, errors };
  };

  return {
    createItem,
    createProduct,
    createService,
    createStockLog,
    deleteStockLog,
    deleteProduct,
    getAllItemsInInventory,
    getProductById,
    updateProduct,
    // 🆕 Métodos de stockLog
    getStockLogsByProduct,
    getStockLogsByDateRange,
    // 🆕 Métodos de clasificación IA
    classifyProduct,
    correctClassification,
    getUnclassifiedProducts,
    // 🆕 Métodos de taxonomía
    loadLocalTaxonomy,
    updateGlobalTaxonomy,
    updateLocalTaxonomy,
    createAutoRule,
    createLocalRule,
    updateTaxonomyFromClassification,
    normalizeDescription,
    // 🆕 Métodos de composición de materiales
    getMaterialCandidates,
    getProductCostById,
    saveProductComposition,
    validateComposition
  };
}
