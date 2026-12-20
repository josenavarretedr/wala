/* eslint-disable */

'use strict';

const VOICE_SCHEMA_VERSION = '1.0';

const VOICE_STATUS_VALUES = Object.freeze([
  'ok',
  'no_operations',
  'inaudible',
  'needs_clarification',
]);

const OPERATION_TYPES = Object.freeze([
  'income',
  'expense',
  'transfer',
]);

const PRODUCT_TYPES = Object.freeze([
  'MERCH',
  'PRODUCT',
  'SERVICE',
]);

const SALES_CHANNELS = Object.freeze([
  'LOCAL',
  'TAKEAWAY',
  'DELIVERY',
]);

const PAYMENT_TYPES = Object.freeze([
  'complete',
  'partial',
  'credit',
]);

const DISCOUNT_TYPES = Object.freeze([
  'percent',
  'amount',
]);

const EXPENSE_CATEGORIES = Object.freeze([
  'overhead',
  'labor',
  'owner_draw',
]);

const LABOR_RECIPIENTS = Object.freeze([
  'owner_salary',
  'family_salary',
  'other',
]);

const PAY_LABOR_ROLES = Object.freeze([
  'DIRECT_SERVICE',
  'PRODUCTION_SUPPORT',
  'ADMIN_SUPPORT',
]);

const OVERHEAD_USAGES = Object.freeze([
  'PRODUCE',
  'ADMIN',
  'MIXED',
]);

const ALLOWED_INCOME_METHODS = Object.freeze([
  'cash',
  'bank',
  'yape',
  'plin',
]);

const ALLOWED_EXPENSE_METHODS = Object.freeze([
  'cash',
  'bank',
]);

const ALLOWED_TRANSFER_ACCOUNTS = Object.freeze([
  'cash',
  'bank',
]);

const UNSUPPORTED_REASONS = Object.freeze([
  'materials_purchase_manual_only',
  'unsupported_operation_type',
]);

const AMBIGUITY_CODES = Object.freeze([
  'MISSING_PRICE',
  'MISSING_AMOUNT',
  'MISSING_PAYMENT_METHOD',
  'MISSING_CLIENT_FOR_DELIVERY',
  'MISSING_CLIENT_FOR_CREDIT',
  'MISSING_DELIVERY_ADDRESS',
  'MISSING_SUPPLIER',
  'AMBIGUOUS_PRODUCT_MATCH',
  'AMBIGUOUS_CLIENT_MATCH',
  'AMBIGUOUS_SUPPLIER_MATCH',
  'AMBIGUOUS_VARIANT',
  'AMBIGUOUS_TRANSFER_DIRECTION',
  'MISSING_LABOR_ROLE',
  'MISSING_OVERHEAD_USAGE',
  'LOW_CONFIDENCE_TRANSCRIPT',
]);

/**
 * Recursively freezes plain objects and arrays so exported constants cannot be mutated.
 *
 * @param {any} value
 * @returns {any}
 */
function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) {
    return value;
  }
  Object.freeze(value);
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return value;
}

/**
 * Returns a fresh inlined ambiguity object schema (no $defs/$ref/anyOf).
 *
 * @returns {object}
 */
function createAmbiguitySchema() {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['field', 'code', 'message'],
    properties: {
      field: { type: 'string' },
      code: {
        type: 'string',
        enum: [...AMBIGUITY_CODES],
      },
      message: { type: 'string' },
      suggestedOptions: {
        type: 'array',
        items: { type: 'string' },
      },
    },
  };
}

/**
 * Canonical inlined JSON Schema compatible with Gemini Interactions API
 * `response_format.schema` (no $defs, no $ref, no anyOf).
 *
 * All Phase 0 calculated fields are intentionally excluded:
 * amount (on income), packagingItems, packagingCost, platformCommissionPct,
 * platformCommissionAmount, detraction*, bucket, splits, statementLine,
 * baseQuantity, totalPaid, balance.
 */
