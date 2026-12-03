<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

/**
 * ویرایشگر تصویر امضا (کاملاً سمت مرورگر، بدون سرویس خارجی)
 * - حذف پس‌زمینه (شفاف‌سازی)، پررنگ‌کردن، تغییر رنگ جوهر و برش
 * - exportFile(): اگر ویرایشی انجام نشده باشد همان فایل اصلی، وگرنه PNG جدید برمی‌گرداند
 */
const props = defineProps({ file: { type: File, required: true } })

const MAX_SIDE = 1600
const uid = Math.random().toString(36).slice(2, 8)
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

const stageEl = ref(null)
const previewCanvas = ref(null)
const cropCanvas = ref(null)

const mode = ref('edit')
const removeBg = ref(false)
const sens = ref(55)
const bold = ref(0)
const ink = ref('original')
const previewBg = ref('checker')
const crop = ref({ x: 0, y: 0, w: 0, h: 0 })
const draft = ref({ x: 0, y: 0, w: 0, h: 0 })
const baseSize = ref({ w: 0, h: 0 })
const ready = ref(false)
const loadError = ref('')
const hint = ref('')
const stageWidth = ref(0)

// داده‌های سنگین عمداً خارج از reactive نگه داشته می‌شوند
let base = null
let cache = null
let fullDarkness = null
let maskBuf = null
let tmpBuf = null
let raf = 0
let loadToken = 0
let observer = null
let drag = null

/* ───────── اندازه نمایش ───────── */
function fit(w, h) {
  if (!w || !h) return { w: 0, h: 0 }
  const availW = Math.max(160, stageWidth.value - 16)
  const maxH = Math.min(460, Math.round(window.innerHeight * 0.5))
  const scale = Math.min(availW / w, maxH / h, 2)
  return { w: Math.round(w * scale), h: Math.round(h * scale) }
}
const editSize = computed(() => fit(crop.value.w, crop.value.h))
const cropSize = computed(() => fit(baseSize.value.w, baseSize.value.h))

const fa = (value) => Number(value).toLocaleString('fa-IR', { useGrouping: false })
const outputLabel = computed(() => `${fa(crop.value.w)} × ${fa(crop.value.h)}`)
const draftLabel = computed(() => `${fa(Math.round(draft.value.w))} × ${fa(Math.round(draft.value.h))}`)

/* ───────── وضعیت ویرایش ───────── */
const needsProcessing = computed(() => removeBg.value || bold.value > 0 || ink.value !== 'original')
const isCropped = computed(() => {
  const c = crop.value
  const b = baseSize.value
  return c.x !== 0 || c.y !== 0 || c.w !== b.w || c.h !== b.h
})
const isModified = computed(() => needsProcessing.value || isCropped.value)

const cropStyle = computed(() => {
  const b = baseSize.value
  const d = draft.value
  if (!b.w) return {}
  return {
    left: `${(d.x / b.w) * 100}%`,
    top: `${(d.y / b.h) * 100}%`,
    width: `${(d.w / b.w) * 100}%`,
    height: `${(d.h / b.h) * 100}%`,
  }
})

