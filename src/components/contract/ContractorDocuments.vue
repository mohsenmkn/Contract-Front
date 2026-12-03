<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import api from '@/api/axios'
import { useAuthStore } from '@/stores/auth'
import ContractorDocumentDialog from './ContractorDocumentDialog.vue'

const auth = useAuthStore()
const router = useRouter()

/* ───────── انواع مدرک ───────── */
const documents = [
  {
    id: 'signature_certificate',
    title: 'تصویر گواهی امضا',
    hint: 'گواهی دریافت‌شده از دفترخانه؛ تصویر یا PDF',
    accept: 'image/jpeg,image/png,application/pdf',
    acceptLabel: 'JPG، PNG یا PDF',
    icon: 'pi pi-file-pdf',
    editable: false,
  },
  {
    id: 'signature_image',
    title: 'تصویر امضا',
    hint: 'تصویر واضح امضا؛ PNG یا JPEG. پیش از ثبت می‌توانید پس‌زمینه را حذف، امضا را پررنگ و تصویر را برش بزنید.',
    accept: 'image/jpeg,image/png',
    acceptLabel: 'JPG یا PNG',
    icon: 'pi pi-pencil',
    editable: true,
  },
]

/* ───────── وضعیت ───────── */
const loading = ref(true)
const error = ref('')
const status = ref({ signature_certificate: false, signature_image: false, complete: false })
const redirecting = ref(false)
const dragId = ref('')

const fileInput = ref(null)
let pendingDoc = null

const uploadDoc = ref(null)
const uploadFile = ref(null)
const uploading = ref(false)
const uploadError = ref('')

const complete = computed(() => status.value.complete)
const doneCount = computed(() => documents.filter((doc) => status.value[doc.id]).length)
const fa = (value) => Number(value).toLocaleString('fa-IR')
const isAccepted = (file, doc) => doc.accept.split(',').includes(file.type)

/* ───────── وضعیت مدارک (همان منطق قبلی) ───────── */
function applyStatus(data) {
  status.value = {
    signature_certificate: Boolean(data?.signature_certificate),
    signature_image: Boolean(data?.signature_image),
    complete: Boolean(data?.complete),
  }
  auth.contractorDocumentsStatus = status.value
  auth.contractorDocumentsComplete = status.value.complete
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    if (auth.contractorDocumentsStatus) {
      applyStatus(auth.contractorDocumentsStatus)
    } else {
      const { data } = await api.get('/contractor-documents/me')
      applyStatus(data.data)
    }
  } catch (e) {
    error.value = e.response?.data?.message || 'وضعیت مدارک دریافت نشد. دوباره تلاش کنید.'
  } finally {
    loading.value = false
  }
}

/* ───────── انتخاب فایل ───────── */
function chooseFile(doc) {
  pendingDoc = doc
  if (!fileInput.value) return
  fileInput.value.accept = doc.accept
  fileInput.value.click()
}

function onFileChosen(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (file && pendingDoc) startUpload(pendingDoc, file)
}

function onDrop(event, doc) {
  dragId.value = ''
  const file = event.dataTransfer?.files?.[0]
  if (file) startUpload(doc, file)
}

function startUpload(doc, file) {
  if (!isAccepted(file, doc)) {
    error.value = `برای «${doc.title}» فقط فایل‌های ${doc.acceptLabel} پذیرفته می‌شود.`
    return
  }
  error.value = ''
  uploadError.value = ''
  uploadFile.value = file
  uploadDoc.value = doc
}

function closeUpload() {
  if (uploading.value) return
  uploadDoc.value = null
  uploadFile.value = null
  uploadError.value = ''
}

/* ───────── ثبت مدرک ───────── */
async function submitUpload(file) {
  const doc = uploadDoc.value
  if (!doc) return
  uploading.value = true
  uploadError.value = ''
  const form = new FormData()
  form.append('document', doc.id)
  form.append('file', file)
  try {
    const { data } = await api.post('/contractor-documents/me', form)
    applyStatus(data.data)
    uploading.value = false
    closeUpload()
    if (complete.value) await goToContracts(true)
  } catch (e) {
    uploadError.value = e.response?.data?.message || 'بارگذاری مدرک انجام نشد.'
  } finally {
    uploading.value = false
  }
}

async function goToContracts(withDelay = false) {
  redirecting.value = true
  if (withDelay) await new Promise((resolve) => setTimeout(resolve, 1200))
  await router.replace({ name: 'contractor.contracts' })
}

async function logout() {
  await auth.logout()
  await router.replace({ name: 'contractor.login' })
}

onMounted(load)
</script>

