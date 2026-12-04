import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { describe, expect, it } from 'vitest'
import { draftView, hostSupportsApps, inboxView, UI_EXTENSION, UI_MIME, VIEW_DRAFT, VIEW_INBOX } from '../src/apps.js'
import { createMcpServer, type ServerDeps } from '../src/server.js'
import { UserFacingError, type AccountMeta, type MailProvider, type MessageSummary } from '../src/types.js'
import { account, tempDir } from './helpers.js'

const gmail = account({ email: 'me@gmail.com', label: 'home' })

function summary(id: string): MessageSummary {
  return {
    account: gmail.email,
    id,
    threadId: `t-${id}`,
    date: '2026-03-02T00:00:00Z',
    from: { name: 'Sender', email: 'sender@example.com' },
    to: [],
    subject: id,
    snippet: '',
    unread: true,
    starred: false,
    hasAttachments: false,
  }
}

function fakeProvider(overrides: Partial<MailProvider> = {}): MailProvider {
  return {
    search: async () => ({ messages: [summary('m1'), summary('m2')] }),
    getMessage: async (id) => ({ ...summary(id), cc: [], replyTo: [], body: 'hello', bodyFormat: 'text', truncated: false, attachments: [] }),
    getThread: async () => [],
    listFolders: async () => [],
    createFolder: async (name) => ({ id: name, name, kind: 'user' }),
    updateMessage: async () => undefined,
    createDraft: async () => ({ draftId: 'd1', threadId: 't1', webLink: 'https://mail.example.com/d1' }),
    draftRecipients: async () => ({ to: ['original@example.com'], cc: [], bcc: [] }),
    sendDraft: async () => undefined,
    trash: async () => undefined,
    getAttachment: async () => ({ filename: 'a.txt', mimeType: 'text/plain', data: Buffer.from('x') }),
    ...overrides,
  }
}

/** `apps: true` makes the test client advertise the MCP Apps extension, like Claude or VS Code. */
async function connect(options: { apps?: boolean; config?: Partial<ServerDeps['config']>; provider?: Partial<MailProvider> } = {}) {
  const deps: ServerDeps = {
    accounts: {
      list: () => [gmail],
      resolve: (ref) => {
        if (ref.toLowerCase() === gmail.email || ref.toLowerCase() === gmail.label) return gmail as AccountMeta
        throw new UserFacingError('unknown_account', `No connected account matches "${ref}".`, 404)
      },
    },
    provider: () => fakeProvider(options.provider),
    config: {
      capabilities: { send: false, trash: true, panelSend: true },
      sendAllowlist: [],
      attachmentsDir: tempDir(),
      attachmentSources: [tempDir()],
      ...options.config,
    },
    version: 'test',
  }
  const server = createMcpServer(deps)
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  const client = new Client(
    { name: 'test-host', version: '1' },
    { capabilities: options.apps ? { extensions: { [UI_EXTENSION]: { mimeTypes: [UI_MIME] } } } : {} },
  )
  await Promise.all([server.connect(serverSide), client.connect(clientSide)])
  const call = async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })) as {
      isError?: boolean
      content: Array<{ text: string }>
      structuredContent?: Record<string, never>
    }
  return { client, call }
}

describe('hostSupportsApps', () => {
  it('accepts a host that advertises the extension with an HTML mime type', () => {
    expect(hostSupportsApps({ extensions: { [UI_EXTENSION]: { mimeTypes: [UI_MIME] } } })).toBe(true)
    expect(hostSupportsApps({ extensions: { [UI_EXTENSION]: { mimeTypes: ['text/html'] } } })).toBe(true)
  })

  it('says no to anything else', () => {
    expect(hostSupportsApps(undefined)).toBe(false)
    expect(hostSupportsApps({})).toBe(false)
    expect(hostSupportsApps({ extensions: {} })).toBe(false)
    expect(hostSupportsApps({ extensions: { [UI_EXTENSION]: {} } })).toBe(false)
    expect(hostSupportsApps({ extensions: { [UI_EXTENSION]: { mimeTypes: 'text/html' } } })).toBe(false)
    expect(hostSupportsApps({ extensions: { [UI_EXTENSION]: { mimeTypes: ['text/uri-list'] } } })).toBe(false)
    expect(hostSupportsApps({ extensions: { 'other/ext': { mimeTypes: [UI_MIME] } } })).toBe(false)
  })
})

describe('panels on a host without MCP Apps', () => {
  it('answers with text only and hides the panel-only send tool', async () => {
    const { client, call } = await connect()
    const search = await call('search_messages', { account: gmail.email })
    expect(search.structuredContent).toBeUndefined()
    expect(JSON.parse(search.content[0]?.text ?? '{}').messages).toHaveLength(2)

    const draft = await call('create_draft', { account: gmail.email, to: ['friend@example.com'], subject: 'Hi', body: 'text' })
    expect(draft.structuredContent).toBeUndefined()

    const names = (await client.listTools()).tools.map((tool) => tool.name)
    expect(names).not.toContain('send_draft_from_app')
    expect(names).toContain('search_messages')
  })
})