const VOICE_RESPONSE_JSON_SCHEMA = deepFreeze({
  type: 'object',
  additionalProperties: false,
  required: [
    'schemaVersion',
    'status',
    'transcript',
    'overallConfidence',
  ],
  properties: {
    schemaVersion: {
      type: 'string',
      enum: [VOICE_SCHEMA_VERSION],
    },
    status: {
      type: 'string',
      enum: [...VOICE_STATUS_VALUES],
    },
    transcript: {
      type: 'string',
    },
    overallConfidence: {
      type: 'number',
      minimum: 0,
      maximum: 1,
    },
    operations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'operationIndex',
          'type',
          'sourceFragment',
          'confidence',
        ],
        properties: {
          operationIndex: {
            type: 'integer',
            minimum: 0,
          },
          type: {
            type: 'string',
            enum: [...OPERATION_TYPES],
          },
          sourceFragment: {
            type: 'string',
          },
          confidence: {
            type: 'number',
            minimum: 0,
            maximum: 1,
          },
          notes: {
            type: ['string', 'null'],
          },
          ambiguities: {
            type: 'array',
            items: createAmbiguitySchema(),
          },
          income: {
            type: ['object', 'null'],
            additionalProperties: false,
            required: [
              'items',
              'salesChannel',
              'payment',
            ],
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: [
                    'rawName',
                    'matchConfidence',
                    'isNewProduct',
                  ],
                  properties: {
                    rawName: { type: 'string' },
                    matchedProductId: { type: ['string', 'null'] },
                    matchedProductName: { type: ['string', 'null'] },
                    matchConfidence: { type: 'number', minimum: 0, maximum: 1 },
                    isNewProduct: { type: 'boolean' },
                    productType: {
                      type: ['string', 'null'],
                      enum: [...PRODUCT_TYPES, null],
                    },
                    quantity: { type: ['number', 'null'], minimum: 0 },
                    unit: { type: ['string', 'null'] },
                    presentationId: { type: ['string', 'null'] },
                    presentationName: { type: ['string', 'null'] },
                    variantId: { type: ['string', 'null'] },
                    variantLabel: { type: ['string', 'null'] },
                    unitPrice: { type: ['number', 'null'], minimum: 0 },
                    soldByAmount: { type: ['number', 'null'], minimum: 0 },
                    discountType: {
                      type: ['string', 'null'],
                      enum: [...DISCOUNT_TYPES, null],
                    },
                    discountValue: { type: ['number', 'null'], minimum: 0 },
                    negotiatedUnitPrice: { type: ['number', 'null'], minimum: 0 },
                  },
                },
              },
              salesChannel: {
                type: 'string',
                enum: [...SALES_CHANNELS],
              },
              deliveryPlatform: { type: ['string', 'null'] },
              deliveryCost: { type: ['number', 'null'], minimum: 0 },
              isDeliveryFree: { type: ['boolean', 'null'] },
              deliveryAddress: { type: ['string', 'null'] },
              payment: {
                type: 'object',
                additionalProperties: false,
                required: [
                  'paymentType',
                ],
                properties: {
                  method: {
                    type: ['string', 'null'],
                    enum: [...ALLOWED_INCOME_METHODS, null],
                  },
                  paymentType: {
                    type: 'string',
                    enum: [...PAYMENT_TYPES],
                  },
                  partialAmount: { type: ['number', 'null'], minimum: 0 },
                  promisedPaymentDate: { type: ['string', 'null'] },
                },
              },
              client: {
                type: ['object', 'null'],
                additionalProperties: false,
                required: [
                  'matchConfidence',
                ],
                properties: {
                  rawName: { type: ['string', 'null'] },
                  matchedClientId: { type: ['string', 'null'] },
                  matchedClientName: { type: ['string', 'null'] },
                  matchConfidence: { type: 'number', minimum: 0, maximum: 1 },
                },
              },
            },
          },
          expense: {
            type: ['object', 'null'],
            additionalProperties: false,
            required: [
              'category',
              'description',
              'matchConfidence',
              'payment',
            ],
            properties: {
              category: {
                type: 'string',
                enum: [...EXPENSE_CATEGORIES],
              },
              description: { type: 'string' },
              amount: { type: ['number', 'null'], minimum: 0 },
              matchedExpenseId: { type: ['string', 'null'] },
              matchedExpenseName: { type: ['string', 'null'] },
              matchConfidence: { type: 'number', minimum: 0, maximum: 1 },
              laborDetails: {
                type: ['object', 'null'],
                additionalProperties: false,
                required: ['recipient'],
                properties: {
                  recipient: {
                    type: ['string', 'null'],
                    enum: [...LABOR_RECIPIENTS, null],
                  },
                  familyMemberName: { type: ['string', 'null'] },
                  paylabor: {
                    type: ['string', 'null'],
                    enum: [...PAY_LABOR_ROLES, null],
                  },
                },
              },
              overheadDetails: {
                type: ['object', 'null'],
                additionalProperties: false,
                required: ['overheadUsage'],
                properties: {
                  overheadUsage: {
                    type: ['string', 'null'],
                    enum: [...OVERHEAD_USAGES, null],
                  },
                },
              },
              ownerDrawDetails: {
                type: ['object', 'null'],
                additionalProperties: false,
                required: ['withdrawalReason'],
                properties: {
                  withdrawalReason: { type: ['string', 'null'] },
                },
              },
              payment: {
                type: 'object',
                additionalProperties: false,
                required: ['paymentType'],
                properties: {
                  method: {
                    type: ['string', 'null'],
                    enum: [...ALLOWED_EXPENSE_METHODS, null],
                  },
                  paymentType: {
                    type: 'string',
                    enum: [...PAYMENT_TYPES],
                  },
                  partialAmount: { type: ['number', 'null'], minimum: 0 },
                },
              },
              supplier: {
                type: ['object', 'null'],
                additionalProperties: false,
                required: [
                  'matchConfidence',
                ],
                properties: {
                  rawName: { type: ['string', 'null'] },
                  matchedSupplierId: { type: ['string', 'null'] },
                  matchedSupplierName: { type: ['string', 'null'] },
                  matchConfidence: { type: 'number', minimum: 0, maximum: 1 },
                },
              },
            },
          },
          transfer: {
            type: ['object', 'null'],
            additionalProperties: false,
            required: ['fromAccount', 'toAccount', 'amount'],
            properties: {
              fromAccount: {
                type: ['string', 'null'],
                enum: [...ALLOWED_TRANSFER_ACCOUNTS, null],
              },
              toAccount: {
                type: ['string', 'null'],
                enum: [...ALLOWED_TRANSFER_ACCOUNTS, null],
              },
              amount: { type: ['number', 'null'], minimum: 0 },
            },
          },
        },
      },
    },
    unsupportedOperations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'operationIndex',
          'reason',
          'sourceFragment',
          'summary',
        ],
        properties: {
          operationIndex: {
            type: 'integer',
            minimum: 0,
          },
          reason: {
            type: 'string',
            enum: [...UNSUPPORTED_REASONS],
          },
          sourceFragment: { type: 'string' },
          summary: { type: 'string' },
          prefillHint: {
            type: ['object', 'null'],
            additionalProperties: false,
            required: [],
            properties: {
              category: { type: ['string', 'null'] },
              description: { type: ['string', 'null'] },
              estimatedAmount: { type: ['number', 'null'], minimum: 0 },
              account: { type: ['string', 'null'] },
              supplierRawName: { type: ['string', 'null'] },
              matchedSupplierId: { type: ['string', 'null'] },
              itemsMentioned: {
                type: 'array',
                items: { type: 'string' },
              },
            },
          },
        },
      },
    },
    globalAmbiguities: {
      type: 'array',
      items: createAmbiguitySchema(),
    },
  },
});

