export function diagramTarget(input: {
  key?: string; path?: string; kind?: string; page?: number; anchor?: string;
}) {
  if ((input.kind !== undefined && input.kind !== "diagram") ||
      input.page !== undefined || input.anchor !== undefined) return;
  if (input.path === undefined)
    return typeof input.key === "string" && input.key ? { key: input.key, variant: "" } : undefined;
  if (typeof input.path !== "string") return;
  const match = /^diagrams\/items\/([^/]+)\/(?:diagram\.drawio|variants\/([^/]+)\.drawio)$/.exec(input.path.replaceAll("\\", "/"));
  if (!match || (input.key !== undefined && input.key !== match[1])) return;
  return { key: match[1], variant: match[2] ?? "" };
}

export function diagramPath(key: string, variant?: string) {
  return "diagrams/items/" + key + "/" + (variant ? "variants/" + variant : "diagram") + ".drawio";
}
