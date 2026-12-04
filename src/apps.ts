/**
 * MCP Apps (SEP-1865, extension `io.modelcontextprotocol/ui`) support.
 *
 * Two views ship with inboxmux: an inbox list for `search_messages` and a draft card for
 * `create_draft`. Both are plain HTML with an inline script, no bundler and no runtime
 * dependency, so `dist/` stays a pile of JS files that any MCP client can run.
 *
 * Everything a view puts on screen comes from a mailbox, so it is untrusted. The views build
 * nodes and assign `textContent`, never `innerHTML`, and they declare no external origins, which
 * leaves the host CSP at its closed default.
 */
import type { ClientCapabilities } from '@modelcontextprotocol/sdk/types.js'

export const UI_EXTENSION = 'io.modelcontextprotocol/ui'
export const UI_MIME = 'text/html;profile=mcp-app'

export const VIEW_INBOX = 'ui://inboxmux/inbox'
export const VIEW_DRAFT = 'ui://inboxmux/draft'

/** Tool metadata that links a tool to its view. Hosts without MCP Apps ignore it. */
export function uiMeta(resourceUri: string, visibility: Array<'model' | 'app'> = ['model', 'app']) {
  return { ui: { resourceUri, visibility } }
}

/**
 * True when the connected host advertised MCP Apps with a mime type we can serve.
 * Unknown or missing capabilities mean no, so a plain host keeps the text-only tools.
 */
export function hostSupportsApps(capabilities: ClientCapabilities | undefined): boolean {
  const extensions = capabilities?.extensions as Record<string, unknown> | undefined
  const settings = extensions?.[UI_EXTENSION] as { mimeTypes?: unknown } | undefined
  if (!settings) return false
  const mimeTypes = settings.mimeTypes
  if (!Array.isArray(mimeTypes)) return false
  return mimeTypes.some((type) => typeof type === 'string' && type.split(';')[0]?.trim() === 'text/html')
}

/** Shared stylesheet. Every custom property falls back, because hosts may send none of them. */
const STYLE = `
  :root { color-scheme: light dark }
  * { box-sizing: border-box }
  body {
    margin: 0;
    font-family: var(--font-sans, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif);
    font-size: var(--font-text-sm-size, 13px);
    line-height: var(--font-text-sm-line-height, 1.5);
    color: var(--color-text-primary, light-dark(#1b1a17, #ece9e3));
    background: var(--color-background-primary, light-dark(#fffdf9, #1a1a1a));
  }
  .wrap { padding: 12px 14px }
  .bar { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; margin-bottom: 10px }
  .bar h1 { margin: 0; font-size: var(--font-heading-xs-size, 14px); font-weight: var(--font-weight-semibold, 600) }
  .dim { color: var(--color-text-secondary, light-dark(#6b6660, #a7a29a)) }
  .faint { color: var(--color-text-tertiary, light-dark(#8d877f, #837e76)) }
  .chip {
    display: inline-block; padding: 1px 7px; border-radius: var(--border-radius-full, 999px);
    background: var(--color-background-secondary, light-dark(#f2eee7, #262625));
    border: var(--border-width-regular, 1px) solid var(--color-border-tertiary, light-dark(#e4ded4, #333230));
    font-size: var(--font-text-xs-size, 11px);
  }
  button {
    font: inherit; font-size: var(--font-text-xs-size, 11px); cursor: pointer;
    padding: 3px 9px; border-radius: var(--border-radius-sm, 6px);
    border: var(--border-width-regular, 1px) solid var(--color-border-secondary, light-dark(#ddd6ca, #3b3a37));
    background: var(--color-background-secondary, light-dark(#f7f4ee, #242423));
    color: inherit;
  }
  button:hover:not(:disabled) { background: var(--color-background-tertiary, light-dark(#efeae1, #2e2e2c)) }
  button:disabled { opacity: .5; cursor: default }
  button.go {
    background: var(--color-background-inverse, light-dark(#1b1a17, #ece9e3));
    color: var(--color-text-inverse, light-dark(#fffdf9, #1a1a1a));
    border-color: transparent; font-weight: var(--font-weight-medium, 500);
  }
  .card {
    border: var(--border-width-regular, 1px) solid var(--color-border-primary, light-dark(#e4ded4, #343331));
    border-radius: var(--border-radius-md, 10px); overflow: hidden;
  }
  .row { display: flex; gap: 10px; align-items: baseline; padding: 7px 10px; width: 100%; text-align: left; border: 0; border-radius: 0; background: none; font-size: inherit }
  .row + .row { border-top: var(--border-width-regular, 1px) solid var(--color-border-tertiary, light-dark(#eee8de, #2c2b29)) }
  .row.on { background: var(--color-background-tertiary, light-dark(#f4f0e8, #2a2a28)) }
  .who { flex: 0 0 26%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
  .what { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
  .when { flex: 0 0 auto; font-size: var(--font-text-xs-size, 11px) }
  .new { font-weight: var(--font-weight-semibold, 600) }
  .dot { flex: 0 0 auto; width: 6px; height: 6px; border-radius: 999px; background: var(--color-background-info, light-dark(#2d6cdf, #6f9ef0)) }
  .dot.off { background: transparent }
  .pane { padding: 10px; border-top: var(--border-width-regular, 1px) solid var(--color-border-primary, light-dark(#e4ded4, #343331)) }
  .acts { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px }
  .body { margin: 8px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 320px; overflow: auto; font-size: var(--font-text-sm-size, 13px) }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 2px 10px; margin: 0 }
  dt { color: var(--color-text-secondary, light-dark(#6b6660, #a7a29a)); font-size: var(--font-text-xs-size, 11px) }
  dd { margin: 0; overflow-wrap: anywhere }
  .note { margin-top: 10px; font-size: var(--font-text-xs-size, 11px) }
  .warn { color: var(--color-text-danger, light-dark(#a32c1e, #f0907f)) }
  .ok { color: var(--color-text-success, light-dark(#1f6b3e, #74c995)) }
`

