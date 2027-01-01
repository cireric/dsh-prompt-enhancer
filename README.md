<div align="center">

[🇨🇳 中文](./README.zh.md) | 🌐 **English**

</div>

# dsh-prompt-enhancer

A DSH (DeepSeek Harness) Web plugin for managing, improving, and reusing prompts without leaving the chat input.

## Features

- **Prompt library:** open the manager from the composer picker or sidebar. Create and edit prompts, search, sort, group by tag, and track usage. Save selected text or the current draft, restore deleted entries from the recycle bin, and export or preview JSON backups.
- **Reuse and templates:** type `#` to find prompts, or use the composer picker to append, overwrite, or insert and send. Fill `{{name}}` variables before insertion. Templates can define descriptions and defaults; the library can remember values for each template.
- **Context suggestions:** show up to five library prompts that match keywords in the current draft. The last three user messages help rank matches; they don't make a prompt eligible on their own. This runs in the browser without an AI request.
- **AI optimization:** use Light polish for an editable revision, or Enhance as template for an editable template with optional suggestions. Try variable values without changing the template, or save it to the library.
- **Check prompt:** review findings for the current composer draft, select suggestions, and generate an editable revision. Applying it to the composer does not send a message or save a library entry.
- **Draft from an idea:** start even with an empty composer in a centered draft workspace with per-chat in-memory resume (closing keeps your draft; refresh/restart persistence is not promised). Requires an explicitly configured provider and model before sending. Supports Direct generation and Smart drafting (drafts once requirements are clear, pausing at a checkpoint every 3 rounds when open decisions remain). Optional context includes executor capabilities, multiple typed reference materials, standalone keyword search, and opt-in current-chat referencing (preview first, exclude individual messages, new messages are never auto-added; falls back to manual pasting when unavailable). After drafting, review the brief, apply scoped corrections, view previous drafts, compare and undo the latest revision, run draft checks (suggestions only prefill feedback), or enhance as a template. Applying checks active hard constraints and composer version, and only fills without sending. *Note: real-model and downstream quality blind evaluation has not been run yet; no quality gain is claimed.*
- **Library rollback:** when a saved entry has an AI source version, switch between the original and the optimized body from its library details. This is not composer undo.
- **Skill export:** export to `$DSH_HOME/skills/<name>/SKILL.md`. You can preview the file and ask AI to suggest a name, description, and optional `whenToUse`. An outdated export is marked for re-export; it is not updated automatically or imported back into the library.
- **Settings:** in DSH Settings, choose the AI provider and model, manager panel width and height (default 420 × 560, range 200–2000), library and AI button visibility and icon-or-text style, sidebar entry visibility, `#` and context suggestions, selection capture, and the library limit (default 300, range 1–10000).

The plugin registers **zero `systemPrompt` sections**. It does not inject prompts, roles, or Skills into sessions.

## Install

The package is not published to npm. From the checkout root, install it into an existing DSH Web profile. The checkout includes the runtime bundles, so you don't need to build first. The package requires Node.js 22.19 or later; use a Node.js version supported by your DSH release. `DSH_HOME` defaults to `~/.dsh`.

```sh
node "${DSH_HOME:-$HOME/.dsh}/profiles/node_modules/@deepseek-ai/dsh/lib/bin.js" plugin --profile web add "$(pwd)"
```

After a `link:` install, the profile reads the checkout directly. When you change the source, run `npm run build` and restart `dsh web`; no file copying is needed. To confirm the profile entry:

```sh
node "${DSH_HOME:-$HOME/.dsh}/profiles/node_modules/@deepseek-ai/dsh/lib/bin.js" --profile web --dump-config | grep -A2 'dsh-prompt-enhancer'
```

## Usage notes

- If the `#` overlay is open, dismiss it before opening the prompt picker with the keyboard. Closing the picker does not automatically reopen the `#` overlay.
- Closing or unmounting the variable dialog discards in-progress values. A library template's previously remembered values are separate.
- JSON backups contain active prompts and tags, not the recycle bin, remembered variable values, or exported Skill files. Confirming an import replaces local entries with matching IDs, including entries in the recycle bin; local Skill bindings are kept, and replaced bound entries are marked for re-export.
- Plugin data lives under `$DSH_HOME/prompt-enhancer/`: the SQLite library database is `db/prompts.db`, and AI request diagnostic logs are written to `log/review-YYYY-MM-DD.jsonl`.
- Generative AI actions use DSH's configured model providers. The optional source search in **Draft from an idea** runs only when requested and sends the search keywords to DSH's search service; returned links are leads, not verified facts. If a structured AI request stalls or produces no answer, see [AI model troubleshooting (Chinese)](docs/troubleshooting-ai.md).
- **Draft data flow and known limits:** draft turn/check/refine endpoints send `Cache-Control: no-store`, bypass the shared result cache, never fall back across providers, and never log prompt bodies, model outputs, or raw error text. Draft workspaces live strictly in browser page memory and are not written to SQLite. Under `dsh-v0.3.0-rc.5`, `setDraft` returns `void` with no attributable receipt, so writes remain `unconfirmed` and keep the draft for manual verification; same-name adapter endpoint changes emit no event (architecture D64); `uiConversation` snapshot projections do not prove full history or finality; after upgrading, restart `dsh web` and refresh all open tabs—mixed old/new pages and backend are not supported (retired `/ai/draft` and `/ai/check` with `draftContext` still return `409 version-incompatible`).
- **Rollback:** stop using drafting/chat references, restore the previously verified source plus `lib/index.js` and `lib/client.js`, restart `dsh web`, and refresh open tabs. No SQLite migration or `$DSH_HOME/profiles/` edit is required. Older versions do not retain the new privacy and receiver-boundary guarantees.

## Development

Use Node 24 to match CI. The full local verification uses DSH packages from an initialized profile; `link-dsh-deps` links them into this checkout's `node_modules`.

```sh
npm install --cache .npm-cache
npm run link-dsh-deps
npm run verify
```

`npm run verify` runs typecheck, all Node tests, build, and smoke. Source changes and the rebuilt `lib/` bundles belong in the same commit.

GitHub Actions runs a DSH-free test subset and checks that the tracked bundles match the rebuild. This is not full local verification or a live DSH Web test. To reproduce CI in a clean checkout:

```sh
npm ci --cache .npm-cache
npm run verify:ci
```

`npm ci` replaces `node_modules`, so use a separate checkout if your development checkout has linked DSH packages. See [Architecture](docs/architecture.md) for host services, slots, storage, and design decisions. See [AGENTS.md](AGENTS.md) for repository rules and acceptance requirements.

## Origin and license

This project is derived from [`master1Sun/dsh-prompt-library`](https://github.com/master1Sun/dsh-prompt-library) v0.16.0 (MIT). The upstream MIT text and `Copyright (c) master1Sun` notice are preserved in [`LICENSE`](LICENSE).
