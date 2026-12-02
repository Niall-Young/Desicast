# DesiCast CLI Package

Publishable standalone npm/pnpm package (`desicast`) distributing the CLI (`desicast`), stdio MCP server (`desicast-mcp`), and bundled Codex plugin without Electron.

## Package boundaries

- Keep runtime dependencies minimal (`sharp` only); never add Electron, React, Vite, or Playwright to this package.
- Keep `version` aligned with the root `package.json` and Codex plugin manifests.
- Treat `dist/`, `plugin/`, and `LICENSE` inside this directory as generated build outputs produced by `npm run build:cli` (or `prepack`) from the repository root; do not hand-edit generated files here.
