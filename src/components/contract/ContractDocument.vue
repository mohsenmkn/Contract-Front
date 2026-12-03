<script setup>
import { computed } from 'vue'
import { normalizeQuillHtml } from '@/utils/quillHtml'

/**
 * نمایش متن قرارداد (خروجی ویرایشگر Quill) به‌صورت یک برگه سفید.
 * کاملاً مستقل از CSS خود Quill است؛ بنابراین چه Quill بارگذاری شده باشد چه نه، ظاهر یکسان است.
 */
const props = defineProps({
  html: { type: String, default: '' },
})

const normalized = computed(() => normalizeQuillHtml(props.html))
</script>

<template>
  <article class="doc-sheet" dir="rtl">
    <div class="contract-doc" v-html="normalized" />
  </article>
</template>

<style scoped>
.doc-sheet {
  width: min(860px, 100%);
  min-height: 480px;
  margin-inline: auto;
  padding: 48px 56px;
  border: 1px solid #dfe5ec;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 6px 24px rgba(15, 23, 42, .07);
}

.contract-doc {
  direction: rtl;
  text-align: right;
  color: #1e293b;
  font-size: 14.5px;
  line-height: 2.1;
  white-space: normal;
  overflow-wrap: anywhere;
}

/* ───────── متن و عنوان‌ها ───────── */
.contract-doc :deep(p) { margin: 0 0 .9rem; text-align: justify; }
.contract-doc :deep(h1),
.contract-doc :deep(h2),
.contract-doc :deep(h3),
.contract-doc :deep(h4),
.contract-doc :deep(h5),
.contract-doc :deep(h6) { margin: 1.6rem 0 .7rem; color: #0f172a; font-weight: 800; line-height: 1.8; text-align: right; }
.contract-doc :deep(h1) { font-size: 1.45em; }
.contract-doc :deep(h2) { font-size: 1.28em; }
.contract-doc :deep(h3) { font-size: 1.14em; }
.contract-doc :deep(strong) { font-weight: 800; }
.contract-doc :deep(a) { color: #1d4ed8; text-decoration: underline; }
.contract-doc :deep(blockquote) { margin: 1rem 0; padding: .4rem 1rem; border-inline-start: 4px solid #315fba; background: #f8fafc; color: #475569; }
.contract-doc :deep(pre) { direction: ltr; margin: 1rem 0; padding: 1rem; overflow: auto; border-radius: 10px; background: #0f172a; color: #e2e8f0; font-size: 13px; line-height: 1.8; text-align: left; white-space: pre-wrap; }
.contract-doc :deep(img) { display: block; max-width: 100%; height: auto; margin: 1rem auto; }

/* ───────── فهرست‌ها (با علامت واقعی مرورگر) ───────── */
.contract-doc :deep(ul),
.contract-doc :deep(ol) { margin: 0 0 1rem; padding-block: 0; padding-inline: 0 1.9rem; }
.contract-doc :deep(ul) { list-style-type: disc; }
.contract-doc :deep(ul ul) { list-style-type: circle; }
.contract-doc :deep(ul ul ul) { list-style-type: square; }
.contract-doc :deep(ol) { list-style-type: decimal; list-style-type: persian; }
.contract-doc :deep(li) { margin-bottom: .35rem; padding-inline-start: .25rem; text-align: justify; }
.contract-doc :deep(li > ul),
.contract-doc :deep(li > ol) { margin: .35rem 0 0; }

/* ───────── جدول‌ها (مثلاً مینوت‌های دارای جدول) ───────── */
.contract-doc :deep(.doc-table-wrap) { margin: 1.1rem 0; overflow-x: auto; }
.contract-doc :deep(table) { width: 100%; border-collapse: collapse; table-layout: fixed; direction: rtl; }
.contract-doc :deep(th),
.contract-doc :deep(td) { padding: .6rem .7rem; border: 1px solid #cdd6e0; vertical-align: top; line-height: 1.9; text-align: right; overflow-wrap: anywhere; }
.contract-doc :deep(th),
.contract-doc :deep(tr:first-child > td) { background: #f1f5f9; font-weight: 700; }
.contract-doc :deep(td p),
.contract-doc :deep(th p) { margin: 0; text-align: right; }

/* ───────── کلاس‌های Quill ───────── */
.contract-doc :deep(.ql-align-center) { text-align: center; }
.contract-doc :deep(.ql-align-right) { text-align: right; }
.contract-doc :deep(.ql-align-left) { text-align: left; }
.contract-doc :deep(.ql-align-justify) { text-align: justify; }
.contract-doc :deep(.ql-direction-rtl) { direction: rtl; }
.contract-doc :deep(.ql-indent-1) { padding-inline-start: 3em; }
.contract-doc :deep(.ql-indent-2) { padding-inline-start: 6em; }
.contract-doc :deep(.ql-indent-3) { padding-inline-start: 9em; }
.contract-doc :deep(.ql-indent-4) { padding-inline-start: 12em; }
.contract-doc :deep(.ql-size-small) { font-size: .85em; }
.contract-doc :deep(.ql-size-large) { font-size: 1.25em; }
.contract-doc :deep(.ql-size-huge) { font-size: 1.6em; }
.contract-doc :deep(.ql-font-monospace) { font-family: ui-monospace, monospace; }

@media (max-width: 700px) {
  .doc-sheet { padding: 24px 16px; border-radius: 6px; }
  .contract-doc { font-size: 14px; }
}
</style>