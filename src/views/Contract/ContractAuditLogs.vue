<template>
  <main class="audit-page" dir="rtl">
    <header class="audit-header">
      <div>
        <p class="eyebrow">مدیریت سامانه</p>
        <h1>گزارش تغییرات قراردادها</h1>
        <p class="subtitle">ثبت رویدادهای قرارداد و آیتم‌ها همراه با کاربر، زمان و مقادیر قبل و بعد</p>
      </div>
      <Button label="بروزرسانی" icon="pi pi-refresh" severity="secondary" outlined :loading="loading" @click="loadLogs" />
    </header>

    <section class="filters" aria-label="فیلتر گزارش‌ها">
      <InputText v-model="filters.search" class="filter-search" placeholder="جستجو در شماره، موضوع یا نام کاربر" @keyup.enter="applyFilters" />
      <Select v-model="filters.action" :options="actionOptions" option-label="label" option-value="value" placeholder="همه عملیات" show-clear />
      <label>از تاریخ <input v-model="filters.from" type="date" /></label>
      <label>تا تاریخ <input v-model="filters.to" type="date" /></label>
      <Button label="اعمال فیلتر" icon="pi pi-search" :loading="loading" @click="applyFilters" />
    </section>

    <section class="audit-card">
      <div v-if="error" class="state error-state">{{ error }}</div>
      <div v-else-if="loading && !logs.length" class="state">در حال دریافت گزارش‌ها…</div>
      <div v-else-if="!logs.length" class="state">گزارشی با این شرایط پیدا نشد.</div>

      <div v-else class="audit-list">
        <article v-for="log in logs" :key="log.id" class="audit-entry">
          <div class="entry-main">
            <span class="action-icon" :class="`action-${log.action}`"><i :class="actionIcon(log.action)" /></span>
            <div class="entry-copy">
              <div class="entry-title-row">
                <strong>{{ actionLabel(log.action) }} {{ log.entity_type === 'item' ? 'آیتم' : 'قرارداد' }}</strong>
                <span class="contract-number" dir="ltr">{{ log.contract_number || '—' }}</span>
              </div>
              <p>{{ log.contract_subject || 'عنوان قرارداد در دسترس نیست' }}</p>
              <div class="entry-meta">
                <span><i class="pi pi-user" /> {{ log.actor_name || 'سامانه' }}</span>
                <span><i class="pi pi-clock" /> {{ formatDate(log.created_at) }}</span>
                <span v-if="log.ip_address"><i class="pi pi-globe" /> {{ log.ip_address }}</span>
              </div>
            </div>
          </div>

          <details v-if="log.changes && Object.keys(log.changes).length" class="change-details">
            <summary>مشاهده جزئیات تغییرات</summary>
            <div class="change-list">
              <div v-for="(change, field) in log.changes" :key="field" class="change-row">
                <strong>{{ fieldLabel(field) }}</strong>
                <div v-if="isDiff(change)" class="diff-values">
                  <span class="old-value">{{ displayValue(change.before) }}</span>
                  <i class="pi pi-arrow-left" />
                  <span class="new-value">{{ displayValue(change.after) }}</span>
                </div>
                <pre v-else>{{ displayValue(change) }}</pre>
              </div>
            </div>
          </details>
        </article>
      </div>

      <footer v-if="meta.total" class="pagination">
        <span>مجموع {{ Number(meta.total).toLocaleString('fa-IR') }} رویداد</span>
        <div>
          <Button label="قبلی" icon="pi pi-arrow-right" severity="secondary" text :disabled="page <= 1 || loading" @click="goToPage(page - 1)" />
          <span>صفحه {{ Number(page).toLocaleString('fa-IR') }} از {{ Number(meta.last_page).toLocaleString('fa-IR') }}</span>
          <Button label="بعدی" icon="pi pi-arrow-left" icon-pos="right" severity="secondary" text :disabled="page >= meta.last_page || loading" @click="goToPage(page + 1)" />
        </div>
      </footer>
    </section>
  </main>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import api from '@/api/axios'

const logs = ref([])
const loading = ref(false)
const error = ref('')
const page = ref(1)
const filters = reactive({ search: '', action: null, from: '', to: '' })
const meta = reactive({ total: 0, last_page: 1 })
const actionOptions = [
  { label: 'ایجاد', value: 'created' },
  { label: 'ویرایش', value: 'updated' },
  { label: 'حذف', value: 'deleted' },
]

