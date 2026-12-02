# DesiCast CLI Package

Publishable standalone npm/pnpm package (`desicast`) distributing only the zero-resident CLI (`desicast`) and optional stdio MCP server (`desicast-mcp`) without Electron or the standalone Codex plugin.

## Package boundaries

- Keep runtime dependencies minimal (`sharp` only); never add Electron, React, Vite, or Playwright to this package.
- Keep `version` aligned with the root `package.json` and Codex plugin manifests.
- Do not bundle `plugins/desicast` inside this package; the Codex plugin is released separately as `desicast-plugin-<version>.zip`.
- Treat `dist/` and `LICENSE` inside this directory as generated build outputs produced by `npm run build:cli` (or `prepack`) from the repository root; do not hand-edit generated files here.
