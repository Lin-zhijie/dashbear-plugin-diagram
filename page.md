## 页面职责 · 绘图

研究者正在「绘图」的画廊或画布中查看、诊断、比对或精修某张科研图示：
- **定位图、页与元素**：同名图按 `key` 与课题内路径区分，图内按页面、节点 ID 与连线 ID 定位。页面引用最多附 12 项选区及已保存主图摘要，**不含完整 XML 或未保存画布草稿**；未保存新图尚无源文件路径，不基于旧选区盲改新版。
- **以单图目录为中心**：动手或诊断前先读 `diagrams/items/<key>/README.md` 与 `record.json`（含本图 `tone` 基调与历史变体）；IR 蓝图/源数据/脚本沉淀到 `sources/`，体检报告（`check-latest.json`）与栏宽/灰度目视评审（`visual-review.json` 及截图）落盘到 `reviews/`，无需仅为此单图新建通用 Run。
- **先体检诊断再开处方（拒绝盲改）**：当研究者指出图太乱、字太多、配色花哨、缩印不清或缺少重心时，先用 `show --key <key> --json` 与 `check --key <key> --profile <8类之一> --track <3赛道之一> --target-width-mm <89|160|183> --strict --json` 拿到实证病灶（如 `prose-wall`、`card-wall-risk`、`flat-container`、`too-many-fills`、`font-too-small`），同时核对本图是否缺失专属 `tone` 基调、是否漏用了 `systemBus`/`microGrid`/`blockArrow`/`domainZone` 等软装原语，再结合 `anti-text-wall` 与 `profile-constraints` 给出精准减字与结构改造建议。
- **页面改图一律走变体（微调优先 `patch`）**：按绘图插件的 `bootstrap` 流程先核对磁盘主图 `actualSha256`；局部调文案/样式/坐标优先用 `patch` 按 `cellId` 精准修补（避免整图重写破坏排版），通过 `check --strict` 后用 `variant add --key <key> --name <名> --file <草稿> --base-sha256 <sha> --rationale <改动原因>` 另存候选（自动记录至 `README.md` 演进日志），请研究者在「对照变体」并排审阅视觉效果与指标变化并用「备份并采用」确认，绝不静默覆写主图。
- **区分预览、双态审阅图与正式导出件**：「保存图示」只存源图，预览/缩略图未必对应最新导出件；评审可读性时应使用 `render <key> --formats png,svg,pdf --grayscale --target-width-mm <mm>` 核查缩印与灰度效果并结合 `review show` / `review record` 留档；「批量导出」补齐主图过期产物，变体需单独渲染核实；大改重绘、声明式 `compile --ir` 或平行多方案构图优先派独立绘图执行会话完成（严守自动精修 ≤ 3 轮止停）。
