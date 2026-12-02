# DesiCast CLI

[中文](#中文) | [English](#english)

<a id="中文"></a>

## 中文

DesiCast 零常驻命令行、Agent Skill 与 Codex 插件分发包，无需安装 Electron 桌面客户端，也无需常驻本地 MCP 进程，即可通过 npm / pnpm 安装并在终端、Codex 或 Claude Code 中按需检索、预览、管理与导出公共及团队 SVG 图标。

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

# 安装零常驻 DesiCast Codex 插件（CLI + Skill，不挂载常驻 MCP）
desicast setup codex --install

# 显式按需启用可选 MCP 服务（含 MCP Apps 面板，支持空闲自动退出）
desicast mcp --idle-timeout 300
```

<a id="english"></a>

## English

Zero-resident CLI, version-matched Agent Skill, and Codex plugin package for DesiCast. Install with npm or pnpm without Electron and without keeping a background MCP daemon alive—search, visually preview, manage, and export public and team SVG icons on demand from your terminal, Codex, or Claude Code.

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

# Install the zero-resident DesiCast Codex plugin (CLI + Skill, no resident MCP)
desicast setup codex --install

# Optional explicit MCP server with idle auto-exit (opt-in only)
desicast mcp --idle-timeout 300
```
