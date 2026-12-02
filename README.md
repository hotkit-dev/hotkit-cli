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
npx hotkit-cli@latest login            # opens a browser approval page
npx hotkit-cli@latest install <slug> --agent claude-code
```

Commands: `login`, `status`, `logout`, `search <query>`, `info <slug>`, `install <slug> [--agent <name> | --target <dir>] [--force]`, `mcp`.

Search and info work without an account. Installing requires signing in; free packs need an account, paid packs need a purchase or membership. The CLI never buys anything — it shows the upgrade link and you retry after purchase.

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
