import type { checkXml } from "../core/diagram-check.js";

// 提示仅给一个最相关动作，参数使用当前真实工作区。命令可在 PowerShell 中粘贴。
export function quote(s: string) {
  return (
    "'" + s.replaceAll("'", process.platform === "win32" ? "''" : "'\\''") + "'"
  );
}
export function nextFor(
  root: string,
  key: string,
  check: ReturnType<typeof checkXml>,
  missing: string[],
  groups: string[],
  availableGroups: string[] = [],
) {
  const prefix = "dashbear-diagram ",
    args = " --key " + quote(key) + " --root " + quote(root);
  const p = check.pages;
  const id = p.some((x) => x.dangling.length || x.missingGeometry.length)
    ? "drawio-xml-craft"
    : p.some(
          (x) =>
            x.overlapCount ||
            x.longText.length ||
            x.densityFlag !== "target-range",
        )
      ? "layout-and-density"
      : p.some(
            (x) =>
              x.lowContrast.length || x.offPalette.length || x.tooManyFills,
          )
        ? "palette-and-semantics"
        : null;
  const action = id
    ? "guide entry " + id
    : missing.length
      ? "render" + args
      : !groups.length
        ? availableGroups.length === 1
          ? "group add" + args + " --group " + quote(availableGroups[0])
          : "group list --root " + quote(root)
        : null;
  return action ? { next: prefix + action } : {};
}
export function protectedNext(
  root: string,
  key: string,
  file = "candidate.drawio",
) {
  return (
    "dashbear-diagram update --key " +
    quote(key) +
    " --root " +
    quote(root) +
    " --variant draft-" +
    Date.now() +
    " --file " +
    quote(file)
  );
}
