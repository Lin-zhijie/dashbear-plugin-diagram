# 从论文结论到配图交付

本剧本用于在同一工作区规范保留可编辑源图、候选变体与渲染导出件；构图、配色、XML 与密度细节按 `entryIndex` 单读。以下示例以 `dashbear-diagram` 示意，运行时请沿用 `cli.help` 给出的配套命令入口。

1. **定结论与盘点**：抄出论文需要配图支撑的一句主张，明确输入、输出、关键机制与目标栏宽；先跑 `dashbear-diagram list`（或 `dashbear-diagram find`）核对已有图示。
2. **构图与编写源图**：按 `diagram-archetypes` 拟出差异明显的结构方案，按 `palette-and-semantics` 选色（可用 `dashbear-diagram palette list` 查看当前色板），按 `drawio-xml-craft` 编写未压缩 XML。
3. **收录与变体管理**：新图用 `dashbear-diagram create --key fig1 --file main.drawio` 收录（或 `add`/`import`），已有图改版或平行构图先 `dashbear-diagram show --key fig1 --json` 读 `actualSha256`，再用 `dashbear-diagram variant add --key fig1 --name parallel --file branch.drawio --base-sha256 <sha>` 存为候选（可用 `dashbear-diagram variant list --key fig1` 查看，仅获明确授权后才 `dashbear-diagram variant promote`）。必要时用 `group *` / `annotate` 补全分类与说明。
4. **体检与渲染目视**：先跑 `dashbear-diagram check --key fig1` 按 `layout-and-density` 修正重叠、越界与对比度，再跑 `dashbear-diagram render fig1 --formats png,svg,pdf`（候选图加 `--variant parallel`；多页源图需拆成单页再自动导出）。按目标栏宽核查缩略图、矢量稿与灰度版。
5. **收尾交接**：确认主图更新后用 `dashbear-diagram render --all-stale` 补齐过期导出件（必要时 `dashbear-diagram sync` 刷新索引）。交付时写清主图路径、候选变体名、导出件路径以及体检/渲染/目视结果；落盘不等于作者已认可。