/**
 * The host bridge. A view is an MCP client speaking JSON-RPC over postMessage, which is little
 * enough code to write by hand. Exposes `mcp.call`, `mcp.notify`, `mcp.tool`, `mcp.ready`.
 */
const BRIDGE = `
  const mcp = (() => {
    let nextId = 1
    const pending = new Map()
    const handlers = new Map()
    window.addEventListener('message', (event) => {
      const msg = event.data
      if (!msg || msg.jsonrpc !== '2.0') return
      if (msg.id !== undefined && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id)
        pending.delete(msg.id)
        if (msg.error) reject(new Error(msg.error.message || 'host error'))
        else resolve(msg.result)
        return
      }
      if (!msg.method) return
      if (handlers.has(msg.method)) handlers.get(msg.method)(msg.params || {})
      // The host may ask the view to shut down. Answering keeps it from waiting for a timeout.
      if (msg.id !== undefined) window.parent.postMessage({ jsonrpc: '2.0', id: msg.id, result: {} }, '*')
    })
    const notify = (method, params) => window.parent.postMessage({ jsonrpc: '2.0', method, params }, '*')
    const call = (method, params) =>
      new Promise((resolve, reject) => {
        const id = nextId++
        pending.set(id, { resolve, reject })
        window.parent.postMessage({ jsonrpc: '2.0', id, method, params }, '*')
      })
    const on = (method, handler) => handlers.set(method, handler)
    const tool = async (name, args) => {
      const res = await call('tools/call', { name, arguments: args })
      if (res && res.isError) throw new Error((res.content && res.content[0] && res.content[0].text) || 'tool failed')
      if (res && res.structuredContent) return res.structuredContent
      const text = res && res.content && res.content[0] && res.content[0].text
      try { return text ? JSON.parse(text) : {} } catch { return { text } }
    }
    /** Resolves with the tool result for this view, after the handshake. */
    const ready = async () => {
      const result = new Promise((resolve) => on('ui/notifications/tool-result', resolve))
      const init = await call('ui/initialize', {
        protocolVersion: '2026-01-26',
        capabilities: {},
        clientInfo: { name: 'inboxmux-view', version: '1' },
      })
      notify('ui/notifications/initialized', {})
      const box = (init && init.hostContext && init.hostContext.containerDimensions) || {}
      if ('height' in box) document.documentElement.style.height = '100vh'
      else if (box.maxHeight) document.documentElement.style.maxHeight = box.maxHeight + 'px'
      if ('width' in box) document.documentElement.style.width = '100vw'
      else if (box.maxWidth) document.documentElement.style.maxWidth = box.maxWidth + 'px'
      const theme = init && init.hostContext && init.hostContext.theme
      if (theme === 'light' || theme === 'dark') document.documentElement.style.colorScheme = theme
      const vars = (init && init.hostContext && init.hostContext.styles && init.hostContext.styles.variables) || {}
      for (const [key, value] of Object.entries(vars)) if (value) document.documentElement.style.setProperty(key, value)
      on('ui/notifications/host-context-changed', (params) => {
        const next = params && params.hostContext && params.hostContext.theme
        if (next === 'light' || next === 'dark') document.documentElement.style.colorScheme = next
      })
      let last = ''
      new ResizeObserver(() => {
        const size = Math.ceil(document.body.scrollHeight) + 'x' + Math.ceil(document.body.scrollWidth)
        if (size === last) return
        last = size
        notify('ui/notifications/size-changed', { height: Math.ceil(document.body.scrollHeight) })
      }).observe(document.body)
      return result
    }
    return { call, notify, on, tool, ready }
  })()
  /** Every string on screen goes through a node, so mailbox text can never become markup. */
  const el = (tag, className, text) => {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined && text !== null) node.textContent = String(text)
    return node
  }
  const button = (label, className, onClick) => {
    const node = el('button', className, label)
    node.addEventListener('click', onClick)
    return node
  }
  const open = (url) => mcp.call('ui/open-link', { url }).catch(() => {})
  const say = (text) => mcp.call('ui/message', { role: 'user', content: { type: 'text', text } }).catch(() => {})
  const fail = (node, err) => {
    node.replaceChildren(el('p', 'note warn', (err && err.message) || 'Something went wrong.'))
  }
  // A panel that breaks should say so on screen, not sit there empty.
  const onBreak = (message) => fail(document.getElementById('root'), { message: 'inboxmux panel: ' + message })
  window.addEventListener('error', (event) => onBreak(event.message))
  window.addEventListener('unhandledrejection', (event) => onBreak((event.reason && event.reason.message) || 'failed to load'))
`

