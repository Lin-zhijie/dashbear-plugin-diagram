# 绘图台界面

论文作者在独立浏览器和 DashBear 桌面插件中使用同一套源图。本文供界面维护者定位控件、宿主消息和本地编辑入口。工作区、备份和导出规则见[插件说明](../../README.md)。

| 文件 | 职责 |
|---|---|
| [index.html](index.html)、[main.tsx](main.tsx) | 启动、模式切换、筛选树、排序、画廊、导入与新建 |
| [Figure.tsx](Figure.tsx) | 缩略图、学术色板和可编辑的架构示例 |
| [Drawer.tsx](Drawer.tsx) | 主图预览、元数据、逐页体检、主图导出、变体选择及转正 |
| [ExportDialog.tsx](ExportDialog.tsx) | 主图、变体和批量导出的格式选择、确认与结果 |
| [Editor.tsx](Editor.tsx) | 同源离线 draw.io、预设颜色与带摘要的保存 |
| [selection.ts](selection.ts) | 订阅离线编辑器选区，用已保存的 XML 解析节点标签和连线端点 |
| [CompareDialog.tsx](CompareDialog.tsx) | 宽窗并排、窄窗上下对照两份本地只读源图，核对版本后采用 |
| [bridge.ts](bridge.ts) | 通过 v1 握手接入桌面，独立版走本机 HTTP |
| [style.css](style.css)、[tokens.css](tokens.css) | 组件布局与 DashBear 主题变量本地快照 |

宿主用 mode=embedded、instanceId 及父窗口建立会话，通过 init 和 theme 事件提供主题和强调色。tokens.css 取自 dashbear-research/packages/ui-tokens/tokens.css，来源工作树 HEAD 为 05692228，SHA-256 为 A6C2187EC0CBFE4063B728684167A16BEC985AF2B5C2A016D2A88D9228514FED。更新快照时应复核两种模式和明暗主题。布局借鉴 Orca（MIT）的折叠树和检视栏交互，未引入其代码或运行依赖。

单击卡片打开详情，双击直接编辑，悬停或键盘聚焦可用快捷操作。卡片宽度随窗口调整，开合检视栏时只改变列数。

手动保存与自动保存先写入 XML，再向当前编辑器请求预览。返回的 XML 须与已保存版本一致，插件写入 preview.png 前还会核对磁盘上的源图摘要。预览失败时保留源图，再次保存可重试。画廊和详情共用 previewFile，按源图版本选用有效的高清 PNG 或预览缓存。正式导出只在选好格式并确认后执行。

顶部色板设定新图默认值，详情色板用于本图体检，编辑器切换会重新加载已保存的图并更换工具预设，已有节点保留原色。窄窗初始收起画布两边的浮窗，可从 draw.io 工具栏重新打开。检视栏预览始终对应主图，变体可单独导出检查，确认采用后才会替换主图并保留备份。

嵌入版收到 `open-object` 时按图键或主图、变体的课题相对路径定位到详情，编辑中保持原画布。带 `requestId` 时，在详情上报后用 `open-object-result` 返回同一请求号和实际图键。图键与路径冲突、源图缺失、变体不存在或画布正在编辑时，返回失败及原因。向已握手的父窗口发送 `page-context`，含图键、标题、路径、已保存的 SHA-256、草稿状态及选区摘要，离开时清空。最多列出 12 个已保存的节点或连线，草稿期间省略选区。未能接入所固定版本的本地选区回调时，仅引用已保存版本。收到 `refresh` 时，编辑器只更新变体数。页面上下文不附 XML，不轮询，也不发起模型请求。
