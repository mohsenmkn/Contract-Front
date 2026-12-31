<script setup>
import { ref, computed, onMounted } from 'vue'
import api from '@/api/axios'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import MinuteEditor from '@/components/MinuteEditor.vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Tag from 'primevue/tag'
import { showToast } from '@/plugins/toast'

const categories = [
  { label: 'ساعتی', value: 'hourly' },
  { label: 'تناژی', value: 'tonnage' },
  { label: 'تناژی-ساعتی', value: 'tonnage_hourly' },
  { label: '-', value: '-' },
]
const filterOptions = [{ label: 'همه', value: 'all' }, ...categories]
const emptyForm = () => ({ title: '', contract_category: 'hourly', content: '' })

const rows = ref([])
const loading = ref(false)
const saving = ref(false)
const submitted = ref(false)
const editing = ref(null)
const form = ref(emptyForm())
const search = ref('')
const filter = ref('all')
const deleteTarget = ref(null)
const deleteDialog = ref(false)
const wide = ref(false) // حالت تمام‌عرض: فهرست پنهان و فرم کل عرض صفحه را می‌گیرد

const categoryLabel = v => categories.find(category => category.value === v)?.label || v

// متن را از HTML بیرون می‌کشد (برای پیش‌نمایش و اعتبارسنجی)
const plainText = html => {
  if (!html) return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
}

// مینوت‌های قدیمی که متن ساده‌اند را برای ویرایشگر به HTML تبدیل می‌کند
const toHtml = content => {
  if (!content) return ''
  if (/<\/?[a-z][\s\S]*>/i.test(content)) return content
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return content.split(/\r?\n/).map(l => `<p>${esc(l) || '<br>'}</p>`).join('')
}

const titleInvalid = computed(() => submitted.value && !form.value.title.trim())
const contentInvalid = computed(() => submitted.value && !plainText(form.value.content))

const filteredRows = computed(() => {
  const q = search.value.trim()
  return rows.value.filter(r =>
      (filter.value === 'all' || r.contract_category === filter.value) &&
      (!q || r.title.includes(q) || plainText(r.content).includes(q))
  )
})

const load = async () => {
  loading.value = true
  try {
    const { data } = await api.get('/contract-minutes')
    rows.value = data.data || []
  } catch {
    showToast({ severity: 'error', summary: 'خطا', detail: 'دریافت فهرست مینوت‌ها انجام نشد.' })
  } finally {
    loading.value = false
  }
}

const reset = () => {
  editing.value = null
  form.value = emptyForm()
  submitted.value = false
}