function isPlainObject(value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function getValueType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'non-finite-number';
    return Number.isInteger(value) ? 'integer' : 'number';
  }
  if (isPlainObject(value)) return 'object';
  return typeof value;
}

function matchesExpectedType(value, expectedType) {
  const actual = getValueType(value);
  if (expectedType === 'number') {
    return actual === 'number' || actual === 'integer';
  }
  if (expectedType === 'integer') {
    return actual === 'integer';
  }
  return actual === expectedType;
}

function validateAgainstSchema(value, schema, path, errors) {
  const allowedTypes = Array.isArray(schema.type) ? schema.type : [schema.type];
  const matchedType = allowedTypes.find((type) => matchesExpectedType(value, type));

  if (!matchedType) {
    errors.push(`${path}: expected type ${allowedTypes.join('|')}, got ${getValueType(value)}`);
    return;
  }

  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    const formattedEnum = schema.enum.map((item) => (item === null ? 'null' : JSON.stringify(item))).join(', ');
    errors.push(`${path}: value ${JSON.stringify(value)} is not in enum [${formattedEnum}]`);
    return;
  }

  if (value === null) {
    return;
  }

  if (matchedType === 'number' || matchedType === 'integer') {
    if (typeof schema.minimum === 'number' && value < schema.minimum) {
      errors.push(`${path}: value ${value} must be >= ${schema.minimum}`);
    }
    if (typeof schema.maximum === 'number' && value > schema.maximum) {
      errors.push(`${path}: value ${value} must be <= ${schema.maximum}`);
    }
    return;
  }

  if (matchedType === 'array') {
    if (schema.items) {
      for (let i = 0; i < value.length; i += 1) {
        validateAgainstSchema(value[i], schema.items, `${path}[${i}]`, errors);
      }
    }
    return;
  }

  if (matchedType === 'object') {
    const props = schema.properties || {};
    const required = schema.required || [];

    for (const key of required) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) {
        errors.push(`${path}.${key}: missing required property`);
      }
    }

    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!Object.prototype.hasOwnProperty.call(props, key)) {
          errors.push(`${path}.${key}: unexpected property`);
        }
      }
    }

    for (const key of Object.keys(props)) {
      if (Object.prototype.hasOwnProperty.call(value, key)) {
        validateAgainstSchema(value[key], props[key], `${path}.${key}`, errors);
      }
    }
  }
}

