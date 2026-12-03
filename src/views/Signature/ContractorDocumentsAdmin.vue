<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import api from '@/api/axios'

const DOCS = [
  { id: 'signature_certificate', title: 'گواهی امضای دفترخانه', hint: 'تصویر یا PDF گواهی امضا که از دفترخانه گرفته‌اید', accept: 'image/jpeg,image/png,application/pdf', icon: '📜' },
  { id: 'signature_image', title: 'تصویر امضا', hint: 'تصویر امضا؛ پس‌زمینه به‌صورت خودکار حذف می‌شود', accept: 'image/jpeg,image/png', icon: '✍️' },
]
const INKS = [{ id: 'original', label: 'اصلی' }, { id: 'black', label: 'مشکی' }, { id: 'blue', label: 'آبی' }]
const SIZES = [{ v: 0, t: 'اصلی' }, { v: 2000, t: '۲۰۰۰' }, { v: 1400, t: '۱۴۰۰' }, { v: 1000, t: '۱۰۰۰' }, { v: 800, t: '۸۰۰' }]
const HANDLES = [
  { m: 'lt', cls: 'left-0 top-0 cursor-nwse-resize rounded-br-md' },
  { m: 'rt', cls: 'right-0 top-0 cursor-nesw-resize rounded-bl-md' },
  { m: 'lb', cls: 'bottom-0 left-0 cursor-nesw-resize rounded-tr-md' },
  { m: 'rb', cls: 'bottom-0 right-0 cursor-nwse-resize rounded-tl-md' },
]
const MAX_MB = 8 // با محدودیت سمت سرور هماهنگ کنید

const parties = ref([])
const loading = ref(true)
const error = ref('')
const success = ref('')
const search = ref('')
const filter = ref('all')

const dialog = reactive({ open: false, party: null, doc: null, step: 'pick', file: null, previewUrl: '', isPdf: false, saving: false, busy: false, err: '', dragging: false })
const ed = reactive({ removeBg: true, threshold: 200, boldness: 35, thickness: 0, ink: 'original' })
const crop = reactive({ x: 0, y: 0, w: 1, h: 1 })
const outSize = ref(0)
const finalDims = ref({ w: 0, h: 0 })
const viewRef = ref(null)
const stageBox = ref(null)
const finalUrl = ref('')

let srcCanvas = null
let procCanvas = null
let finalCanvas = null
let raf = 0
let finalTimer = 0
let drag = null
let toastTimer = 0

const fa = (n) => Number(n).toLocaleString('fa-IR')
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const isSig = computed(() => dialog.doc?.id === 'signature_image')
const hasEdit = computed(() => isSig.value || !dialog.isPdf)
const steps = computed(() => (hasEdit.value ? ['انتخاب فایل', 'ویرایش', 'پیش‌نمایش و تایید'] : ['انتخاب فایل', 'پیش‌نمایش و تایید']))
const stepIndex = computed(() => {
  const order = hasEdit.value ? ['pick', 'edit', 'review'] : ['pick', 'review']
  return order.indexOf(dialog.step)
})

const countDocs = (p) => DOCS.filter((d) => p.documents?.[d.id]).length
const stats = computed(() => ({
  complete: parties.value.filter((p) => countDocs(p) === DOCS.length).length,
  incomplete: parties.value.filter((p) => countDocs(p) < DOCS.length).length,
}))
const filtered = computed(() => {
  const q = search.value.trim()
  return parties.value.filter((p) => {
    const done = countDocs(p) === DOCS.length
    if (filter.value === 'complete' && !done) return false
    if (filter.value === 'incomplete' && done) return false
    return !q || (p.name || '').includes(q) || (p.phone || '').includes(q)
  })
})

function flash(msg) {
  success.value = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (success.value = ''), 4000)
}

async function load(silent = false) {
  if (!silent) loading.value = true
  try { parties.value = (await api.get('/contractor-documents/contractors')).data.data || [] }
  catch (e) { error.value = e.response?.data?.message || 'فهرست پیمانکاران دریافت نشد.' }
  finally { loading.value = false }
}

