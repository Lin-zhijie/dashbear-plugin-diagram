import { cliPrefix } from "../cli/prefix.js";
import type { checkXml, CheckIssue } from "../core/diagram-check.js";

// 提示仅给一个最相关动作，参数使用当前真实工作区。命令可在 PowerShell 中粘贴。
export function quote(s: string) {
  return (
    "'" + s.replaceAll("'", process.platform === "win32" ? "''" : "'\\''") + "'"
  );
}

function guideForIssue(issue: CheckIssue): string {
  switch (issue.code) {
    case "xml-invalid":
    case "dangling-edge":
    case "missing-geometry":
      return "drawio-xml-craft";
    case "invalid-data-uri-semicolon":
      return "exhibition-and-real-assets";
    case "prose-wall":
    case "node-text-too-long":
    case "text-density-high":
    case "card-wall-risk":
    case "text-overflow-risk":
      return "anti-text-wall";
    case "no-primary-flow":
    case "missing-timeline-axis":
      return "visual-hierarchy-and-primitives";
    case "too-many-fills":
    case "low-contrast":
    case "off-palette":
    case "shadow-forbidden":
      return "palette-and-semantics";
    case "true-overlap":
    case "crowded-canvas":
    case "sparse-canvas":
    case "flat-container":
    case "nesting-too-deep":
    case "font-too-small":
    default:
      return "layout-and-density";
  }
}

export function nextFor(
  root: string,
  key: string,
  check: ReturnType<typeof checkXml>,
  missing: string[],
  groups: string[],
  availableGroups: string[] = [],
) {
  const prefix = cliPrefix + " ",
    args = " --key " + quote(key) + " --root " + quote(root);
  const topIssue = check.issues.find(
    (i) => i.severity === "error" || i.severity === "warn",
  );
  const id = topIssue ? guideForIssue(topIssue) : null;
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
    cliPrefix + " update --key " +
    quote(key) +
    " --root " +
    quote(root) +
    " --variant draft-" +
    Date.now() +
    " --file " +
    quote(file)
  );
}
