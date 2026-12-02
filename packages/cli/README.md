# DesiCast CLI

[中文](#中文) | [English](#english)

<a id="中文"></a>

## 中文

DesiCast 零常驻独立命令行分发包（仅包含 CLI、版本自匹配 Skill 命令与可选按需 MCP 服务，不包含 Electron 桌面客户端，也不内置 Codex 插件包），可通过 npm / pnpm 安装并在终端、Codex 或 Claude Code 中按需检索、预览、管理与导出公共及团队 SVG 图标。如需独立 Codex 插件，请下载 Release 中的 `desicast-plugin-<version>.zip`。

### 安装

需要 Node.js >= 24。

```sh
npm install -g desicast
# 或
pnpm add -g desicast
```

### 快速开始

```sh
# 查看运行环境、数据目录与来源状态（执行完即退出）
desicast status --json
desicast sources --json

# 检索图标
desicast search arrow --json

# 生成编号 PNG 视觉预览拼图或交互式 HTML 预览（无需打开桌面端）
desicast preview search --out ./preview.png
desicast preview search --html ./preview.html

# 导出 React / Vue / SVG / HTML / SwiftUI 代码
desicast get public:lucide:search --target react

# 输出版本自匹配的 Agent Skill 指南，或安装轻量 Skill 入口
desicast skill
desicast skills install --agent all

# 若已下载独立插件包（desicast-plugin-<version>.zip），也可通过 CLI 协助安装
desicast setup codex --plugin-dir ./desicast-plugin-<version> --install

# 显式按需启用可选 MCP 服务（含 MCP Apps 面板，支持空闲自动退出）
desicast mcp --idle-timeout 300
```

<a id="english"></a>

## English

Zero-resident standalone CLI package for DesiCast (includes the `desicast` CLI, version-matched `desicast skill` commands, and optional on-demand MCP server—without Electron and without bundling the standalone Codex plugin). Install with npm or pnpm to search, visually preview, manage, and export public and team SVG icons on demand from your terminal, Codex, or Claude Code. For the standalone Codex plugin, download `desicast-plugin-<version>.zip` from GitHub Releases.

### Installation

Requires Node.js >= 24.

```sh
npm install -g desicast
# or
pnpm add -g desicast
```

### Quick Start

```sh
# Check status and sources (runs on demand and exits immediately)
desicast status --json
desicast sources --json

# Search icons
desicast search arrow --json

# Generate a labeled PNG contact sheet or interactive HTML preview
desicast preview search --out ./preview.png
desicast preview search --html ./preview.html

# Export SVG, HTML, React, Vue, or SwiftUI code
desicast get public:lucide:search --target react

# Print the version-matched Agent Skill or install lightweight Skill stubs
desicast skill
desicast skills install --agent all

# Optional: install from an extracted standalone plugin archive (desicast-plugin-<version>.zip)
desicast setup codex --plugin-dir ./desicast-plugin-<version> --install

# Optional explicit MCP server with idle auto-exit (opt-in only)
desicast mcp --idle-timeout 300
```
