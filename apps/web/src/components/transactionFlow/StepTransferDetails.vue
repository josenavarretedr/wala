<template>
  <div class="space-y-6 wala-slide">
    <!-- Título simplificado -->
    <div class="text-center space-y-1.5">
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Detalles de la Transferencia
      </h1>
      <p class="text-sm text-wala-ink-secondary">Configura el origen, destino y monto</p>
    </div>

    <!-- Formulario de transferencia -->
    <div class="max-w-lg mx-auto space-y-5">
      <!-- SELECCIÓN DE CUENTAS EN GRID -->
      <div class="space-y-2.5">
        <label class="text-sm font-semibold text-wala-ink block">
          Cuenta Origen
        </label>
        <div class="grid grid-cols-2 gap-3">
          <!-- Efectivo -->
          <button
            type="button"
            @click="fromAccount = 'cash'"
            :class="[
              'p-4 rounded-xl transition-colors flex flex-col items-center gap-2 wala-focus',
              fromAccount === 'cash'
                ? 'border-2 border-wala-in bg-wala-in-soft/60 text-wala-ink'
                : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-in/50 hover:text-wala-ink border border-wala-divider',
            ]"
          >
            <Coins
              :class="[
                'w-6 h-6',
                fromAccount === 'cash' ? 'text-wala-in' : 'text-wala-in/80',
              ]"
            />
            <span class="font-display text-sm font-bold text-wala-ink">Efectivo</span>
            <span class="text-xs text-wala-ink-muted">Dinero físico</span>
          </button>

          <!-- Yape/Plin -->
          <button
            type="button"
            @click="fromAccount = 'bank'"
            :class="[
              'p-4 rounded-xl transition-colors flex flex-col items-center gap-2 wala-focus',
              fromAccount === 'bank'
                ? 'border-2 border-wala-system bg-wala-system-soft/60 text-wala-ink'
                : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-system/50 hover:text-wala-ink border border-wala-divider',
            ]"
          >
            <SmartphoneDevice
              :class="[
                'w-6 h-6',
                fromAccount === 'bank' ? 'text-wala-system' : 'text-wala-system/80',
              ]"
            />
            <span class="font-display text-sm font-bold text-wala-ink">Yape / Plin</span>
            <span class="text-xs text-wala-ink-muted">Pago digital</span>
          </button>
        </div>

        <!-- Saldo disponible origen -->
        <div
          v-if="fromAccount"
          class="text-xs text-wala-ink-secondary text-center bg-wala-muted/60 rounded-lg py-2 px-3 tabular-nums"
        >
          Saldo disponible:
          <span class="font-semibold text-wala-ink">S/ {{ maxAmount.toFixed(2) }}</span>
        </div>
      </div>

      <!-- BOTÓN DE INTERCAMBIO -->
      <div class="flex justify-center">
        <button
          type="button"
          @click="swapAccounts"
          :disabled="!fromAccount || !toAccount"
          :class="[
            'p-2.5 rounded-full border transition-colors wala-focus',
            fromAccount && toAccount
              ? 'bg-wala-surface border-wala-divider text-wala-system hover:bg-wala-system-soft'
              : 'bg-wala-muted border-wala-divider text-wala-ink-muted cursor-not-allowed',
          ]"
          title="Intercambiar cuentas"
        >
          <RefreshDouble class="w-5 h-5" />
        </button>
      </div>

      <!-- CUENTA DESTINO -->
      <div class="space-y-2.5">
        <label class="text-sm font-semibold text-wala-ink block">
          Cuenta Destino
        </label>
        <div class="grid grid-cols-2 gap-3">
          <!-- Efectivo -->
          <button
            type="button"
            @click="toAccount = 'cash'"
            :disabled="!fromAccount || fromAccount === 'cash'"
            :class="[
              'p-4 rounded-xl transition-colors flex flex-col items-center gap-2 wala-focus',
              toAccount === 'cash'
                ? 'border-2 border-wala-in bg-wala-in-soft/60 text-wala-ink'
                : fromAccount === 'cash'
                ? 'bg-wala-muted/60 text-wala-ink-muted border border-wala-divider cursor-not-allowed opacity-60'
                : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-in/50 hover:text-wala-ink border border-wala-divider',
            ]"
          >
            <Coins
              :class="[
                'w-6 h-6',
                fromAccount === 'cash' ? 'text-wala-ink-muted' : 'text-wala-in',
              ]"
            />
            <span class="font-display text-sm font-bold text-wala-ink">Efectivo</span>
            <span class="text-xs text-wala-ink-muted">
              {{ fromAccount === "cash" ? "No disponible" : "Dinero físico" }}
            </span>
          </button>

          <!-- Yape/Plin -->
          <button
            type="button"
            @click="toAccount = 'bank'"
            :disabled="!fromAccount || fromAccount === 'bank'"
            :class="[
              'p-4 rounded-xl transition-colors flex flex-col items-center gap-2 wala-focus',
              toAccount === 'bank'
                ? 'border-2 border-wala-system bg-wala-system-soft/60 text-wala-ink'
                : fromAccount === 'bank'
                ? 'bg-wala-muted/60 text-wala-ink-muted border border-wala-divider cursor-not-allowed opacity-60'
                : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-system/50 hover:text-wala-ink border border-wala-divider',
            ]"
          >
            <SmartphoneDevice
              :class="[
                'w-6 h-6',
                fromAccount === 'bank' ? 'text-wala-ink-muted' : 'text-wala-system',
              ]"
            />
            <span class="font-display text-sm font-bold text-wala-ink">Yape / Plin</span>
            <span class="text-xs text-wala-ink-muted">
              {{ fromAccount === "bank" ? "No disponible" : "Pago digital" }}
            </span>
          </button>
        </div>
      </div>

      <!-- MONTO -->
      <div class="space-y-2.5">
        <label class="text-sm font-semibold text-wala-ink block">
          Monto a Transferir
        </label>
        <div class="relative">
          <input
            v-model.number="amount"
            type="number"
            step="0.01"
            min="0"
            :max="maxAmount"
            placeholder="0.00"
            :disabled="!fromAccount || !toAccount"
            class="w-full pl-12 pr-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-base sm:text-lg font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-wala-muted"
          />
          <div
            class="absolute left-4 top-1/2 -translate-y-1/2 text-wala-ink-muted font-semibold"
          >
            S/
          </div>
        </div>

        <!-- Alerta de saldo insuficiente -->
        <div
          v-if="fromAccount && maxAmount === 0"
          class="text-xs text-wala-ink bg-wala-highlight/70 rounded-xl py-2.5 px-3 border border-wala-divider flex items-center gap-2"
        >
          <WarningTriangle class="w-4 h-4 text-wala-primary shrink-0" />
          <span>No hay saldo suficiente en {{ fromAccountLabel }}</span>
        </div>
      </div>

      <!-- RESUMEN VISUAL -->
      <div
        v-if="fromAccount && toAccount && amount && amount > 0"
        class="bg-wala-quote rounded-xl p-4 border border-wala-divider"
      >
        <div class="flex items-center justify-between text-sm">
          <div class="flex items-center gap-2">
            <div :class="['w-2 h-2 rounded-full', fromAccount === 'cash' ? 'bg-wala-in' : 'bg-wala-system']"></div>
            <span class="text-wala-ink-secondary font-medium">{{
              getAccountLabel(fromAccount)
            }}</span>
          </div>
          <ArrowRight class="w-4 h-4 text-wala-ink-muted" />
          <div class="flex items-center gap-2">
            <span class="text-wala-ink-secondary font-medium">{{ getAccountLabel(toAccount) }}</span>
            <div :class="['w-2 h-2 rounded-full', toAccount === 'cash' ? 'bg-wala-in' : 'bg-wala-system']"></div>
          </div>
        </div>
        <div class="mt-3 text-center">
          <span class="font-display text-2xl font-extrabold text-wala-ink tabular-nums">
            S/ {{ formatAmount(amount) }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, computed } from "vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useAccountsBalanceStore } from "@/stores/AccountsBalanceApp/accountsBalanceStore";