function validateOperationSemantics(op, index, errors) {
  if (!isPlainObject(op)) {
    return;
  }
  const basePath = `$.operations[${index}]`;
  const opType = op.type;

  // Discriminated union exclusivity
  if (opType === 'income') {
    if (!isPlainObject(op.income)) {
      errors.push(`${basePath}.income: must be a non-null object when type is "income"`);
    }
    if (op.expense !== null) {
      errors.push(`${basePath}.expense: must be null when type is "income"`);
    }
    if (op.transfer !== null) {
      errors.push(`${basePath}.transfer: must be null when type is "income"`);
    }
  } else if (opType === 'expense') {
    if (!isPlainObject(op.expense)) {
      errors.push(`${basePath}.expense: must be a non-null object when type is "expense"`);
    }
    if (op.income !== null) {
      errors.push(`${basePath}.income: must be null when type is "expense"`);
    }
    if (op.transfer !== null) {
      errors.push(`${basePath}.transfer: must be null when type is "expense"`);
    }

    if (isPlainObject(op.expense)) {
      const { category, laborDetails, overheadDetails, ownerDrawDetails } = op.expense;
      if (category === 'labor') {
        if (overheadDetails !== null) {
          errors.push(`${basePath}.expense.overheadDetails: must be null when category is "labor"`);
        }
        if (ownerDrawDetails !== null) {
          errors.push(`${basePath}.expense.ownerDrawDetails: must be null when category is "labor"`);
        }
      } else if (category === 'overhead') {
        if (laborDetails !== null) {
          errors.push(`${basePath}.expense.laborDetails: must be null when category is "overhead"`);
        }
        if (ownerDrawDetails !== null) {
          errors.push(`${basePath}.expense.ownerDrawDetails: must be null when category is "overhead"`);
        }
      } else if (category === 'owner_draw') {
        if (laborDetails !== null) {
          errors.push(`${basePath}.expense.laborDetails: must be null when category is "owner_draw"`);
        }
        if (overheadDetails !== null) {
          errors.push(`${basePath}.expense.overheadDetails: must be null when category is "owner_draw"`);
        }
      }
    }
  } else if (opType === 'transfer') {
    if (!isPlainObject(op.transfer)) {
      errors.push(`${basePath}.transfer: must be a non-null object when type is "transfer"`);
    }
    if (op.income !== null) {
      errors.push(`${basePath}.income: must be null when type is "transfer"`);
    }
    if (op.expense !== null) {
      errors.push(`${basePath}.expense: must be null when type is "transfer"`);
    }

    if (
      isPlainObject(op.transfer) &&
      op.transfer.fromAccount !== null &&
      op.transfer.toAccount !== null &&
      op.transfer.fromAccount === op.transfer.toAccount
    ) {
      errors.push(`${basePath}.transfer: fromAccount and toAccount must be different (${op.transfer.fromAccount})`);
    }
  }
}

function orNull(value) {
  return value === undefined ? null : value;
}

