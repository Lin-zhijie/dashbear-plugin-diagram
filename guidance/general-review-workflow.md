# 门禁验收、双态目视与版本治理剧本

## 一、标准交付闭环（四步缺一不可）

1. **定位与起稿**：按需查样板库 → 立专属 `tone` → 独立设计或基于样板重构 → 存入 `diagrams/items/<key>/`（IR/数据/脚本归入 `sources/`）。
2. **硬门禁体检**：运行
   ```bash
   dashbear-diagram check --key <key> --target-width-mm <mm> --strict --json
   ```
   确认 0 error（无 XML 错误、无 `<br/>` 漏 `html=1`、无非法 data-URI 分号、无节点碰撞、无蚂蚁字、无越界色板）。同一课题多张图时，同步运行 `audit-deck` 核查构图与色系多样性。
3. **双态渲染与目视评审**：运行
   ```bash
   dashbear-diagram render <key> --formats png,svg,pdf --grayscale --target-width-mm <mm>
   ```
   亲眼查看渲染后的缩略图、目标栏宽缩印图与灰度图，完成四维核验（忠实度 / 简洁度 / 可读性 / 美学一致性）+ 3 秒扫读 + 文字剥离测试，并用 `review record` 留档。未渲染不得声称已目视验收。
4. **有界迭代（硬止停 $T \le 3$）**：同一张图自动精修最多 3 轮；达到验收标准即收口更新 `README.md`，不无限重绘内耗。

## 二、安全改版与防覆写原则

- **绝不静默覆写人工精修或已验收主图**：修改已有图前先 `show --key <key>` 核对 `actualSha256`；原地改版走 `variant add --base-sha256 <sha> --rationale "<原因>"`，由研究者对照后决定是否转正。
- **另建新 key 必串版本链**：若需保留旧文稿引用而新建 key，传 `--supersedes <旧key>` 折叠旧代，并补全 `--chapter` 与 `--group`；淘汰草图用 `archive` 归档收纳。
- **跨插件引用**：嵌入模式交付时优先生成插件产物链接，「中文写作」通过活态血缘自动感知终稿更新。
