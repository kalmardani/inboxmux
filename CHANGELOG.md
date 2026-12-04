# Changelog

## 0.3.0

- Interactive panels through MCP Apps (SEP-1865, extension `io.modelcontextprotocol/ui`). `search_messages` renders a message list that opens a message in place and marks read, archives, trashes, opens in webmail or asks for a reply. `create_draft` renders the saved draft as a card
- The draft card has its own Send button. It calls `send_draft_from_app`, registered with `visibility: ["app"]`, so the model cannot see or call it and a person has to click. This send path works where the client's approval prompt is skipped, such as bypass permissions mode or a scheduled run
- `capabilities.panelSend` and `INBOXMUX_ALLOW_PANEL_SEND` switch that button off and leave the panel read-only. On by default
- The panels are negotiated. A host that does not advertise MCP Apps gets the same text answers as before, and never sees the panel-only tool
- The draft card shows the recipients read back from the saved draft, so a reply or a forward shows who it is really going to. `draftRecipients` returns `{ to, cc, bcc }`, and the card keeps Bcc under its own header, never under To
- Panels are plain HTML with one inline script, no framework, no network access, and they take colours and fonts from the host theme
- `node tools/preview-views.mjs` renders both panels into `out/panels/` with a stub host, as HTML and as PNG

## 0.2.0

- Sending and trash are on by default, every call goes through the client's approval prompt. `capabilities.send` or `capabilities.trash` set to `false` removes the tools
- `send_message` sends a new message, reply, reply all or forward in one step, checked against `sendAllowlist` on the saved draft
- Forwarding with `forwardMessageId`, keeping the original attachments unless `includeOriginalAttachments` is false
- Local file attachments from `attachmentSources` (home folder by default), never hidden files or the config folder, 25 MB per message
- Large messages use the Gmail upload endpoint and Microsoft upload sessions, the session URL never receives the bearer token
- `update_message` takes `moveTo` for inbox, archive, spam or any folder or label, and restores messages from trash
- `create_folder` creates Gmail labels and Outlook folders
- `INBOXMUX_ALLOW_SEND` and `INBOXMUX_ALLOW_TRASH` accept `0`, `false`, `no` and `off`
- `docs/agent-setup.md`, a runbook an AI agent can follow to set everything up, OAuth apps included, plus `AGENTS.md` and `CLAUDE.md` pointing agents to it

## 0.1.0

First release.

- Gmail and Microsoft Graph (Outlook.com, Microsoft 365) adapters behind one MCP tool set
- Search across all accounts, structured filters, paging, message and thread reading, attachment download
- Read state, star or flag, archive, labels and categories
- Drafts, replies and reply all, Gmail send-as aliases
- Optional `send_draft` with recipient allowlist and optional `trash_message`, both off by default
- Local account manager UI with PKCE OAuth, CSRF and DNS rebinding protection
- Encrypted token store with OS keychain master key
- CLI with `ui`, `accounts`, `label`, `remove`, `setup`, `import`, `doctor` and `admin-consent`
- Clear guidance and an administrator approval link when a Microsoft 365 tenant blocks user consent
