<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import api from '@/api/axios'
import { useAuthStore } from '@/stores/auth'
import Button from 'primevue/button'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import DateDisplay from '@/components/contract/DateDisplay.vue'

const auth = useAuthStore()
const router = useRouter()
const contracts = ref([])
const loading = ref(true)
const error = ref('')
const total = ref(0)
async function loadContracts(page = 1, rows = 15) {
  loading.value = true; error.value = ''
  try { const { data } = await api.get('/contracts', { params: { page, per_page: rows, sort_by: 'created_at', sort_dir: 'desc' } }); contracts.value = data.data || []; total.value = data.meta?.total || 0 }
  catch (e) { error.value = e.response?.data?.message || 'دریافت فهرست قراردادها ناموفق بود.' }
  finally { loading.value = false }
}
onMounted(() => loadContracts())
async function logout() { await auth.logout(); await router.replace({ name: 'contractor.login' }) }
</script>

<template>
  <main class="min-h-screen bg-slate-50 p-5 md:p-10" dir="rtl">
    <section class="mx-auto max-w-6xl rounded-2xl border bg-white p-5 shadow-sm md:p-8">
      <header class="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div><h1 class="text-2xl font-bold">قراردادهای من</h1><p class="mt-1 text-sm text-slate-500">{{ auth.user?.name }}</p></div>
        <Button label="خروج" icon="pi pi-sign-out" severity="secondary" @click="logout" />
      </header>
      <p v-if="error" class="mb-4 text-red-600" role="alert">{{ error }}</p>
      <DataTable :value="contracts" :loading="loading" lazy paginator :rows="15" :total-records="total" striped-rows responsive-layout="scroll" empty-message="قراردادی برای نمایش وجود ندارد." @page="event => loadContracts(event.page + 1, event.rows)">
        <Column field="contract_number" header="شماره قرارداد" />
        <Column field="subject" header="موضوع قرارداد" />
        <Column field="status_label" header="وضعیت" />
        <Column header="تاریخ شروع"><template #body="{ data }"><DateDisplay :date="data.start_date" /></template></Column>
        <Column header="تاریخ پایان"><template #body="{ data }"><DateDisplay :date="data.end_date" /></template></Column>
        <Column header="اقدام" :exportable="false" style="width: 12rem">
          <template #body="{ data }">
            <Button
              :label="data.status === 'pending_contractor_sign' ? 'مشاهده و امضا' : 'مشاهده قرارداد'"
              :icon="data.status === 'pending_contractor_sign' ? 'pi pi-signature' : 'pi pi-eye'"
              size="small"
              @click="router.push({ name: 'contractor.contract', params: { id: data.id } })"
            />
          </template>
        </Column>
      </DataTable>
    </section>
  </main>
</template>