/* ───────── پردازش تصویر ───────── */
// تخمین روشنایی پس‌زمینه با صدک ۸۵ در بلوک‌های بزرگ؛ سایه‌ها و نور ناهمگن را هم خنثی می‌کند
function computeDarkness(data, w, h) {
  const n = w * h
  const lum = new Float32Array(n)
  for (let i = 0, j = 0; i < n; i++, j += 4) lum[i] = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2]

  const block = Math.max(24, Math.round(Math.min(w, h) / 6))
  const gx = Math.ceil(w / block)
  const gy = Math.ceil(h / block)
  const bg = new Float32Array(gx * gy)
  const hist = new Uint32Array(256)

  for (let by = 0; by < gy; by++) {
    for (let bx = 0; bx < gx; bx++) {
      hist.fill(0)
      const x0 = bx * block
      const x1 = Math.min(w, x0 + block)
      const y0 = by * block
      const y1 = Math.min(h, y0 + block)
      let count = 0
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          hist[lum[y * w + x] | 0]++
          count++
        }
      }
      const target = count * 0.85
      let acc = 0
      let value = 255
      for (let k = 0; k < 256; k++) {
        acc += hist[k]
        if (acc >= target) { value = k; break }
      }
      bg[by * gx + bx] = value
    }
  }

  const xi0 = new Int32Array(w)
  const xi1 = new Int32Array(w)
  const xt = new Float32Array(w)
  for (let x = 0; x < w; x++) {
    const fx = (x + 0.5) / block - 0.5
    const a = Math.min(Math.max(Math.floor(fx), 0), gx - 1)
    xi0[x] = a
    xi1[x] = Math.min(a + 1, gx - 1)
    xt[x] = Math.min(Math.max(fx - a, 0), 1)
  }

  const d = new Float32Array(n)
  for (let y = 0; y < h; y++) {
    const fy = (y + 0.5) / block - 0.5
    const y0 = Math.min(Math.max(Math.floor(fy), 0), gy - 1)
    const y1 = Math.min(y0 + 1, gy - 1)
    const ty = Math.min(Math.max(fy - y0, 0), 1)
    for (let x = 0; x < w; x++) {
      const top = bg[y0 * gx + xi0[x]] * (1 - xt[x]) + bg[y0 * gx + xi1[x]] * xt[x]
      const bottom = bg[y1 * gx + xi0[x]] * (1 - xt[x]) + bg[y1 * gx + xi1[x]] * xt[x]
      const paper = Math.max(top * (1 - ty) + bottom * ty, 60)
      const v = 1 - lum[y * w + x] / paper
      d[y * w + x] = v < 0 ? 0 : v > 1 ? 1 : v
    }
  }
  return d
}

function ensureCache(r) {
  const key = `${r.x},${r.y},${r.w},${r.h}`
  if (cache && cache.key === key) return cache
  const imageData = base.getContext('2d').getImageData(r.x, r.y, r.w, r.h)
  const px = imageData.data
  const d = computeDarkness(px, r.w, r.h)

  // رنگ نماینده جوهر: میانگین پیکسل‌های کاملاً تیره
  let red = 0
  let green = 0
  let blue = 0
  let count = 0
  for (let i = 0; i < d.length; i++) {
    if (d[i] > 0.5) {
      const j = i * 4
      red += px[j]; green += px[j + 1]; blue += px[j + 2]
      count++
    }
  }
  const rep = count > 20 ? [red / count, green / count, blue / count] : [20, 20, 30]
  cache = { key, w: r.w, h: r.h, px, d, rep }
  return cache
}

function dilate(mask, w, h, radius) {
  for (let y = 0; y < h; y++) {
    const row = y * w
    for (let x = 0; x < w; x++) {
      let m = 0
      const from = Math.max(0, x - radius)
      const to = Math.min(w - 1, x + radius)
      for (let k = from; k <= to; k++) { const v = mask[row + k]; if (v > m) m = v }
      tmpBuf[row + x] = m
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let m = 0
      const from = Math.max(0, y - radius)
      const to = Math.min(h - 1, y + radius)
      for (let k = from; k <= to; k++) { const v = tmpBuf[k * w + x]; if (v > m) m = v }
      mask[y * w + x] = m
    }
  }
}

function inkColor(rep) {
  const s = bold.value / 100
  const color = ink.value === 'black' ? [14, 14, 18] : ink.value === 'blue' ? [28, 52, 160] : rep
  const k = 1 - 0.45 * s
  return [color[0] * k, color[1] * k, color[2] * k]
}

function process(r) {
  const { w, h, px, d, rep } = ensureCache(r)
  const n = w * h
  if (!maskBuf || maskBuf.length !== n) {
    maskBuf = new Float32Array(n)
    tmpBuf = new Float32Array(n)
  }
  const s = bold.value / 100
  const low = 0.03 + (1 - sens.value / 100) * 0.22
  const range = 0.25

  for (let i = 0; i < n; i++) {
    let x = (d[i] - low) / range
    x = x < 0 ? 0 : x > 1 ? 1 : x
    maskBuf[i] = x * x * (3 - 2 * x)
  }

  const radius = Math.round(s * Math.min(3, Math.max(1, Math.max(w, h) / 500)))
  if (radius > 0) dilate(maskBuf, w, h, radius)

  const gamma = 1 - 0.5 * s
  const color = inkColor(rep)
  const out = new ImageData(w, h)
  const o = out.data
  const transparent = removeBg.value

  for (let i = 0; i < n; i++) {
    let m = maskBuf[i]
    if (gamma !== 1 && m > 0 && m < 1) m = Math.pow(m, gamma)
    const j = i * 4
    if (transparent) {
      o[j] = color[0]; o[j + 1] = color[1]; o[j + 2] = color[2]
      o[j + 3] = Math.round(m * 255)
    } else {
      o[j] = px[j] + (color[0] - px[j]) * m
      o[j + 1] = px[j + 1] + (color[1] - px[j + 1]) * m
      o[j + 2] = px[j + 2] + (color[2] - px[j + 2]) * m
      o[j + 3] = 255
    }
  }
  return out
}

