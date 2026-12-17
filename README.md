# hotkit-cli

Hot design, packed for your AI.

> **Before / after image pending:** Same prompt and task, shown as plain AI output beside the result after installing a Hotkit pack. An approved matching pair is needed; existing pack previews show only the finished result.

Find, authorize and install [Hotkit](https://hotkit.dev) skill packs from your terminal or straight from your AI agent (Claude Code, Codex, Cursor, OpenClaw and other agents that load Agent Skills).

One package, two ways to use it:

- **CLI** — `hotkit search`, `hotkit install`, …
- **MCP server** — `hotkit mcp`, so your agent can search and install packs itself.

Requires Node.js 22 or newer.

## Quick start

```bash
npx hotkit-cli@latest search "launch video"
npx hotkit-cli@latest info <slug>
npx hotkit-cli@latest login            # for paid packs, opens a browser approval page
npx hotkit-cli@latest install <slug> --agent claude-code
```

Commands: `login`, `status`, `logout`, `search <query>`, `info <slug>`, `install <slug> [--agent <name> | --target <dir>] [--force]`, `mcp`.

### Free packs, no account

Search, inspect and install free packs without signing in. Replace `<free-slug>` with the slug of a pack that shows `"free": true` in `info`.

```bash
npx hotkit-cli install <free-slug>
```

If you’re already signed in, installs use your account. Paid packs require sign-in and a Pro membership. The CLI shows an upgrade link if needed and never buys anything.

### Install locations

| `--agent` | Skills directory |
|---|---|
| `claude-code` | `~/.claude/skills` |
| `codex`, `cursor`, `gemini-cli`, `opencode`, `shared` (default) | `~/.agents/skills` |
| `openclaw` | `~/.openclaw/workspace/skills` |

Use `--target <dir>` for any other parent directory (cannot be combined with `--agent`). `--force` replaces an installed pack and keeps the three most recent backups.

## MCP setup

Claude Code (`.mcp.json`) / Cursor (`.cursor/mcp.json`):

```json
{"mcpServers":{"hotkit":{"command":"npx","args":["--yes","hotkit-cli@latest","mcp"]}}}
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.hotkit]
command = "npx"
args = ["--yes", "hotkit-cli@latest", "mcp"]
```

Tools: `search_skills`, `get_skill`, `connect_account`, `connection_status`, `account_status`, `install_skill`.

## Security

- Sign-in uses a browser device-approval flow; the 30-day install grant is stored in your OS credential store (macOS Keychain, Windows Credential Manager, Linux Secret Service with a private 0600 file fallback). Tokens never appear in output, arguments, logs or `.env` files.
- Revoke access any time from your Hotkit account page or with `hotkit logout`.
- Archives are verified (size + SHA-256) and checked for path traversal, symlinks, duplicates and oversize before an atomic install. Archive scripts are never executed.

## Configuration

Default service: `https://hotkit.dev`. Override with `HOTKIT_URL` or `--base-url`.

## License

MIT

## Studio

The same MCP server also edits Studio drafts using your existing `connect_account` authorization. Existing connections work automatically. Studio requires sign-in even for free packs. Restart your AI after installing an updated CLI to discover the seven Studio tools.

| Tool | Use |
|---|---|
| `studio_list_packs` | Find editable packs and access, optionally `tool` or `mine` |
| `studio_get_fields` | Read localized fields and limits, including packs outside your plan |
| `studio_read_draft` | Read latest content by `slug` or `draftId` |
| `studio_write_draft` | Apply field changes, add/remove/reorder pages, save with revision checks |
| `studio_get_link` | Return a `preview` or `edit` link |
| `studio_export` | Return a browser export link: Deck PPTX/PDF/PNG/JPG; Still PNG/JPG |
| `studio_list_drafts` | List your drafts, optionally by `slug` |

For example, ask your AI: “Use Investor Pitch 10, replace the company name with Acme, and give me a PPTX export link.” The AI should inspect fields, read the current draft, write changes, then call `studio_export`. **The AI must give you that URL to click in a browser already signed in to the same Hotkit account.** The browser creates and downloads the file; generating a link does not use quota. Actual exports keep the existing daily quota rules.

`studio_write_draft` accepts exactly one locator (`slug` or `draftId`) and either `changes` or complete `content`. Changes examples:

```json
{"slug":"investor-pitch-10","changes":[{"op":"set","path":"deck.title","value":"Acme"},{"op":"set","path":"slides[0].text1","value":"Acme"}]}
```

Operations: `set`/`remove` at an existing field path; `insert` with array `path`, `index`, `value`; `move` with array `path`, `from`, `to`. Page counts/types still obey the pack schema. Complete `content` requires `baseRevision` from the preceding read. Each write reads latest content first, preserves untouched fields, and sends the complete draft with its current revision. A conflict is retried once only if the changed fields have not changed remotely; overlapping changes are returned for AI/user resolution. Validation errors return the server's `422 problems` intact for the AI to fix.

Phase 1 does not edit image fields or upload `_studioAssets`. Keep example images unchanged; replace images in the browser, where they remain local. AI and browser edit the same server draft when opened with `?draft=`; drafts unused for 90 days expire. Opening Studio directly continues using browser storage.

On `401`, use `connect_account`. On `403`, show the Pro membership link. The AI never pays. On `409 EDITOR_COMING_SOON`, show the preview link. Studio edits predefined fields; use `install_skill` when you need custom layouts or source changes.

Related tests: `node --test tests/studio.test.mjs`.
