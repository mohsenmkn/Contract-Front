<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import SignatureEditor from './SignatureEditor.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  party: { type: Object, default: null },
  doc: { type: Object, default: null },
  initialFile: { type: File, default: null },
  uploading: { type: Boolean, default: false },
  error: { type: String, default: '' },
})
const emit = defineEmits(['close', 'submit'])

const dialogEl = ref(null)
const fileInput = ref(null)
const editorRef = ref(null)
const file = ref(props.initialFile)
const previewUrl = ref('')
const localError = ref('')
const preparing = ref(false)

const shownError = computed(() => localError.value || props.error)
const isPdf = computed(() => file.value?.type === 'application/pdf')
const canSubmit = computed(() => {
  if (!file.value || props.uploading || preparing.value) return false
  return props.doc?.editable ? Boolean(editorRef.value?.ready) : true
})
const busy = computed(() => props.uploading || preparing.value)

const isAccepted = (f, accept) => accept.split(',').map((item) => item.trim()).includes(f.type)
const formatSize = (bytes) => {
  const mb = bytes / (1024 * 1024)
  return mb >= 1
      ? `${mb.toLocaleString('fa-IR', { maximumFractionDigits: 1 })} مگابایت`
      : `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('fa-IR')} کیلوبایت`
}

/* ───────── باز و بسته‌شدن ───────── */
watch(() => props.open, async (isOpen) => {
  if (isOpen) {
    file.value = props.initialFile
    localError.value = ''
  }
  await nextTick()
  const el = dialogEl.value
  if (!el) return
  if (isOpen && !el.open) el.showModal()
  if (!isOpen && el.open) el.close()
  if (!isOpen) file.value = null
})

watch(() => props.initialFile, (next) => { if (props.open) file.value = next })

// آدرس پیش‌نمایش فقط برای مدارک غیرقابل‌ویرایش؛ ویرایشگر امضا خودش فایل را می‌خواند
watch(file, (next) => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = next && !props.doc?.editable ? URL.createObjectURL(next) : ''
}, { immediate: true })

onBeforeUnmount(() => { if (previewUrl.value) URL.revokeObjectURL(previewUrl.value) })

function requestClose() {
  if (busy.value) return
  emit('close')
}

/* ───────── انتخاب فایل جدید ───────── */
function pickAnother() { fileInput.value?.click() }

function onPick(event) {
  const picked = event.target.files?.[0]
  event.target.value = ''
  if (!picked) return
  if (!isAccepted(picked, props.doc.accept)) {
    localError.value = `فقط فایل‌های ${props.doc.acceptLabel} پذیرفته می‌شود.`
    return
  }
  localError.value = ''
  file.value = picked
}

/* ───────── ثبت ───────── */
async function submit() {
  if (!canSubmit.value) return
  localError.value = ''
  preparing.value = true
  try {
    const output = props.doc.editable ? await editorRef.value.exportFile() : file.value
    emit('submit', output)
  } catch {
    localError.value = 'آماده‌سازی تصویر انجام نشد. دوباره تلاش کنید.'
  } finally {
    preparing.value = false
  }
}
</script>

<template>
  <dialog ref="dialogEl" class="doc-dialog" dir="rtl" aria-labelledby="doc-dialog-title" @cancel.prevent="requestClose">
    <div v-if="open && doc" class="dialog-shell">
      <header class="dialog-head">
        <span class="head-icon" aria-hidden="true"><i :class="doc.icon" /></span>
        <div class="head-copy">
          <h2 id="doc-dialog-title">بارگذاری {{ doc.title }}</h2>
          <p>{{ party?.name }}</p>
        </div>
        <button type="button" class="icon-btn" aria-label="بستن" :disabled="busy" @click="requestClose"><i class="pi pi-times" /></button>
      </header>

      <div class="dialog-body">
        <p v-if="shownError" class="error-box" role="alert"><i class="pi pi-exclamation-circle" />{{ shownError }}</p>

        <div v-if="file" class="file-bar">
          <i :class="isPdf ? 'pi pi-file-pdf' : 'pi pi-image'" aria-hidden="true" />
          <span class="file-name" dir="ltr">{{ file.name }}</span>
          <span class="file-size">{{ formatSize(file.size) }}</span>
          <button type="button" class="link-btn" :disabled="busy" @click="pickAnother"><i class="pi pi-sync" aria-hidden="true" /> تغییر فایل</button>
        </div>

        <SignatureEditor v-if="file && doc.editable" ref="editorRef" :file="file" />

        <div v-else-if="file" class="preview">
          <iframe v-if="isPdf" :src="previewUrl" title="پیش‌نمایش PDF" class="preview-pdf" />
          <img v-else :src="previewUrl" alt="پیش‌نمایش فایل انتخاب‌شده" class="preview-img" />
        </div>

        <p v-if="doc.editable" class="tip"><i class="pi pi-info-circle" aria-hidden="true" /> پیش از ثبت می‌توانید پس‌زمینه را حذف، امضا را پررنگ و تصویر را برش بزنید. اگر ویرایشی انجام ندهید، همان فایل اصلی ثبت می‌شود.</p>
      </div>

      <footer class="dialog-foot">
        <button type="button" class="btn btn-ghost" :disabled="busy" @click="requestClose">انصراف</button>
        <button type="button" class="btn btn-primary" :disabled="!canSubmit" @click="submit">
          <i :class="busy ? 'pi pi-spin pi-spinner' : 'pi pi-check'" aria-hidden="true" />
          {{ uploading ? 'در حال ثبت…' : preparing ? 'در حال آماده‌سازی…' : doc.editable ? 'تأیید و ثبت امضا' : 'ثبت مدرک' }}
        </button>
      </footer>

      <input ref="fileInput" type="file" hidden :accept="doc.accept" @change="onPick" />
    </div>
  </dialog>
