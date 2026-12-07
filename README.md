<a id="readme-top"></a>

[中文](#中文) | [English](#english)

<div align="center">

  <img src="./assets/icon.png" width="112" height="112" alt="DesiCast Logo" />

  <h1>DesiCast</h1>

  <p>
    <strong>公共及团队 SVG 图库，为人和 AI Agent 提供统一的图标使用入口</strong>
    <br />
    <em>Public & team SVG icon library for humans and AI agents.</em>
  </p>

  <p>
    <a href="https://github.com/Niall-Young/Iconcast"><img src="https://img.shields.io/badge/Platform-macOS%20(Apple%20Silicon)-000000?style=flat-square&logo=apple&logoColor=white" alt="Platform: macOS" /></a>
    <img src="https://img.shields.io/badge/Electron-44.5-47848F?style=flat-square&logo=electron&logoColor=white" alt="Electron: 44.5" />
    <img src="https://img.shields.io/badge/Node.js-%3E%3D24-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node: >=24" />
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript: 5.9" />
    <img src="https://img.shields.io/badge/Protocol-MCP%20Server-8A2BE2?style=flat-square" alt="MCP Server" />
    <img src="https://img.shields.io/badge/Design%20System-Gendesign-111111?style=flat-square" alt="Gendesign" />
  </p>

  <p>
    <img src="https://img.shields.io/badge/Export-React%2019-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/Export-Vue%203.5-4FC08D?style=flat-square&logo=vuedotjs&logoColor=white" alt="Vue 3.5" />
    <img src="https://img.shields.io/badge/Export-SwiftUI-F05138?style=flat-square&logo=swift&logoColor=white" alt="SwiftUI" />
    <img src="https://img.shields.io/badge/Storage-SQLite%20WAL-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite WAL" />
    <img src="https://img.shields.io/badge/Security-macOS%20Keychain-555555?style=flat-square&logo=apple&logoColor=white" alt="macOS Keychain" />
  </p>

  <p>
    <b><a href="#-简体中文">简体中文</a></b>
    &nbsp; • &nbsp;
    <b><a href="#-english">English</a></b>
  </p>

</div>

---

<a id="-简体中文"></a>
<a id="中文"></a>
<a id="zh-cn"></a>

## 中文

通用设置的「菜单栏中显示」默认关闭，开启后立即显示菜单栏图标，关闭窗口后继续运行；菜单采用零轮询设计，显示按需 CLI 状态并提供打开 DesiCast 或退出应用，不再后台轮询 MCP 连接；关闭开关立即移除图标，设置在重启后保留。

> 🌐 **语言切换 / Language**: [English Version](#-english) &nbsp;|&nbsp; [回到顶部 / Back to Top](#readme-top)

### 项目简介

DesiCast 提供 macOS Electron 桌面应用（基于 [Gendesign Design System](https://github.com/Niall-Young/Gendesign-Design-system) 真实组件、Base UI 和 Nico 主题，且安装包内参考 Orca 模式同步附带 `desicast` CLI）、免 Electron 的独立 npm / pnpm CLI 包（`packages/cli`）、零常驻 Codex 插件 / 版本自匹配 Agent Skill 以及显式按需启用的可选 stdio MCP 服务，所有入口共用同一套图库、缓存、搜索与导出核心。

品牌标识为浅色暖瓷玻璃底板上的「双生透镜（Dual Lens）」：圆角方框（人类 UI 图库）与正圆（AI Agent 投射）两层半透明烟熏玻璃环交错叠加，布尔交集处聚焦为橙红液态玻璃光学透镜，并包含深色外观银灰玻璃适配。`assets/Desicast.icon` 保存 Icon Composer 分层源文件，圆角方环、圆环与光学交集透镜使用独立 SVG 图层；`assets/icon.svg` 保留矢量预览，`assets/trayTemplate.svg` 与配套 PNG 提供单色菜单栏模板图标。运行 `npm run icon:generate` 使用 Xcode 内置的 Icon Composer 渲染工具生成 PNG 和 ICNS，并在 1024px 画布中添加每边 96px 的透明留边。该命令需要安装包含 Icon Composer 的 Xcode；可通过 `ICON_COMPOSER_TOOL` 指定 `ictool` 路径。Electron 当前使用静态玻璃渲染，不随系统光照动态变化。桌面名称为 DesiCast，包名和 MCP 注册名为 `desicast`。默认数据目录、SQLite 文件名与 Keychain 服务名也已更名；不会自动迁移旧 Iconcast 数据或凭据，已有 MCP 客户端需重新注册。

### 核心能力

- **公共图库检索**：浏览及搜索 Iconify 公共图库，按需获取 SVG，展示来源及许可证。
- **团队私有同步**：连接公开或私有 GitHub、GitLab、自托管 GitLab HTTPS 仓库，按需选择分支和 SVG 目录。
- **原子增量快照**：原子同步团队图标并保留提交 SHA；同步失败时自动继续使用上一份安全缓存。
- **双模搜索**：中英文关键词搜索；可使用用户配置的多模态模型进行参考图片的相似形状搜索。
- **多技术导出**：一键复制 SVG（可直接嵌入 HTML）、React TSX、Vue SFC 代码，导出 SwiftUI SVG image set 及配套调用代码。桌面提供 SVG、React、Vue、SwiftUI 四种格式；MCP 仍支持 `html` 目标。
- **零常驻 CLI 与一体化交付**：支持通过 `npm` / `pnpm` 直接安装免 Electron 的独立 CLI（`desicast`），同时 macOS Electron 安装包参考 Orca 模式随应用附带 `DesiCast.app/Contents/Resources/bin/desicast`，并支持在桌面端一键软链安装到 PATH；普通命令按需执行完立即关闭 SQLite 并退出，懒加载 `sharp` 等重依赖，不常驻后台进程、不进行心跳写盘或托盘轮询。
- **零常驻 Codex 插件与内嵌预览**：内置纯 CLI + Skill 的 Codex 插件（`plugins/desicast`）与仓库市场清单（`.agents/plugins/marketplace.json`），默认不挂载常驻本地 MCP；支持 `desicast skill` 输出版本严格匹配的 Agent 指南、`desicast preview --out` 渲染编号 PNG 拼图以及 `desicast preview --html` 生成零服务端交互式 HTML 预览，无需打开客户端即可在 Codex 内直接预览、管理图库与导出代码；需要 MCP Apps 面板（`ui://desicast/browser.html`）时仍可通过 `desicast mcp --idle-timeout <sec>` 显式按需启用。

默认启用 Lucide、Tabler Icons、Unicons、MingCute、Google Material Icons 和 Eva Icons 六个常用开源图标库；在「设置 → 图标库」中可点击「添加开源图标库」浏览完整的 Iconify 开源图库目录，支持按名称、前缀、作者搜索及按安装状态（全部、已安装、未安装）筛选，并在添加前按卡片预览多个真实图标样式。用户手动添加的开源图标库会同步出现在首页、侧栏、顶部切换器和全局搜索中，也可在设置或右键菜单中随时移除。侧栏显示公共目录的实际图标总数（不是下载缓存数量），团队库显示成功索引的 SVG 数量。公共目录每天缓存、每小时自动检查，并可使用「刷新图库」立即检查，刷新期间按钮显示 loading 并阻止重复点击，成功后显示 message 提示；团队库同步后记录新增、SVG 更新和删除。公共库徽标提示目录数量、可用版本及 API 最后修改时间变化；旧缓存会按需更新，网络失败时仍保留旧 SVG；徽标跨重启保留；进入有更新的图库时，距窗口底部 80px 显示更新消息，点击「我知道了」关闭并标记已读，20 秒后自动关闭但保留未读徽标。所有已启用的公共图标库均支持无关键词分页浏览。侧栏「图库选项」提供仓库类型、状态与排序；类型和状态默认不勾选并支持多选，组内取并集、组间取交集。排序为单选，默认「首字母正序」，选择其他项会替换当前排序。旧仓库缺少添加时间时使用既有顺序，新增仓库记录添加时间。侧栏行按宽度自适应：只要有一行的库名在显示数量时放不下，整个侧栏统一隐藏数量，悬停该行仍可在提示中查看数量；未读更新徽标改为叠加在图标库标识右上角的绿色圆点。侧边栏右边缘可拖拽调整宽度（160–480px；聚焦手柄后方向键 ±8px、Shift+方向键 ±32px，Home/End 到最小或最大，双击恢复默认），宽度保存在本机。

首页每页最多显示 8 个图标库（4 列 × 2 行），超过 8 个时在下方居中显示上一页、下一页图标按钮和页码。下一页向左滑动，上一页向右滑动；系统开启减少动态效果时取消滑动过渡。

右键侧栏或首页中的任意图标库，可打开、置顶/取消置顶或查看来源；默认公共图标库不提供配置和移除操作，用户额外添加的开源图标库支持移除。置顶状态保存在本机，侧栏在图标库上方单独显示置顶分组，分组标题不带操作按钮；没有符合当前筛选的置顶项时不显示。置顶行悬停或键盘聚焦时显示填充 pin 按钮，点击取消置顶并回到普通图标库列表。当仅保留系统图标库时，侧栏「图标库」保持平铺列表展示；引入自定义团队仓库后，未置顶的图标库按「系统图标」与「自定义图标」分组并支持独立折叠，折叠状态保存在本地，折叠行右侧展示该分组内图标库标识的重叠预览（超过 5 个时展示前 4 个及剩余数量），检索或筛选期间自动展开匹配分组。团队图库另提供配置和移除：配置在当前页面打开与添加图标库相同的弹窗，预填现有仓库信息；移除须确认，仅删除本地索引和凭证，不修改远端仓库。此前已隐藏的公共图库仍可重新添加。

首页、侧栏、图标网格和详情面板按用户的 Figma 设计还原，图库标识与控件 SVG 随应用打包；设计节点、尺寸与校验值见 [设计素材来源记录](src/renderer/design-assets/provenance.json)，主流开源图库（含 HeroIcons、Phosphor、Remix Icon、Material Symbols、MDI、Fluent、Carbon、Bootstrap、Ant Design、TDesign、IconPark 等 40+ 品牌及变体）的归一化 `16×16` 官方品牌 SVG 与深色模式适配版本及来源见 [来源记录](src/renderer/library-marks/provenance.json)，同步用于设置列表、目录弹窗、侧栏、首页卡片和搜索结果，未收录的长尾图库自动回退为首字母徽标。Unicons 使用用户提供图片的矢量重建版本，并非官方原始 SVG。品牌归各自所有者，图标许可不代表品牌使用授权。

图库筛选与排序使用 Base UI Checkbox、RadioGroup/Radio 原语组合，选中项在文字右侧显示无边框 MingCute 对勾；SVG 目录使用基于上游 TreeSelect/Tree 的多选控件，选项显示 Checkbox，所选值用逗号分隔，不再重复显示下方标签。普通选择使用支持单选和多选的 Base UI Select；TreeSelect 与 Select 共用输入框、弹层和选项样式，外观与 Nico Input 一致并在右侧显示下拉箭头；禁止使用 NativeSelect。组件源码及资源校验值见 [Gendesign 来源清单](gendesign-provenance.json)，`npm test` 校验导入源码及明确记录的应用层适配。该版本没有独立 Segmented/Menu，上游 Tabs 没有滑块动画；应用层网格/列表、导出格式、MCP 设置和仓库类型 Segmented 使用 260ms 背景滑动，系统开启减少动态效果时取消过渡；网格/列表内容切换复用代码预览的 200ms 左右滑入动画，切至列表从右侧滑入，切回网格从左侧滑入；动作弹层和右键菜单的组合边界见 [GENDESIGN.md](GENDESIGN.md)。

### 快速开始

开发需要 macOS、Node 24+、npm、Git，以及用于 HTTPS Git 集成测试的 OpenSSL。桌面自动化需要可用的 macOS 图形会话。

```sh
npm ci
npm run dev
```

开发服务默认使用 5173 端口；端口被占用时自动选择可用端口，并将实际地址传给 Electron 与热更新连接。

开发模式下修改主进程或共享核心后需重启；界面通过 Vite 热更新。

macOS 上 `npm run dev` 会在 `~/Library/Caches/DesiCast/dev/` 准备经过临时签名的 `DesiCast Dev.app`（独立标识 `com.niallyoung.desicast.dev`），通过 LaunchServices 启动，避免菜单栏图标继承终端或 Orca 的应用归属。该开发运行时不安装到 Applications，也不生成发布包；Vite 热更新和现有数据目录保持不变。首次启动需要复制 Electron 运行时，后续启动复用缓存；主进程日志位于 `.work/dev/main.stdout.log` 与 `.work/dev/main.stderr.log`。若系统禁止显示，可在系统设置的「菜单栏」中为 DesiCast Dev 单独开启权限。

使用 `VITE_UPDATE_MESSAGE_PREVIEW=1 npm run dev` 可预览「更新了 199 个图标」的假数据通知，底部按钮可重复触发；此预览不会标记真实图库已读，生产构建不显示预览入口。

### 使用方法

图标区域的搜索、刷新、同步和分页加载使用居中的 raised 浮层与三个点依次放大的动画，保留图标网格原有的变浅效果；加载状态至少显示 2 秒，较慢请求持续显示到完成，系统减少动态效果时停用动画。

外观设置提供系统、浅色和深色模式；主题色默认灰色，可切换 Nico 的红、橙、黄、青柠、绿、青绿、天蓝、蓝、紫、粉色。彩色在浅色模式使用 500、悬停使用 600，深色模式使用 400、悬停使用 300；灰色保留原有中性色映射。全局缩放支持 100%（默认）、110%、125%、150%、200%，作用于整个界面。主题色下拉选项和当前选中值显示颜色圆点预览，侧边菜单与图标卡片选中状态使用中性色，按钮等品牌控件随主题色变化。设置立即保存并在重启后保留；开发模式下更新外观保存逻辑后需重启主进程，若保存结果不匹配会提示重新启动。

侧栏「全部图标」直接展示跨图库的图标网格，支持关键词搜索、网格/列表切换和分页；入口使用 MingCute classify 图标。顶部图库按钮默认无背景，图标与文字对齐下方内容，悬停背景向外延伸，点击展开菜单，可切换全部图标与保留的公共或团队图库，并与侧栏导航同步。全局搜索通过 ⌘K 打开弹窗，不再使用独立搜索页面；仅检索保留的默认公共图库和已添加的团队图库，已移除的图库不参与检索。输入框固定在窗口上方，加载、空结果和结果数量变化不会改变其位置；长列表在弹窗内滚动。弹窗宽度为 640px，顶部为 48px 搜索栏，结果行高为 40px。未输入时可直接打开图库，输入关键词并按回车后，按图标库和图标分组显示匹配结果；底部「全部 / 图标库 / 图标」可筛选结果类型，「查看全部」展开更多已加载的图标。全局搜索仅支持关键词输入和文字粘贴，不提供图片上传或图片粘贴搜索。支持 ↑↓ 选择、搜索完成后 Enter 打开及 Esc 或「退出」关闭。图标集下拉也仅显示保留的默认图库，“全部图标集”打开全局搜索弹窗。

关键词输入或清空时不触发检索，按回车后搜索并恢复文本搜索。图标页面支持网格/列表切换，两种视图都在图标名称下方显示所属库名，点击图标打开独立详情面板，顶部代码按钮可收起详情。搜索框右侧提供独立的以图搜图与刷新按钮，以图搜图入口使用 MingCute `pic_ai_regular` 并打开居中弹窗，支持拖入、点击选择本地图片或直接按 `⌘V` 粘贴剪贴板图片，弹窗内还提供手绘画布，可直接画出想找的图形，支持逐笔撤回、重做与清空（`⌘Z` / `⌘⇧Z`），画完点击「开始检索」，手绘稿与图片走同一套视觉模型流程，未配置视觉模型时可直接跳转至模型配置；开始搜索后弹窗自动关闭，识别完成后会将模型提取的主关键词直接填入搜索框，便于继续编辑微调、清空回车或按 Esc 恢复全部图标；网格/列表切换按设计使用 32px 分段控件；详情可复制名称、查看视觉匹配理由、通过 32px 等宽 Segmented 切换导出格式和导出文件，单色图标默认跟随使用处的颜色，尺寸在项目中调整；来源与许可保留在复制的代码和导出的资源中。

1. **查找图标**：在首页或侧栏选择图库，或使用「全部图标」浏览所有图库的图标。点击「添加图标库」打开 640 × 615px 固定高度弹窗连接团队仓库，名称最多 20 个字符；超限仍可输入，超出部分标红并在字段下方提示错误，恢复到限制内才可保存；侧栏底部设置按钮进入带分类导航的独立设置页面，包含通用信息、外观、MCP 连接器、模型配置与图标库管理。标题栏按钮可收起或展开设置侧栏，与工作区共用折叠状态。侧栏「返回」回到进入设置前的页面；外观模式切换后立即保存；模型及仓库使用各自的保存操作。MCP 标签仍可直接打开连接设置。名称下方先选择公开或私有仓库：公开仓库仅需链接与 SVG 目录；私有仓库在链接下方显示用户名和访问令牌，未配置本机凭据时需填写令牌。离开链接输入框后自动解析仓库信息，链接右侧的「解析仓库」按钮显示加载状态；解析完成或失败后可手动重新解析，默认使用仓库默认分支，其他分支可通过直接显示的分支选择器切换；通过多选树形目录选择器选择 SVG 目录或整个仓库。
2. **凭据配置**：用户名是 HTTPS Git 认证账号，仅在仓库要求指定账号时填写；可按需填写访问令牌连接私有仓库，令牌默认隐藏并在添加后保存至 Keychain；先填链接再补令牌时，离开令牌输入框会重新读取仓库信息，也可手动重试。留空时自动复用本机 Git 凭据或已登录的 `gh` / `glab`。仓库类型随配置保存；编辑私有仓库时令牌留空保留并复用已有凭据，切换为公开并保存会清除已保存的令牌。视觉检索由弹窗底部开关控制，新增图库默认开启，编辑时保留已保存的选择；关闭后隐藏该库的以图搜图按钮，同时禁止拖入或粘贴图片搜索，全局视觉搜索与 MCP 视觉搜索也会跳过该库。
3. **图库同步**：添加仓库后立即同步，应用启动时检查更新，也可手动同步。移除图库只删除本地索引和凭据。
4. **复制代码与导出**：选择图标和目标技术，复制代码或导出文件。导出会创建新的子目录，不静默覆盖现有资源。
5. **多端集成**：React 输出要求 React 18+；Vue 输出要求 Vue 3.5+。SwiftUI 将导出的 `.imageset` 拖入 `Assets.xcassets`，再使用返回的 `Image` 代码。
6. **视觉搜索与快捷键**：<kbd>⌘</kbd> + <kbd>K</kbd> 打开全局搜索弹窗。在首页或开启视觉检索的图标库页面，可点击工具栏图标打开居中的以图搜图弹窗选择文件、拖入图片、直接按 <kbd>⌘</kbd> + <kbd>V</kbd> 粘贴图片，或在弹窗画布上手绘后点击「开始检索」，也可直接拖入窗口（显示投放提示层）或在非其他文本输入区域按 <kbd>⌘</kbd> + <kbd>V</kbd> 粘贴截图直接开始搜索；识别完成后会将主关键词填入搜索框，直接修改后回车即可继续微调搜索，或清空回车、按 <kbd>Esc</kbd>、切换图库恢复正常浏览。

### 配置说明

全局关键词和视觉搜索共用已启用范围：Lucide、Tabler Icons、Unicons、MingCute、Material Icons、Eva Icons 六个默认库、用户在设置中额外添加的 Iconify 开源图标库，以及已添加的团队仓库；未添加或已移除的图库（包括旧缓存）不参与检索。视觉搜索还要求图库开启视觉检索，关闭视觉检索不影响关键词搜索。桌面和 MCP 使用同一检索规则。

视觉模型使用兼容 OpenAI Chat Completions 的图片输入接口。在模型配置中点击「添加供应商」，通过 640px 弹窗填写 API 基础地址（通常以 `/v1` 结尾）、模型名称和可选 API Key。可用「测试连接」发送图片请求检查当前草稿，测试不会保存设置；点击「确定」后保存并启用该模型。已添加的供应商以单选列表展示，切换后立即保存并用于桌面和 MCP 视觉搜索，不设独立的视觉能力开关。点击每行右侧删除按钮后，需在确认弹窗中确认才会删除供应商并清除其 Keychain 凭据；删除当前供应商后启用剩余列表中的第一个，删完后恢复空状态。API Key 按供应商分别保存在 Keychain，旧版单模型配置和 Key 会保留。支持 HTTPS 或本机 HTTP 服务。

连接官方 DeepSeek API 时，图片识别与排序会关闭默认思考模式，为 JSON 结果保留输出预算；输出被截断时会明确提示长度上限。

视觉检索同时召回单关键词与主题/形状组合词（例如 `ad circle`），最多并行 3 组检索，交错选取最多 48 个候选供视觉排序。排序支持候选编号与完整图标 ID；公共预览优先按图标集批量获取，减少逐个 SVG 请求，公共图库检索提示区分部分失败与全部失败，部分失败提示结果可能不完整，全部失败才说明使用本地缓存候选。

参考图和允许的候选图标预览会发送到该服务；团队仓库默认禁止模型图片搜索，可按仓库单独开启。图片限 PNG、JPEG、WebP 格式（最大 8 MB），模型处理上限 1600 万像素。搜索基于关键词召回和视觉排序，不保证找到原图标。

macOS 默认数据目录为 `~/Library/Application Support/DesiCast`（Linux 使用 `$XDG_DATA_HOME/desicast` 或 `~/.local/share/desicast`，Windows 使用 `%APPDATA%\DesiCast`），CLI 与桌面应用默认共享同一份 SQLite（WAL 模式）缓存，已缓存图标可完全离线使用。macOS 凭据保存在系统 Keychain 中；非 macOS 独立 CLI 环境使用目录内 `0o600` 权限的加密凭据文件（`secrets.vault`），同时支持环境变量回退（`DESICAST_REPO_TOKEN`、`DESICAST_MODEL_API_KEY`）。Git 使用临时、限定仓库主机的凭据助手，严禁将令牌写入 URL、普通配置文件、日志或 MCP 响应。

- `DESICAST_DATA_DIR`：指定独立数据目录；独立 MCP 同样支持 `--data-dir`。
- `DESICAST_TEST_MODE=1`：仅在未打包桌面开发环境使用内存凭据，并关闭启动时仓库同步，供测试隔离使用。

### 项目结构

```text
├── src/
│   ├── core/          # 图标来源、SQLite、Git 同步、SVG 验证、搜索、预览渲染、CLI 安装、模型与输出适配核心
│   ├── cli/           # 零常驻 CLI 命令、版本自匹配 Skill 与 Codex / Claude Code 接入
│   ├── mcp/           # 显式可选的按需 stdio MCP 服务与 MCP Apps 交互预览面板（ui://）
│   ├── electron/      # 桌面生命周期、受限 IPC 通信、剪贴板与文件导出实现
│   └── renderer/      # 应用界面、页面状态与 Gendesign 组件消费
├── packages/cli/      # 可独立发布的免 Electron npm / pnpm CLI 包（desicast）
├── plugins/desicast/  # 零常驻 Codex 插件清单与 desicast Skill（不挂载常驻 MCP）
├── .agents/plugins/   # Codex 插件市场清单（marketplace.json）
├── components/ui/     # Gendesign 基础设计系统组件
├── tests/             # 核心、CLI、可选 MCP Apps、Codex 插件、HTTPS Git 和 Electron UI 测试
└── assets/            # 原生应用图标及图形资源
```

上游组件版本及来源见 [GENDESIGN.md](GENDESIGN.md)。项目详细指引见 [AGENTS.md](AGENTS.md)。

### 开发与验证

```sh
npm run typecheck    # 静态类型检查
npm test             # 核心逻辑与集成测试
npm run build        # 构建共享核心、CLI、MCP、主进程与渲染器
npm run build:cli    # 仅构建独立 CLI / MCP 产物并同步 packages/cli
npm run cli:dev      # 使用 tsx 直接运行 CLI
npm run test:ui      # Playwright 桌面 UI 自动化测试，仅在明确要求时运行
npm run package         # 生成 CLI + macOS 客户端 DMG / ZIP 安装包（附带 bin/desicast）
npm run package:cli     # 仅打包独立 CLI 包（release/desicast-cli-<version>.tgz，不含插件）
npm run package:plugin  # 仅打包独立插件包（release/desicast-plugin-<version>.zip，含 Codex 插件与 Skill）
npm run package:desktop # 仅打包 CLI + macOS 客户端 DMG / ZIP
npm run package:release # 一次性生成全部三种发布包并写入 release/SHA256SUMS.txt
```

日常由用户自行验证桌面交互和视觉效果。AI 不自动运行 `test:ui` 或打开应用做验证；这套 Playwright 测试会启动真实 Electron 窗口并模拟交互，只有用户明确要求时才运行，且需先执行 `npm run build`。打包和本地安装也需用户明确要求。打包与桌面自动化测试需按顺序运行。发布产物输出到 `release/`，按严格边界拆分为三种分发包并生成 `SHA256SUMS.txt`：仅 CLI（`desicast-cli-<version>.tgz`，纯 npm/pnpm 包，不含桌面端与插件）、仅插件（`desicast-plugin-<version>.zip`，含 `.agents/plugins/marketplace.json`、Codex 插件清单与 `SKILL.md`）、以及 CLI + macOS 客户端（当前机器架构的 `.app`、ZIP 和 DMG，内置 `bin/desicast`，当前已通过 Apple Silicon 构建验证）。macOS 打包默认使用本机钥匙串中的 Apple Developer ID 证书（或 `CSC_NAME` / `CSC_LINK`）并启用 Hardened Runtime 与 `build/entitlements.mac.plist` 进行签名，配置 `APPLE_KEYCHAIN_PROFILE` 或 App Store Connect API 环境变量时自动执行 Apple 公证（设置 `DESICAST_NOTARIZE=0` 可跳过公证，设置 `DESICAST_UNSIGNED=1` 或 `CSC_IDENTITY_AUTO_DISCOVERY=false` 可生成未签名本地包）；不自动对外发布。

已验证矩阵：真实 Iconify 搜索、公开 Lucide 仓库同步、私有 GitHub 仓库同步、Keychain 读写、HTTPS 凭据与增改删同步、Electron 明暗主题及复制流程、HTML／React／Vue 实际渲染、独立 MCP 协议和 Codex 实际检索／Vue 获取。

视觉模型回归测试使用受控服务响应，另已通过用户配置的官方 DeepSeek Flash 与真实 Iconify 检索验证参考图片的描述和排序，不代表所有模型或图片都能匹配；本机无完整 Xcode，SwiftUI 目前验证资源结构，未完成 Xcode 编译。GitLab 使用同一 HTTPS Git 路径，尚未验证真实 GitLab 账户。

桌面目录控件检查通过 Electron IPC 使用仓库元数据夹具；核心集成测试连接本地仓库验证 HTTPS Git。这些 UI 检查不代表当前公共 GitHub 可用性。

### 零常驻 CLI、Skill、Codex 插件与可选 MCP

#### 1. 安装 CLI（独立 npm / pnpm 或桌面端一体附带）

默认推荐使用**零常驻按需 CLI + Skill**，每次命令执行完即关闭 SQLite 并退出，不常驻后台进程、不占用空闲内存与 CPU。

- **免 Electron 独立安装**（`packages/cli`，仅依赖 Node.js 24+ 与按需懒加载的 `sharp`）：

```sh
npm install -g desicast
# 或
pnpm add -g desicast
```

- **随 macOS 桌面应用一体交付**（参考 Orca）：`DesiCast.app` 自动附带 `/Applications/DesiCast.app/Contents/Resources/bin/desicast`，可在桌面端侧栏底部点击「CLI」或在「设置 → 连接器」点击「安装 CLI 到 PATH」一键软链到 `~/.local/bin/desicast`（或在终端运行 `desicast install-cli`）。

常用 CLI 命令（全部支持 `--json`，桌面端关闭时可独立运行，普通命令出错不会弹窗抢焦点）：

```sh
desicast status --json                                   # 查看运行环境、路径、来源与图库状态
desicast sources --json                                  # 列出所有公共与团队图标来源
desicast search arrow --json                             # 检索公共及团队图标
desicast preview search --out ./preview.png              # 生成编号 PNG 视觉预览拼图（懒加载 sharp）
desicast preview search --html ./preview.html            # 生成零服务端交互式 HTML 预览（支持 --fragment）
desicast get public:lucide:search --target react --out ./src/icons
desicast source add --name Team --url https://github.com/org/icons --dir svg
desicast sync <sourceId> --json                          # 同步团队 Git 仓库
desicast library list --installed --json                 # 查看已启用开源图标库
desicast library add heroicons                           # 启用开源图标库
desicast model add --base-url https://api.openai.com/v1 --model gpt-4o-mini --api-key-env OPENAI_API_KEY
desicast vision /abs/path/to/icon.png --json             # 以图搜图
desicast skill                                           # 输出与当前版本严格匹配的 Agent Skill 指南
desicast skills install --agent all                      # 安装轻量 Skill 入口到 Codex / Claude Code
desicast open                                            # 显式按需唤起 macOS DesiCast 桌面端
```

#### 2. 安装零常驻 Codex 插件（在 Codex 内直接预览与操作）

可下载 Release 中的独立插件包（`desicast-plugin-<version>.zip`）安装，或在仓库根目录直接作为 Codex 插件市场添加：

```sh
# 方式一：从 Release 独立插件包安装（推荐）
unzip desicast-plugin-<version>.zip
codex plugin marketplace add ./desicast-plugin-<version>
codex plugin add desicast@desicast
# 或通过已安装的 CLI 协助安装：
desicast setup codex --plugin-dir ./desicast-plugin-<version> --install

# 方式二：直接从本仓库作为本地/Git 市场安装
codex plugin marketplace add .
codex plugin add desicast@desicast
```

插件仅包含插件清单与 `skills/desicast/SKILL.md`（**不附带常驻 `.mcp.json`**），在 Codex 中按需调用 `desicast` CLI 即可无需打开桌面端完成全部流程：

- 通过 `desicast preview <query> --out <png>` 渲染 `#1..#16` 编号 PNG 拼图并配合 Codex `view_image` 直接看图选图标；
- 通过 `desicast preview <query> --html <html-file> [--fragment]` 生成零服务端、零 `sharp` 依赖的交互式 HTML 图标预览；
- 直接在对话中管理开源图标库、添加/同步/移除团队 Git 仓库并导出 SVG / HTML / React / Vue / SwiftUI 文件；私有仓库与模型密钥通过 `--token-env` / `--token-stdin` / `--api-key-env` 在本地安全传入，不进入聊天记录。

#### 3. 桌面端接入引导与显式可选 MCP

点击侧栏底部「CLI」标签打开「CLI 与 Skill 配置」弹窗（固定 640 × 615px），或在「设置 → 连接器」中切换 Codex、Claude Code、命令行页签复制对应接入命令；支持一键「安装 CLI 到 PATH」以及按需执行 `desicast status --json` 的「检测 CLI」。开发时可直接运行：

```sh
npm run cli        # 运行已构建的 CLI
npm run cli:dev    # 使用 tsx 运行 CLI
npm run mcp        # 显式运行可选 MCP 服务（支持 --idle-timeout <秒>）
npm run mcp:dev    # 使用 tsx 运行可选 MCP 服务
```

如宿主明确需要 MCP Apps 交互式 iframe 面板（`ui://desicast/browser.html`，`text/html;profile=mcp-app`），可显式按需启用 `desicast mcp --idle-timeout 300`（已移除 5 秒心跳写盘与 2 秒托盘轮询，支持空闲超时自动退出），或使用 `desicast setup mcp --client codex --idle-timeout 300` 生成配置。可选 MCP 工具列表：

| 工具名称                | 输入与结果描述                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| `list_sources`          | 返回来源列表、同步状态及图标数量，不暴露凭据                                                          |
| `search_icons`          | 参数：`query`，可选 `sourceId`、`collection`、`limit`、`offset`；返回精简元数据并附带 MCP Apps 视图数据 |
| `browse_icons`          | 打开或刷新交互式 MCP Apps 图标浏览器（`ui://desicast/browser.html`），返回带安全 SVG 的浏览数据        |
| `preview_icons`         | 参数：`query` 或 `ids`（最多 16 个）、`theme`；返回编号 PNG 拼图（`image/png`）与元数据，供直接视觉对比 |
| `get_icon`              | 参数：`id`、`target`，可选 `size`、`color`；返回使用代码、相对路径文件包及来源                        |
| `search_icons_by_image` | 参数：绝对路径 `imagePath`，可选来源过滤；需已配置视觉模型和发送许可                                  |
| `sync_repository`       | 参数：`sourceId`；触发更新已配置仓库的本地快照                                                        |
| `list_public_libraries` | 检索或列出可用与已启用的 Iconify 开源图标库                                                           |
| `add_public_library`    | 参数：`id`；启用指定 Iconify 开源图标库（如 `heroicons`、`ph`、`ri`）                                 |
| `remove_public_library` | 参数：`id`；从搜索范围移除或隐藏指定开源图标库                                                        |
| `add_repository`        | 添加只读 HTTPS 团队 Git 图标仓库（私有仓库复用本机 Git / `gh` / `glab` 授权，不接收明文令牌参数）      |
| `remove_repository`     | 参数：`sourceId`；移除团队仓库本地索引与凭据，不修改远端仓库                                          |

`target` 支持 `svg`、`html`、`react`、`vue`、`swiftui`。MCP 不直接写入用户项目目录，由 Agent 自行持久化返回的代码与资源。查询工具声明为只读（read-only），仓库同步标记为本地状态更新。

视觉搜索可能超出部分客户端的默认超时阈值；Codex 建议在现有 `[mcp_servers.desicast]` 节下增加 `tool_timeout_sec = 240`，其他客户端请相应调整工具调用超时。

### 常见问题

- **公共图库网络中断**：本地已缓存的数据仍可正常搜索与浏览；尚未拉取的图标需要恢复联网。
- **仓库同步失败**：检查本地 Git、网络、HTTPS 地址、分支名、目录路径及访问令牌。首版暂不支持 SSH 协议或 Git Submodules。
- **部分 SVG 无法导入**：脚本、外部资源引用、CSS 样式块、滤镜等不安全或不支持的结构会被严格拦截。常规路径、渐变、裁剪、遮罩、局部引用、内联展示样式和 Figma 图层 ID 均可正常导入；单个 SVG 限制 1 MB，每个仓库上限 50,000 个已索引图标。
- **搜索结果过多**：公共图库首版限制返回前 999 条结果，可通过追加关键词或指定图标集缩小范围；团队私有图库分页不受此限制。
- **SwiftUI 复制代码后不显示**：需同时导出并将 `.imageset` 导入到 Xcode 的 `Assets.xcassets` 中；本实现采用资产规范，不依赖运行时 SVG 字符串解析器。

### 许可证

本项目采用 [MIT 许可证](LICENSE)。Gendesign 源码由仓库所有者明确授权用于本应用，上游未声明许可证；详见来源记录。公共图标及第三方依赖保留各自独立许可，Iconify 框架的许可不替代具体图标集的许可证。

<p align="right"><a href="#readme-top">↑ 回到顶部</a></p>

---

<a id="-english"></a>
<a id="english"></a>
<a id="en"></a>

## English

The General settings “Show in menu bar” switch is off by default. Enabling it shows a menu bar icon immediately and keeps DesiCast running after its window closes. The menu uses a zero-polling design showing on-demand CLI status alongside Open DesiCast and Quit DesiCast, with no background MCP connection polling. Disabling the switch removes the icon immediately; the preference persists across restarts.

> 🌐 **Language / 语言切换**: [简体中文](#-简体中文) &nbsp;|&nbsp; [Back to Top / 回到顶部](#readme-top)

### Overview

DesiCast provides a native macOS Electron application (built with real components, Base UI primitives, and Nico themes from the [Gendesign Design System](https://github.com/Niall-Young/Gendesign-Design-system), bundling the `desicast` CLI Orca-style inside the app), a standalone Electron-free npm/pnpm CLI package (`packages/cli`), a zero-resident Codex plugin and version-matched Agent Skill, and an explicit opt-in stdio MCP server. All entrypoints share the same library, cache, search, and export core.

The DesiCast mark is a layered Dual Lens emblem on a warm porcelain glass tile: two interlocking translucent smoked-glass rings—a rounded square (human UI icon canvas) and a circle (AI agent broadcast)—converging on a luminous vermilion liquid-glass optical lens, with silver-glass dark appearance specialization. `assets/Desicast.icon` stores the layered Icon Composer source with separate SVG layers for the rounded-square ring, circle ring, and optical intersection lens; `assets/icon.svg` retains a vector preview, and `assets/trayTemplate.svg` with its PNG renders provide monochrome menu bar templates. Run `npm run icon:generate` to render PNG and ICNS using Xcode’s Icon Composer tool, adding 96px transparent margins on each side of a 1024px canvas. This command requires Xcode with Icon Composer; set `ICON_COMPOSER_TOOL` to override the `ictool` path. Electron currently uses a static glass render that does not respond dynamically to system lighting. The desktop name is DesiCast, and the package and MCP registration name is `desicast`. The default data directory, SQLite filename, and Keychain service name have also changed. Existing Iconcast data and credentials are not migrated automatically; existing MCP clients need to be registered again.

### Features

- **Public Icon Collections**: Browse and search public Iconify collections, fetching SVGs on demand with complete provenance and license metadata.
- **Team Repositories**: Connect public or private HTTPS GitHub, GitLab, and self-hosted GitLab repositories with branch and SVG directory selection.
- **Atomic Synchronization**: Synchronize team icons atomically with commit SHA tracking, cleanly retaining previous cache data when synchronization fails.
- **Dual-Mode Search**: Bilingual keyword search (English and Chinese aliases) alongside visual shape similarity search powered by user-configured multimodal models.
- **Multi-Framework Exports**: One-click code copying for SVG (which can be embedded directly in HTML), React TSX, and Vue SFC; full asset set export with usage code for SwiftUI. The desktop offers SVG, React, Vue, and SwiftUI; MCP also supports the `html` target.
- **Zero-Resident CLI & Integrated Delivery**: Install the lightweight Electron-free `desicast` CLI via `npm` or `pnpm`, or use the CLI bundled inside `DesiCast.app/Contents/Resources/bin/desicast` (Orca-style, with one-click PATH symlink installation from the desktop app). Every CLI command closes SQLite and exits immediately, lazily loads heavy dependencies like `sharp`, and runs with zero background daemons, heartbeat disk writes, or tray polling.
- **Zero-Resident Codex Plugin & In-Codex Preview**: Ships a CLI + Skill Codex plugin (`plugins/desicast`) and repository marketplace manifest (`.agents/plugins/marketplace.json`) without mounting an always-on local MCP server. Use `desicast skill` for version-matched agent guidance, `desicast preview --out` for numbered PNG contact sheets, and `desicast preview --html` for zero-server interactive HTML previews directly inside Codex without opening the desktop app. An optional MCP server with MCP Apps UI (`ui://desicast/browser.html`) remains available via explicit opt-in (`desicast mcp --idle-timeout <sec>`).

Six common open-source icon libraries are enabled by default: Lucide, Tabler Icons, Unicons, MingCute, Google Material Icons, and Eva Icons. In “Settings → Icon Libraries”, click “Add Open-Source Library” to browse the full Iconify catalog with keyword/prefix/author search, installation status filtering (All, Installed, Uninstalled), and live multi-icon style previews on each card before adding. User-added Iconify libraries appear across the home screen, sidebar, title-bar switcher, and global search, and can be removed anytime from Settings or the context menu. Public sidebar counts use catalog totals rather than downloaded cache counts; team counts reflect successfully indexed SVGs. The public catalog is cached daily, checked hourly, and can be checked immediately with “Refresh library”. The button shows a loading state and blocks repeated clicks while refreshing, then displays a success message. Team synchronization records additions, SVG changes, and deletions. Public badges indicate catalog count, published version, and API modification-time changes where available. Cached SVGs refresh on demand while remaining available if the network fails. Unread badges persist across restarts. Opening an updated library shows a message 80px above the window bottom; clicking “Got it” dismisses it and marks the changes as read. The message automatically dismisses after 20 seconds while retaining the unread badge. All enabled public collections support paginated browsing without a keyword. Sidebar “Library options” provides type, status, and sorting controls. Types and statuses start unchecked and support multiple selections: matches are combined within a group and intersected across groups. Sorting is single-select and defaults to name ascending; choosing another option replaces the current sort. Older repositories without creation timestamps fall back to their existing order; new repositories record creation time. Sidebar rows adapt to width: as soon as one library name cannot fit beside its count, the whole sidebar hides the counts, and hovering a row still shows the total in its tooltip; the unread update badge is now a green dot on the top-right corner of the library mark. Drag the sidebar's right edge to resize it (160–480px; with the handle focused, arrow keys move 8px, Shift+arrow 32px, Home/End jump to the minimum or maximum, and a double-click restores the default); the width persists locally.

The home screen shows up to 8 libraries per page (4 columns × 2 rows). With more than 8 libraries, centered previous/next icon buttons and a page counter appear below the grid. Next slides left and previous slides right; the system reduced-motion preference disables the sliding transition.

Right-click any library in the sidebar or home screen to open it, pin/unpin it, or view its source. Default public libraries have no configure or remove actions, while user-added open-source libraries can be removed. Pinning persists locally. The sidebar displays pinned libraries in a separate group above Libraries, with no heading actions; the group is hidden when no pinned entries match the current filters. Hovering or focusing a pinned row reveals a filled pin button that unpins the library and returns it to the regular list. When only system libraries are present, the sidebar Libraries section keeps a flat list; once custom team repositories are added, unpinned libraries divide into collapsible “System Icons” and “Custom Icons” groups whose collapsed state persists locally. Collapsed group rows show an overlapping stack of library logos on the right (up to 4 logos plus an overflow count when more than 5 libraries are in the group), and matching groups auto-expand while searching or filtering. Team libraries also offer configuration and removal: configuration opens the same modal as Add Library on the current page, prefilled with the existing repository settings. Removal requires confirmation and deletes only the local index and credentials without changing the remote repository. Previously hidden public libraries can still be restored.

The home screen, sidebar, icon grid, and detail panel follow the user's Figma design, with library marks and control SVGs bundled locally. [Design asset provenance](src/renderer/design-assets/provenance.json) records nodes, dimensions, and checksums; [brand mark provenance](src/renderer/library-marks/provenance.json) records the normalized `16×16` official SVGs and dark-theme variants bundled for 40+ popular open-source icon families and their aliases (such as HeroIcons, Phosphor, Remix Icon, Material Symbols, MDI, Fluent, Carbon, Bootstrap, Ant Design, TDesign, and IconPark) across Settings, the catalog modal, sidebar, home cards, and search results, with monogram fallback for remaining long-tail collections. Unicons uses a vector reconstruction of the user-supplied image, not an official original SVG. Brands belong to their respective owners; icon licenses do not grant brand usage rights.

Library filters and sorting compose Base UI Checkbox and RadioGroup/Radio primitives with a borderless MingCute check mark to the right of selected labels. SVG directories adapt upstream TreeSelect/Tree for multiple selection with Checkboxes and comma-separated labels, without a duplicate tag list below the field. Flat selection uses Base UI Select with single and multiple selection support. TreeSelect and Select share trigger, popup and option styles with the Nico Input appearance and a trailing dropdown arrow; NativeSelect is prohibited. [Gendesign provenance](gendesign-provenance.json) records component and asset checksums; `npm test` verifies imported source and explicitly recorded application adaptations. That revision has no standalone Segmented/Menu and its upstream Tabs have no sliding indicator. Application Segmented controls for grid/list, export format, MCP settings and repository access use a 260ms sliding background, disabled when reduced motion is requested. Grid/list content reuses the code preview’s 200ms directional slide: list enters from the right and grid from the left, also disabled with reduced motion; [GENDESIGN.md](GENDESIGN.md) documents action popup and context menu compositions.

### Quick Start

Development requires macOS, Node 24+, npm, Git, and OpenSSL for HTTPS Git integration tests. Desktop automation requires an active macOS graphical window session.

```sh
npm ci
npm run dev
```

The development server prefers port 5173. If it is occupied, it selects an available port and passes the actual address to Electron and the hot-reload connection.

Restart the development server after modifying the main process or shared core; the renderer UI updates via Vite hot module replacement (HMR).

On macOS, `npm run dev` prepares an ad-hoc signed `DesiCast Dev.app` in `~/Library/Caches/DesiCast/dev/`, with the independent identifier `com.niallyoung.desicast.dev`, and launches it through LaunchServices to prevent menu bar ownership from following the terminal or Orca. This development runtime is not installed in Applications and does not create release packages; Vite HMR and the existing data directory are retained. The first launch copies the Electron runtime; subsequent launches reuse the cache. Main-process logs are saved to `.work/dev/main.stdout.log` and `.work/dev/main.stderr.log`. If macOS blocks its menu bar icon, allow DesiCast Dev separately in System Settings > Menu Bar.

Use `VITE_UPDATE_MESSAGE_PREVIEW=1 npm run dev` to preview a mock notification for 199 updated icons. The bottom button can replay it; the preview never acknowledges real library changes and is absent from production builds.

### Usage

Search, refresh, synchronization and pagination in the icon area use a centered raised surface with three dots that enlarge in sequence, retaining the existing faded grid treatment. The loading status stays visible for at least 2 seconds and until slower requests finish; reduced motion disables the animation.

Appearance settings offer system, light and dark modes. The theme color defaults to grey, with Nico red, orange, yellow, lime, green, teal, sky, blue, purple and pink options. Colors use shade 500 with 600 on hover in light mode, and 400 with 300 on hover in dark mode; grey retains the original neutral mapping. Global zoom scales the entire interface at 100% (default), 110%, 125%, 150% or 200%. Theme options and the selected value show color dot previews, sidebar and icon card selection stays neutral, while brand controls such as buttons follow the theme color. Changes save immediately and persist across restarts. In development, restart the main process after appearance persistence changes; a mismatched save result prompts a restart.

The sidebar’s "All Icons" entry opens the icon grid across libraries, with keyword search, grid/list views and pagination, using the MingCute classify icon. The title-bar library button has a transparent background, aligns its icon and text with the content below, extends its background outward on hover, and opens a selection menu when clicked. It switches between All Icons and retained public or team libraries, in sync with sidebar navigation. Global search opens a modal from ⌘K instead of a dedicated search page. It searches retained default public libraries and added team libraries, excluding removed libraries. The input stays anchored near the top of the window through loading, empty results and changes in result count; long lists scroll within the modal. The dialog is 640px wide with a 48px search header and 40px result rows. With an empty query, open a library directly; submit keywords with Enter to group matching libraries and icons. The All / Libraries / Icons footer filters result types, and Show all expands more loaded icons. Global search accepts keywords and text pastes only; image upload and image paste search are unavailable. Use ↑↓ to select, Enter to open after searching, and Esc or Exit to close. The collection dropdown also lists only retained default libraries; “All collections” opens global search.

Typing or clearing keywords does not trigger retrieval; press Enter to search and restore text search. The icon workspace supports grid and list views, both showing the library name below each icon name. Select an icon to open its separate detail panel, and use the code button in the title bar to collapse it. Separate image search and refresh buttons sit beside the search field, followed by a 32px segmented grid/list control matching the design. The image-search action uses MingCute `pic_ai_regular` and opens a centered modal for dragging, picking a local file, pressing `⌘V` directly to paste an image from the clipboard, or jumping straight to model configuration when no vision model is configured. The modal also provides a freehand sketch canvas: draw the shape you want, undo or redo strokes (`⌘Z` / `⌘⇧Z`) or clear the canvas, then press Start Search, and the drawing travels the same vision-model path as an uploaded image. Once visual search completes, the modal closes and the model's primary recognized keyword is populated directly into the search box so you can edit and press Enter to refine, clear and press Enter, or press Esc to return to all icons. Details provide name copying, visual match reasoning when available, a 32px equal-width Segmented control for export formats, and file export. Monochrome icons inherit the color at their point of use, and size is adjusted in the project. Copied code and exported resources retain source and license information.

1. **Discover Icons**: Choose a library on the home screen or sidebar, or use "All Icons" to browse icons across libraries. Use "Add Library" to open a fixed-height 640 × 615px modal and connect a team repository; repository names allow up to 20 characters. Typing can continue beyond the limit; excess text turns red and a field error appears below the input. Saving is available once the name is back within the limit. The bottom settings button opens a dedicated page with section navigation for general information, appearance, MCP connectors, model configuration, and library management. The title-bar button collapses or expands the settings sidebar. Settings and the workspace share this state. The sidebar Back button returns to the previous workspace; appearance changes save immediately. Models and repositories retain their own save actions. The MCP badge also opens connection settings directly. Choose public or private below the library name. Public repositories only require a link and SVG directories; private repositories show the username and access token below the link. Without local credentials, enter an access token. Repository information loads when the link field loses focus. The “Parse Repository” button beside the link shows a loading state and allows manual re-parsing after success or failure. The repository default branch is selected automatically; use the visible branch selector to choose another branch. Select SVG directories (or the entire repository) using the multiselect tree selector.
2. **Configure Credentials**: The username is the HTTPS Git authentication account and is only needed when the repository requires a specific account. Enter an access token as needed for private repositories; tokens are masked by default and saved in Keychain after adding the library. If you enter the link before the token, leaving the token field retries loading repository information; manual retry is also available. Empty fields reuse local Git credentials or an authenticated `gh` / `glab` session. The repository access type is saved. Leaving the token blank while editing a private repository preserves and reuses saved credentials; switching to public and saving removes the saved token. The footer controls vision search, enabled by default for new libraries; editing preserves the saved choice. Disabling it hides the library’s image-search button and blocks image search via drag-and-drop or paste. Global and MCP visual searches also skip that library.
3. **Synchronize Libraries**: Repositories synchronize immediately upon addition and check for updates on desktop launch. Manual synchronization is always available. Removing a source deletes only local cache indexes and credentials.
4. **Copy & Export**: Select an icon and target technology, then copy code or export files. File exports create dedicated subdirectories to avoid silent overwrites.
5. **Multi-Target Integration**: React output targets React 18+; Vue output targets Vue 3.5+. For SwiftUI, drag the exported `.imageset` into `Assets.xcassets`, then use the generated `Image` code.
6. **Visual Search & Shortcuts**: Press <kbd>⌘</kbd> + <kbd>K</kbd> to open the global search modal. On the home screen or in any vision-enabled library, click the toolbar icon to open the centered image-search modal to pick, drop, or press <kbd>⌘</kbd> + <kbd>V</kbd> to paste an image, or draw in the modal's sketch canvas and press Start Search, drag an image anywhere onto the workspace (with a drop-zone overlay), or press <kbd>⌘</kbd> + <kbd>V</kbd> outside unrelated text inputs to search directly. Once recognized, the primary keyword is filled directly into the search box so you can tweak and press Enter, clear and press Enter, press <kbd>Esc</kbd>, or switch libraries to return to normal browsing.

### Configuration

Global keyword and visual search share the active library scope: the six default libraries (Lucide, Tabler Icons, Unicons, MingCute, Material Icons, and Eva Icons), any additional Iconify open-source libraries added in Settings, and connected team repositories. Unadded or removed libraries, including old cached icons, are excluded. Visual search additionally requires vision to be enabled for the library; disabling vision does not affect keyword search. Desktop and MCP share these retrieval rules.

Vision similarity search connects to OpenAI-compatible Chat Completions endpoints supporting image inputs. Click "Add Provider" in model settings to enter the API base URL (typically ending in `/v1`), model name, and optional API key in a 640px dialog. "Test Connection" sends an image request using the draft without saving it; "Confirm" saves and activates the model. Saved providers appear in a radio list; selecting one saves immediately and uses it for desktop and MCP visual search, with no separate vision-capability switch. Click the delete button on each row, then confirm in the dialog to remove the provider and its Keychain credential. Removing the active provider activates the first remaining provider; removing the last restores the empty state. API keys are stored separately per provider in Keychain, and legacy single-model settings and keys are preserved. Both HTTPS and local HTTP services are supported.

Image description and ranking disable default thinking on the official DeepSeek API to preserve the output budget for JSON results. Truncated output reports an explicit length-limit error.

Visual retrieval uses both individual keywords and subject/shape combinations (for example, `ad circle`), runs up to three retrieval groups concurrently, and interleaves up to 48 candidates for visual ranking. Ranking accepts printed candidate numbers and full icon IDs. Public previews are fetched in icon-set batches before individual SVG fallback, reducing per-icon requests; public retrieval warnings distinguish partial failures from all queries failing: partial failures report potentially incomplete results, while all failures report cached candidates.

Reference images and permitted candidate previews are transmitted to the configured endpoint. Team repositories disable vision data sharing by default and can be opted-in per repository. Reference images accept PNG, JPEG, and WebP (up to 8 MB), with model processing capped at 16 megapixels. Keyword retrieval followed by visual ranking does not guarantee finding exact original icons.

Default data directory is `~/Library/Application Support/DesiCast` on macOS (`$XDG_DATA_HOME/desicast` or `~/.local/share/desicast` on Linux, `%APPDATA%\DesiCast` on Windows). CLI and desktop share the same SQLite WAL database; cached icons are fully accessible offline. Credentials are stored in macOS Keychain on macOS, or an encrypted `0o600` local vault (`secrets.vault`) on non-macOS CLI runtimes, with optional environment variable fallback (`DESICAST_REPO_TOKEN`, `DESICAST_MODEL_API_KEY`). Git uses an ephemeral, host-scoped credential helper without persisting tokens to URLs, ordinary configuration files, logs, or MCP responses.

- `DESICAST_DATA_DIR`: Overrides the data directory path; standalone MCP also supports `--data-dir`.
- `DESICAST_TEST_MODE=1`: Uses in-memory credential storage and skips startup synchronization in unpackaged dev mode for testing isolation.

### Project Structure

```text
├── src/
│   ├── core/          # Sources, SQLite, Git sync, SVG validation, search, preview rendering, CLI install, vision, and export adapters
│   ├── cli/           # Zero-resident CLI subcommands, version-matched Skill, and Codex / Claude Code setup
│   ├── mcp/           # Explicit opt-in stdio MCP server and MCP Apps interactive UI (ui://)
│   ├── electron/      # Electron lifecycle, secure IPC, clipboard, and file export implementations
│   └── renderer/      # Application UI, state management, and Gendesign components
├── packages/cli/      # Publishable Electron-free npm / pnpm CLI package (desicast)
├── plugins/desicast/  # Zero-resident Codex plugin manifests and desicast Skill (no resident MCP)
├── .agents/plugins/   # Codex marketplace manifest (marketplace.json)
├── components/ui/     # Gendesign design system component implementations
├── tests/             # Core, CLI, optional MCP Apps, Codex plugin, HTTPS Git, and Playwright UI tests
└── assets/            # Native app icon and artwork resources
```

See [GENDESIGN.md](GENDESIGN.md) for design system provenance, and [AGENTS.md](AGENTS.md) for AI and development instructions.

### Development and Verification

```sh
npm run typecheck    # Static TypeScript type check
npm test             # Core logic and integration tests
npm run build        # Build core, CLI, MCP, Electron main, and renderer bundles
npm run build:cli    # Rebuild only standalone CLI / MCP bundles and packages/cli artifacts
npm run cli:dev      # Run the CLI directly with tsx
npm run test:ui      # Playwright desktop UI automation tests, only on explicit request
npm run package         # Create CLI + macOS desktop DMG and ZIP packages (bundling bin/desicast)
npm run package:cli     # Package CLI-only tarball (release/desicast-cli-<version>.tgz, without plugin)
npm run package:plugin  # Package Plugin-only ZIP (release/desicast-plugin-<version>.zip, Codex plugin + Skill)
npm run package:desktop # Package CLI + macOS desktop DMG and ZIP
npm run package:release # Package all three release variants and write release/SHA256SUMS.txt
```

The user verifies desktop interactions and visual results during routine work. AI agents must not automatically run `test:ui` or launch the app for verification. These Playwright tests launch real Electron windows and simulate interactions; run them only on explicit request, after `npm run build`. Packaging and local installation also require an explicit request. Run packaging and desktop automation sequentially. Release artifacts are saved to `release/` as three strictly separated distributions plus `SHA256SUMS.txt`: CLI-only (`desicast-cli-<version>.tgz`, standalone npm/pnpm package without Electron or the plugin), Plugin-only (`desicast-plugin-<version>.zip`, containing `.agents/plugins/marketplace.json`, Codex plugin manifests, and `SKILL.md`), and CLI + macOS Desktop (`.app`, ZIP, and DMG for the host architecture bundling `bin/desicast`, verified on Apple Silicon). By default, macOS packaging signs with the local Keychain's Apple Developer ID certificate (or `CSC_NAME` / `CSC_LINK`) using Hardened Runtime and `build/entitlements.mac.plist`, and runs Apple notarization when `APPLE_KEYCHAIN_PROFILE` or App Store Connect API environment variables are provided (set `DESICAST_NOTARIZE=0` to skip notarization, or `DESICAST_UNSIGNED=1` / `CSC_IDENTITY_AUTO_DISCOVERY=false` for an unsigned local build). Releases are never published automatically.

Verified matrix: live Iconify search, public Lucide repository synchronization, private GitHub synchronization, Keychain storage round-trips, HTTPS credentials with CRUD sync, Electron light/dark themes, clipboard copy workflows, real HTML/React/Vue DOM rendering, standalone MCP protocol, and Codex retrieval of Vue components.

Vision regression tests use controlled mock responses. Reference-image description and ranking have also been checked against the user-configured official DeepSeek Flash API and live Iconify search; this does not guarantee matches for every model or image. Without a full local Xcode installation, SwiftUI tests validate directory and catalog structures rather than Xcode builds. GitLab shares the HTTPS Git pipeline and has not been tested against a live GitLab enterprise instance.

Desktop directory-control checks use repository metadata fixtures through Electron IPC; core integration tests exercise HTTPS Git against a local repository. These UI checks do not establish current public GitHub availability.

### Zero-Resident CLI, Skill, Codex Plugin & Optional MCP

#### 1. Install the CLI (Standalone npm / pnpm or Desktop-Bundled)

Default agent integration uses **zero-resident on-demand CLI + Skill**: every command closes SQLite and exits immediately with zero background processes, memory overhead, or polling.

- **Electron-free standalone install** (`packages/cli`, requiring only Node.js 24+ and lazily loaded `sharp`):

```sh
npm install -g desicast
# or
pnpm add -g desicast
```

- **Bundled with the macOS desktop app** (Orca-style): `DesiCast.app` ships `/Applications/DesiCast.app/Contents/Resources/bin/desicast`. Click the sidebar “CLI” badge or “Install CLI to PATH” in Settings → Connectors to symlink it into `~/.local/bin/desicast` (or run `desicast install-cli`).

Common CLI commands (all support `--json`, run offline without opening the desktop app, and never steal focus on errors):

```sh
desicast status --json                                   # Inspect runtime, PATH, sources, and libraries
desicast sources --json                                  # List public and team icon sources
desicast search arrow --json                             # Search public and team icons
desicast preview search --out ./preview.png              # Render a labeled PNG contact sheet (lazy sharp)
desicast preview search --html ./preview.html            # Generate a zero-server interactive HTML preview (supports --fragment)
desicast get public:lucide:search --target react --out ./src/icons
desicast source add --name Team --url https://github.com/org/icons --dir svg
desicast sync <sourceId> --json                          # Sync a team Git repository
desicast library list --installed --json                 # List active public Iconify libraries
desicast library add heroicons                           # Enable a public Iconify library
desicast model add --base-url https://api.openai.com/v1 --model gpt-4o-mini --api-key-env OPENAI_API_KEY
desicast vision /abs/path/to/icon.png --json             # Visual similarity search
desicast skill                                           # Output version-matched Agent Skill guidance
desicast skills install --agent all                      # Install lightweight Skill stubs for Codex / Claude Code
desicast open                                            # Explicitly open the macOS DesiCast desktop app
```

#### 2. Install the Zero-Resident Codex Plugin (Preview & Operate Directly in Codex)

Install from the standalone plugin archive (`desicast-plugin-<version>.zip`) in GitHub Releases, or add this repository directly as a Codex marketplace:

```sh
# Option 1: Install from the standalone Release plugin archive (recommended)
unzip desicast-plugin-<version>.zip
codex plugin marketplace add ./desicast-plugin-<version>
codex plugin add desicast@desicast
# Or via the installed CLI:
desicast setup codex --plugin-dir ./desicast-plugin-<version> --install

# Option 2: Add this repository directly as a Codex plugin marketplace
codex plugin marketplace add .
codex plugin add desicast@desicast
```

The plugin bundles only its manifests and `skills/desicast/SKILL.md` (**no always-on `.mcp.json`**), calling the short-lived `desicast` CLI on demand inside Codex without opening the desktop client:

- Render numbered `#1..#16` PNG contact sheets via `desicast preview <query> --out <png>` and inspect them with Codex `view_image`;
- Generate zero-server, zero-`sharp` interactive HTML previews via `desicast preview <query> --html <file> [--fragment]`;
- Manage public Iconify libraries, add/sync/remove team Git repositories, and export SVG, HTML, React, Vue, or SwiftUI assets directly; secrets are passed locally via `--token-env`, `--token-stdin`, or `--api-key-env` so they never enter chat history.

#### 3. Desktop Onboarding & Explicit Opt-In MCP

Click the sidebar “CLI” badge to open the fixed 640 × 615px “CLI & Skill Configuration” modal, or open Settings → Connectors to switch between Codex, Claude Code, and CLI tabs, one-click install `desicast` into `PATH`, and run an on-demand `desicast status --json` check. For development:

```sh
npm run cli        # Run compiled CLI
npm run cli:dev    # Run CLI directly with tsx
npm run mcp        # Explicitly run optional MCP server (supports --idle-timeout <sec>)
npm run mcp:dev    # Run optional MCP server directly with tsx
```

When a host explicitly needs the interactive MCP Apps iframe UI (`ui://desicast/browser.html`, `text/html;profile=mcp-app`), launch `desicast mcp --idle-timeout 300` on demand (5-second heartbeat disk writes and 2-second tray polling have been removed) or print an opt-in config with `desicast setup mcp --client codex --idle-timeout 300`. Optional MCP tools:

| Tool Name               | Input Parameters & Output Description                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `list_sources`          | Lists configured sources, synchronization status, and icon counts without credentials                                               |
| `search_icons`          | `query`, optional `sourceId`, `collection`, `limit`, `offset`; returns compact metadata plus MCP Apps view payload                  |
| `browse_icons`          | Opens or refreshes the interactive MCP Apps icon browser (`ui://desicast/browser.html`) with sanitized SVG previews                 |
| `preview_icons`         | `query` or `ids` (up to 16), optional `theme`; returns a labeled PNG contact sheet (`image/png`) and metadata for visual comparison |
| `get_icon`              | `id`, `target`, optional `size`, `color`; returns generated code, relative asset files, and provenance                              |
| `search_icons_by_image` | Absolute `imagePath`, optional source filter; requires configured vision model and permission                                       |
| `sync_repository`       | `sourceId`; updates the local Git snapshot for the specified repository                                                             |
| `list_public_libraries` | Searches or lists available and active Iconify public icon libraries                                                                |
| `add_public_library`    | `id`; enables an Iconify public library prefix (for example `heroicons`, `ph`, `ri`)                                                |
| `remove_public_library` | `id`; removes or hides an Iconify public library from search scope                                                                  |
| `add_repository`        | Adds a read-only HTTPS team Git repository (private repos reuse local Git / `gh` / `glab` auth; never accepts raw tokens in MCP)    |
| `remove_repository`     | `sourceId`; removes the local repository index and credential without modifying the remote repository                               |

`target` supports `svg`, `html`, `react`, `vue`, and `swiftui`. The MCP server does not modify user projects directly; agents persist returned resources into their own workspaces. Query tools are declared read-only, and repository synchronization is declared as local state updates.

Vision search can take longer than default client timeouts. In Codex, add `tool_timeout_sec = 240` under the `[mcp_servers.desicast]` configuration section, or adjust the corresponding timeout setting in other clients.

### Troubleshooting

- **Public API Offline**: Matching cached icons remain accessible; uncached icons require network restoration.
- **Synchronization Failure**: Verify Git installation, network connection, HTTPS repository URL, branch name, folder paths, and access tokens. SSH and Git Submodules are not supported in this version.
- **Rejected SVGs**: Scripts, external references, CSS style blocks, SVG filters, and unsupported markup are rejected. Standard paths, gradients, clipping, masks, local definitions, inline styles, and Figma layer IDs are preserved; limits are 1 MB per SVG and 50,000 indexed icons per repository.
- **High Result Counts**: Public search returns up to the top 999 matches; refine queries with specific keywords or collection names. Team repository pagination is not restricted by this limit.
- **SwiftUI Icon Not Visible**: Both the code snippet and the exported `.imageset` directory must be imported into Xcode's `Assets.xcassets`; DesiCast uses native asset catalogs rather than runtime SVG string parsers.

### License

DesiCast is licensed under the [MIT License](LICENSE). Gendesign source code is explicitly authorized by its repository owner for use in this application; upstream does not declare a license (see provenance records). Public icon sets and third-party dependencies retain their respective licenses; the Iconify framework license does not supersede individual collection licenses.

<p align="right"><a href="#readme-top">↑ Back to Top</a></p>
