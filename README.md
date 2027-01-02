# DashBear Diagram · 绘图

论文配图常同时有 AI 草案、作者改过的源图和投稿导出件。绘图插件为作者与 Agent 保留一份可编辑的 draw.io XML 源图，并让候选图、元数据与检查结果能够接续使用。本文介绍独立安装、双模接入与源图保护。具体构图技巧放在 [guidance](guidance/)。在画廊中选择图示即可编辑源图、查看体检和更新投稿件。

## 个人设置

用户数据根目录默认为 `~/.dashbear`。启动前可通过 `DASHBEAR_HOME` 切换，已有文件不会自动搬移。个人指导保存在用户数据根目录下的 `guidance-overrides/diagram.json`。可用 `DASHBEAR_DIAGRAM_GUIDANCE_OVERRIDES_PATH` 单独指定文件。个人样板库位于根目录下的 `diagram-patterns/`，可用 `DASHBEAR_DIAGRAM_PATTERNS_DIR` 单独指定。课题的 `.dashbear/diagram-patterns/` 仍优先。图片打包临时文件使用根目录下的 `tmp/`。

## 从一张图开始

画廊右侧的「分类」和「图示详情」共用一个面板。单击卡片查看详情，双击进入编辑器。点「分类」可继续筛选，点右上角的 × 收起面板，再用工具栏最右侧的按钮展开。手动保存和自动保存都会更新画廊与详情预览。原有导出件保持不变。需要投稿文件时，点「导出」，勾选 SVG、PDF 或 PNG 后确认，可以一次选择多种格式。

在 DashBear 嵌入版的图示详情中点「复制图示链接」，即可从本课题的聊天回到这张图。选中变体后复制的链接保留变体路径。工作台优先展示与源图版本相符的预览，缺少可用预览时打开绘图详情并选中对应变体。点「对照变体」查看两份源图，详情顶部的缩略图始终代表主图。编辑中会保留原画布并提示先完成编辑。

在支持页面聊天的宿主中，选中节点或连线就能围绕它们提问。助手只引用已保存版本。画布尚未保存时，页面只提示草稿状态，保存完成再提供选区。收到候选后，从编辑器点「对照变体」查看两版源图。主图已变化、变体被外部改过或画布有未保存更改时，只可对照。采用时会备份原图。独立版也可对照和采用变体。

会话可根据当前画布页、已保存的图元标识或正在对照的变体定位。位置不含节点文字。启动指导的 `cli.commands` 给出当前身份能用的命令名。首次使用或换版后按 `cli.help` 核对配套程序，再按需查 `schema`。

使用 Node.js 22.12 以上版本与 npm。构建默认读取 `C:\Program Files\draw.io\resources\app.asar`，固定为 draw.io Desktop 32.5.5.0。其他位置可设置 DASHBEAR_DRAWIO_ASAR 指向相同 SHA-256 的文件。脚本校验版本、摘要和内层 Apache 2.0 许可，提取 webapp 并为入口增加本地内容策略。静态资源仅在构建产物内，许可文本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

命令行渲染需要 Windows 的 python 或其他系统的 python3 可导入 Playwright，并已有对应 Chromium 与 headless shell。doctor 只做路径探测，实际验收使用 npm run test:e2e。首次安装 npm 依赖需要可用的包源或缓存，编辑与渲染不依赖在线画图服务。在仓库根执行以下命令。

```powershell
npm ci
npm run build
npm run typecheck:ui
npm test
npm run test:e2e
npm run diagram -- doctor --json
npm start -- --root D:\papers\study
```

工作区应为已有目录。独立服务默认在 http://127.0.0.1:46210 提供工作台，打开地址后点击顶部目录切换课题，选择「新建图示」或「编辑」。空工作区也可直接创建示例或导入未压缩的 .drawio 副本。筛选、检视与主题接入见[绘图界面](src/ui/README.md)。使用 DashBear 桌面端时，在插件管理中添加本仓根目录并启用「绘图」，从会话右栏的新标签页打开「绘图」。安装脚本在本仓装依赖并构建，不改全局配置。清单的 ui.mode 与 ui.type 同为 iframe，以满足宿主发现契约。修改已装载的代码、清单或启用配置后要重新装载对应进程。

启用绘图插件后，外部 AI 只需能通过 `dashbear` 连接本机内核，无需配置 MCP 客户端。工作台专家使用相同的命令，可用工具以各自的 `dashbear list --json` 为准。若列表包含 `diagram_get_guidance`，可在 PowerShell 中读取启动指导。

```powershell
dashbear list --json
dashbear schema diagram_get_guidance --json
'{"category":"bootstrap"}' | dashbear tool diagram_get_guidance -
```

末尾的 `-` 表示从标准输入读取一个 JSON 对象。已连接 MCP 的客户端也可直接调用同名工具。

挂载后使用 `dashbear plugin diagram --help --json` 查看命令目录，用 `dashbear plugin diagram schema variant add --json` 核对参数。以下独立命令也可将前缀 `dashbear-diagram` 换成 `dashbear plugin diagram`。

