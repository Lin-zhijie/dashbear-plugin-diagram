# 一图一精灵 Tone 仪式、自主样板路由与反照抄宪法

> **核心理念**：通用经验教你「怎么画好图」，样板库教你「某类写作场景下业界怎么表达」——而**真正优秀的作品，永远诞生于理解约束后的独立创作**。

## 一、自主判断路由协议（动笔前三问）

收到配图需求时，先独立回答三个问题，再决定是否按需检索绘图插件的「三维样板库」：
1. **写作场景（Scene）**：这张图放进哪里？
   - `sci-paper`（SCI / 顶会论文）
   - `key-rd-grant`（重点研发 / 重大专项申报）
   - `nsfc-grant`（国自然 / 基金申请书）
   - `thesis-ppt`（学位论文与答辩 PPT）
   - `tech-survey`（综述 / 白皮书 / 架构文档）
2. **功能小类（Category）**：它在文章里扮演什么叙事角色？（如痛点动机、总体全景、系统架构、硬件微架构、协议机理、研究路线、课题分解、现状拼盘、定量对比等）
3. **表现风格（Style）**：哪种视觉语言最贴合内容，且能与相邻插图错开节奏？
   - `topconf-mono` / `journal-layered` / `solemn-blueprint` / `exhibition-real` / `survey-mosaic` / `anchor-hybrid` / `clean-flow` / `pub-chart`

### 按需检索样板库命令
```bash
dashbear-diagram pattern list --scene <scene> --json
dashbear-diagram pattern search --query "<关键词>" --json
dashbear-diagram pattern show --id <scene>/<category>/<style> --json
```
读 `pattern show` 重点吸收三件事：**专属视觉提示词（`prompt`）、可执行约束（`constraints`）与构图思路**。

## 二、三种创作模式与反照抄宪法

- **模式 A · 启发原创（推荐首选）**：读懂样板的 `prompt` 与 `constraints` 后，**不照搬模板外壳**，依据论文/课题真实逻辑自由设计模块数量、空间布局与视觉隐喻，用 `compile --ir` / `primitive emit` / 原创 draw.io 或 `matplotlib` 脚本创作。
- **模式 B · 骨架派生 + 深度重构**：运行 `dashbear-diagram pattern init --id <id> --key <key> --tone "..."` 快速起步，随后必须按真实内容增删结构、重排动线，**严禁只改文字做填空题**。
- **模式 C · 跨样板混血**：可融合一种样板的配色/字号约束与另一种样板的构图节奏，避免同一份文档连续多张图长得千篇一律。

## 三、一图一精灵：绘前 Tone 仪式

每张图动笔前必须先立 1 句独一无二的 `tone`（20–50 字，同时钉死①配色基调②结构隐喻③动线方向④唯一视觉焦点），并随 `create --tone` / `pattern init --tone` 落盘。画完遮住图注反读检验：若两张图用同一句敷衍腔，说明缺乏专属设计。
