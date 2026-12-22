# 从论文结论到交接

这份剧本帮助作者与 Agent 在同一工作区保留源图、备选与交付记录。专题细节按 entryId 单读。

1. 抄出论文中需要图来支撑的一句主张，列出输入、输出、不可省略的机制和目标栏宽。先执行 dashbear-diagram list。
2. 按 diagram-archetypes 草拟差异明显的结构，按 palette-and-semantics 选色，按 drawio-xml-craft 编写源图。
3. 用 dashbear-diagram create --key fig1 --file main.drawio 收录首版，用 dashbear-diagram variant add --key fig1 --name parallel --file branch.drawio 保存分支。
4. 在画廊点击「导出」，勾选需要的格式后确认。命令行可用 dashbear-diagram render fig1 --formats png,svg,pdf，指定 --variant parallel 可单独导出候选图。按目标栏宽查看缩略图和矢量稿，核对文字、连线和灰度。
5. 用 dashbear-diagram check --key fig1 定位异常，按 layout-and-density 调整。让作者明确选择版本，精修后用 dashbear-diagram render --all-stale 补齐过期或缺失的文件。

交接时记录主文件路径、备选名称与未完成检查。存在文件仅能说明落盘，不能证明作者已经认可。