function normalizeAmbiguity(amb) {
  return {
    field: amb.field,
    code: amb.code,
    message: amb.message,
    suggestedOptions: Array.isArray(amb.suggestedOptions) ? [...amb.suggestedOptions] : [],
  };
}

function normalizeIncomeItem(item) {
  return {
    rawName: item.rawName,
    matchedProductId: orNull(item.matchedProductId),
    matchedProductName: orNull(item.matchedProductName),
    matchConfidence: item.matchConfidence,
    isNewProduct: item.isNewProduct,
    productType: orNull(item.productType),
    quantity: orNull(item.quantity),
    unit: orNull(item.unit),
    presentationId: orNull(item.presentationId),
    presentationName: orNull(item.presentationName),
    variantId: orNull(item.variantId),
    variantLabel: orNull(item.variantLabel),
    unitPrice: orNull(item.unitPrice),
    soldByAmount: orNull(item.soldByAmount),
    discountType: orNull(item.discountType),
    discountValue: orNull(item.discountValue),
    negotiatedUnitPrice: orNull(item.negotiatedUnitPrice),
  };
}

function normalizeIncome(income) {
  if (income === null || income === undefined) {
    return null;
  }
  return {
    items: Array.isArray(income.items) ? income.items.map(normalizeIncomeItem) : [],
    salesChannel: income.salesChannel,
    deliveryPlatform: orNull(income.deliveryPlatform),
    deliveryCost: orNull(income.deliveryCost),
    isDeliveryFree: orNull(income.isDeliveryFree),
    deliveryAddress: orNull(income.deliveryAddress),
    payment: {
      method: orNull(income.payment.method),
      paymentType: income.payment.paymentType,
      partialAmount: orNull(income.payment.partialAmount),
      promisedPaymentDate: orNull(income.payment.promisedPaymentDate),
    },
    client:
      income.client === null || income.client === undefined
        ? null
        : {
            rawName: orNull(income.client.rawName),
            matchedClientId: orNull(income.client.matchedClientId),
            matchedClientName: orNull(income.client.matchedClientName),
            matchConfidence: income.client.matchConfidence,
          },
  };
}

function normalizeExpense(expense) {
  if (expense === null || expense === undefined) {
    return null;
  }
  return {
    category: expense.category,
    description: expense.description,
    amount: orNull(expense.amount),
    matchedExpenseId: orNull(expense.matchedExpenseId),
    matchedExpenseName: orNull(expense.matchedExpenseName),
    matchConfidence: expense.matchConfidence,
    laborDetails:
      expense.laborDetails === null || expense.laborDetails === undefined
        ? null
        : {
            recipient: orNull(expense.laborDetails.recipient),
            familyMemberName: orNull(expense.laborDetails.familyMemberName),
            paylabor: orNull(expense.laborDetails.paylabor),
          },
    overheadDetails:
      expense.overheadDetails === null || expense.overheadDetails === undefined
        ? null
        : {
            overheadUsage: orNull(expense.overheadDetails.overheadUsage),
          },
    ownerDrawDetails:
      expense.ownerDrawDetails === null || expense.ownerDrawDetails === undefined
        ? null
        : {
            withdrawalReason: orNull(expense.ownerDrawDetails.withdrawalReason),
          },
    payment: {
      method: orNull(expense.payment.method),
      paymentType: expense.payment.paymentType,
      partialAmount: orNull(expense.payment.partialAmount),
    },
    supplier:
      expense.supplier === null || expense.supplier === undefined
        ? null
        : {
            rawName: orNull(expense.supplier.rawName),
            matchedSupplierId: orNull(expense.supplier.matchedSupplierId),
            matchedSupplierName: orNull(expense.supplier.matchedSupplierName),
            matchConfidence: expense.supplier.matchConfidence,
          },
  };
}

function normalizeTransfer(transfer) {
  if (transfer === null || transfer === undefined) {
    return null;
  }
  return {
    fromAccount: orNull(transfer.fromAccount),
    toAccount: orNull(transfer.toAccount),
    amount: orNull(transfer.amount),
  };
}