function page(title: string, script: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>${STYLE}</style>
</head>
<body>
<div class="wrap" id="root"></div>
<script>${BRIDGE}${script}</script>
</body>
</html>
`
}

/**
 * Inbox list for `search_messages`. Rows open a message through `get_message`, and the buttons
 * call the ordinary mail tools, so what the panel can do never exceeds what the mailbox allows.
 */
export function inboxView(): string {
  return page(
    'inboxmux inbox',
    `
  const root = document.getElementById('root')
  const shortDate = (value) => {
    const when = new Date(value)
    if (isNaN(when)) return ''
    const today = new Date()
    const sameDay = when.toDateString() === today.toDateString()
    return sameDay
      ? when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
      : when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  }
  const sender = (message) => (message.from && (message.from.name || message.from.email)) || 'unknown sender'

  function render(data) {
    const messages = Array.isArray(data.messages) ? data.messages : []
    root.replaceChildren()
    const bar = el('div', 'bar')
    bar.append(el('h1', null, messages.length === 1 ? '1 message' : messages.length + ' messages'))
    for (const entry of data.accounts || []) {
      const label = entry.error ? entry.account + ' failed' : entry.account + ' · ' + entry.returned
      bar.append(el('span', entry.error ? 'chip warn' : 'chip', label))
    }
    root.append(bar)
    if (!messages.length) {
      root.append(el('p', 'dim', 'Nothing matched this search.'))
      return
    }

    const card = el('div', 'card')
    const pane = el('div', 'pane')
    pane.hidden = true
    let openRow = null

    messages.forEach((message) => {
      const row = el('button', 'row')
      row.append(el('span', message.unread ? 'dot' : 'dot off'))
      row.append(el('span', message.unread ? 'who new' : 'who', sender(message)))
      const what = el('span', message.unread ? 'what new' : 'what', message.subject || '(no subject)')
      if (message.snippet) what.append(el('span', 'faint', '  ' + message.snippet))
      row.append(what)
      if (message.hasAttachments) row.append(el('span', 'when faint', 'attachment'))
      row.append(el('span', 'when dim', shortDate(message.date)))
      row.addEventListener('click', () => {
        if (openRow) openRow.classList.remove('on')
        openRow = row
        row.classList.add('on')
        show(message, pane)
      })
      card.append(row)
    })
    card.append(pane)
    root.append(card)
    root.append(el('p', 'note faint', data.notice || ''))
  }

  async function show(message, pane) {
    pane.hidden = false
    pane.replaceChildren(el('p', 'dim', 'Opening…'))
    let full
    try {
      full = (await mcp.tool('get_message', { account: message.account, id: message.id, format: 'text' })).message
    } catch (err) {
      fail(pane, err)
      return
    }
    pane.replaceChildren()
    const head = el('dl')
    const line = (label, value) => {
      if (!value) return
      head.append(el('dt', null, label))
      head.append(el('dd', null, value))
    }
    const names = (list) => (list || []).map((a) => a.name || a.email).join(', ')
    line('From', sender(full))
    line('To', names(full.to))
    line('Cc', names(full.cc))
    line('Subject', full.subject || '(no subject)')
    line('Date', new Date(full.date).toLocaleString())
    line('Mailbox', full.account)
    pane.append(head)
    pane.append(el('p', 'body', full.body || ''))
    if (full.truncated) pane.append(el('p', 'note faint', 'The message is longer than this. Ask for the rest in the chat.'))
    for (const file of full.attachments || []) pane.append(el('span', 'chip', file.filename + ' · ' + Math.round((file.size || 0) / 1024) + ' kB'))

    const acts = el('div', 'acts')
    const act = (label, work) =>
      button(label, null, async (event) => {
        const node = event.currentTarget
        node.disabled = true
        const was = node.textContent
        try {
          await work()
          node.textContent = 'done'
        } catch (err) {
          node.textContent = was
          node.disabled = false
          fail(pane, err)
        }
      })
    acts.append(
      act(full.unread ? 'Mark read' : 'Mark unread', () =>
        mcp.tool('update_message', { account: full.account, id: full.id, read: Boolean(full.unread) }),
      ),
    )
    acts.append(act('Archive', () => mcp.tool('update_message', { account: full.account, id: full.id, archived: true })))
    if (hasTrash) acts.append(act('Trash', () => mcp.tool('trash_message', { account: full.account, id: full.id })))
    acts.append(button('Draft a reply', 'go', () => say('Draft a reply to the message "' + (full.subject || '(no subject)') + '" from ' + sender(full) + ' in ' + full.account + '. Message id ' + full.id + '.')))
    if (full.webLink) acts.append(button('Open in webmail', null, () => open(full.webLink)))
    pane.append(acts)
  }

  let hasTrash = false
  mcp.ready().then((result) => {
    const data = result.structuredContent || {}
    hasTrash = Boolean(data.canTrash)
    render(data)
  })
`,
  )
}

/**
 * Draft card for `create_draft`. The Send button is the point: a person clicks it in the panel,
 * which is a different gate from the client's own approval dialog, and the model never sees the
 * tool behind it.
 */
export function draftView(): string {
  return page(
    'inboxmux draft',
    `
  const root = document.getElementById('root')

  function render(data) {
    root.replaceChildren()
    const bar = el('div', 'bar')
    bar.append(el('h1', null, 'Draft, not sent'))
    bar.append(el('span', 'chip', data.account || ''))
    if (data.attachments) bar.append(el('span', 'chip', data.attachments === 1 ? '1 attachment' : data.attachments + ' attachments'))
    root.append(bar)

    const card = el('div', 'card')
    const pane = el('div', 'pane')
    const head = el('dl')
    const line = (label, value) => {
      if (!value || (Array.isArray(value) && !value.length)) return
      head.append(el('dt', null, label))
      head.append(el('dd', null, Array.isArray(value) ? value.join(', ') : value))
    }
    line('From', data.from || data.account)
    line('To', data.to)
    line('Cc', data.cc)
    line('Bcc', data.bcc)
    line('Subject', data.subject || '(taken from the original)')
    pane.append(head)
    pane.append(el('p', 'body', data.body || ''))
    for (const name of data.attachmentNames || []) pane.append(el('span', 'chip', name))
    card.append(pane)
    root.append(card)

    const acts = el('div', 'acts')
    const status = el('p', 'note dim', data.hint || '')
    if (data.canSend && data.draftId) {
      let armed = false
      const send = button('Send', 'go', async () => {
        if (!armed) {
          armed = true
          send.textContent = 'Send, really'
          status.className = 'note warn'
          status.textContent = 'Click again to send this message. Nothing has gone out yet.'
          return
        }
        send.disabled = true
        send.textContent = 'Sending…'
        try {
          const res = await mcp.tool('send_draft_from_app', { account: data.account, draftId: data.draftId })
          send.textContent = 'Sent'
          status.className = 'note ok'
          status.textContent = 'Sent to ' + (res.recipients || 0) + (res.recipients === 1 ? ' recipient.' : ' recipients.')
          mcp.call('ui/update-model-context', {
            structuredContent: { draftId: data.draftId, account: data.account, sent: true, recipients: res.recipients },
            content: [{ type: 'text', text: 'The user sent draft ' + data.draftId + ' from ' + data.account + ' by clicking Send in the inboxmux panel.' }],
          }).catch(() => {})
        } catch (err) {
          send.disabled = false
          send.textContent = 'Send'
          status.className = 'note warn'
          status.textContent = (err && err.message) || 'The draft was not sent.'
        }
      })
      acts.append(send)
    }
    acts.append(button('Ask for a rewrite', null, () => say('Rewrite draft ' + data.draftId + ' in ' + data.account + '. Keep the recipients.')))
    if (data.webLink) acts.append(button('Open in webmail', null, () => open(data.webLink)))
    root.append(acts)
    root.append(status)
  }

  mcp.ready().then((result) => render(result.structuredContent || {}))
`,
  )
}