async function download(party, kind) {
  try {
    const { data } = await api.get(`/contractor-documents/contractors/${party.id}/${kind}`, { responseType: 'blob' })
    const url = URL.createObjectURL(data)
    const extension = data.type === 'application/pdf' ? 'pdf' : data.type === 'image/jpeg' ? 'jpg' : 'png'
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${party.id}-${kind}.${extension}`; anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (e) { error.value = e.response?.data?.message || 'دریافت فایل انجام نشد.' }
}

/* ---------- پنجره بارگذاری ---------- */
function openDialog(party, doc) {
  resetDialog()
  Object.assign(dialog, { open: true, party, doc, step: 'pick' })
}
function resetDialog() {
  if (dialog.previewUrl) URL.revokeObjectURL(dialog.previewUrl)
  Object.assign(dialog, { open: false, step: 'pick', file: null, previewUrl: '', isPdf: false, saving: false, busy: false, err: '', dragging: false })
  srcCanvas = procCanvas = finalCanvas = null
  finalUrl.value = ''
  outSize.value = 0
  finalDims.value = { w: 0, h: 0 }
  Object.assign(crop, { x: 0, y: 0, w: 1, h: 1 })
}
function closeDialog() { if (!dialog.saving) resetDialog() }

async function onFile(file) {
  if (!file) return
  dialog.err = ''
  const allowed = dialog.doc.accept.split(',')
  if (!allowed.includes(file.type)) { dialog.err = 'فرمت فایل مجاز نیست.'; return }
  if (file.size > MAX_MB * 1048576) { dialog.err = `حجم فایل نباید بیشتر از ${fa(MAX_MB)} مگابایت باشد.`; return }
  dialog.file = file
  dialog.isPdf = file.type === 'application/pdf'
  if (dialog.isPdf) {
    if (dialog.previewUrl) URL.revokeObjectURL(dialog.previewUrl)
    dialog.previewUrl = URL.createObjectURL(file)
    dialog.step = 'review'
    return
  }
  dialog.busy = true
  try { await loadImage(file) }
  catch { dialog.err = 'تصویر قابل خواندن نیست؛ فایل دیگری انتخاب کنید.'; dialog.file = null }
  finally { dialog.busy = false }
}
const onInput = (e) => { onFile(e.target.files?.[0]); e.target.value = '' }
const onDrop = (e) => { dialog.dragging = false; onFile(e.dataTransfer.files?.[0]) }

function back() {
  dialog.err = ''
  if (dialog.step === 'review' && hasEdit.value) goStep('edit')
  else goStep('pick')
}
function goStep(s) {
  dialog.step = s
  if (s === 'edit') nextTick(drawView)
}

async function submit() {
  dialog.saving = true; dialog.err = ''
  try {
    let file = dialog.file
    if (!dialog.isPdf && finalCanvas) {
      const type = isSig.value ? 'image/png' : 'image/jpeg'
      const blob = await new Promise((res) => finalCanvas.toBlob(res, type, 0.92))
      file = new File([blob], isSig.value ? 'signature.png' : 'certificate.jpg', { type })
    }
    const form = new FormData(); form.append('document', dialog.doc.id); form.append('file', file)
    await api.post(`/contractor-documents/contractors/${dialog.party.id}`, form)
    const title = dialog.doc.title, name = dialog.party.name
    dialog.saving = false
    resetDialog()
    flash(`«${title}» برای ${name} ثبت شد.`)
    await load(true)
  } catch (e) { dialog.err = e.response?.data?.message || 'بارگذاری مدرک انجام نشد.' }
  finally { dialog.saving = false }
}

/* ---------- ویرایشگر تصویر ---------- */
function mk(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  return { c, ctx: c.getContext('2d', { willReadFrequently: true }) }
}

function otsu(d) {
  const hist = new Array(256).fill(0)
  for (let i = 0; i < d.length; i += 4) hist[Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])]++
  const total = d.length / 4
  let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t]
  let sumB = 0, wB = 0, max = 0, th = 128
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue
    const wF = total - wB; if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB, mF = (sum - sumB) / wF
    const v = wB * wF * (mB - mF) ** 2
    if (v > max) { max = v; th = t }
  }
  return th
}

async function loadImage(file) {
  const sig = isSig.value
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
    const maxSide = sig ? 1400 : 3000
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale))
    const { c, ctx } = mk(w, h)
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h)
    srcCanvas = c
    outSize.value = 0
    Object.assign(crop, { x: 0, y: 0, w: 1, h: 1 })
    if (sig) {
      Object.assign(ed, { removeBg: true, boldness: 35, thickness: 0, ink: 'original' })
      ed.threshold = clamp(otsu(ctx.getImageData(0, 0, w, h).data) + 30, 90, 235)
    }
    dialog.step = 'edit'
    await nextTick()
    render()
    if (sig) autoCrop()
    buildFinal()
  } finally { URL.revokeObjectURL(url) }
}

function render() {
  if (!srcCanvas) return
  // گواهی دفترخانه: بدون پردازش رنگ، فقط برش و تغییر اندازه
  if (!isSig.value) { procCanvas = srcCanvas; drawView(); scheduleFinal(); return }
  const w = srcCanvas.width, h = srcCanvas.height
  const d = srcCanvas.getContext('2d').getImageData(0, 0, w, h).data
  const out = new ImageData(w, h), o = out.data
  const t = ed.threshold, soft = 45, k = ed.boldness / 100, gamma = 1 / (1 + k * 2.5)
  const ink = ed.removeBg ? (ed.ink === 'black' ? [10, 10, 10] : ed.ink === 'blue' ? [20, 40, 150] : null) : null
  const f = 1 - 0.65 * k
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    let a = ed.removeBg ? clamp((t - lum) / soft, 0, 1) : 1
    a = Math.pow(a, gamma)
    if (ink) { o[i] = ink[0]; o[i + 1] = ink[1]; o[i + 2] = ink[2] }
    else { o[i] = d[i] * f; o[i + 1] = d[i + 1] * f; o[i + 2] = d[i + 2] * f }
    o[i + 3] = a * 255
  }
  const base = mk(w, h); base.ctx.putImageData(out, 0, 0)
  if (ed.thickness > 0) {
    const thick = mk(w, h), r = ed.thickness * Math.max(1, w / 900)
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI; thick.ctx.drawImage(base.c, Math.cos(a) * r, Math.sin(a) * r) }
    thick.ctx.drawImage(base.c, 0, 0)
    procCanvas = thick.c
  } else procCanvas = base.c
  drawView()
  scheduleFinal()
}

function drawView() {
  const v = viewRef.value
  if (!v || !procCanvas) return
  v.width = procCanvas.width; v.height = procCanvas.height
  const ctx = v.getContext('2d'); ctx.clearRect(0, 0, v.width, v.height); ctx.drawImage(procCanvas, 0, 0)
}

function autoCrop() {
  if (!procCanvas) return
  const W = procCanvas.width, H = procCanvas.height
  const d = procCanvas.getContext('2d').getImageData(0, 0, W, H).data
  let x1 = W, y1 = H, x2 = 0, y2 = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (d[(y * W + x) * 4 + 3] > 40) { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y }
  }
  if (x2 <= x1 || y2 <= y1) return resetCrop()
  const pad = Math.max(W, H) * 0.02
  x1 = Math.max(0, x1 - pad); y1 = Math.max(0, y1 - pad); x2 = Math.min(W, x2 + pad); y2 = Math.min(H, y2 + pad)
  Object.assign(crop, { x: x1 / W, y: y1 / H, w: (x2 - x1) / W, h: (y2 - y1) / H })
}
const resetCrop = () => Object.assign(crop, { x: 0, y: 0, w: 1, h: 1 })

function buildFinal() {
  if (!procCanvas) return
  const W = procCanvas.width, H = procCanvas.height
  const sx = Math.round(crop.x * W), sy = Math.round(crop.y * H)
  const sw = Math.max(1, Math.round(crop.w * W)), sh = Math.max(1, Math.round(crop.h * H))
  // تغییر اندازه: ضلع بزرگ‌تر از مقدار انتخابی بیشتر نشود
  const longSide = Math.max(sw, sh)
  const k = outSize.value > 0 && longSide > outSize.value ? outSize.value / longSide : 1
  const ow = Math.max(1, Math.round(sw * k)), oh = Math.max(1, Math.round(sh * k))
  const { c, ctx } = mk(ow, oh)
  ctx.imageSmoothingQuality = 'high'
  if (!isSig.value) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, ow, oh) } // گواهی به‌صورت JPEG ثبت می‌شود
  ctx.drawImage(procCanvas, sx, sy, sw, sh, 0, 0, ow, oh)
  finalCanvas = c
  finalDims.value = { w: ow, h: oh }
  finalUrl.value = isSig.value ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.92)
}
function schedule() { cancelAnimationFrame(raf); raf = requestAnimationFrame(render) }
function scheduleFinal() { clearTimeout(finalTimer); finalTimer = setTimeout(buildFinal, 80) }

watch(() => [ed.removeBg, ed.threshold, ed.boldness, ed.thickness, ed.ink], () => { if (srcCanvas && isSig.value) schedule() })
watch(() => [crop.x, crop.y, crop.w, crop.h, outSize.value], () => { if (procCanvas) scheduleFinal() })

/* برش با کشیدن */
function startDrag(e, mode) {
  e.preventDefault()
  drag = { mode, sx: e.clientX, sy: e.clientY, o: { ...crop }, rect: stageBox.value.getBoundingClientRect() }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', endDrag)
}
function onMove(e) {
  if (!drag) return
  const dx = (e.clientX - drag.sx) / drag.rect.width, dy = (e.clientY - drag.sy) / drag.rect.height
  const o = drag.o, m = drag.mode, MIN = 0.05
  if (m === 'move') {
    crop.x = clamp(o.x + dx, 0, 1 - o.w); crop.y = clamp(o.y + dy, 0, 1 - o.h)
    return
  }
  let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h
  if (m.includes('l')) x1 = clamp(o.x + dx, 0, x2 - MIN)
  if (m.includes('r')) x2 = clamp(o.x + o.w + dx, x1 + MIN, 1)
  if (m.includes('t')) y1 = clamp(o.y + dy, 0, y2 - MIN)
  if (m.includes('b')) y2 = clamp(o.y + o.h + dy, y1 + MIN, 1)
  Object.assign(crop, { x: x1, y: y1, w: x2 - x1, h: y2 - y1 })
}
function endDrag() {
  drag = null
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', endDrag)
}

onMounted(load)
onBeforeUnmount(() => { endDrag(); cancelAnimationFrame(raf); clearTimeout(finalTimer); clearTimeout(toastTimer); if (dialog.previewUrl) URL.revokeObjectURL(dialog.previewUrl) })
</script>

<template>
  <section class="space-y-5" dir="rtl">
    <!-- سربرگ -->
    <header class="rounded-2xl bg-gradient-to-l from-blue-700 to-indigo-600 p-5 text-white shadow-sm">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 class="text-xl font-bold">مدارک پیمانکاران</h2>
          <p class="mt-1 text-sm text-blue-100">گواهی امضای دفترخانه و تصویر امضای هر پیمانکار را بارگذاری و مدیریت کنید.</p>
        </div>
        <div class="flex gap-2 text-center">
          <div class="rounded-xl bg-white/15 px-4 py-2"><div class="text-lg font-bold">{{ fa(stats.complete) }}</div><div class="text-xs text-blue-100">مدارک کامل</div></div>
          <div class="rounded-xl bg-white/15 px-4 py-2"><div class="text-lg font-bold">{{ fa(stats.incomplete) }}</div><div class="text-xs text-blue-100">ناقص</div></div>
        </div>
      </div>
    </header>

    <!-- پیام‌ها -->
    <p v-if="error" class="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">
      {{ error }}<button class="text-lg leading-none" @click="error = ''">×</button>
    </p>
    <p v-if="success" class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700" role="status">✓ {{ success }}</p>

    <!-- جست‌وجو و فیلتر -->
    <div class="flex flex-wrap items-center gap-3">
      <input v-model="search" type="search" placeholder="جست‌وجوی نام یا شماره تماس…" class="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
      <div class="flex overflow-hidden rounded-xl border border-slate-200 bg-white text-sm">
        <button v-for="f in [{ id: 'all', t: 'همه' }, { id: 'incomplete', t: 'ناقص' }, { id: 'complete', t: 'کامل' }]" :key="f.id" class="px-4 py-2 transition" :class="filter === f.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'" @click="filter = f.id">{{ f.t }}</button>
      </div>
    </div>

    <p v-if="loading" class="py-10 text-center text-slate-500">در حال دریافت فهرست…</p>
    <p v-else-if="!parties.length" class="rounded-2xl border border-dashed bg-white py-10 text-center text-slate-500">پیمانکاری ثبت نشده است.</p>
    <p v-else-if="!filtered.length" class="py-10 text-center text-slate-500">موردی مطابق جست‌وجو پیدا نشد.</p>

    <div v-else class="grid gap-4 lg:grid-cols-2">
      <article v-for="party in filtered" :key="party.id" class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md">
        <div class="flex items-center gap-3">
          <div class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blue-50 text-lg font-bold text-blue-700">{{ party.name?.trim()?.[0] || '؟' }}</div>
          <div class="min-w-0 flex-1">
            <div class="truncate font-bold text-slate-800">{{ party.name }}</div>
            <div class="text-xs text-slate-500">{{ party.phone || 'بدون شماره تماس' }}</div>
          </div>
          <span class="rounded-full px-2.5 py-1 text-xs font-medium" :class="countDocs(party) === DOCS.length ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">{{ fa(countDocs(party)) }} از {{ fa(DOCS.length) }}</span>
        </div>
        <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div class="h-full rounded-full bg-emerald-500 transition-all" :style="{ width: (countDocs(party) / DOCS.length) * 100 + '%' }"></div></div>

        <div class="mt-4 space-y-2">
          <div v-for="doc in DOCS" :key="doc.id" class="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
            <span class="text-xl">{{ doc.icon }}</span>
            <div class="min-w-0 flex-1">
              <div class="text-sm font-medium text-slate-800">{{ doc.title }}</div>
              <div class="text-xs" :class="party.documents?.[doc.id] ? 'text-emerald-600' : 'text-red-600'">{{ party.documents?.[doc.id] ? '● ثبت شده' : '● ثبت نشده' }}</div>
            </div>
            <button v-if="party.documents?.[doc.id]" class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs hover:bg-slate-100" @click="download(party, doc.id)">دریافت</button>
            <button class="rounded-lg bg-blue-700 px-3 py-1.5 text-xs text-white hover:bg-blue-800" @click="openDialog(party, doc)">{{ party.documents?.[doc.id] ? 'جایگزینی' : 'بارگذاری' }}</button>
          </div>
        </div>
      </article>
    </div>

    <!-- پنجره بارگذاری -->
    <Teleport to="body">
      <div v-if="dialog.open" class="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4" dir="rtl" @keydown.esc="closeDialog" @mousedown.self="closeDialog">
        <div class="flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl" role="dialog" aria-modal="true">
          <!-- هدر -->
          <div class="flex items-start justify-between gap-3 border-b px-5 py-4">
            <div>
              <h3 class="font-bold text-slate-800">{{ dialog.doc.title }}</h3>
              <p class="text-xs text-slate-500">{{ dialog.party.name }}</p>
            </div>
            <button class="text-2xl leading-none text-slate-400 hover:text-slate-700" :disabled="dialog.saving" @click="closeDialog">×</button>
          </div>

          <!-- مراحل -->
          <ol class="flex items-center gap-2 border-b bg-slate-50 px-5 py-3 text-xs">
            <li v-for="(s, i) in steps" :key="s" class="flex items-center gap-2" :class="i <= stepIndex ? 'text-blue-700' : 'text-slate-400'">
              <span class="grid h-6 w-6 place-items-center rounded-full border text-[11px] font-bold" :class="i < stepIndex ? 'border-blue-600 bg-blue-600 text-white' : i === stepIndex ? 'border-blue-600' : 'border-slate-300'">{{ i < stepIndex ? '✓' : fa(i + 1) }}</span>
              <span class="font-medium">{{ s }}</span>
              <span v-if="i < steps.length - 1" class="mx-1 h-px w-6 bg-slate-300"></span>
            </li>
          </ol>

          <div class="flex-1 overflow-y-auto p-5">
            <p v-if="dialog.err" class="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">{{ dialog.err }}</p>

            <!-- مرحله ۱: انتخاب فایل -->
            <label v-if="dialog.step === 'pick'" class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-14 text-center transition" :class="dialog.dragging ? 'border-blue-500 bg-blue-50' : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50'" @dragover.prevent="dialog.dragging = true" @dragleave.prevent="dialog.dragging = false" @drop.prevent="onDrop">
              <span class="text-4xl">{{ dialog.busy ? '⏳' : dialog.doc.icon }}</span>
              <span class="font-medium text-slate-800">{{ dialog.busy ? 'در حال پردازش تصویر…' : 'فایل را اینجا رها کنید یا برای انتخاب کلیک کنید' }}</span>
              <span class="text-sm text-slate-500">{{ dialog.doc.hint }}</span>
              <span class="text-xs text-slate-400">حداکثر {{ fa(MAX_MB) }} مگابایت · {{ isSig ? 'JPG، PNG' : 'JPG، PNG، PDF' }}</span>
              <input type="file" class="hidden" :accept="dialog.doc.accept" @change="onInput" />
            </label>

            <!-- مرحله ویرایش (امضا و گواهی تصویری) -->
            <div v-else-if="dialog.step === 'edit'" class="grid gap-5 lg:grid-cols-[1fr_280px]">
              <div>
                <div class="checker flex justify-center rounded-xl border bg-white p-3">
                  <div ref="stageBox" dir="ltr" class="relative inline-block touch-none select-none overflow-hidden">
                    <canvas ref="viewRef" class="block h-auto max-h-[52vh] w-auto max-w-full"></canvas>
                    <div class="absolute cursor-move border-2 border-blue-500" :style="{ left: crop.x * 100 + '%', top: crop.y * 100 + '%', width: crop.w * 100 + '%', height: crop.h * 100 + '%', boxShadow: '0 0 0 9999px rgba(15,23,42,.5)' }" @pointerdown="startDrag($event, 'move')">
                      <span v-for="hd in HANDLES" :key="hd.m" class="absolute h-5 w-5 bg-blue-600/90" :class="hd.cls" @pointerdown.stop="startDrag($event, hd.m)"></span>
                    </div>
                  </div>
                </div>
                <p class="mt-2 text-xs text-slate-500">برای برش، کادر آبی را جابه‌جا کنید یا گوشه‌های آن را بکشید. قسمت تاریک حذف می‌شود.</p>
              </div>

              <div class="space-y-4 text-sm">
                <!-- کنترل‌های مخصوص امضا -->
                <template v-if="isSig">
                  <label class="flex cursor-pointer items-center justify-between rounded-xl border p-3">
                    <span class="font-medium">حذف پس‌زمینه</span>
                    <input v-model="ed.removeBg" type="checkbox" class="h-5 w-5 accent-blue-600" />
                  </label>
                  <div :class="!ed.removeBg && 'opacity-40'">
                    <div class="mb-1">نگه‌داشتن خطوط کم‌رنگ</div>
                    <input v-model.number="ed.threshold" type="range" min="60" max="250" class="w-full accent-blue-600" :disabled="!ed.removeBg" />
                  </div>
                  <div>
                    <div class="mb-1 flex justify-between"><span>پررنگی</span><span class="text-slate-400">{{ fa(ed.boldness) }}٪</span></div>
                    <input v-model.number="ed.boldness" type="range" min="0" max="100" class="w-full accent-blue-600" />
                  </div>
                  <div>
                    <div class="mb-1 flex justify-between"><span>ضخامت خط</span><span class="text-slate-400">{{ fa(ed.thickness) }}</span></div>
                    <input v-model.number="ed.thickness" type="range" min="0" max="4" step="0.5" class="w-full accent-blue-600" />
                  </div>
                  <div :class="!ed.removeBg && 'opacity-40'">
                    <div class="mb-1">رنگ جوهر</div>
                    <div class="flex overflow-hidden rounded-lg border">
                      <button v-for="ink in INKS" :key="ink.id" class="flex-1 py-1.5 text-xs" :class="ed.ink === ink.id ? 'bg-blue-600 text-white' : 'hover:bg-slate-50'" :disabled="!ed.removeBg" @click="ed.ink = ink.id">{{ ink.label }}</button>
                    </div>
                  </div>
                </template>

                <!-- تغییر اندازه (برای هر دو) -->
                <div>
                  <div class="mb-1 flex justify-between">
                    <span>اندازه خروجی (پیکسل)</span>
                    <span class="text-xs text-slate-400">{{ fa(finalDims.w) }} × {{ fa(finalDims.h) }}</span>
                  </div>
                  <div class="flex overflow-hidden rounded-lg border">
                    <button v-for="s in SIZES" :key="s.v" class="flex-1 py-1.5 text-xs" :class="outSize === s.v ? 'bg-blue-600 text-white' : 'hover:bg-slate-50'" @click="outSize = s.v">{{ s.t }}</button>
                  </div>
                  <p class="mt-1 text-[11px] text-slate-400">عدد انتخابی، حداکثر طول ضلع بزرگ‌تر تصویر پس از برش است.</p>
                </div>

                <div class="flex gap-2">
                  <button v-if="isSig" class="flex-1 rounded-lg border px-3 py-1.5 text-xs hover:bg-slate-50" @click="autoCrop">برش خودکار</button>
                  <button class="flex-1 rounded-lg border px-3 py-1.5 text-xs hover:bg-slate-50" @click="resetCrop">بدون برش</button>
                </div>
                <div>
                  <div class="mb-1 text-xs text-slate-500">پیش‌نمایش نتیجه</div>
                  <div class="grid h-32 place-items-center rounded-xl border bg-white p-2"><img v-if="finalUrl" :src="finalUrl" alt="" class="max-h-full max-w-full object-contain" /></div>
                </div>
              </div>
            </div>

            <!-- مرحله پیش‌نمایش و تایید -->
            <div v-else class="space-y-4">
              <p class="text-sm text-slate-600">فایل زیر برای <strong>{{ dialog.party.name }}</strong> ثبت می‌شود. پس از بررسی، تایید نهایی را بزنید.</p>
              <p v-if="dialog.party.documents?.[dialog.doc.id]" class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">برای این پیمانکار قبلاً مدرکی ثبت شده است؛ با تایید، فایل قبلی جایگزین می‌شود.</p>

              <div v-if="isSig" class="grid gap-4 sm:grid-cols-2">
                <div>
                  <div class="mb-1 text-xs text-slate-500">روی کاغذ سفید</div>
                  <div class="grid h-48 place-items-center rounded-xl border bg-white p-4"><img :src="finalUrl" alt="پیش‌نمایش امضا" class="max-h-full max-w-full object-contain" /></div>
                </div>
                <div>
                  <div class="mb-1 text-xs text-slate-500">با پس‌زمینه‌ی شفاف</div>
                  <div class="checker grid h-48 place-items-center rounded-xl border p-4"><img :src="finalUrl" alt="پیش‌نمایش امضا" class="max-h-full max-w-full object-contain" /></div>
                </div>
              </div>
              <div v-else class="overflow-hidden rounded-xl border bg-slate-50">
                <iframe v-if="dialog.isPdf" :src="dialog.previewUrl" class="h-[55vh] w-full" title="پیش‌نمایش PDF"></iframe>
                <img v-else :src="finalUrl" alt="پیش‌نمایش گواهی" class="mx-auto max-h-[55vh] max-w-full object-contain" />
              </div>
              <p v-if="!dialog.isPdf" class="text-xs text-slate-500">ابعاد نهایی: {{ fa(finalDims.w) }} × {{ fa(finalDims.h) }} پیکسل</p>
              <p v-else-if="dialog.file" class="text-xs text-slate-500">{{ dialog.file.name }} · {{ fa((dialog.file.size / 1048576).toFixed(2)) }} مگابایت</p>
            </div>
          </div>

          <!-- فوتر -->
          <div class="flex items-center justify-between gap-2 border-t bg-slate-50 px-5 py-3">
            <button v-if="dialog.step !== 'pick'" class="rounded-lg border bg-white px-4 py-2 text-sm hover:bg-slate-100 disabled:opacity-50" :disabled="dialog.saving" @click="back">{{ dialog.step === 'review' && hasEdit ? 'بازگشت به ویرایش' : 'انتخاب فایل دیگر' }}</button>
            <span v-else></span>
            <div class="flex gap-2">
              <button class="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-200 disabled:opacity-50" :disabled="dialog.saving" @click="closeDialog">انصراف</button>
              <button v-if="dialog.step === 'edit'" class="rounded-lg bg-blue-700 px-5 py-2 text-sm text-white hover:bg-blue-800" @click="buildFinal(); goStep('review')">ادامه و پیش‌نمایش</button>
              <button v-if="dialog.step === 'review'" class="rounded-lg bg-emerald-600 px-5 py-2 text-sm text-white hover:bg-emerald-700 disabled:opacity-50" :disabled="dialog.saving" @click="submit">{{ dialog.saving ? 'در حال ثبت…' : 'تایید و ثبت نهایی' }}</button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.checker {
  background-image: conic-gradient(#e2e8f0 25%, #fff 0 50%, #e2e8f0 0 75%, #fff 0);
  background-size: 16px 16px;
}
</style>