<template>
  <main class="setup-page" dir="rtl">
    <section class="setup-card">
      <header class="setup-head">
        <div class="head-main">
          <span class="head-icon" aria-hidden="true"><i class="pi pi-id-card" /></span>
          <div>
            <h1>تکمیل مدارک پیمانکار</h1>
            <p>برای ورود به قراردادها، هر دو مدرک زیر را بارگذاری کنید.</p>
          </div>
        </div>
        <button type="button" class="btn btn-ghost" @click="logout"><i class="pi pi-sign-out" aria-hidden="true" /> خروج</button>
      </header>

      <div v-if="!loading" class="progress" role="status" aria-live="polite">
        <div class="progress-text">
          <span>پیشرفت تکمیل مدارک</span>
          <b>{{ fa(doneCount) }} از {{ fa(documents.length) }}</b>
        </div>
        <div class="progress-track" aria-hidden="true"><div class="progress-fill" :style="{ width: `${(doneCount / documents.length) * 100}%` }" /></div>
      </div>

      <div v-if="error" class="banner banner-error" role="alert">
        <i class="pi pi-exclamation-circle" aria-hidden="true" />
        <span>{{ error }}</span>
        <button type="button" class="banner-close" aria-label="بستن پیام" @click="error = ''"><i class="pi pi-times" /></button>
      </div>

      <div v-if="loading" class="skeletons" aria-busy="true" aria-label="در حال بررسی مدارک">
        <span v-for="n in 2" :key="n" class="skeleton" />
      </div>

      <template v-else>
        <div v-if="complete" class="banner banner-ok" role="status">
          <i class="pi pi-check-circle" aria-hidden="true" />
          <span>مدارک شما کامل است{{ redirecting ? '؛ در حال انتقال به قراردادها…' : '.' }}</span>
          <button v-if="!redirecting" type="button" class="btn btn-solid" @click="goToContracts()">ورود به قراردادها <i class="pi pi-arrow-left" aria-hidden="true" /></button>
        </div>

        <div class="doc-list">
          <article
              v-for="(item, index) in documents"
              :key="item.id"
              class="doc-card"
              :class="{ done: status[item.id], dragging: dragId === item.id }"
              @dragover.prevent="dragId = item.id"
              @dragleave="dragId = ''"
              @drop.prevent="onDrop($event, item)"
          >
            <div class="doc-head">
              <span class="doc-no" aria-hidden="true">
                <i v-if="status[item.id]" class="pi pi-check" />
                <template v-else>{{ fa(index + 1) }}</template>
              </span>
              <div class="doc-copy">
                <h2>{{ item.title }}</h2>
                <p>{{ item.hint }}</p>
              </div>
              <span class="badge" :class="status[item.id] ? 'badge-ok' : 'badge-wait'">{{ status[item.id] ? 'بارگذاری شده' : 'بارگذاری نشده' }}</span>
            </div>

            <button v-if="!status[item.id]" type="button" class="drop-zone" :disabled="redirecting" @click="chooseFile(item)">
              <i class="pi pi-upload" aria-hidden="true" />
              <span>انتخاب فایل یا رها کردن اینجا</span>
              <small>{{ item.acceptLabel }}</small>
            </button>
            <div v-else class="done-row">
              <span><i class="pi pi-check-circle" aria-hidden="true" /> این مدرک ثبت شده است.</span>
              <button type="button" class="btn btn-soft" :disabled="redirecting" @click="chooseFile(item)"><i class="pi pi-sync" aria-hidden="true" /> جایگزینی مدرک</button>
            </div>
          </article>
        </div>
      </template>
    </section>

    <input ref="fileInput" type="file" hidden @change="onFileChosen" />

    <ContractorDocumentDialog
        :open="Boolean(uploadDoc)"
        :party="null"
        :doc="uploadDoc"
        :initial-file="uploadFile"
        :uploading="uploading"
        :error="uploadError"
        @close="closeUpload"
        @submit="submitUpload"
    />
  </main>
</template>

