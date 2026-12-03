<script setup>
import { computed, watch } from 'vue'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table'
import TextAlign from '@tiptap/extension-text-align'

const props = defineProps({
  modelValue: { type: String, default: '' },
  invalid: Boolean,
  placeholder: { type: String, default: 'متن مینوت را اینجا بنویسید یا از Word کپی کنید…' },
})
const emit = defineEmits(['update:modelValue'])

/**
 * پاک‌سازی HTML کلیپ‌بورد Word قبل از ورود به ویرایشگر:
 * - حذف تگ‌های style/meta/o:p و کدهای مخصوص Office
 * - تبدیل پاراگراف‌های لیست Word (که فقط یک نشانک متنی دارند) به ul/ol واقعی
 * جدول‌ها دست‌نخورده می‌مانند و افزونه Table آن‌ها را به ساختار تمیز تبدیل می‌کند.
 */
function cleanWordHtml(html) {
  if (!/mso-|class="?Mso|urn:schemas-microsoft-com|<o:p>/i.test(html)) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('style, meta, link, script, xml, o\\:p').forEach(n => n.remove())

  doc.querySelectorAll('p').forEach(p => {
    if (!/mso-list:\s*l\d+/i.test(p.getAttribute('style') || '')) return
    const marker = [...p.querySelectorAll('span')].find(s =>
        /mso-list:\s*Ignore/i.test(s.getAttribute('style') || ''))
    const text = marker?.textContent.trim() || ''
    const tag = /[0-9۰-۹]|[.)]$/.test(text) ? 'ol' : 'ul'
    marker?.remove()

    const prev = p.previousElementSibling
    let list = prev && prev.tagName.toLowerCase() === tag && prev.dataset.fromWord ? prev : null
    if (!list) {
      list = doc.createElement(tag)
      list.dataset.fromWord = '1'
      p.before(list)
    }
    const li = doc.createElement('li')
    li.innerHTML = p.innerHTML
    list.append(li)
    p.remove()
  })
  return doc.body.innerHTML
}

const editor = useEditor({
  content: props.modelValue,
  extensions: [
    StarterKit.configure({ link: { openOnClick: false } }),
    Table.configure({ resizable: true }),
    TableRow,
    TableHeader,
    TableCell,
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
  ],
  editorProps: {
    attributes: { dir: 'rtl', class: 'minute-prose', 'aria-label': 'متن مینوت' },
    transformPastedHTML: cleanWordHtml,
  },
  onUpdate: ({ editor }) => emit('update:modelValue', editor.isEmpty ? '' : editor.getHTML()),
})

// وقتی فرم از بیرون تغییر می‌کند (ویرایش مینوت دیگر، ریست فرم) محتوا هماهنگ شود
watch(() => props.modelValue, value => {
  const ed = editor.value
  if (!ed) return
  const current = ed.isEmpty ? '' : ed.getHTML()
  if (value !== current) ed.commands.setContent(value || '', { emitUpdate: false })
})

const block = computed(() => {
  const ed = editor.value
  if (ed?.isActive('heading', { level: 2 })) return '2'
  if (ed?.isActive('heading', { level: 3 })) return '3'
  return '0'
})
const setBlock = e => {
  const v = e.target.value
  const chain = editor.value.chain().focus()
  v === '0' ? chain.setParagraph().run() : chain.setHeading({ level: Number(v) }).run()
}

const setLink = () => {
  const prev = editor.value.getAttributes('link').href || ''
  const url = window.prompt('نشانی پیوند (برای حذف پیوند، خالی بگذارید)', prev)
  if (url === null) return
  const chain = editor.value.chain().focus().extendMarkRange('link')
  url ? chain.setLink({ href: url }).run() : chain.unsetLink().run()
}
const insertTable = () =>
    editor.value.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
</script>

