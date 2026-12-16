<template>
  <!-- Dock inferior 2:3 -->
  <div class="max-w-7xl mx-auto px-4 py-3">
    <div class="flex flex-row items-stretch gap-3">
      <!-- AccountBalanceBtn (2/5) -->
      <Suspense>
        <template #default>
          <AccountBalanceBtn
            data-tour="account-balance-btn"
            class="flex-[2]"
          />
        </template>
        <template #fallback>
          <div class="flex-[2]">
            <AppSkeleton variant="line" class="h-12 rounded-xl" />
          </div>
        </template>
      </Suspense>

      <!-- NewRecordBtn (3/5) -->
      <Suspense>
        <template #default>
          <NewRecordBtn
            data-tour="new-record-btn"
            class="flex-[3]"
          />
        </template>
        <template #fallback>
          <div class="flex-[3]">
            <AppSkeleton variant="line" class="h-12 rounded-xl" />
          </div>
        </template>
      </Suspense>
    </div>
  </div>
</template>

<script setup>
import NewRecordBtn from "@/components/basicAccountingRecordsBook/NewRecordBtn.vue";
import AccountBalanceBtn from "../AccountsBalanceApp/AccountBalanceBtn.vue";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
</script>