describe('panels on a host with MCP Apps', () => {
  it('serves both views as HTML resources', async () => {
    const { client } = await connect({ apps: true })
    for (const uri of [VIEW_INBOX, VIEW_DRAFT]) {
      const read = await client.readResource({ uri })
      const entry = read.contents[0] as { mimeType?: string; text?: string }
      expect(entry.mimeType).toBe(UI_MIME)
      expect(entry.text).toContain('ui/initialize')
      expect(entry.text).toContain('ui/notifications/initialized')
    }
  })

  it('adds the message list payload to a search', async () => {
    const { call } = await connect({ apps: true })
    const search = await call('search_messages', { account: gmail.email })
    const view = search.structuredContent as unknown as { messages: MessageSummary[]; accounts: Array<{ account: string }>; canTrash: boolean }
    expect(view.messages).toHaveLength(2)
    expect(view.accounts[0]?.account).toBe(gmail.email)
    expect(view.canTrash).toBe(true)
    // The text answer stays the model's copy, unchanged.
    expect(JSON.parse(search.content[0]?.text ?? '{}').messages).toHaveLength(2)
  })

  it('shows the recipients of the saved draft, not the ones in the arguments', async () => {
    const { call } = await connect({ apps: true })
    const draft = await call('create_draft', { account: gmail.email, replyToMessageId: 'm1', body: 'text' })
    const view = draft.structuredContent as unknown as { to: string[]; draftId: string; canSend: boolean; webLink: string; body: string }
    expect(view.to).toEqual(['original@example.com'])
    expect(view.draftId).toBe('d1')
    expect(view.webLink).toBe('https://mail.example.com/d1')
    expect(view.body).toBe('text')
    expect(view.canSend).toBe(true)
  })

  it('shows a blind copy under Bcc only, never under To', async () => {
    const { call } = await connect({
      apps: true,
      provider: { draftRecipients: async () => ({ to: ['client@example.com'], cc: [], bcc: ['me@example.com'] }) },
    })
    const draft = await call('create_draft', { account: gmail.email, to: ['client@example.com'], bcc: ['me@example.com'], subject: 'Hi', body: 'text' })
    const view = draft.structuredContent as unknown as { to: string[]; cc: string[]; bcc: string[] }
    expect(view.to).toEqual(['client@example.com'])
    expect(view.bcc).toEqual(['me@example.com'])
  })

  it('keeps the draft payload when the mailbox cannot list its recipients', async () => {
    const { call } = await connect({ apps: true, provider: { draftRecipients: async () => Promise.reject(new Error('no access')) } })
    const draft = await call('create_draft', { account: gmail.email, to: ['friend@example.com'], subject: 'Hi', body: 'text' })
    expect((draft.structuredContent as unknown as { to: string[] }).to).toEqual(['friend@example.com'])
  })

  it('offers the send tool to the panel only, and never to the model', async () => {
    const { client } = await connect({ apps: true })
    const tool = (await client.listTools()).tools.find((entry) => entry.name === 'send_draft_from_app')
    expect(tool).toBeDefined()
    expect((tool?._meta as { ui?: { visibility?: string[]; resourceUri?: string } })?.ui).toEqual({ visibility: ['app'], resourceUri: VIEW_DRAFT })
  })

  it('sends a draft the panel approved', async () => {
    let sent = ''
    const { call } = await connect({ apps: true, provider: { sendDraft: async (id) => void (sent = id) } })
    const res = await call('send_draft_from_app', { account: gmail.email, draftId: 'd1' })
    expect(res.isError).toBeFalsy()
    expect(sent).toBe('d1')
    expect(JSON.parse(res.content[0]?.text ?? '{}')).toMatchObject({ sent: true, recipients: 1 })
  })

  it('still checks the send allowlist against the saved draft', async () => {
    const { call } = await connect({ apps: true, config: { sendAllowlist: ['@allowed.com'] }, provider: { sendDraft: async () => Promise.reject(new Error('sent')) } })
    const res = await call('send_draft_from_app', { account: gmail.email, draftId: 'd1' })
    expect(res.isError).toBe(true)
    expect(res.content[0]?.text).toContain('original@example.com')
  })

  it('leaves the panel read-only when panelSend is off', async () => {
    const { client, call } = await connect({ apps: true, config: { capabilities: { send: false, trash: true, panelSend: false } } })
    expect((await client.listTools()).tools.map((tool) => tool.name)).not.toContain('send_draft_from_app')
    const draft = await call('create_draft', { account: gmail.email, to: ['friend@example.com'], subject: 'Hi', body: 'text' })
    expect((draft.structuredContent as unknown as { canSend: boolean }).canSend).toBe(false)
  })
})

describe('view HTML', () => {
  const views = { inbox: inboxView(), draft: draftView() }

  it('never writes mailbox text into markup', () => {
    for (const html of Object.values(views)) {
      expect(html).not.toContain('innerHTML')
      expect(html).not.toContain('insertAdjacentHTML')
      expect(html).not.toContain('document.write')
    }
  })

  it('loads nothing from the network', () => {
    for (const html of Object.values(views)) {
      expect(html).not.toMatch(/https?:\/\//)
      expect(html).not.toContain('fetch(')
      expect(html).not.toContain('XMLHttpRequest')
    }
  })

  it('ships a syntactically valid inline script', () => {
    for (const html of Object.values(views)) {
      const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'))
      expect(script.length).toBeGreaterThan(1000)
      expect(() => new Function(script)).not.toThrow()
    }
  })

  it('calls the panel-only tool from the draft view and not from the inbox view', () => {
    expect(views.draft).toContain('send_draft_from_app')
    expect(views.inbox).not.toContain('send_draft_from_app')
  })
})
