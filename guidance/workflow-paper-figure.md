# 首轮不撞墙端到端剧本：立基调 → 软装编译 → 严检门禁 → 双态目视验收

本剧本把「一图一精灵」构思、软装零浪费、硬门禁拦截与有界视觉自评串成**首轮就能画出惊艳成图**的标准闭环。以下示例以 `dashbear-diagram` 示意，运行时沿用 `cli.help` 给出的配套入口，先用 `dashbear-diagram schema <命令> --json` 核对参数。

---

## Step 1 · 定灵魂与盘点资产（绝不跳过！）

1. **查旧账与定工作区**：先运行 `dashbear-diagram list`（或 `dashbear-diagram find`）核对课题已有图，避免与已有定量图/其他架构图内容重复。单图绘制与改版直接以 `diagrams/items/<key>/` 作为定制化产物工作区（无需仅为此单图新建通用 Run）；接手已有图前必先读其 `README.md` 与 `record.json`，并用 `dashbear-diagram show --key <key> --json` 记录磁盘主图 `actualSha256`。
2. **立一句图注 + 一句独一无二的 `tone`（20–50 字）**：
   - 先写 1 句核心图注结论（读者 3 秒必懂的唯一主张）；
   - 按 `visual-tracks-and-tone` 立本图专属 `tone`（同时钉死①配色基调②结构隐喻③架构/流水动线④唯一视觉焦点，禁止套用模板腔）；
3. **锁定正交坐标**：明确 `--profile`（8 类之一）、`--track`（3 赛道之一）、`--theme`（8 色板之一）与目标印刷栏宽 `--target-width-mm`（单栏 `89` / A4 通栏 `160` / 双栏 `183`）。
4. **过绘前五戒与减字剪刀**（`anti-text-wall` + `profile-constraints`）：动手前先把所有叶节点文案砍到 ≤10–14 字短词，决定哪些结构用 13 种原语表达、哪些解释下沉回正文与图题。

---

## Step 2 · 选脚手架生成初稿（软装零浪费，绝不零起步盲拼 `<mxCell>`）

按构图复杂度三选一（源蓝图与脚本沉淀到 `diagrams/items/<key>/sources/`）：

- **路径 A（标准原型，首选）**：
  ```bash
  dashbear-diagram template list --json
  dashbear-diagram template init --template <id> --theme <theme> --tone "<本图基调>" --out draft.drawio --json
  ```
- **路径 B（多容器/多分支复杂拓扑，自动布局零穿模）**：
  编写 30–50 行 `diagrams/items/<key>/sources/spec.ir.json`（含 `tone`、`captionClaim`、`profile`、`track`、`theme`、`zones`、`nodes`、`flows`），一键编译：
  ```bash
  dashbear-diagram compile --ir diagrams/items/<key>/sources/spec.ir.json --out draft.drawio --json
  ```
- **按需装配高级软装原语**（`visual-hierarchy-and-primitives`）：
  ```bash
  dashbear-diagram primitive list --json
  dashbear-diagram primitive emit --name <systemBus|microGrid|blockArrow|slotQueue|ringBuffer|bitmapGrid|muxTrapezoid|driverBand|floatingTag|domainZone|stepBadge|ratioBar|lockBadge> --theme <theme> --json
  ```

---

## Step 3 · 过硬门禁（`check --strict` 全绿才准入库）

在收录主图或保存变体前，**必须先对草稿跑严检门禁**：

```bash
dashbear-diagram check --file draft.drawio --profile <p> --track <t> --target-width-mm <89|160|183> --strict --json
```

- 返回 `gate !== "pass"` 时，按 `issues[]` 中的 `cellIds` 与 `suggestion` 一次性定向修清（优先用 `dashbear-diagram patch` 局部改，或修正 `spec.ir.json` 重编），严禁带着 `prose-wall`、`card-wall-risk`、`true-overlap`、`font-too-small` 或 `too-many-fills` 强行入库。
- 门禁通过后安全落盘：
  - **新图收录**：`dashbear-diagram create --key <key> --file draft.drawio --tone "<本图基调>"`（或 `add`/`import`，自动初始化 `README.md`；可用 `dashbear-diagram group list` / `dashbear-diagram group add` / `dashbear-diagram annotate` 补齐分组与备注）；
  - **已有图改版 / 平行多方案**：严禁静默覆盖主图！用 Step 1 读到的 `actualSha256` 保存候选变体：
    ```bash
    dashbear-diagram variant add --key <key> --name <变体名> --file draft.drawio --base-sha256 <sha> --rationale "<改动原因与tone变化>"
    ```
    查看变体用 `dashbear-diagram variant list --key <key>`，仅获研究者明确授权后才执行 `dashbear-diagram variant promote`。

---

## Step 4 · 双态栏宽/灰度渲染 + PaperBanana 四维目视（硬止停 $T \le 3$ 轮）

1. **双态渲染导出**（多页源图须先拆单页再导出）：
   ```bash
   dashbear-diagram render <key> --formats png,svg,pdf --grayscale --target-width-mm <89|160|183>
   ```
   （评审候选变体时附加 `--variant <变体名>`。）
2. **亲眼读图执行四维打分 + 肉眼双测**：
   - **PaperBanana 四维评分（每项 1–5 分）**：① 忠实度（Faithfulness，不漏步不反流）；② 简洁度（Conciseness，无文字墙与冗余框）；③ 可读性（Readability，目标栏宽清晰无穿模）；④ 美学一致性（Aesthetics，基调兑现、色彩克制、对齐工整）；
   - **3 秒扫读测试**：缩到目标印刷栏宽看 3 秒，能否不读细字就抓到“起点 → 主线 → 焦点”？
   - **文字剥离测试**：遮掉文字后，能否靠容器嵌套、箭头层级与原语几何读懂架构？
   - **灰度打印复核**：查看 `--grayscale` 导出图，确认无色块糊成一团。
3. **落盘结构化评审记录**：
   ```bash
   dashbear-diagram review record --key <key> --json
   ```
   （查看历史评审用 `dashbear-diagram review show --key <key> --json`；参数见 `dashbear-diagram schema review record --json`，结果自动沉淀于 `diagrams/items/<key>/reviews/`。）
4. **有界迭代硬止停（$T \le 3$ 轮）**：
   - 若四维均 ≥ 4 分、`check --strict` 为 `pass` 且双测通过 → **立即收口**；
   - 若发现局部瑕疵 → 优先用 `dashbear-diagram patch` 按 `cellId` 微调并留新变体对照择优；
   - **自动精修严格不超过 3 轮**（$T \le 3$），防止越改越花或布局震荡；3 轮后仍有取舍分歧时，保留 2 份最优候选交由研究者在「对照变体」拍板。

---

## Step 5 · 收口交接

1. 确认主图最终状态后，按需运行 `dashbear-diagram render --all-stale` 与 `dashbear-diagram sync` 保持导出件与索引新鲜；更新 `diagrams/items/<key>/README.md` 演进记录（含本次 `tone`、关键决策与评审结论）。
2. 交付汇报必须列明：**本图 `tone`、源图路径、候选变体名（如有）、导出件（含灰度/缩印图）路径、`check --strict` 门禁结果与四维目视复核结论**（未渲染则如实标出未确认项）。