</template>

<style scoped>
.doc-dialog {
  --ink: #172033;
  --muted: #64748b;
  --line: #e2e8f0;
  --brand: #2563eb;
  --brand-dark: #1d4ed8;
  --brand-soft: #eff6ff;

  width: min(980px, 96vw);
  max-height: 94dvh;
  padding: 0;
  border: 0;
  border-radius: 16px;
  color: var(--ink);
  background: #fff;
  box-shadow: 0 24px 64px rgba(15, 23, 42, .3);
  overflow: hidden;
}
.doc-dialog::backdrop { background: rgba(15, 23, 42, .55); backdrop-filter: blur(2px); }
.doc-dialog[open] { display: block; }

.dialog-shell { display: flex; flex-direction: column; max-height: 94dvh; }
.dialog-head { display: flex; align-items: center; gap: 14px; padding: 16px 22px; border-bottom: 1px solid var(--line); }
.head-icon { display: grid; place-items: center; flex: 0 0 42px; width: 42px; height: 42px; border-radius: 12px; color: var(--brand); background: var(--brand-soft); font-size: 17px; }
.head-copy { flex: 1; min-width: 0; }
.head-copy h2 { margin: 0; font-size: 16px; font-weight: 800; }
.head-copy p { margin: 3px 0 0; overflow: hidden; color: var(--muted); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.icon-btn { display: grid; place-items: center; width: 34px; height: 34px; border: 0; border-radius: 9px; color: var(--muted); background: transparent; cursor: pointer; }
.icon-btn:hover:not(:disabled) { color: var(--ink); background: #f1f5f9; }
.icon-btn:disabled { opacity: .5; cursor: default; }

.dialog-body { display: grid; gap: 14px; padding: 18px 22px; overflow-y: auto; }
.error-box { display: flex; align-items: center; gap: 8px; margin: 0; padding: 10px 14px; border-radius: 10px; color: #b91c1c; background: #fef2f2; font-size: 13px; }

.file-bar { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border: 1px solid var(--line); border-radius: 10px; background: #f8fafc; font-size: 13px; }
.file-bar > i { color: var(--brand); }
.file-name { flex: 1; min-width: 0; overflow: hidden; text-align: right; text-overflow: ellipsis; white-space: nowrap; }
.file-size { color: var(--muted); font-size: 12px; white-space: nowrap; }
.link-btn { display: inline-flex; align-items: center; gap: 5px; border: 0; padding: 0; color: var(--brand-dark); background: none; font: inherit; font-size: 12.5px; cursor: pointer; white-space: nowrap; }
.link-btn:disabled { color: #94a3b8; cursor: default; }
.link-btn:not(:disabled):hover { text-decoration: underline; }

.preview { display: grid; place-items: center; min-height: 260px; padding: 12px; border: 1px solid var(--line); border-radius: 12px; background: #f1f5f9; }
.preview-img { display: block; max-width: 100%; max-height: 60dvh; border-radius: 8px; background: #fff; object-fit: contain; }
.preview-pdf { width: 100%; height: 60dvh; border: 0; border-radius: 8px; background: #fff; }

.tip { display: flex; align-items: flex-start; gap: 8px; margin: 0; color: var(--muted); font-size: 12.5px; line-height: 1.9; }
.tip i { margin-top: 5px; color: var(--brand); }

.dialog-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 14px 22px; border-top: 1px solid var(--line); background: #f8fafc; }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 40px; padding: 8px 18px; border: 0; border-radius: 10px; font: inherit; font-size: 13.5px; cursor: pointer; }
.btn:disabled { opacity: .55; cursor: not-allowed; }
.btn-primary { color: #fff; background: var(--brand); }
.btn-primary:not(:disabled):hover { background: var(--brand-dark); }
.btn-ghost { color: var(--muted); background: transparent; }
.btn-ghost:not(:disabled):hover { background: #e2e8f0; }

.icon-btn:focus-visible, .link-btn:focus-visible, .btn:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }

@media (max-width: 640px) {
  .doc-dialog { width: 100vw; max-height: 100dvh; border-radius: 0; }
  .dialog-shell { max-height: 100dvh; }
  .dialog-head, .dialog-body, .dialog-foot { padding-inline: 14px; }
  .file-bar { flex-wrap: wrap; }
}
</style>