独立运行或使用旧脚本时，业务 CLI 的包入口为 dashbear-diagram。未安装到 PATH 时，可在仓库内用下面的 PowerShell 会话函数，或将命令名替换为 node dist/cli/main.js。示例假设已有未压缩的 main.drawio 与 branch.drawio。

```powershell
function dashbear-diagram { node dist/cli/main.js @args }
dashbear-diagram --help
dashbear-diagram guide bootstrap
dashbear-diagram guide entry drawio-xml-craft
dashbear-diagram schema variant add
dashbear-diagram check --file main.drawio
dashbear-diagram create --root D:\papers\study --key fig1 --file main.drawio --diagram-type pipeline
dashbear-diagram update --root D:\papers\study --key fig1 --file branch.drawio --variant alternate
dashbear-diagram group create --root D:\papers\study --group methods
dashbear-diagram group add --root D:\papers\study --group methods --key fig1
dashbear-diagram check --root D:\papers\study --key fig1 --json
dashbear-diagram render fig1 --root D:\papers\study
dashbear-diagram render fig1 --root D:\papers\study --variant alternate --formats svg,pdf
dashbear-diagram render --root D:\papers\study --all-stale
```

省略 --root 时使用当前目录。create、add 和 import 均复制输入，不移动原件。group create 携带 --diagram-type 时按图型动态选取成员。palette set 影响新图，已有图用 annotate --key fig1 --palette paul-tol-bright 调整。输入限 UTF-8、未压缩、8 MiB 内，每页最多 5000 个单元。自动导出面向单页源图，多页需拆开。渲染器使用临时回环服务加载同一版编辑器，以两倍比例输出 PNG，按 SVG 实际边界生成 PDF。缺少渲染环境时仍可编辑和保存源图，补齐环境后再导出。不要将需要外网图像或远程字体的文档视作完整离线稿。

## 调用与数据边界

```mermaid
flowchart TD
  H[宿主 Electron] -->|iframe 与 postMessage| U[双模画廊]
  S[独立本机 HTTP] --> U
  U -->|同源消息| E[本地 draw.io 编辑器]
  U -->|invoke| P[插件工厂与动作桥]
  M[指导工具（MCP 或命令行）] --> G[经验与个人覆写]
  P --> G
  C[Zod 命令目录与 CLI] --> G
  P --> L[图示库]
  C --> L
  L --> X[XML 几何与颜色体检]
  L --> F[课题内 diagrams]
  P --> R[Playwright 渲染器]
  C --> R
  R -->|按摘要核对后发布| F
```

宿主按清单生成 L1 受管入口。仅注册 diagram_get_guidance，默认 bootstrap 返回 L2 哲学、目录及 L3 instructions。按 entryId 读取具体方法和剧本。L4 由操作结果中的 next 提供。指导中心用 getGuidanceSnapshot 显示 Root，guidance.getSnapshot、guidance.saveEntry、guidance.resetEntry 读写同一份个人经验。个人哲学传 isBootstrapPhilosophy，条目传 entryId，新条目传标题与正文。保存前校验哲学和索引分别不超过 2500、2000 个 JavaScript 字符串长度单位。

嵌入模式使用 dashbear-plugin-bridge/v1，校验父窗口、协议与 instanceId，ready 后接收 init，再通过 invoke 调用。独立模式 GET /health 或 /api/state，POST /api/workspace 切换绝对路径，POST /api/bridge/invoke 传 workspaceRoot、action、payload。仅接受当前工作区的请求，独立端没有 MCP。仅在可信本机使用，本机非浏览器进程仍可发送无 Origin 请求。

| 动作 | 输入与回执 |
|---|---|
| overview.summary、diagram.list、diagram.find | 概览指标、图示摘要、分组、缺件和课题类型分布 |
| diagram.gallery | 一次读取返回画廊图示和体检、分组成员、色板与当前默认项，源图摘要按磁盘内容重新计算 |
| diagram.show、diagram.check | key 指定图，show 还返回 xml 与 actualSha256，check 可省略 key |
| diagram.create、diagram.update | key、xml 与可选元数据，update 带 variant 可另存 |
| diagram.new、diagram.save | 新图排他创建，保存时传 key、xml、expectSha256，取自读取时的 actualSha256，写入后标记 human |
| diagram.adopt | 用户确认后提交 key、name、expectSha256，备份后把变体设为人工主图 |
| diagram.compare | 用 key、name 读取两版 XML、sourceSha256、variantSha256 和可选 baseSha256。采用时把对照所得 variantSha256 一并传给 diagram.adopt |
| diagram.render | 传 key、可选 formats 和 variant，或使用 allStale 批量修复 |
| diagram.savePreview | 传 key、expectSha256 和 png 数据 URL，仅保存当前源图的预览缓存 |
| diagram.saveExports | 传 key、expectSha256 和 files 中的 png、svg 数据 URL，旧摘要拒绝写入 |
| variant.list、variant.add、variant.promote | key、变体 name，新增还需 xml |
| group.list、group.create、group.add、group.remove | group、key 或智能组的 diagramType |
| palette.list、palette.show、palette.set | palette 指定色板 ID |