const labels = {
  contract_number: 'شماره قرارداد', subject: 'موضوع', contract_category: 'دسته قرارداد', type: 'نوع قرارداد',
  status: 'وضعیت', party_id: 'طرف قرارداد', unit_id: 'دستگاه نظارت', parent_contract_id: 'قرارداد مبنا',
  start_date: 'تاریخ شروع', end_date: 'تاریخ پایان', initial_amount: 'مبلغ اولیه', current_amount: 'مبلغ جاری',
  description: 'توضیحات', content: 'متن قرارداد', signed_contract_path: 'فایل قرارداد امضاشده',
  item_code: 'کد آیتم', employer_contract_item_id: 'آیتم مبنا', quantity: 'مقدار', unit: 'واحد',
  unit_price: 'بهای واحد', total_price: 'مبلغ کل آیتم', device_count: 'تعداد دستگاه', duration_months: 'تعداد ماه',
  is_active: 'فعال', requires_guarantee: 'نیاز به ضمانت', approved_by: 'تأییدکننده', approved_at: 'زمان تأیید',
  before: 'مقدار قبلی', after: 'مقدار جدید', deleted_at: 'زمان حذف',
}

const actionLabel = action => ({ created: 'ایجاد', updated: 'ویرایش', deleted: 'حذف' }[action] || action)
const actionIcon = action => ({ created: 'pi pi-plus', updated: 'pi pi-pencil', deleted: 'pi pi-trash' }[action] || 'pi pi-history')
const fieldLabel = field => labels[field] || field
const isDiff = value => value && typeof value === 'object' && ('before' in value || 'after' in value)
const displayValue = value => {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'بله' : 'خیر'
  if (typeof value === 'object') return JSON.stringify(value, null, 2)
  return String(value)
}
const formatDate = value => value ? new Date(value).toLocaleString('fa-IR') : '—'

const loadLogs = async () => {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get('/contract-audit-logs', {
      params: {
        page: page.value,
        per_page: 50,
        search: filters.search || undefined,
        action: filters.action || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
      },
    })
    logs.value = data.data || []
    meta.total = data.meta?.total || 0
    meta.last_page = data.meta?.last_page || 1
  } catch (err) {
    error.value = err.response?.data?.message || 'دریافت گزارش تغییرات انجام نشد.'
  } finally {
    loading.value = false
  }
}

const applyFilters = () => { page.value = 1; loadLogs() }
const goToPage = nextPage => { page.value = nextPage; loadLogs() }

onMounted(loadLogs)
</script>

<style scoped>
.audit-page { direction: rtl; padding: 24px; color: #172033; }
.audit-header { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 22px; }
.audit-header h1 { margin: 4px 0; font-size: 1.6rem; font-weight: 800; }
.eyebrow { margin: 0; color: #64748b; font-size: .8rem; }
.subtitle { margin: 6px 0 0; color: #64748b; }
.filters { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; margin-bottom: 16px; padding: 16px; background: white; border: 1px solid #e2e8f0; border-radius: 14px; }
.filter-search { flex: 1 1 260px; }
.filters label { display: grid; gap: 5px; color: #475569; font-size: .82rem; }
.filters input[type='date'] { min-height: 38px; padding: 6px 9px; border: 1px solid #cbd5e1; border-radius: 8px; direction: ltr; }
.audit-card { overflow: hidden; background: white; border: 1px solid #e2e8f0; border-radius: 14px; }
.audit-list { display: grid; }
.audit-entry { padding: 18px 20px; border-bottom: 1px solid #e9eef5; }
.entry-main { display: flex; align-items: flex-start; gap: 12px; }
.action-icon { display: grid; width: 38px; height: 38px; flex: 0 0 38px; place-items: center; border-radius: 11px; background: #e2e8f0; color: #334155; }
.action-created { background: #dcfce7; color: #15803d; }
.action-updated { background: #dbeafe; color: #1d4ed8; }
.action-deleted { background: #fee2e2; color: #b91c1c; }
.entry-copy { min-width: 0; flex: 1; }
.entry-title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.contract-number { color: #475569; font-size: .85rem; }
.entry-copy p { margin: 4px 0 8px; color: #334155; }
.entry-meta { display: flex; flex-wrap: wrap; gap: 14px; color: #64748b; font-size: .8rem; }
.entry-meta span { display: inline-flex; align-items: center; gap: 5px; }
.change-details { margin: 14px 0 0 50px; color: #334155; }
.change-details summary { cursor: pointer; color: #1d4ed8; font-size: .88rem; }
.change-list { display: grid; gap: 8px; margin-top: 12px; }
.change-row { display: grid; grid-template-columns: minmax(120px, 180px) 1fr; gap: 12px; padding: 10px; background: #f8fafc; border-radius: 9px; }
.diff-values { display: flex; align-items: center; gap: 9px; min-width: 0; }
.diff-values span { overflow-wrap: anywhere; }
.old-value { color: #b91c1c; }
.new-value { color: #15803d; }
.change-row pre { overflow: auto; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
.pagination { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 18px; color: #64748b; font-size: .86rem; }
.pagination > div { display: flex; align-items: center; gap: 8px; }
.state { padding: 45px 20px; text-align: center; color: #64748b; }
.error-state { color: #b91c1c; }
@media (max-width: 640px) { .audit-page { padding: 14px; } .audit-header { align-items: flex-start; } .change-details { margin-right: 0; margin-left: 0; } .change-row { grid-template-columns: 1fr; gap: 5px; } .pagination { align-items: flex-start; flex-direction: column; } }
</style>
