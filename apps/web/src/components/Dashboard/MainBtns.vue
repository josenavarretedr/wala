<template>
  <!-- Dock inferior 2:3 (+ voz opcional con feature flag) -->
  <div class="max-w-7xl mx-auto px-4 py-3">
    <div class="flex flex-row items-stretch gap-2 sm:gap-3">
      <!-- AccountBalanceBtn (2/5) -->
      <Suspense>
        <template #default>
          <AccountBalanceBtn
            data-tour="account-balance-btn"
            class="flex-[2] min-w-0"
          />
        </template>
        <template #fallback>
          <div class="flex-[2] min-w-0">
            <AppSkeleton variant="line" class="h-12 rounded-xl" />
          </div>
        </template>
      </Suspense>

      <!-- NewRecordBtn (3/5) -->
      <Suspense>
        <template #default>
          <NewRecordBtn
            data-tour="new-record-btn"
            class="flex-[3] min-w-0"
          />
        </template>
        <template #fallback>
          <div class="flex-[3] min-w-0">
            <AppSkeleton variant="line" class="h-12 rounded-xl" />
          </div>
        </template>
      </Suspense>

      <!-- VoiceEntryBtn (renderizado solo si isVoiceVisible) -->
      <VoiceEntryBtn class="shrink-0" />
    </div>
  </div>
</template>

<script setup>
import NewRecordBtn from "@/components/basicAccountingRecordsBook/NewRecordBtn.vue";
import AccountBalanceBtn from "../AccountsBalanceApp/AccountBalanceBtn.vue";
import VoiceEntryBtn from "@/components/voice/VoiceEntryBtn.vue";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
</script>