function render() {
  const canvas = previewCanvas.value
  const r = crop.value
  if (!base || !canvas || !r.w) return
  canvas.width = r.w
  canvas.height = r.h
  const ctx = canvas.getContext('2d')
  if (needsProcessing.value) ctx.putImageData(process(r), 0, 0)
  else ctx.drawImage(base, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h)
}

function scheduleRender() {
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(render)
}

watch([removeBg, sens, bold, ink, crop], scheduleRender, { deep: true })

/* ───────── بارگذاری تصویر ───────── */
function resetAll() {
  removeBg.value = false
  sens.value = 55
  bold.value = 0
  ink.value = 'original'
  hint.value = ''
  mode.value = 'edit'
  if (base) {
    crop.value = { x: 0, y: 0, w: base.width, h: base.height }
    draft.value = { ...crop.value }
  }
}

async function loadImage(file) {
  const token = ++loadToken
  ready.value = false
  loadError.value = ''
  cache = null
  fullDarkness = null
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (token !== loadToken) return

    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * scale))
    const h = Math.max(1, Math.round(img.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    // تصویرهای PNG شفاف روی زمینه سفید قرار می‌گیرند تا ناحیه شفاف به‌اشتباه «جوهر» حساب نشود
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)

    base = canvas
    baseSize.value = { w, h }
    removeBg.value = false
    sens.value = 55
    bold.value = 0
    ink.value = 'original'
    hint.value = ''
    mode.value = 'edit'
    crop.value = { x: 0, y: 0, w, h }
    draft.value = { x: 0, y: 0, w, h }

    await nextTick()
    if (cropCanvas.value) {
      cropCanvas.value.width = w
      cropCanvas.value.height = h
      cropCanvas.value.getContext('2d').drawImage(base, 0, 0)
    }
    ready.value = true
    render()
  } catch {
    if (token === loadToken) loadError.value = 'این تصویر قابل نمایش نیست. فایل دیگری انتخاب کنید.'
  } finally {
    URL.revokeObjectURL(url)
  }
}

watch(() => props.file, (file) => { if (file) loadImage(file) })

onMounted(() => {
  if (stageEl.value) {
    stageWidth.value = stageEl.value.clientWidth
    observer = new ResizeObserver(([entry]) => { stageWidth.value = Math.round(entry.contentRect.width) })
    observer.observe(stageEl.value)
  }
  loadImage(props.file)
})

onBeforeUnmount(() => {
  loadToken++
  cancelAnimationFrame(raf)
  observer?.disconnect()
  base = null
  cache = null
  fullDarkness = null
  maskBuf = null
  tmpBuf = null
})

/* ───────── پیشنهاد خودکار ───────── */
function applyAuto() {
  removeBg.value = true
  sens.value = 55
  bold.value = 25
  ink.value = 'original'
}

/* ───────── برش ───────── */
function enterCrop() {
  draft.value = { ...crop.value }
  hint.value = ''
  mode.value = 'crop'
}

function cancelCrop() {
  hint.value = ''
  mode.value = 'edit'
}

function applyCrop() {
  const d = draft.value
  crop.value = { x: Math.round(d.x), y: Math.round(d.y), w: Math.max(1, Math.round(d.w)), h: Math.max(1, Math.round(d.h)) }
  hint.value = ''
  mode.value = 'edit'
}

function removeCrop() {
  if (!base) return
  crop.value = { x: 0, y: 0, w: base.width, h: base.height }
  draft.value = { ...crop.value }
}

