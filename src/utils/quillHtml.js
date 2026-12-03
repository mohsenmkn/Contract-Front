/**
 * تبدیل خروجی HTML ویرایشگر Quill 2 به HTML معنایی و مستقل از استایل Quill
 *
 * Quill 2 فهرست‌ها را به‌صورت یک <ol> تخت می‌نویسد:
 *   <ol><li data-list="bullet" class="ql-indent-1"><span class="ql-ui"></span>متن</li></ol>
 * و علامت (•، ۱، ۲ ...) را فقط با CSS خودش (کلاس .ql-editor) رسم می‌کند.
 * بدون آن CSS (یا بیرون از .ql-editor، مثل نسخه چاپی) همه فهرست‌ها شماره‌دار نمایش داده می‌شوند.
 * این تابع آن‌ها را به <ul>/<ol> واقعی و تودرتو تبدیل می‌کند.
 */

const INDENT_RE = /ql-indent-(\d+)/

function normalizeLists(root) {
    const lists = Array.from(root.querySelectorAll('ol, ul')).filter((list) =>
        Array.from(list.children).some((child) => child.tagName === 'LI' && child.hasAttribute('data-list')),
    )

    for (const list of lists) {
        const items = Array.from(list.children).filter((child) => child.tagName === 'LI')
        const topLists = []
        const stack = []

        for (const item of items) {
            item.querySelectorAll('.ql-ui').forEach((node) => node.remove())

            const indent = Number((item.className.match(INDENT_RE) || [])[1] || 0)
            const type = item.getAttribute('data-list') === 'ordered' ? 'ol' : 'ul'

            while (stack.length && stack[stack.length - 1].indent > indent) stack.pop()
            let top = stack[stack.length - 1]

            // تغییر نوع فهرست در همان سطح (مثلاً شماره‌دار → نقطه‌ای) یعنی فهرست جدید
            if (top && top.indent === indent && top.type !== type) {
                stack.pop()
                top = stack[stack.length - 1]
            }

            if (!top || top.indent < indent) {
                const element = document.createElement(type)
                if (top) (top.element.lastElementChild || top.element).appendChild(element)
                else topLists.push(element)
                top = { indent, type, element }
                stack.push(top)
            }

            const clean = document.createElement('li')
            clean.innerHTML = item.innerHTML
            const keptClasses = item.className.replace(INDENT_RE, '').trim()
            if (keptClasses) clean.className = keptClasses
            top.element.appendChild(clean)
        }

        list.replaceWith(...topLists)
    }
}

function wrapTables(root) {
    root.querySelectorAll('table').forEach((table) => {
        if (table.parentElement?.classList.contains('doc-table-wrap')) return
        const wrapper = root.ownerDocument.createElement('div')
        wrapper.className = 'doc-table-wrap'
        table.replaceWith(wrapper)
        wrapper.appendChild(table)
    })
}

// پاکسازی سبک: حذف script و ویژگی‌های on* و آدرس‌های javascript:
function sanitize(root) {
    root.querySelectorAll('script, iframe, object, embed').forEach((node) => node.remove())
    root.querySelectorAll('*').forEach((node) => {
        Array.from(node.attributes).forEach((attribute) => {
            const name = attribute.name.toLowerCase()
            const value = attribute.value.trim().toLowerCase()
            if (name.startsWith('on') || ((name === 'href' || name === 'src') && value.startsWith('javascript:'))) {
                node.removeAttribute(attribute.name)
            }
        })
        node.removeAttribute('contenteditable')
    })
}

export function normalizeQuillHtml(html) {
    if (!html || typeof html !== 'string') return ''
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const root = doc.body
    sanitize(root)
    normalizeLists(root)
    wrapTables(root)
    root.querySelectorAll('.ql-ui').forEach((node) => node.remove())
    return root.innerHTML
}