<template>
  <div class="me" :class="{ 'me--invalid': invalid }">
    <template v-if="editor">
      <div class="me__bar" role="toolbar" aria-label="ابزار ویرایش متن">
        <select class="me__select" :value="block" aria-label="سبک پاراگراف" @change="setBlock">
          <option value="0">متن عادی</option>
          <option value="2">عنوان</option>
          <option value="3">زیرعنوان</option>
        </select>
        <span class="me__sep" />
        <button type="button" title="پررنگ" :class="{ on: editor.isActive('bold') }" @click="editor.chain().focus().toggleBold().run()"><b>B</b></button>
        <button type="button" title="مورب" :class="{ on: editor.isActive('italic') }" @click="editor.chain().focus().toggleItalic().run()"><i>I</i></button>
        <button type="button" title="زیرخط" :class="{ on: editor.isActive('underline') }" @click="editor.chain().focus().toggleUnderline().run()"><u>U</u></button>
        <span class="me__sep" />
        <button type="button" :class="{ on: editor.isActive('orderedList') }" @click="editor.chain().focus().toggleOrderedList().run()">فهرست شماره‌دار</button>
        <button type="button" :class="{ on: editor.isActive('bulletList') }" @click="editor.chain().focus().toggleBulletList().run()">فهرست نقطه‌ای</button>
        <span class="me__sep" />
        <button type="button" :class="{ on: editor.isActive({ textAlign: 'right' }) }" @click="editor.chain().focus().setTextAlign('right').run()">راست</button>
        <button type="button" :class="{ on: editor.isActive({ textAlign: 'center' }) }" @click="editor.chain().focus().setTextAlign('center').run()">وسط</button>
        <button type="button" :class="{ on: editor.isActive({ textAlign: 'left' }) }" @click="editor.chain().focus().setTextAlign('left').run()">چپ</button>
        <span class="me__sep" />
        <button type="button" :class="{ on: editor.isActive('link') }" @click="setLink">پیوند</button>
        <button type="button" @click="insertTable">درج جدول</button>
        <span class="me__sep" />
        <button type="button" :disabled="!editor.can().undo()" @click="editor.chain().focus().undo().run()">واگرد</button>
        <button type="button" :disabled="!editor.can().redo()" @click="editor.chain().focus().redo().run()">ازنو</button>
      </div>

      <!-- فقط وقتی مکان‌نما داخل جدول است نمایش داده می‌شود -->
      <div v-if="editor.isActive('table')" class="me__bar me__bar--table" role="toolbar" aria-label="ابزار جدول">
        <span class="me__label">جدول:</span>
        <button type="button" @click="editor.chain().focus().addRowAfter().run()">افزودن ردیف</button>
        <button type="button" @click="editor.chain().focus().addColumnAfter().run()">افزودن ستون</button>
        <button type="button" @click="editor.chain().focus().deleteRow().run()">حذف ردیف</button>
        <button type="button" @click="editor.chain().focus().deleteColumn().run()">حذف ستون</button>
        <button type="button" @click="editor.chain().focus().mergeOrSplit().run()">ادغام / جداسازی سلول‌ها</button>
        <button type="button" @click="editor.chain().focus().toggleHeaderRow().run()">ردیف عنوان</button>
        <button type="button" class="danger" @click="editor.chain().focus().deleteTable().run()">حذف جدول</button>
      </div>
    </template>

    <div class="me__body">
      <span v-if="editor?.isEmpty" class="me__ph">{{ placeholder }}</span>
      <EditorContent :editor="editor" />
    </div>
  </div>
</template>

<style scoped>
.me {
  border: 1px solid #cbd5e1;
  border-radius: 0.75rem;
  background: #fff;
  overflow: hidden;
}
.me:focus-within { border-color: #10b981; box-shadow: 0 0 0 1px #10b981; }
.me--invalid { border-color: #dc2626; }

.me__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
  padding: 0.4rem 0.5rem;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
}
.me__bar--table { background: #ecfdf5; }
.me__label { font-size: 0.8rem; font-weight: 600; color: #047857; margin-inline-end: 0.25rem; }
.me__sep { width: 1px; height: 1.25rem; background: #cbd5e1; margin-inline: 0.25rem; }
.me__bar button,
.me__select {
  font: inherit;
  font-size: 0.85rem;
  padding: 0.3rem 0.55rem;
  border: 1px solid transparent;
  border-radius: 0.4rem;
  background: transparent;
  color: #334155;
  cursor: pointer;
}
.me__select { border-color: #cbd5e1; background: #fff; }
.me__bar button:hover:not(:disabled) { background: #e2e8f0; }
.me__bar button.on { background: #d1fae5; color: #065f46; border-color: #6ee7b7; }
.me__bar button.danger { color: #b91c1c; }
.me__bar button:disabled { opacity: 0.4; cursor: default; }
.me__bar button:focus-visible,
.me__select:focus-visible { outline: 2px solid #10b981; outline-offset: 1px; }

.me__body { position: relative; }
.me__ph {
  position: absolute;
  top: 0.9rem;
  right: 1rem;
  color: #94a3b8;
  pointer-events: none;
}

.me__body :deep(.minute-prose) {
  min-height: 420px;
  max-height: 75vh;
  overflow-y: auto;
  padding: 0.9rem 1rem;
  line-height: 2;
  outline: none;
  text-align: right;
}
.me__body :deep(.minute-prose h2) { font-size: 1.25rem; font-weight: 700; margin: 1rem 0 0.4rem; }
.me__body :deep(.minute-prose h3) { font-size: 1.1rem; font-weight: 600; margin: 0.8rem 0 0.3rem; }
.me__body :deep(.minute-prose ul) { list-style: disc; padding-right: 1.5rem; padding-left: 0; }
.me__body :deep(.minute-prose ol) { list-style: decimal; padding-right: 1.5rem; padding-left: 0; }
.me__body :deep(.minute-prose a) { color: #2563eb; text-decoration: underline; }

/* جدول */
.me__body :deep(.tableWrapper) { overflow-x: auto; margin: 0.75rem 0; }
.me__body :deep(.minute-prose table) {
  border-collapse: collapse;
  width: 100%;
  min-width: max-content;
  table-layout: auto;
  font-size: 0.9rem;
  line-height: 1.8;
}
.me__body :deep(.minute-prose td),
.me__body :deep(.minute-prose th) {
  position: relative;
  border: 1px solid #94a3b8;
  padding: 0.4rem 0.6rem;
  vertical-align: top;
  min-width: 6rem;
  overflow-wrap: normal;
  word-break: keep-all;
}
.me__body :deep(.minute-prose th) { background: #f1f5f9; font-weight: 600; }
.me__body :deep(.minute-prose td > p),
.me__body :deep(.minute-prose th > p) { margin: 0; }
.me__body :deep(.selectedCell::after) {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(16, 185, 129, 0.18);
  pointer-events: none;
}
.me__body :deep(.column-resize-handle) {
  position: absolute;
  top: 0;
  bottom: -1px;
  left: -2px;
  width: 4px;
  background: #10b981;
  pointer-events: none;
}
.me__body :deep(.resize-cursor) { cursor: col-resize; }
</style>