import {
  getTransferMaxAmount,
  resolveTransferAccounts,
  validateTransferDraft,
} from "@/domain/transactions/transferAndEntityDomain";
import {
  Coins,
  SmartphoneDevice,
  ArrowRight,
  ArrowDown,
  Calculator,
  Check,
  RefreshDouble,
  WarningTriangle,
} from "@iconoir/vue";

const transactionStore = useTransactionStore();
const accountsBalanceStore = useAccountsBalanceStore();

// Variables reactivas locales
const fromAccount = ref("cash"); // Por defecto: Cash
const toAccount = ref("bank"); // Por defecto: Bank
const amount = ref(null);

// ===== VALIDACIÓN DE MONTOS MÁXIMOS =====

// Calcular el monto máximo disponible en la cuenta de origen
const maxAmount = computed(() =>
  getTransferMaxAmount(fromAccount.value, {
    hasDailySummary: accountsBalanceStore.hasDailySummary,
    expectedFinalCash: accountsBalanceStore.expectedFinalCash,
    expectedFinalBank: accountsBalanceStore.expectedFinalBank,
  })
);

// Etiqueta de la cuenta de origen
const fromAccountLabel = computed(() => {
  const labels = {
    cash: "efectivo",
    bank: "digital/banco",
  };
  return labels[fromAccount.value] || "cuenta";
});

