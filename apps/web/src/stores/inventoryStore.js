// inventoryStore.js
import { ref } from "vue";
import { useInventory } from "@/composables/useInventory";
import { useTraceability } from "@/composables/useTraceability";
import { round2, roundStock } from "@/utils/mathUtils";
import { isFractionalUnit, normalizePresentationFactor } from "@/utils/presentationMath";
import { useBusinessStore } from "@/stores/businessStore";

const allItemsInInventory = ref([]); // Lista reactiva para almacenar los ítems
const isLoading = ref(false); // Bandera reactiva de carga

const itemToAddToInventory = ref({}); // Ítem a agregar al inventario


export function useInventoryStore() {
  const { getAllItemsInInventory, createItem, createProduct, createStockLog, getProductById, updateProduct, deleteProduct } = useInventory();
  const { logInventoryOperation, logCreate, startOperationChain } = useTraceability();

  // Obtener los ítems en inventario
  const getItemsInInventory = async () => {
    isLoading.value = true;
    try {
      // === TRAZABILIDAD: Log de acceso a inventario ===
      await logInventoryOperation(
        'read',
        'all_inventory_items',
        { action: 'fetch_inventory' },
        {},
        {
          reason: 'inventory_data_access',
          severity: 'low',
          tags: ['data_read', 'inventory_list'],
          component: 'InventoryStore.getItemsInInventory'
        }
      );

      const items = await getAllItemsInInventory(); // Esperar los datos
      allItemsInInventory.value = items; // Almacenar en la lista reactiva

      console.log("✅ Items fetched successfully with traceability from useInventoryStore.js");

      // Recalibrar/sincronizar conteo de productos en Firestore
      const businessStore = useBusinessStore();
      const businessId = businessStore.getBusinessId;
      if (businessId) {
        businessStore.updateUsageStats(businessId, {
          employeeCount: businessStore.employees.length || 1,
          productCount: items.length
        });
      }

    } catch (error) {
      console.error("❌ Error fetching items:", error);

      // === TRAZABILIDAD: Log de error ===
      await logInventoryOperation(
        'error',
        'all_inventory_items',
        { error: error.message },
        {},
        {
          reason: 'inventory_fetch_failed',
          severity: 'medium',
          tags: ['data_error', 'fetch_failure', 'inventory'],
          component: 'InventoryStore.getItemsInInventory'
        }
      );
    } finally {
      isLoading.value = false;
    }
  };

  const addItemToInventoryFromArryOfItemsNewOrOld = async (itemsList) => {
    const operationChain = startOperationChain('bulk_add_inventory_items');

    try {
      let addedItemsCount = 0;
      const relatedEntities = [];

      for (const item of itemsList) {
        // Verificar si el producto "old" realmente existe
        if (item.oldOrNewProduct === "old") {
          const productId = item.uuid || item.selectedProductUuid;

          // Buscar el producto en Firestore
          const productExists = await getProductById(productId);

          if (!productExists) {
            // Si no existe, convertir a "new"
            console.warn(
              `⚠️ Producto ${productId} marcado como "old" pero no existe. ` +
              `Convirtiendo a "new" automáticamente.`,
              { description: item.description, productId }
            );

            item.oldOrNewProduct = "new";

            // Log de trazabilidad para el cambio
            await operationChain.addStep('update', 'inventory', productId, {
              reason: 'auto_convert_old_to_new',
              severity: 'medium',
              tags: ['inventory_validation', 'auto_correction', 'data_integrity'],
              previousState: { oldOrNewProduct: 'old' },
              newState: { oldOrNewProduct: 'new' },
              metadata: {
                reason: 'Product marked as "old" but does not exist in Firestore'
              }
            });
          }
        }

        if (item.oldOrNewProduct === "new") {
          // === TRAZABILIDAD: Log de cada item nuevo ===
          await operationChain.addStep('create', 'inventory', item.uuid || item.selectedProductUuid, {
            newState: item,
            reason: 'new_product_addition',
            severity: 'medium',
            tags: ['inventory_creation', 'new_product', 'bulk_operation']
          });

          await createItem(item, 'MERCH'); // Asumimos tipo 'MERCH' para nuevos ítems
          addedItemsCount++;

          relatedEntities.push({
            type: 'inventory',
            id: item.uuid || item.selectedProductUuid,
            relationship: 'created'
          });
        }
      }

      // === TRAZABILIDAD: Finalizar operación bulk ===
      await operationChain.finish({
        reason: 'bulk_inventory_addition_completed',
        metadata: {
          totalProcessed: itemsList.length,
          newItemsAdded: addedItemsCount,
          relatedEntities
        }
      });

      console.log(`✅ Bulk inventory operation completed: ${addedItemsCount} new items added`);

    } catch (error) {
      console.error('❌ Error in bulk inventory operation:', error);

      // === TRAZABILIDAD: Log de error en operación bulk ===
      await operationChain.addStep('error', 'inventory', 'bulk_operation', {
        newState: { error: error.message },
        reason: 'bulk_inventory_addition_failed',
        severity: 'high',
        tags: ['inventory_error', 'bulk_operation', 'creation_failure']
      });

      throw error;
    }
  }

  /**
   * Procesa compras de materiales/insumos y crea/actualiza productos en inventario
   * Crea stockLogs con type: 'buy' para registrar la entrada de stock
   */
  const addMaterialItemsToInventoryForPurchase = async (materialItems, transactionId = null) => {
    const operationChain = startOperationChain('bulk_purchase_materials');

    try {
      let processedCount = 0;
      const relatedEntities = [];

      console.log(`⚡ Procesando ${materialItems.length} materials en paralelo...`);

      // ⚡ OPTIMIZACIÓN: Procesar materials en paralelo
      const materialPromises = materialItems.map(async (material) => {
        const productId = material.productId || material.selectedProductUuid || material.uuid;
        let existingProduct = null;

        // Verificar si el producto ya existe
        if (material.oldOrNewProduct === "old") {
          existingProduct = await getProductById(productId);

          if (!existingProduct) {
            console.warn(
              `⚠️ Material ${productId} marcado como "old" pero no existe. ` +
              `Convirtiendo a "new" automáticamente.`,
              { description: material.description, productId }
            );

            material.oldOrNewProduct = "new";

            // Log de trazabilidad (fire-and-forget)
            operationChain.addStep('update', 'inventory', productId, {
              reason: 'auto_convert_old_to_new_material',
              severity: 'medium',
              tags: ['inventory_validation', 'material_purchase', 'auto_correction'],
              previousState: { oldOrNewProduct: 'old' },
              newState: { oldOrNewProduct: 'new' },
            }).catch(err => console.warn('⚠️ Traceability log failed:', err));
          }
        }

        const factor = normalizePresentationFactor(material.conversionFactor || 1);
        const isPres = Boolean(factor !== 1 && material.presentationName);
        const baseQty = Number(material.baseQuantity || (isPres ? material.quantity * factor : material.quantity));
        const baseCost = Number(material.baseUnitCost || (isPres ? round2(material.cost / factor) : material.cost));
        const materialType = material.productType || existingProduct?.type || 'MERCH';
        const defaultUsage = materialType === 'RAW_MATERIAL' ? ['buy'] : ['buy', 'sell'];

        // Si es un material nuevo, crearlo en el inventario con stock 0 (el stockLog 'buy' sumará baseQty).
        // En modo idempotente (stockLogUuid presente), verificar primero si ya existe para no resetear stock a 0 en reintentos.
        if (material.oldOrNewProduct === "new" && material.stockLogUuid) {
          existingProduct = await getProductById(productId);
          if (existingProduct) {
            console.log(`ℹ️ [IDEMPOTENCY] Material nuevo ${productId} ya existe, omitiendo createItem.`);
          }
        }

        if (material.oldOrNewProduct === "new" && !existingProduct) {
          const baseUnit = material.unit || 'uni';
          const initialPresentations = isPres
            ? [
                {
                  id: 'pres_base',
                  name: baseUnit.toUpperCase(),
                  factor: 1,
                  price: 0,
                  minMarginPct: null,
                  usage: defaultUsage,
                  isBase: true,
                  isActive: true,
                  sku: null,
                  allowSellByAmount: isFractionalUnit(baseUnit),
                },
                {
                  id: material.presentationId || `pres_${Date.now().toString(36)}`,
                  name: String(material.presentationName).trim(),
                  factor,
                  price: 0,
                  minMarginPct: null,
                  usage: Array.isArray(material.presentationUsage) && material.presentationUsage.length > 0
                    ? material.presentationUsage
                    : defaultUsage,
                  isBase: false,
                  isActive: true,
                  sku: null,
                  allowSellByAmount: false,
                },
              ]
            : [];

          const newProduct = {
            uuid: productId,
            description: material.description,
            price: 0, // Nunca copiar el costo de compra al precio de venta
            cost: 0,
            unit: baseUnit,
            stock: 0, // El stockLog 'buy' sumará baseQty evitando doble conteo
            trackStock: material.trackStock ?? true,
            hasPresentations: isPres,
            presentations: initialPresentations,
          };

          // Log de trazabilidad (fire-and-forget)
          operationChain.addStep('create', 'inventory', productId, {
            newState: { ...newProduct, type: materialType },
            reason: 'new_material_purchase',
            severity: 'medium',
            tags: ['inventory_creation', 'material_purchase', 'new_material']
          }).catch(err => console.warn('⚠️ Traceability log failed:', err));

          await createItem(newProduct, materialType);
          processedCount++;

          relatedEntities.push({
            type: 'inventory',
            id: productId,
            relationship: 'created_via_purchase',
            metadata: {
              quantity: baseQty,
              cost: baseCost,
              totalCost: material.cost * material.quantity
            }
          });

          console.log(`✅ Nuevo material creado (${materialType}): ${material.description} (base: ${baseUnit}, hasPresentations: ${isPres})`);
        } else if (existingProduct && material.isNewPresentationOnTheFly && isPres) {
          // Guardar automáticamente en el producto existente el empaque creado al vuelo durante la compra
          const currentPres = Array.isArray(existingProduct.presentations)
            ? existingProduct.presentations.filter((p) => p && p.isActive !== false)
            : [];
          const normalizedNewName = String(material.presentationName).trim().toLowerCase();
          const alreadyExists = currentPres.some(
            (p) => String(p.name || '').trim().toLowerCase() === normalizedNewName
          );

          if (!alreadyExists) {
            const baseUnit = existingProduct.unit || material.unit || 'uni';
            const mergedPresentations = currentPres.length > 0
              ? [...currentPres]
              : [
                  {
                    id: 'pres_base',
                    name: baseUnit.toUpperCase(),
                    factor: 1,
                    price: Number(existingProduct.price || 0),
                    minMarginPct: null,
                    usage: defaultUsage,
                    isBase: true,
                    isActive: true,
                    sku: null,
                    allowSellByAmount: isFractionalUnit(baseUnit),
                  },
                ];

            mergedPresentations.push({
              id: material.presentationId || `pres_${Date.now().toString(36)}`,
              name: String(material.presentationName).trim(),
              factor,
              price: 0,
              minMarginPct: null,
              usage: defaultUsage,
              isBase: false,
              isActive: true,
              sku: null,
              allowSellByAmount: false,
            });

            await updateProduct(productId, {
              hasPresentations: true,
              presentations: mergedPresentations,
            });
            console.log(`📦 Empaque "${material.presentationName}" guardado automáticamente en producto ${productId}`);
          }
        }

        // Crear stockLog con type: 'buy' para registrar la compra
        const stockLogData = {
          uuid: productId,
          productId: productId,
          ...(material.stockLogUuid && { stockLogUuid: material.stockLogUuid }),
          quantity: baseQty, // ¡Siempre en unidad base!
          type: 'buy',
          cost: baseCost,    // ¡Costo por unidad base para cálculo CPP!
          totalCost: material.totalCost || (material.cost * material.quantity),
          unit: material.unit,
          description: isPres ? `Compra (${material.quantity} ${material.presentationName}): ${material.description}` : `Compra: ${material.description}`,
          createdAt: new Date(),
          ...(material.presentationId && { presentationId: material.presentationId }),
          ...(material.presentationName && { presentationName: material.presentationName }),
          ...(factor && { conversionFactor: factor }),
          ...(isPres && { presentationQty: material.quantity }),
          ...(transactionId && { transactionId }),
          ...(material.variantId && { variantId: material.variantId }),
          ...(material.variantLabel && { variantLabel: material.variantLabel }),
          ...(material.variantSku && { variantSku: material.variantSku }),
        };

        const stockLogId = await addStockLogInInventory(stockLogData, 'buy');

        console.log(`📦 StockLog creado para compra: ${material.description} (+${baseQty} ${material.unit}) - ID: ${stockLogId}`);

        // Retornar el mapeo de material con su stockLogId y productId
        return {
          materialUuid: material.uuid,
          productId: productId, // ✅ Agregar productId para reversión
          stockLogId: stockLogId
        };
      });

      // Ejecutar en paralelo
      const materialStockLogMap = await Promise.all(materialPromises);

      // Log de finalización (fire-and-forget)
      operationChain.finish({
        reason: 'bulk_material_purchase_completed',
        metadata: {
          totalProcessed: materialItems.length,
          newMaterialsAdded: processedCount,
          relatedEntities
        }
      }).catch(err => console.warn('⚠️ Traceability log failed:', err));

      console.log(`✅ Compra de materiales completada: ${materialItems.length} materiales procesados`);

      // Retornar el mapeo de materials con sus stockLogIds
      return materialStockLogMap;

    } catch (error) {
      console.error('❌ Error procesando compra de materiales:', error);

      operationChain.addStep('error', 'inventory', 'bulk_purchase', {
        newState: { error: error.message },
        reason: 'bulk_material_purchase_failed',
        severity: 'high',
        tags: ['inventory_error', 'material_purchase', 'purchase_failure']
      }).catch(err => console.warn('⚠️ Traceability log failed:', err));

      throw error;
    }
  }

  const addStockLogInInventory = async (stockLog, typeStockLog = 'sell') => {
    try {
      // === TRAZABILIDAD: Log de creación de stock log ===
      const traceId = await logCreate(
        'stock_log',
        stockLog.logId || stockLog.uuid,
        { ...stockLog, type: typeStockLog },
        {
          reason: 'stock_log_creation',
          severity: 'medium',
          tags: ['stock_log', 'inventory_tracking'],
          component: 'InventoryStore.addStockLogInInventory',
          relatedEntities: [
            { type: 'inventory', id: stockLog.itemId, relationship: 'stock_logged' },
            { type: 'transaction', id: stockLog.transactionId, relationship: 'generates_stock_log' }
          ]
        }
      );

      // ✅ RETORNAR el UUID del stockLog creado
      const stockLogUuid = await createStockLog(stockLog, typeStockLog);
      console.log('✅ Stock log added with traceId:', traceId);

      return stockLogUuid; // ✅ RETORNAR el UUID para poder guardarlo en el expense

    } catch (error) {
      console.error('❌ Error adding stock log:', error);

      // === TRAZABILIDAD: Log de error ===
      await logInventoryOperation(
        'error',
        stockLog.itemId || 'unknown',
        { error: error.message },
        {},
        {
          reason: 'stock_log_creation_failed',
          severity: 'high',
          tags: ['stock_log_error', 'creation_failure'],
          component: 'InventoryStore.addStockLogInInventory'
        }
      );

      throw error;
    }
  }

  const getProductDetails = async (productId) => {
    try {
      // === TRAZABILIDAD: Log de acceso a detalles de producto ===
      await logInventoryOperation(
        'read',
        productId,
        { action: 'fetch_product_details' },
        {},
        {
          reason: 'product_details_access',
          severity: 'low',
          tags: ['data_read', 'product_details'],
          component: 'InventoryStore.getProductDetails'
        }
      );

      const product = await getProductById(productId);

      console.log("✅ Product details fetched successfully with traceability");
      return product;

    } catch (error) {
      console.error("❌ Error fetching product details:", error);

      // === TRAZABILIDAD: Log de error ===
      await logInventoryOperation(
        'error',
        productId,
        { error: error.message },
        {},
        {
          reason: 'product_details_fetch_failed',
          severity: 'medium',
          tags: ['data_error', 'fetch_failure', 'product_details'],
          component: 'InventoryStore.getProductDetails'
        }
      );

      throw error;
    }
  };

  const saveInventoryCount = async (countData) => {
    const operationChain = startOperationChain('inventory_count_adjustment');

    try {
      const {
        productId,
        productData,
        physicalStock,
        digitalStock,
        difference,
        hasVariants,
        variantCounts,
      } = countData;

      // Validaciones estrictas
      if (!productId) {
        throw new Error('productId es requerido');
      }

      if (physicalStock === null || physicalStock === undefined) {
        throw new Error('physicalStock no puede ser null o undefined');
      }

      if (digitalStock === null || digitalStock === undefined) {
        throw new Error('digitalStock no puede ser null o undefined');
      }

      // Validar difference (puede ser 0, positivo o negativo)
      if (difference === null || difference === undefined) {
        throw new Error('difference no puede ser null o undefined');
      }

      if (hasVariants && !Array.isArray(variantCounts)) {
        throw new Error('variantCounts debe ser un array cuando hasVariants es true');
      }

      console.log('💾 Datos de conteo validados:', {
        productId,
        physicalStock,
        digitalStock,
        difference,
        hasDifference: difference !== 0
      });

      // === TRAZABILIDAD: Iniciar cadena de operación ===
      const operationType = difference === 0 ? 'verification' : 'adjustment';
      await operationChain.addStep('update', 'inventory', productId, {
        oldState: { stock: digitalStock },
        newState: { stock: physicalStock },
        reason: difference === 0 ? 'inventory_count_verification' : 'inventory_count_adjustment',
        severity: difference === 0 ? 'low' : 'high',
        tags: ['inventory_count', operationType, 'physical_verification'],
        metadata: {
          difference,
          adjustmentType: difference > 0 ? 'surplus' : difference < 0 ? 'shortage' : 'verified',
          verificationDate: new Date().toISOString()
        }
      });

      if (hasVariants) {
        const variantLogs = variantCounts.map((variant) => ({
          ...variant,
          physicalStock: Number(variant.physicalStock || 0),
          digitalStock: Number(variant.digitalStock || 0),
          difference: Number(variant.physicalStock || 0) - Number(variant.digitalStock || 0),
        }));

        for (const variant of variantLogs) {
          const stockLogData = {
            uuid: productId,
            variantId: variant.variantId,
            variantLabel: variant.label || null,
            quantity: Math.abs(variant.difference),
            cost: variant.cost ?? productData?.cost ?? null,
            price: variant.price ?? productData?.price ?? null,
            physicalStock: Number(variant.physicalStock),
            digitalStock: Number(variant.digitalStock),
            difference: Number(variant.difference),
            adjustmentType: variant.difference > 0 ? 'surplus' : variant.difference < 0 ? 'shortage' : 'verified',
          };

          await createStockLog(stockLogData, 'count');
        }

        // Log resumen general para trazabilidad del conteo completo
        await createStockLog({
          uuid: productId,
          quantity: Math.abs(difference),
          cost: productData?.cost || null,
          price: productData?.price || null,
          physicalStock: Number(physicalStock),
          digitalStock: Number(digitalStock),
          difference: Number(difference),
          adjustmentType: difference > 0 ? 'surplus' : difference < 0 ? 'shortage' : 'verified',
        }, 'count');
      } else {
        // Crear el stock log de tipo 'count'
        const stockLogData = {
          uuid: productId,
          quantity: Math.abs(difference), // Valor absoluto de la diferencia
          cost: productData?.cost || null,
          price: productData?.price || null,
          physicalStock: Number(physicalStock),
          digitalStock: Number(digitalStock),
          difference: Number(difference),
          adjustmentType: difference > 0 ? 'surplus' : difference < 0 ? 'shortage' : 'verified'
        };

        console.log('📦 StockLog a crear:', stockLogData);

        // Guardar el stock log
        await createStockLog(stockLogData, 'count');
      }

      // === TRAZABILIDAD: Finalizar operación ===
      await operationChain.finish({
        reason: 'inventory_count_completed',
        metadata: {
          productId,
          productDescription: productData?.description,
          previousStock: digitalStock,
          newStock: physicalStock,
          adjustment: difference,
          adjustmentType: difference > 0 ? 'surplus' : 'shortage',
          relatedEntities: [
            { type: 'inventory', id: productId, relationship: 'stock_adjusted' }
          ]
        }
      });

      console.log('✅ Inventory count saved successfully:', {
        productId,
        adjustment: difference,
        newStock: physicalStock
      });

      return { success: true, adjustment: difference };

    } catch (error) {
      console.error('❌ Error saving inventory count:', error);

      // === TRAZABILIDAD: Log de error ===
      await operationChain.addStep('error', 'inventory', 'count_operation', {
        newState: { error: error.message },
        reason: 'inventory_count_failed',
        severity: 'high',
        tags: ['inventory_error', 'count_failure', 'adjustment_error']
      });

      throw error;
    }
  };

  const updateProductDetails = async (productId, updatedData) => {
    const operationChain = startOperationChain('product_update');

    try {
      // === TRAZABILIDAD: Log de actualización ===
      await operationChain.addStep('update', 'inventory', productId, {
        oldState: { ...updatedData }, // Se debería pasar el estado anterior
        newState: updatedData,
        reason: 'product_information_update',
        severity: 'medium',
        tags: ['product_update', 'inventory_management'],
        metadata: {
          updatedFields: Object.keys(updatedData)
        }
      });

      const result = await updateProduct(productId, updatedData);

      // === TRAZABILIDAD: Finalizar operación ===
      await operationChain.finish({
        reason: 'product_update_completed',
        metadata: {
          productId,
          updatedFields: Object.keys(updatedData),
          relatedEntities: [
            { type: 'inventory', id: productId, relationship: 'updated' }
          ]
        }
      });

      console.log('✅ Product updated successfully with traceability');
      return result;

    } catch (error) {
      console.error('❌ Error updating product:', error);

      // === TRAZABILIDAD: Log de error ===
      await operationChain.addStep('error', 'inventory', productId, {
        newState: { error: error.message },
        reason: 'product_update_failed',
        severity: 'high',
        tags: ['product_error', 'update_failure']
      });

      throw error;
    }
  };

  /**
   * Crea un nuevo producto en el inventario con trazabilidad completa
   * @param {Object} productData - Datos del producto a crear
   * @returns {Promise<string>} UUID del producto creado
   */
  const createNewProduct = async (productData) => {
    const operationChain = startOperationChain('create_new_product');

    try {
      console.log('📦 Creando nuevo producto:', productData);

      // === TRAZABILIDAD: Log de inicio ===
      await operationChain.addStep('create', 'inventory', 'new_product', {
        newState: productData,
        reason: 'new_product_creation_initiated',
        severity: 'medium',
        tags: ['product_creation', 'inventory_add', 'user_action']
      });

      // Llamar al composable para crear el producto
      const productId = await createProduct(productData);

      // === TRAZABILIDAD: Log de éxito ===
      await operationChain.finish({
        reason: 'product_created_successfully',
        metadata: {
          productId,
          description: productData.description,
          type: productData.type,
          trackStock: productData.trackStock,
          relatedEntities: [
            { type: 'inventory', id: productId, relationship: 'created' }
          ]
        }
      });

      console.log('✅ Producto creado con trazabilidad completa:', productId);

      // Refrescar inventario para incluir el nuevo producto
      await getItemsInInventory();

      return productId;

    } catch (error) {
      console.error('❌ Error creando producto:', error);

      // === TRAZABILIDAD: Log de error ===
      await operationChain.addStep('error', 'inventory', 'new_product', {
        newState: { error: error.message },
        reason: 'product_creation_failed',
        severity: 'high',
        tags: ['product_error', 'creation_failure', 'user_action_failed']
      });

      throw error;
    }
  };

  /**
   * Produce un lote de producto, descontando los materiales y aumentando el producto final.
   */
  const produceBatch = async (productId, quantity, materials, totalCost) => {
    const operationChain = startOperationChain('produce_batch');

    try {
      console.log(`🏭 Produciendo lote: ${quantity} unidades de producto ${productId}`);

      // 1. Descontar materiales
      for (const material of materials) {
        if (!material.trackStock) continue;

        const roundedQty = roundStock(material.quantityToDeduct);
        const stockLogData = {
          uuid: material.productId,
          quantity: roundedQty,
          type: 'production_out',
          cost: material.cost,
          totalCost: round2(material.cost * roundedQty),
          description: `Consumo para producción de lote`,
        };

        await addStockLogInInventory(stockLogData, 'production_out');
      }

      // 2. Incrementar stock del producto final
      const roundedProdQty = roundStock(quantity);
      const roundedTotalCost = round2(totalCost);
      const producedStockLog = {
        uuid: productId,
        quantity: roundedProdQty,
        type: 'production_in',
        cost: round2(roundedTotalCost / roundedProdQty), // Costo unitario
        totalCost: roundedTotalCost,
        description: `Producción de lote`,
      };

      await addStockLogInInventory(producedStockLog, 'production_in');

      // 3. Finalizar cadena
      await operationChain.finish({
        reason: 'batch_production_completed',
        metadata: {
          productId,
          quantityProduced: roundedProdQty,
          totalCost: roundedTotalCost,
          materialsConsumed: materials.length
        }
      });

      console.log('✅ Producción de lote completada exitosamente');
      return true;

    } catch (error) {
      console.error('❌ Error en producción de lote:', error);
      await operationChain.addStep('error', 'inventory', 'production', {
        newState: { error: error.message },
        reason: 'batch_production_failed',
        severity: 'high'
      });
    }
  };

  /**
   * Elimina un producto del inventario con trazabilidad completa
   * @param {string} productId - ID del producto a eliminar
   * @returns {Promise<boolean>}
   */
  const deleteExistingProduct = async (productId) => {
    const operationChain = startOperationChain('delete_existing_product');

    try {
      console.log('📦 Eliminando producto:', productId);

      // Obtener detalles del producto antes de eliminar (para el log de trazabilidad)
      const productData = await getProductById(productId);

      // === TRAZABILIDAD: Log de inicio ===
      await operationChain.addStep('delete', 'inventory', productId, {
        previousState: productData,
        reason: 'product_deletion_initiated',
        severity: 'high',
        tags: ['product_deletion', 'inventory_remove', 'user_action']
      });

      // Llamar al composable para eliminar el producto
      await deleteProduct(productId);

      // === TRAZABILIDAD: Log de éxito ===
      await operationChain.finish({
        reason: 'product_deleted_successfully',
        metadata: {
          productId,
          description: productData?.description,
          relatedEntities: [
            { type: 'inventory', id: productId, relationship: 'deleted' }
          ]
        }
      });

      console.log('✅ Producto eliminado con trazabilidad completa:', productId);

      // Refrescar inventario para quitar el producto de la lista reactiva
      await getItemsInInventory();

      return true;
    } catch (error) {
      console.error('❌ Error eliminando producto:', error);
      
      await operationChain.addStep('error', 'inventory', productId, {
        newState: { error: error.message },
        reason: 'product_deletion_failed',
        severity: 'high',
        tags: ['product_error', 'deletion_failure']
      });
      
      throw error;
    }
  };

  return {
    allItemsInInventory,
    isLoading,
    itemToAddToInventory,
    getItemsInInventory,
    getProductDetails,
    addStockLogInInventory,
    addItemToInventoryFromArryOfItemsNewOrOld,
    addMaterialItemsToInventoryForPurchase,
    saveInventoryCount,
    updateProduct: updateProductDetails,
    createNewProduct,
    produceBatch,
    deleteProduct: deleteExistingProduct,
  };
}