const edit = row => {
  editing.value = row.id
  submitted.value = false
  form.value = {
    title: row.title,
    contract_category: row.contract_category,
    content: toHtml(row.content),
  }
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const save = async () => {
  submitted.value = true
  if (titleInvalid.value || contentInvalid.value) return
  saving.value = true
  const payload = { ...form.value, title: form.value.title.trim() }
  try {
    editing.value
        ? await api.put(`/contract-minutes/${editing.value}`, payload)
        : await api.post('/contract-minutes', payload)
    reset()
    await load()
    showToast({ severity: 'success', summary: 'موفق', detail: 'مینوت ذخیره شد.' })
  } catch {
    showToast({ severity: 'error', summary: 'خطا', detail: 'ذخیره مینوت انجام نشد.' })
  } finally {
    saving.value = false
  }
}

const askRemove = row => {
  deleteTarget.value = row
  deleteDialog.value = true
}

const confirmRemove = async () => {
  const row = deleteTarget.value
  if (!row) return
  try {
    await api.delete(`/contract-minutes/${row.id}`)
    if (editing.value === row.id) reset()
    deleteDialog.value = false
    await load()
    showToast({ severity: 'success', summary: 'موفق', detail: 'مینوت حذف شد.' })
  } catch {
    showToast({ severity: 'error', summary: 'خطا', detail: 'حذف مینوت انجام نشد.' })
  }
}

onMounted(load)
</script>

<template>
  <main class="mx-auto max-w-[112rem] space-y-6 p-4 md:p-6" dir="rtl">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">مینوت‌های قرارداد</h1>
        <p class="mt-1 text-sm text-slate-500">متن‌های آماده‌ای که هنگام تنظیم قرارداد، بر اساس نوع قرارداد انتخاب می‌شوند.</p>
      </div>
      <Button v-if="editing" icon="pi pi-plus" label="مینوت جدید" severity="secondary" outlined @click="reset" />
    </header>

    <div class="grid items-start gap-6" :class="wide ? 'grid-cols-1' : 'lg:grid-cols-[19rem_1fr]'">
      <!-- فهرست مینوت‌ها -->
      <section v-show="!wide" class="space-y-3 lg:sticky lg:top-4">
        <InputText v-model="search" class="w-full" placeholder="جستجو در عنوان و متن…" />
        <SelectButton v-model="filter" :options="filterOptions" option-label="label" option-value="value" :allow-empty="false" class="w-full" />

        <p v-if="loading" class="py-8 text-center text-sm text-slate-500">در حال بارگذاری…</p>

        <div v-else-if="!filteredRows.length" class="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p class="font-medium text-slate-700">{{ rows.length ? 'مینوتی با این جستجو پیدا نشد' : 'هنوز مینوتی ثبت نشده' }}</p>
          <p class="mt-1 text-sm text-slate-500">{{ rows.length ? 'عبارت یا نوع قرارداد را تغییر دهید.' : 'اولین مینوت را از فرم کنار بنویسید.' }}</p>
        </div>

        <ul v-else class="max-h-[70vh] space-y-2 overflow-y-auto pl-1">
          <li
              v-for="row in filteredRows"
              :key="row.id"
              class="group rounded-xl border bg-white p-3 transition-colors"
              :class="editing === row.id ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-slate-200 hover:border-slate-400'"
          >
            <button type="button" class="block w-full text-right" @click="edit(row)">
              <div class="flex items-start justify-between gap-2">
                <strong class="text-slate-900">{{ row.title }}</strong>
                <Tag :value="categoryLabel(row.contract_category)" :severity="row.contract_category === 'tonnage' ? 'warn' : 'info'" />
              </div>
              <p class="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">{{ plainText(row.content) }}</p>
            </button>
            <div class="mt-2 flex gap-1 border-t border-slate-100 pt-2">
              <Button icon="pi pi-pencil" label="ویرایش" size="small" text @click="edit(row)" />
              <Button icon="pi pi-trash" label="حذف" size="small" text severity="danger" @click="askRemove(row)" />
            </div>
          </li>
        </ul>
      </section>

      <!-- فرم ثبت / ویرایش -->
      <form class="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 md:p-6" novalidate @submit.prevent="save">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-semibold text-slate-900">{{ editing ? 'ویرایش مینوت' : 'مینوت جدید' }}</h2>
          <div class="flex items-center gap-2">
            <Tag v-if="editing" value="در حال ویرایش" severity="secondary" />
            <Button
                type="button"
                size="small"
                severity="secondary"
                outlined
                :icon="wide ? 'pi pi-window-minimize' : 'pi pi-window-maximize'"
                :label="wide ? 'نمایش فهرست' : 'تمام‌عرض'"
                @click="wide = !wide"
            />
          </div>
        </div>

        <div class="grid gap-4 md:grid-cols-[1fr_12rem]">
          <div class="flex flex-col gap-1.5">
            <label for="minute-title" class="text-sm font-medium text-slate-700">عنوان</label>
            <InputText id="minute-title" v-model="form.title" placeholder="مثلاً مینوت قرارداد اجاره ماشین‌آلات" :invalid="titleInvalid" />
            <small v-if="titleInvalid" class="text-red-600">عنوان را وارد کنید.</small>
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="minute-category" class="text-sm font-medium text-slate-700">نوع قرارداد</label>
            <Select id="minute-category" v-model="form.contract_category" :options="categories" option-label="label" option-value="value" />
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-sm font-medium text-slate-700">متن مینوت</label>
          <MinuteEditor v-model="form.content" :invalid="contentInvalid" />
          <div v-pre class="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs leading-6 text-blue-900">
            برای پر شدن خودکار اطلاعات هنگام افزودن مینوت به قرارداد، از این جای‌نگهدارها استفاده کنید:
            <code dir="ltr">{{contractor_name}}</code> نام پیمانکار،
            <code dir="ltr">{{start_date}}</code> تاریخ شروع،
            <code dir="ltr">{{end_date}}</code> تاریخ پایان،
            <code dir="ltr">{{contract_number}}</code> شماره قرارداد،
            <code dir="ltr">{{subject}}</code> موضوع،
            <code dir="ltr">{{duration_months}}</code> مدت به ماه،
            <code dir="ltr">{{contract_type}}</code> نوع قرارداد،
            <code dir="ltr">{{national_id}}</code> شماره ملی،
            <code dir="ltr">{{address}}</code> آدرس،
            <code dir="ltr">{{phone}}</code> تلفن،
            <code dir="ltr">{{device_count}}</code> جمع تعداد دستگاه‌ها،
            <code dir="ltr">{{work_hours}}</code> جمع ساعت کار روزانه همه دستگاه‌ها،
            <code dir="ltr">{{monthly_hours}}</code> جمع ساعت کار ماهانه،
            <code dir="ltr">{{employer_contract_number}}</code> شماره قرارداد کارفرمایی و <code dir="ltr">{{contract_total_amount}}</code> جمع مبلغ کل.
            شکل فارسی مانند <code dir="ltr">{{نام_پیمانکار}}</code> نیز پشتیبانی می‌شود.
            برای جدول دستگاه‌ها، در یک ردیف از جدول مینوت، ابتدای ردیف <code dir="ltr">{{#devices}}</code> و انتهای آن <code dir="ltr">{{/devices}}</code> بگذارید؛ همان ردیف برای هر دستگاه تکرار می‌شود.
            متغیرهای ردیف: <code dir="ltr">{{row_number}}</code> ردیف، <code dir="ltr">{{device_type}}</code> نوع دستگاه، <code dir="ltr">{{operation_type}}</code> نوع عملیات، <code dir="ltr">{{shift_hours}}</code> کارکرد روزانه، <code dir="ltr">{{monthly_hours}}</code> کارکرد ماهانه، <code dir="ltr">{{hourly_rate}}</code> مبلغ هر ساعت، <code dir="ltr">{{monthly_amount}}</code> مبلغ ماهانه و <code dir="ltr">{{total_amount}}</code> مبلغ کل قرارداد.
          </div>
          <small v-if="contentInvalid" class="text-red-600">متن مینوت را وارد کنید.</small>
        </div>

        <div class="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <Button type="submit" icon="pi pi-check" :label="editing ? 'ذخیره تغییرات' : 'ثبت مینوت'" :loading="saving" />
          <Button v-if="editing" type="button" label="انصراف" severity="secondary" outlined :disabled="saving" @click="reset" />
        </div>
      </form>
    </div>

    <Dialog v-model:visible="deleteDialog" modal header="حذف مینوت" :style="{ width: '26rem' }" dir="rtl">
      <p class="leading-7 text-slate-700">
        مینوت «{{ deleteTarget?.title }}» حذف شود؟ این کار قابل بازگشت نیست.
      </p>
      <template #footer>
        <Button label="انصراف" severity="secondary" text @click="deleteDialog = false" />
        <Button label="حذف مینوت" severity="danger" @click="confirmRemove" />
      </template>
    </Dialog>
  </main>
</template>