<style scoped>
.setup-page {
  --ink: #172033;
  --muted: #64748b;
  --line: #e2e8f0;
  --line-strong: #cbd5e1;
  --bg-soft: #f8fafc;
  --brand: #2563eb;
  --brand-dark: #1d4ed8;
  --brand-soft: #eff6ff;
  --ok: #166534;
  --ok-soft: #f0fdf4;
  --ok-line: #86efac;
  --warn: #92400e;
  --warn-soft: #fffbeb;

  min-height: 100dvh;
  padding: 24px 16px;
  color: var(--ink);
  background: linear-gradient(180deg, #f1f5f9, #f8fafc);
}
.setup-card { display: grid; gap: 18px; max-width: 780px; margin: 0 auto; padding: 26px; border: 1px solid var(--line); border-radius: 20px; background: #fff; box-shadow: 0 8px 28px rgba(15, 23, 42, .06); }

/* ═══════ سربرگ ═══════ */
.setup-head { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
.head-main { display: flex; align-items: center; gap: 14px; }
.head-icon { display: grid; place-items: center; flex: 0 0 48px; width: 48px; height: 48px; border-radius: 14px; color: #fff; background: linear-gradient(135deg, var(--brand), var(--brand-dark)); font-size: 20px; }
.setup-head h1 { margin: 0; font-size: 21px; font-weight: 800; }
.setup-head p { margin: 4px 0 0; color: var(--muted); font-size: 13px; line-height: 1.9; }

/* ═══════ پیشرفت ═══════ */
.progress { display: grid; gap: 8px; padding: 14px 16px; border-radius: 12px; background: var(--bg-soft); }
.progress-text { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: var(--muted); }
.progress-text b { color: var(--ink); font-variant-numeric: tabular-nums; }
.progress-track { height: 8px; overflow: hidden; border-radius: 999px; background: var(--line); }
.progress-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--brand), #16a34a); transition: width .4s ease; }

/* ═══════ پیام‌ها ═══════ */
.banner { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 12px; font-size: 13px; }
.banner span { flex: 1; }
.banner-error { color: #b91c1c; background: #fef2f2; }
.banner-ok { color: var(--ok); background: var(--ok-soft); border: 1px solid var(--ok-line); }
.banner-close { display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 8px; color: inherit; background: transparent; cursor: pointer; }
.banner-close:hover { background: rgba(15, 23, 42, .08); }

/* ═══════ کارت مدارک ═══════ */
.doc-list { display: grid; gap: 14px; }
.doc-card { display: grid; gap: 14px; padding: 18px; border: 1px solid var(--line); border-radius: 14px; background: var(--bg-soft); transition: border-color .15s, background-color .15s; }
.doc-card.done { border-color: var(--ok-line); background: #fbfefc; }
.doc-card.dragging { border-color: var(--brand); background: var(--brand-soft); }
.doc-head { display: flex; align-items: flex-start; gap: 12px; }
.doc-no { display: grid; place-items: center; flex: 0 0 34px; width: 34px; height: 34px; border-radius: 50%; color: var(--brand-dark); background: var(--brand-soft); font-size: 14px; font-weight: 800; }
.doc-card.done .doc-no { color: #fff; background: #16a34a; }
.doc-copy { flex: 1; min-width: 0; }
.doc-copy h2 { margin: 0; font-size: 15px; font-weight: 800; }
.doc-copy p { margin: 4px 0 0; color: var(--muted); font-size: 12.5px; line-height: 1.9; }
.badge { padding: 4px 11px; border-radius: 999px; font-size: 12px; white-space: nowrap; }
.badge-ok { color: var(--ok); background: var(--ok-soft); }
.badge-wait { color: var(--warn); background: var(--warn-soft); }

.drop-zone { display: grid; justify-items: center; gap: 4px; padding: 22px 12px; border: 2px dashed var(--line-strong); border-radius: 12px; color: var(--muted); background: #fff; font: inherit; font-size: 13.5px; cursor: pointer; transition: border-color .15s, color .15s, background-color .15s; }
.drop-zone i { font-size: 24px; color: var(--brand); }
.drop-zone small { font-size: 11.5px; }
.drop-zone:hover:not(:disabled), .doc-card.dragging .drop-zone { border-color: var(--brand); color: var(--brand-dark); background: var(--brand-soft); }
.drop-zone:disabled { cursor: default; opacity: .6; }

.done-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; color: var(--ok); font-size: 13px; }
.done-row i { margin-inline-end: 4px; }

.btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 38px; padding: 7px 16px; border: 0; border-radius: 10px; font: inherit; font-size: 13px; cursor: pointer; transition: background-color .15s; }
.btn:disabled { opacity: .6; cursor: default; }
.btn-solid { color: #fff; background: var(--brand); }
.btn-solid:hover { background: var(--brand-dark); }
.btn-soft { color: var(--brand-dark); background: #dbeafe; }
.btn-soft:not(:disabled):hover { background: #bfdbfe; }
.btn-ghost { color: var(--muted); background: transparent; border: 1px solid var(--line-strong); }
.btn-ghost:hover { color: var(--ink); background: #f1f5f9; }

.skeletons { display: grid; gap: 14px; }
.skeleton { height: 150px; border-radius: 14px; background: linear-gradient(90deg, #f1f5f9, #e8edf3, #f1f5f9); background-size: 200% 100%; animation: shimmer 1.4s infinite linear; }
@keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }

.btn:focus-visible, .drop-zone:focus-visible, .banner-close:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .skeleton { animation: none; } .progress-fill, .doc-card, .drop-zone, .btn { transition: none; } }

@media (max-width: 600px) {
  .setup-page { padding: 12px 10px; }
  .setup-card { padding: 16px; border-radius: 16px; }
  .setup-head { align-items: flex-start; flex-direction: column; }
  .doc-head { flex-wrap: wrap; }
  .badge { margin-inline-start: auto; }
}
</style>