function autoCrop() {
  if (!base) return
  const w = base.width
  const h = base.height
  if (!fullDarkness) {
    const data = base.getContext('2d').getImageData(0, 0, w, h).data
    fullDarkness = computeDarkness(data, w, h)
  }
  const rows = new Uint32Array(h)
  const cols = new Uint32Array(w)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (fullDarkness[y * w + x] > 0.3) { rows[y]++; cols[x]++ }
    }
  }
  const first = (arr) => arr.findIndex((v) => v >= 2)
  const last = (arr) => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i] >= 2) return i; return -1 }
  const x0 = first(cols)
  const x1 = last(cols)
  const y0 = first(rows)
  const y1 = last(rows)
  if (x0 < 0 || y0 < 0) {
    hint.value = 'امضایی در تصویر تشخیص داده نشد؛ کادر را دستی تنظیم کنید.'
    return
  }
  const pad = Math.round(Math.max(w, h) * 0.03) + 4
  const x = Math.max(0, x0 - pad)
  const y = Math.max(0, y0 - pad)
  draft.value = { x, y, w: Math.min(w, x1 + pad + 1) - x, h: Math.min(h, y1 + pad + 1) - y }
  hint.value = 'کادر دور امضا قرار گرفت؛ در صورت نیاز اصلاحش کنید و «اعمال برش» را بزنید.'
}

function startDrag(event, handle) {
  event.preventDefault()
  const canvas = cropCanvas.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  drag = {
    handle,
    startX: event.clientX,
    startY: event.clientY,
    orig: { ...draft.value },
    scale: baseSize.value.w / rect.width,
  }
  event.currentTarget.setPointerCapture?.(event.pointerId)
}

function onDrag(event) {
  if (!drag) return
  const clamp = (v, min, max) => Math.min(Math.max(v, min), max)
  const dx = (event.clientX - drag.startX) * drag.scale
  const dy = (event.clientY - drag.startY) * drag.scale
  const W = baseSize.value.w
  const H = baseSize.value.h
  const min = 24
  let { x, y, w, h } = drag.orig

  if (drag.handle === 'move') {
    x = clamp(x + dx, 0, W - w)
    y = clamp(y + dy, 0, H - h)
  } else {
    let x2 = x + w
    let y2 = y + h
    if (drag.handle.includes('w')) x = clamp(x + dx, 0, x2 - min)
    if (drag.handle.includes('e')) x2 = clamp(x2 + dx, x + min, W)
    if (drag.handle.includes('n')) y = clamp(y + dy, 0, y2 - min)
    if (drag.handle.includes('s')) y2 = clamp(y2 + dy, y + min, H)
    w = x2 - x
    h = y2 - y
  }
  draft.value = { x, y, w, h }
}

function endDrag() { drag = null }