function normalizeOperation(op) {
  return {
    operationIndex: op.operationIndex,
    type: op.type,
    sourceFragment: op.sourceFragment,
    confidence: op.confidence,
    notes: orNull(op.notes),
    ambiguities: Array.isArray(op.ambiguities) ? op.ambiguities.map(normalizeAmbiguity) : [],
    income: normalizeIncome(op.income),
    expense: normalizeExpense(op.expense),
    transfer: normalizeTransfer(op.transfer),
  };
}

function normalizeUnsupportedOperation(uop) {
  return {
    operationIndex: uop.operationIndex,
    reason: uop.reason,
    sourceFragment: uop.sourceFragment,
    summary: uop.summary,
    prefillHint:
      uop.prefillHint === null || uop.prefillHint === undefined
        ? null
        : {
            category: orNull(uop.prefillHint.category),
            description: orNull(uop.prefillHint.description),
            estimatedAmount: orNull(uop.prefillHint.estimatedAmount),
            account: orNull(uop.prefillHint.account),
            supplierRawName: orNull(uop.prefillHint.supplierRawName),
            matchedSupplierId: orNull(uop.prefillHint.matchedSupplierId),
            itemsMentioned: Array.isArray(uop.prefillHint.itemsMentioned)
              ? [...uop.prefillHint.itemsMentioned]
              : [],
          },
  };
}

/**
 * Pure non-mutating normalizer that expands a compact schema-valid v1.0 voice
 * response into the canonical full v1.0 shape (filling omitted optional fields
 * with `null` for scalars/objects and `[]` for arrays).
 *
 * @param {object} parsed
 * @returns {object}
 */
function normalizeVoiceResponse(parsed) {
  if (!isPlainObject(parsed)) {
    return parsed;
  }
  return {
    schemaVersion: parsed.schemaVersion,
    status: parsed.status,
    transcript: parsed.transcript,
    overallConfidence: parsed.overallConfidence,
    operations: Array.isArray(parsed.operations) ? parsed.operations.map(normalizeOperation) : [],
    unsupportedOperations: Array.isArray(parsed.unsupportedOperations)
      ? parsed.unsupportedOperations.map(normalizeUnsupportedOperation)
      : [],
    globalAmbiguities: Array.isArray(parsed.globalAmbiguities)
      ? parsed.globalAmbiguities.map(normalizeAmbiguity)
      : [],
  };
}

/**
 * Parses (if JSON string) and strictly validates a voice response payload against
 * `VOICE_RESPONSE_JSON_SCHEMA` plus semantic discriminated-union rules.
 *
 * @param {string|object} payload
 * @returns {{ valid: boolean, errors: string[], value: object|null }}
 */
function validateVoiceResponse(payload) {
  let parsed = payload;

  if (typeof payload === 'string') {
    try {
      parsed = JSON.parse(payload);
    } catch (err) {
      return {
        valid: false,
        errors: [`Invalid JSON: ${err && err.message ? err.message : String(err)}`],
        value: null,
      };
    }
  }

  if (!isPlainObject(parsed)) {
    return {
      valid: false,
      errors: [`$: expected plain object, got ${getValueType(parsed)}`],
      value: null,
    };
  }

  const errors = [];
  validateAgainstSchema(parsed, VOICE_RESPONSE_JSON_SCHEMA, '$', errors);

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      value: null,
    };
  }

  const normalized = normalizeVoiceResponse(parsed);

  for (let i = 0; i < normalized.operations.length; i += 1) {
    validateOperationSemantics(normalized.operations[i], i, errors);
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      value: null,
    };
  }

  return {
    valid: true,
    errors: [],
    value: normalized,
  };
}

module.exports = {
  VOICE_SCHEMA_VERSION,
  VOICE_STATUS_VALUES,
  OPERATION_TYPES,
  PRODUCT_TYPES,
  SALES_CHANNELS,
  PAYMENT_TYPES,
  DISCOUNT_TYPES,
  EXPENSE_CATEGORIES,
  LABOR_RECIPIENTS,
  PAY_LABOR_ROLES,
  OVERHEAD_USAGES,
  ALLOWED_INCOME_METHODS,
  ALLOWED_EXPENSE_METHODS,
  ALLOWED_TRANSFER_ACCOUNTS,
  UNSUPPORTED_REASONS,
  AMBIGUITY_CODES,
  VOICE_RESPONSE_JSON_SCHEMA,
  normalizeVoiceResponse,
  validateVoiceResponse,
};
