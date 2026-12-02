# DesiCast CLI

[中文](#中文) | [English](#english)

<a id="中文"></a>

## 中文

DesiCast 独立命令行、MCP 服务与 Codex 插件分发包，无需安装 Electron 桌面客户端，即可直接通过 npm / pnpm 安装并在终端或 Codex 中检索、预览、管理与导出公共及团队 SVG 图标。

### 安装

需要 Node.js >= 24。

```sh
npm install -g desicast
# 或
pnpm add -g desicast
```

### 快速开始

```sh
# 检索图标
desicast search arrow

# 生成编号预览拼图 PNG
desicast preview search --out ./preview.png

# 导出 React / Vue / SVG / HTML / SwiftUI 代码
desicast get public:lucide:search --target react

# 启动 stdio MCP 服务（支持 MCP Apps 交互预览）
desicast mcp

# 生成或写入 Codex MCP 配置
desicast setup mcp --client codex --write

# 一键安装 DesiCast Codex 插件（在 Codex 中直接预览与操作）
desicast setup codex --install
```

<a id="english"></a>

## English

Standalone CLI, MCP server, and Codex plugin package for DesiCast. Install with npm or pnpm without installing the Electron desktop app, then search, visually preview, manage, and export public and team SVG icons directly from your terminal or inside Codex.

### Installation

Requires Node.js >= 24.

```sh
npm install -g desicast
# or
pnpm add -g desicast
```

### Quick Start

```sh
# Search icons
desicast search arrow

# Render a labeled PNG contact sheet
desicast preview search --out ./preview.png

# Export SVG, HTML, React, Vue, or SwiftUI code
desicast get public:lucide:search --target react

# Start the stdio MCP server (with MCP Apps interactive UI)
desicast mcp

# Configure DesiCast MCP for Codex
desicast setup mcp --client codex --write

# Install the DesiCast Codex plugin for in-Codex preview and management
desicast setup codex --install
```