/* ───────── خروجی ───────── */
async function exportFile() {
  if (!isModified.value) return props.file
  const r = crop.value
  const canvas = document.createElement('canvas')
  canvas.width = r.w
  canvas.height = r.h
  const ctx = canvas.getContext('2d')
  if (needsProcessing.value) ctx.putImageData(process(r), 0, 0)
  else ctx.drawImage(base, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('export failed')
  return new File([blob], 'signature.png', { type: 'image/png' })
}

defineExpose({ exportFile, isModified, ready })
</script>

<template>
  <div class="sig-editor">
    <p v-if="loadError" class="editor-error" role="alert"><i class="pi pi-exclamation-circle" />{{ loadError }}</p>

    <div v-else class="editor-grid">
      <!-- ناحیه پیش‌نمایش -->
      <div class="stage-col">
        <div class="mode-tabs" role="tablist" aria-label="حالت ویرایش">
          <button type="button" role="tab" class="mode-tab" :class="{ active: mode === 'edit' }" :aria-selected="mode === 'edit'" :disabled="!ready" @click="mode = 'edit'">
            <i class="pi pi-sliders-h" aria-hidden="true" /> ویرایش
          </button>
          <button type="button" role="tab" class="mode-tab" :class="{ active: mode === 'crop' }" :aria-selected="mode === 'crop'" :disabled="!ready" @click="enterCrop">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2v14a2 2 0 0 0 2 2h14" /><path d="M18 22V8a2 2 0 0 0-2-2H2" /></svg>
            برش
          </button>
        </div>

        <div ref="stageEl" class="stage" :class="`bg-${previewBg}`" :aria-busy="!ready">
          <div v-if="!ready" class="stage-loading"><i class="pi pi-spin pi-spinner" /> در حال بارگذاری تصویر…</div>

          <div v-show="ready && mode === 'edit'" class="canvas-wrap">
            <canvas ref="previewCanvas" class="sig-canvas" :style="{ width: `${editSize.w}px`, height: `${editSize.h}px` }" aria-label="پیش‌نمایش امضا" />
          </div>

          <div v-show="ready && mode === 'crop'" class="canvas-wrap" dir="ltr">
            <canvas ref="cropCanvas" class="sig-canvas" :style="{ width: `${cropSize.w}px`, height: `${cropSize.h}px` }" aria-label="تصویر کامل برای برش" />
            <div class="crop-overlay" @pointermove="onDrag" @pointerup="endDrag" @pointercancel="endDrag">
              <div class="crop-box" :style="cropStyle" @pointerdown="startDrag($event, 'move')">
                <span v-for="handle in HANDLES" :key="handle" class="crop-handle" :class="`h-${handle}`" @pointerdown.stop="startDrag($event, handle)" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ابزارها -->
      <aside class="controls">
        <template v-if="mode === 'edit'">
          <button type="button" class="auto-btn" :disabled="!ready" @click="applyAuto">
            <i class="pi pi-bolt" aria-hidden="true" /> بهینه‌سازی خودکار امضا
          </button>

          <label class="switch-row">
            <input v-model="removeBg" type="checkbox" role="switch" :disabled="!ready" />
            <span class="switch-track" aria-hidden="true"><span class="switch-thumb" /></span>
            <span class="switch-copy">
              <strong>حذف پس‌زمینه</strong>
              <small>امضا روی زمینه شفاف ذخیره می‌شود.</small>
            </span>
          </label>

          <div class="slider-row">
            <label :for="`sens-${uid}`"><span>حساسیت تشخیص امضا</span><output>{{ fa(sens) }}</output></label>
            <input :id="`sens-${uid}`" v-model.number="sens" type="range" min="0" max="100" :disabled="!ready || !needsProcessing" />
            <small>اگر بخش کم‌رنگ امضا حذف شد افزایش و اگر لکه‌ها ماندند کاهش دهید.</small>
          </div>

          <div class="slider-row">
            <label :for="`bold-${uid}`"><span>پررنگ‌کردن امضا</span><output>{{ fa(bold) }}</output></label>
            <input :id="`bold-${uid}`" v-model.number="bold" type="range" min="0" max="100" :disabled="!ready" />
          </div>

          <fieldset class="option-row">
            <legend>رنگ جوهر</legend>
            <label class="chip-radio" :class="{ active: ink === 'original' }">
              <input v-model="ink" type="radio" :name="`ink-${uid}`" value="original" /><span class="dot dot-original" />اصلی
            </label>
            <label class="chip-radio" :class="{ active: ink === 'black' }">
              <input v-model="ink" type="radio" :name="`ink-${uid}`" value="black" /><span class="dot" style="background: #0e0e12" />مشکی
            </label>
            <label class="chip-radio" :class="{ active: ink === 'blue' }">
              <input v-model="ink" type="radio" :name="`ink-${uid}`" value="blue" /><span class="dot" style="background: #1c34a0" />آبی
            </label>
          </fieldset>

          <fieldset class="option-row">
            <legend>پس‌زمینه پیش‌نمایش</legend>
            <label class="chip-radio" :class="{ active: previewBg === 'checker' }">
              <input v-model="previewBg" type="radio" :name="`bg-${uid}`" value="checker" />شفاف
            </label>
            <label class="chip-radio" :class="{ active: previewBg === 'white' }">
              <input v-model="previewBg" type="radio" :name="`bg-${uid}`" value="white" />سفید
            </label>
            <label class="chip-radio" :class="{ active: previewBg === 'dark' }">
              <input v-model="previewBg" type="radio" :name="`bg-${uid}`" value="dark" />تیره
            </label>
          </fieldset>

          <div class="controls-foot">
            <span class="meta">ابعاد خروجی: <b>{{ outputLabel }}</b> پیکسل</span>
            <button type="button" class="link-btn" :disabled="!ready || (!isModified && !isCropped)" @click="resetAll">
              <i class="pi pi-undo" aria-hidden="true" /> بازنشانی همه
            </button>
          </div>
          <button v-if="isCropped" type="button" class="link-btn" @click="removeCrop">حذف برش</button>
        </template>

        <template v-else>
          <p class="crop-help">کادر را بکشید یا با دستگیره‌ها اندازه‌اش را تغییر دهید تا فقط خود امضا داخل آن بماند.</p>
          <button type="button" class="auto-btn" :disabled="!ready" @click="autoCrop">
            <i class="pi pi-bolt" aria-hidden="true" /> برش خودکار دور امضا
          </button>
          <p v-if="hint" class="hint" role="status">{{ hint }}</p>
          <span class="meta">اندازه کادر: <b>{{ draftLabel }}</b> پیکسل</span>
          <div class="crop-actions">
            <button type="button" class="btn-solid" @click="applyCrop"><i class="pi pi-check" aria-hidden="true" /> اعمال برش</button>
            <button type="button" class="btn-plain" @click="cancelCrop">انصراف</button>
          </div>
        </template>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.sig-editor {
  --ink: #172033;
  --muted: #64748b;
  --line: #e2e8f0;
  --line-strong: #cbd5e1;
  --brand: #2563eb;
  --brand-dark: #1d4ed8;
  --brand-soft: #eff6ff;
  --brand-ring: rgba(37, 99, 235, .18);
  color: var(--ink);
}

.editor-error { display: flex; align-items: center; gap: 8px; margin: 0; padding: 12px 14px; border-radius: 10px; color: #b91c1c; background: #fef2f2; font-size: 13px; }
.editor-grid { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 18px; align-items: start; }

/* ═══════ ناحیه پیش‌نمایش ═══════ */
.stage-col { display: grid; gap: 10px; min-width: 0; }
.mode-tabs { display: inline-flex; width: max-content; padding: 3px; border-radius: 10px; background: #f1f5f9; }
.mode-tab { display: inline-flex; align-items: center; gap: 6px; padding: 7px 16px; border: 0; border-radius: 8px; color: var(--muted); background: transparent; font: inherit; font-size: 13px; cursor: pointer; }
.mode-tab.active { color: var(--brand-dark); background: #fff; box-shadow: 0 1px 3px rgba(15, 23, 42, .12); font-weight: 700; }
.mode-tab:disabled { cursor: default; opacity: .6; }

.stage { display: grid; place-items: center; min-height: 260px; padding: 8px; overflow: hidden; border: 1px solid var(--line-strong); border-radius: 12px; }
.stage.bg-checker { background-color: #fff; background-image: linear-gradient(45deg, #e5e7eb 25%, transparent 25%, transparent 75%, #e5e7eb 75%), linear-gradient(45deg, #e5e7eb 25%, transparent 25%, transparent 75%, #e5e7eb 75%); background-position: 0 0, 8px 8px; background-size: 16px 16px; }
.stage.bg-white { background: #fff; }
.stage.bg-dark { background: #0f172a; }
.stage-loading { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 13px; }

.canvas-wrap { position: relative; display: block; line-height: 0; }
.sig-canvas { display: block; touch-action: none; }

/* ═══════ برش ═══════ */
.crop-overlay { position: absolute; inset: 0; overflow: hidden; touch-action: none; }
.crop-box { position: absolute; border: 2px solid #fff; outline: 1px solid var(--brand); box-shadow: 0 0 0 9999px rgba(15, 23, 42, .5); cursor: move; touch-action: none; }
.crop-handle { position: absolute; width: 14px; height: 14px; border: 2px solid var(--brand); border-radius: 4px; background: #fff; touch-action: none; }
.h-nw { top: -8px; left: -8px; cursor: nwse-resize; }
.h-n { top: -8px; left: calc(50% - 7px); cursor: ns-resize; }
.h-ne { top: -8px; right: -8px; cursor: nesw-resize; }
.h-e { top: calc(50% - 7px); right: -8px; cursor: ew-resize; }
.h-se { bottom: -8px; right: -8px; cursor: nwse-resize; }
.h-s { bottom: -8px; left: calc(50% - 7px); cursor: ns-resize; }
.h-sw { bottom: -8px; left: -8px; cursor: nesw-resize; }
.h-w { top: calc(50% - 7px); left: -8px; cursor: ew-resize; }

/* ═══════ ابزارها ═══════ */
.controls { display: grid; gap: 16px; padding: 16px; border: 1px solid var(--line); border-radius: 12px; background: #f8fafc; }
.auto-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 14px; border: 1px solid var(--brand); border-radius: 10px; color: var(--brand-dark); background: var(--brand-soft); font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
.auto-btn:hover:not(:disabled) { background: #dbeafe; }
.auto-btn:disabled { opacity: .5; cursor: default; }

.switch-row { display: flex; align-items: center; gap: 12px; cursor: pointer; }
.switch-row input { position: absolute; opacity: 0; pointer-events: none; }
.switch-track { position: relative; flex: 0 0 40px; width: 40px; height: 22px; border-radius: 999px; background: var(--line-strong); transition: background-color .15s; }
.switch-thumb { position: absolute; top: 3px; inset-inline-start: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(15, 23, 42, .3); transition: inset-inline-start .15s; }
.switch-row input:checked + .switch-track { background: var(--brand); }
.switch-row input:checked + .switch-track .switch-thumb { inset-inline-start: 21px; }
.switch-row input:focus-visible + .switch-track { outline: 2px solid var(--brand); outline-offset: 2px; }
.switch-row input:disabled + .switch-track { opacity: .5; }
.switch-copy { display: grid; gap: 2px; }
.switch-copy strong { font-size: 13.5px; }
.switch-copy small { color: var(--muted); font-size: 12px; }

.slider-row { display: grid; gap: 6px; }
.slider-row label { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 700; }
.slider-row output { color: var(--brand-dark); font-variant-numeric: tabular-nums; }
.slider-row small { color: var(--muted); font-size: 11.5px; line-height: 1.8; }
.slider-row input[type='range'] { width: 100%; accent-color: var(--brand); }

.option-row { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; border: 0; }
.option-row legend { float: right; width: 100%; margin-bottom: 8px; padding: 0; font-size: 13px; font-weight: 700; }
.chip-radio { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border: 1px solid var(--line-strong); border-radius: 999px; background: #fff; font-size: 12.5px; cursor: pointer; }
.chip-radio input { position: absolute; opacity: 0; pointer-events: none; }
.chip-radio.active { border-color: var(--brand); color: var(--brand-dark); background: var(--brand-soft); font-weight: 700; }
.chip-radio:focus-within { outline: 2px solid var(--brand); outline-offset: 2px; }
.dot { width: 12px; height: 12px; border-radius: 50%; border: 1px solid rgba(15, 23, 42, .2); }
.dot-original { background: conic-gradient(#0e0e12 0 33%, #1c34a0 0 66%, #475569 0); }

.controls-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 12px; border-top: 1px solid var(--line); }
.meta { color: var(--muted); font-size: 12px; }
.meta b { color: var(--ink); font-variant-numeric: tabular-nums; }
.link-btn { display: inline-flex; align-items: center; gap: 5px; width: max-content; border: 0; padding: 0; color: var(--brand-dark); background: none; font: inherit; font-size: 12.5px; cursor: pointer; }
.link-btn:disabled { color: #94a3b8; cursor: default; }
.link-btn:not(:disabled):hover { text-decoration: underline; }

.crop-help { margin: 0; color: #475569; font-size: 13px; line-height: 1.9; }
.hint { margin: 0; padding: 8px 10px; border-radius: 8px; color: #92400e; background: #fffbeb; font-size: 12.5px; line-height: 1.8; }
.crop-actions { display: flex; gap: 8px; }
.btn-solid, .btn-plain { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 16px; border: 0; border-radius: 9px; font: inherit; font-size: 13px; cursor: pointer; }
.btn-solid { flex: 1; color: #fff; background: var(--brand); }
.btn-solid:hover { background: var(--brand-dark); }
.btn-plain { color: var(--muted); background: transparent; }
.btn-plain:hover { background: #e2e8f0; }

.mode-tab:focus-visible, .auto-btn:focus-visible, .link-btn:focus-visible, .btn-solid:focus-visible, .btn-plain:focus-visible, .slider-row input:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .switch-track, .switch-thumb { transition: none; } }

@media (max-width: 820px) {
  .editor-grid { grid-template-columns: 1fr; }
}
</style>