嵌入时，打开画廊、列图或体检会向宿主报告全库异常。已配置后台 Agent 的宿主可用 `background.inspect` 重读磁盘，再用 `background.repair` 提交候选 ID。绘图台仅在库锁内补建缺失的总索引，或更新有完整生成摘要的旧索引。已有索引先原样备份到 `diagrams/history/index-<sha256>.md`，需要还原时可核对摘要后将备份复制回 `diagrams/README.md`。每次修复都从磁盘复查。

后台不会覆盖人工改过的索引、源图、变体、单图档案或导出件。旧版无摘要索引与现有记录不符时只报告，图示不完整时暂停索引重建。未曾导出的格式不作为后台异常。独立版没有后台操作入口，仍可手动执行 `sync`。

## 目录与恢复

```text
<workspace>/diagrams/
  README.md                 可由 sync 扫描重建
  groups.json               多对多关联与图型规则
  palettes.json             内置色板与当前默认项
  .diagram.lock             仅写入期间存在
  items/<key>/
    diagram.drawio          可编辑真源
    record.json             editedBy、contentSha256、history 与描述
    variants/<name>.drawio  排他写入的备选与备份
    preview.png             编辑器保存后生成的预览缓存
    thumb.png               用户导出的高清 PNG，也可用于预览
    exports/figure.svg      矢量图
    exports/figure.pdf      裁边投稿件
```

作者保存过或实测摘要与记录不同，AI 更新和变体提升均受保护。先另存变体，确认替换意图后才用 CLI 的 --force。强制覆盖和编辑器保存会先把原文放入 variants/backup-时间戳.drawio，记录历史，再替换源图。恢复时按 history 的备份名去掉 .drawio 后缀，用 variant promote --key fig1 --name 备份名；若主图仍受保护，同样需要确认后加 --force。

页面改图时，从 `show --key fig1 --json` 取得 actualSha256，另存时使用 `variant add --key fig1 --name v2 --file branch.drawio --base-sha256 <读取时的摘要>`。变体写入后在 record.json 的 variantSources 中保留来源和候选摘要。若等待期间主图变化，候选仍可查看。未记录来源的旧变体和备份可从画廊详情手动确认恢复。

写入使用库级排他锁、逐级拒绝链接、同目录临时文件与旧文比对。单文件可原子发布，多文件写入发生中断时应核对源图、记录和备份再操作。锁繁忙先核对持锁进程，程序不会自动抢锁。外部编辑器不受该锁调度。

体检按每页可见节点轴对齐矩形并集与外接框计算，父子不互判重叠。旋转、实际字体、透明背景和容器留白需要目视判断。文字对比仅计算明确指定的六位十六进制前景与填充色。体检以 missing 报告缺件，以 stale 标记源图摘要已变化的现存文件。record.json 的 renderedFromSha256 对应最近一次发布，renderedFormats 分别保存 PNG、SVG、PDF 的源摘要。修改源图后，点「批量导出」选择需要补齐的格式，或执行 render --all-stale 更新全部过期和缺失的文件。变体的导出在 variants/<name>/ 下，单独记录 variantRenders。手工替换导出件无法通过源摘要发现，应重新渲染后复核。独立 HTTP 请求上限 16 MiB，较大的文件可改用 CLI。

## 工程入口

| 一级资产 | 用途 |
|---|---|
| [插件清单](dashbear-plugin.json)、[源码](src/) | 宿主契约、类型、命令与服务 |
| [指导](guidance/)、[测试](tests/) | 五篇专题和隔离回归 |
| [脚本](scripts/)、[随附包](vendor/) | 安装、构建和独立 SDK |
| [package.json](package.json)、[package-lock.json](package-lock.json)、[tsconfig.json](tsconfig.json)、[tsconfig.ui.json](tsconfig.ui.json) | 依赖、命令与编译配置 |
| [AGENTS.md](AGENTS.md)、[.gitignore](.gitignore)、[README.md](README.md) | 本课题引导、版本边界和使用入口 |
| [第三方说明](THIRD_PARTY_NOTICES.md) | 构建时从固定版本生成的许可说明 |
| runs/、.dashbear/ | 本机过程与登记信息，安装无需复制 |
| node_modules/、dist/、dist-ui/、.npm-cache/ | 本地依赖、后端与前端构建、缓存 |

随附的 @dashbear/plugin-sdk 0.3.0 取自 dashbear-research/packages/plugin-sdk 的 package.json、dist 和宿主 Apache-2.0 许可证。归档 SHA-256 为 8AE522DEB504F86F113C834BB28A4CFDA394AAD93A48C8D4A1E1F86F82300EA7，安装以本仓锁文件为准。启用专家的宿主从本包 [角色指令](diagram.md) 和 [头像](diagram.png) 读取资料，绘图专家可直接使用当前课题的 `diagrams/`，无需先关联 Run。会话命令省略 `--root`，`--file` 可用私有目录内的相对路径，也可指定 `diagrams/` 或关联 Run 中的绝对路径。

作者可以在独立与嵌入入口共用源图、候选和个人经验。交付时应保留可编辑源图，并另行确认缩印效果和导出版本。