// Validar que el monto no exceda el máximo disponible
watch(amount, (newAmount) => {
  if (newAmount) {
    const validation = validateTransferDraft(
      { fromAccount: fromAccount.value, toAccount: toAccount.value, amount: newAmount },
      {
        hasDailySummary: accountsBalanceStore.hasDailySummary,
        expectedFinalCash: accountsBalanceStore.expectedFinalCash,
        expectedFinalBank: accountsBalanceStore.expectedFinalBank,
      }
    );
    if (newAmount > maxAmount.value) {
      amount.value = validation.clampedAmount;
      console.warn(
        `⚠️ Monto limitado a S/ ${maxAmount.value.toFixed(
          2
        )} (saldo disponible en ${fromAccountLabel.value})`
      );
    }
  }
  transactionStore.setExpenseAmount(amount.value);
});

// Configurar valores por defecto al montar el componente
onMounted(async () => {
  // Intentar cargar dailySummary para obtener saldos actuales
  await accountsBalanceStore.loadFromDailySummary();

  // Establecer valores por defecto en el store
  transactionStore.setTransferFromAccount(fromAccount.value);
  transactionStore.setTransferToAccount(toAccount.value);

  // Si ya hay valores en el store, usarlos
  if (transactionStore.transactionToAdd.value?.fromAccount) {
    fromAccount.value = transactionStore.transactionToAdd.value.fromAccount;
  }
  if (transactionStore.transactionToAdd.value?.toAccount) {
    toAccount.value = transactionStore.transactionToAdd.value.toAccount;
  }
  if (transactionStore.transactionToAdd.value?.amount) {
    amount.value = transactionStore.transactionToAdd.value.amount;
  }
});

// Watchers para sincronizar con el store
watch(fromAccount, (newFromAccount) => {
  const resolved = resolveTransferAccounts(newFromAccount, toAccount.value);
  transactionStore.setTransferFromAccount(resolved.fromAccount);
  // Si el destino es igual al origen, cambiar automáticamente
  if (resolved.toAccount !== toAccount.value) {
    toAccount.value = resolved.toAccount;
    transactionStore.setTransferToAccount(resolved.toAccount);
  }

  // Validar que el monto actual no exceda el nuevo máximo
  if (amount.value && amount.value > maxAmount.value) {
    amount.value = maxAmount.value;
  }
});

watch(toAccount, (newToAccount) => {
  // Solo actualizar si no es la misma cuenta de origen
  if (newToAccount !== fromAccount.value) {
    transactionStore.setTransferToAccount(newToAccount);
  }
});

// Función para obtener etiquetas de cuentas
const getAccountLabel = (account) => {
  const labels = {
    cash: "Efectivo",
    bank: "Yape/Plin",
  };
  return labels[account] || "";
};

// Función para formatear el monto
const formatAmount = (value) => {
  if (!value) return "0.00";
  return parseFloat(value).toFixed(2);
};

// Función para intercambiar las cuentas
const swapAccounts = () => {
  if (!fromAccount.value || !toAccount.value) return;

  // Intercambiar los valores
  const temp = fromAccount.value;
  fromAccount.value = toAccount.value;
  toAccount.value = temp;

  // Los watchers se encargarán de actualizar el store y validar el monto
  console.log(
    `🔄 Cuentas intercambiadas: ${getAccountLabel(
      fromAccount.value
    )} ➡️ ${getAccountLabel(toAccount.value)}`
  );
};
</script>
