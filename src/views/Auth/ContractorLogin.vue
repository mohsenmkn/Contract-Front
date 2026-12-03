<script setup>
import { ref, computed, nextTick, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import api from '@/api/axios'
import { useAuthStore } from '@/stores/auth'

const OTP_LENGTH = 5
const RESEND_SECONDS = 120

const router = useRouter()
const auth = useAuthStore()

const mobile = ref('')
const digits = ref(Array(OTP_LENGTH).fill(''))
const sent = ref(false)
const busy = ref(false)
const error = ref('')
const shake = ref(false)
const secondsLeft = ref(0)

const boxes = [] // refs of the OTP inputs
let timer = null

const otp = computed(() => digits.value.join(''))
const mobileValid = computed(() => /^09\d{9}$/.test(mobile.value))
const otpComplete = computed(() => otp.value.length === OTP_LENGTH)

/* ---------- helpers ---------- */
const FA = '۰۱۲۳۴۵۶۷۸۹'
const AR = '٠١٢٣٤٥٦٧٨٩'
const toEnglish = (s) =>
    String(s).replace(/[۰-۹]/g, (d) => FA.indexOf(d)).replace(/[٠-٩]/g, (d) => AR.indexOf(d))
const toFa = (s) => String(s).replace(/\d/g, (d) => FA[d])

const maskedMobile = computed(() =>
    toFa(mobile.value.slice(0, 4) + '***' + mobile.value.slice(-4))
)
const timerLabel = computed(() => {
  const m = String(Math.floor(secondsLeft.value / 60)).padStart(2, '0')
  const s = String(secondsLeft.value % 60).padStart(2, '0')
  return toFa(`${m}:${s}`)
})

function startTimer() {
  clearInterval(timer)
  secondsLeft.value = RESEND_SECONDS
  timer = setInterval(() => {
    secondsLeft.value -= 1
    if (secondsLeft.value <= 0) clearInterval(timer)
  }, 1000)
}
function resetDigits() {
  digits.value = Array(OTP_LENGTH).fill('')
}
function focusBox(i) {
  nextTick(() => boxes[i]?.focus())
}
function triggerShake() {
  shake.value = true
  setTimeout(() => (shake.value = false), 450)
}
onBeforeUnmount(() => clearInterval(timer))

/* ---------- mobile input ---------- */
function onMobileInput(e) {
  mobile.value = toEnglish(e.target.value).replace(/\D/g, '').slice(0, 11)
  e.target.value = mobile.value
}

/* ---------- OTP boxes ---------- */
function fill(start, text) {
  const chars = text.split('')
  chars.forEach((c, k) => {
    if (start + k < OTP_LENGTH) digits.value[start + k] = c
  })
  focusBox(Math.min(start + chars.length, OTP_LENGTH - 1))
  if (otpComplete.value) verifyCode()
}
function onDigitInput(i, e) {
  const v = toEnglish(e.target.value).replace(/\D/g, '')
  if (!v) {
    digits.value[i] = ''
    e.target.value = ''
    return
  }
  if (v.length > 1) {
    fill(i, v)
    return
  }
  digits.value[i] = v
  e.target.value = v
  if (i < OTP_LENGTH - 1) focusBox(i + 1)
  else if (otpComplete.value) verifyCode()
}
function onKeydown(i, e) {
  if (e.key === 'Backspace' && !digits.value[i] && i > 0) {
    e.preventDefault()
    digits.value[i - 1] = ''
    focusBox(i - 1)
  } else if (e.key === 'ArrowLeft' && i > 0) {
    e.preventDefault()
    focusBox(i - 1)
  } else if (e.key === 'ArrowRight' && i < OTP_LENGTH - 1) {
    e.preventDefault()
    focusBox(i + 1)
  }
}
function onPaste(i, e) {
  e.preventDefault()
  const text = toEnglish(e.clipboardData.getData('text')).replace(/\D/g, '')
  if (!text) return
  fill(text.length >= OTP_LENGTH ? 0 : i, text.slice(0, OTP_LENGTH))
}

/* ---------- actions ---------- */
async function sendCode() {
  if (!mobileValid.value || busy.value) return
  busy.value = true; error.value = ''
  try {
    await api.post('/contractor-auth/send-otp', { mobile: mobile.value })
    sent.value = true
    resetDigits()
    startTimer()
    focusBox(0)
  } catch (e) {
    error.value = e.response?.data?.message || 'ارسال کد انجام نشد. شماره را بررسی کنید و دوباره تلاش کنید.'
  } finally { busy.value = false }
}
async function verifyCode() {
  if (!otpComplete.value || busy.value) return
  busy.value = true; error.value = ''
  try {
    const { data } = await api.post('/contractor-auth/verify-otp', { mobile: mobile.value, otp: otp.value })
    auth.setToken(data.token); auth.setUser(data.user)
    await router.replace({ name: 'contractor.contracts' })
  } catch (e) {
    error.value = e.response?.data?.message || 'کد واردشده معتبر نیست. کد را دوباره بررسی کنید.'
    resetDigits()
    triggerShake()
    focusBox(0)
  } finally { busy.value = false }
}
function changeMobile() {
  sent.value = false
  error.value = ''
  resetDigits()
  clearInterval(timer)
  secondsLeft.value = 0
}
</script>

<template>
  <main class="grid min-h-screen bg-slate-50 lg:grid-cols-[1.05fr_1fr]" dir="rtl">
    <!-- پنل معرفی (فقط دسکتاپ) -->
    <aside class="relative hidden overflow-hidden bg-blue-900 p-14 text-white lg:flex lg:flex-col lg:justify-between">
      <div class="flex items-center gap-3">
        <span class="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
          <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /><path d="M10 13h6M10 17h4" />
          </svg>
        </span>
        <span class="text-lg font-bold">سامانه مدیریت قراردادها</span>
      </div>

      <!-- تصویر قرارداد و مهر امضا -->
      <svg class="mx-auto my-10 w-full max-w-[22rem]" viewBox="0 0 320 380" fill="none" aria-hidden="true">
        <rect x="52" y="22" width="236" height="320" rx="16" fill="#fff" opacity=".12" />
        <rect x="32" y="40" width="244" height="326" rx="16" fill="#fff" />
        <rect x="58" y="70" width="110" height="12" rx="6" fill="#1e3a8a" />
        <rect x="58" y="98" width="190" height="7" rx="3.5" fill="#cbd5e1" />
        <rect x="58" y="116" width="170" height="7" rx="3.5" fill="#cbd5e1" />
        <rect x="58" y="134" width="190" height="7" rx="3.5" fill="#cbd5e1" />
        <rect x="58" y="152" width="140" height="7" rx="3.5" fill="#cbd5e1" />
        <rect x="58" y="184" width="190" height="7" rx="3.5" fill="#e2e8f0" />
        <rect x="58" y="202" width="176" height="7" rx="3.5" fill="#e2e8f0" />
        <rect x="58" y="220" width="190" height="7" rx="3.5" fill="#e2e8f0" />
        <path d="M58 318c14-26 24-30 30-14s10 18 22-4 18-14 26-2 16 6 30-8" stroke="#1d4ed8" stroke-width="3" stroke-linecap="round" />
        <path d="M58 332h190" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="3 4" />
        <g transform="translate(228 292)">
          <circle r="42" fill="#f59e0b" />
          <circle r="35" stroke="#fff" stroke-opacity=".7" stroke-width="2" />
          <path d="M-14 1l9 9 19-20" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
        </g>
      </svg>

      <div>
        <h2 class="text-3xl font-extrabold leading-snug">قراردادهایتان را ببینید<br />و با کد پیامکی امضا کنید</h2>
        <ul class="mt-6 space-y-3 text-blue-100">
          <li class="flex items-center gap-3"><span class="h-2 w-2 shrink-0 rounded-full bg-amber-400"></span>مشاهده متن کامل قراردادهای ارجاع‌شده</li>
          <li class="flex items-center gap-3"><span class="h-2 w-2 shrink-0 rounded-full bg-amber-400"></span>امضای قرارداد بدون نیاز به حضور حضوری</li>
          <li class="flex items-center gap-3"><span class="h-2 w-2 shrink-0 rounded-full bg-amber-400"></span>پیگیری وضعیت هر قرارداد تا فعال‌شدن</li>
        </ul>
      </div>
    </aside>

    <!-- فرم ورود -->
    <section class="flex items-center justify-center px-5 py-10 sm:px-10">
      <div class="w-full max-w-sm">
        <!-- نشان برای موبایل -->
        <div class="mb-8 flex items-center gap-3 lg:hidden">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-900 text-white">
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /><path d="M10 13h6M10 17h4" />
            </svg>
          </span>
          <span class="font-bold text-slate-800">سامانه مدیریت قراردادها</span>
        </div>

        <!-- مراحل -->
        <div class="mb-8 flex gap-2" aria-hidden="true">
          <div class="h-1.5 flex-1 rounded-full bg-blue-800"></div>
          <div class="h-1.5 flex-1 rounded-full transition-colors duration-300" :class="sent ? 'bg-blue-800' : 'bg-slate-200'"></div>
        </div>
        <span class="sr-only">مرحله {{ sent ? 'دوم' : 'اول' }} از دو</span>

        <form class="space-y-6" novalidate @submit.prevent="sent ? verifyCode() : sendCode()">
          <Transition name="step" mode="out-in">
            <!-- مرحله ۱: شماره موبایل -->
            <div v-if="!sent" key="mobile" class="space-y-6">
              <div>
                <h1 class="text-2xl font-extrabold text-slate-900">ورود پیمانکاران</h1>
                <p class="mt-2 text-sm leading-7 text-slate-600">
                  شماره موبایلی را وارد کنید که نزد ما ثبت شده است. کد ورود برایتان پیامک می‌شود.
                </p>
              </div>

              <div>
                <label for="mobile" class="mb-2 block text-sm font-medium text-slate-700">شماره موبایل</label>
                <input
                    id="mobile"
                    :value="mobile"
                    dir="ltr"
                    type="tel"
                    inputmode="numeric"
                    autocomplete="tel"
                    autofocus
                    placeholder="09123456789"
                    class="h-12 w-full rounded-xl border bg-white px-4 text-left text-lg tracking-wider text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-700 focus:ring-4 focus:ring-blue-700/15"
                    :class="error ? 'border-red-400' : 'border-slate-300'"
                    :aria-invalid="!!error"
                    aria-describedby="mobile-hint"
                    @input="onMobileInput"
                />
                <p id="mobile-hint" class="mt-2 text-xs text-slate-500">
                  شماره باید با ۰۹ شروع شود و ۱۱ رقم باشد.
                </p>
              </div>
            </div>

            <!-- مرحله ۲: کد تایید -->
            <div v-else key="otp" class="space-y-6">
              <div>
                <h1 class="text-2xl font-extrabold text-slate-900">کد ورود را وارد کنید</h1>
                <p class="mt-2 text-sm leading-7 text-slate-600">
                  کد {{ toFa(OTP_LENGTH) }}رقمی به شماره
                  <bdi dir="ltr" class="font-bold text-slate-900">{{ maskedMobile }}</bdi>
                  پیامک شد.
                </p>
              </div>

              <div>
                <span id="otp-label" class="mb-3 block text-sm font-medium text-slate-700">کد تایید</span>
                <div
                    dir="ltr"
                    class="flex justify-between gap-2"
                    :class="{ shake }"
                    role="group"
                    aria-labelledby="otp-label"
                >
                  <input
                      v-for="(_, i) in digits"
                      :key="i"
                      :ref="(el) => (boxes[i] = el)"
                      :value="digits[i]"
                      type="text"
                      inputmode="numeric"
                      :autocomplete="i === 0 ? 'one-time-code' : 'off'"
                      :aria-label="`رقم ${toFa(i + 1)} از ${toFa(OTP_LENGTH)}`"
                      class="h-14 w-full min-w-0 rounded-xl border bg-white text-center text-2xl font-bold text-slate-900 outline-none transition focus:border-blue-700 focus:ring-4 focus:ring-blue-700/15"
                      :class="error ? 'border-red-400' : digits[i] ? 'border-blue-700' : 'border-slate-300'"
                      :disabled="busy"
                      @input="onDigitInput(i, $event)"
                      @keydown="onKeydown(i, $event)"
                      @paste="onPaste(i, $event)"
                      @focus="$event.target.select()"
                  />
                </div>
              </div>

              <div class="flex items-center justify-between text-sm">
                <button
                    type="button"
                    class="rounded-md font-medium text-blue-800 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-700/25"
                    @click="changeMobile"
                >
                  تغییر شماره موبایل
                </button>
                <span v-if="secondsLeft > 0" class="text-slate-500">
                  ارسال دوباره تا <span class="font-bold tabular-nums text-slate-700">{{ timerLabel }}</span>
                </span>
                <button
                    v-else
                    type="button"
                    class="rounded-md font-medium text-blue-800 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-700/25 disabled:opacity-60"
                    :disabled="busy"
                    @click="sendCode"
                >
                  ارسال دوباره کد
                </button>
              </div>
            </div>
          </Transition>

          <p
              v-if="error"
              class="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm leading-6 text-red-700"
              role="alert"
          >
            <svg class="mt-0.5 h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-4a1 1 0 00-1 1v3a1 1 0 002 0V7a1 1 0 00-1-1zm0 8a1 1 0 100-2 1 1 0 000 2z" clip-rule="evenodd" />
            </svg>
            <span>{{ error }}</span>
          </p>

          <button
              type="submit"
              class="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-800 font-bold text-white transition hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-700/30 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
              :disabled="busy || (sent ? !otpComplete : !mobileValid)"
          >
            <svg v-if="busy" class="h-5 w-5 animate-spin motion-reduce:animate-none" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity=".3" stroke-width="3" />
              <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
            </svg>
            <span>{{ busy ? (sent ? 'در حال بررسی کد…' : 'در حال ارسال کد…') : sent ? 'ورود به سامانه' : 'ارسال کد ورود' }}</span>
          </button>
        </form>

        <p class="mt-8 text-center text-xs leading-6 text-slate-500">
          کد پیامک نرسید یا شماره‌تان تغییر کرده است؟<br />با واحد قراردادها تماس بگیرید.
        </p>
      </div>
    </section>
  </main>
</template>

<style scoped>
.step-enter-active,
.step-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.step-enter-from {
  opacity: 0;
  transform: translateX(-12px);
}
.step-leave-to {
  opacity: 0;
  transform: translateX(12px);
}

.shake {
  animation: shake 0.4s ease;
}
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  20%, 60% { transform: translateX(-8px); }
  40%, 80% { transform: translateX(8px); }
}

@media (prefers-reduced-motion: reduce) {
  .step-enter-active,
  .step-leave-active { transition: opacity 0.1s linear; }
  .step-enter-from,
  .step-leave-to { transform: none; }
  .shake { animation: none; }
}
</style>