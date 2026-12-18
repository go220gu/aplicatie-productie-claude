export function normalizeServerRoot(value: string) {
  let root = value.trim().replace(/^"(.*)"$/, "$1");
  if (root.startsWith("//") || /^[a-z]:[\\/]/i.test(root)) root = root.replace(/\//g, "\\");
  if (!/^(\\\\[^\\/]+[\\/][^\\/]+|[a-z]:[\\/]|\/)/i.test(root)) {
    throw new Error("Introdu adresa completă a folderului de bază: cale de rețea, disc sau cale absolută.");
  }
  if (/^[a-z]:[\\/]$/i.test(root) || root === "/") return root;
  return root.replace(/[\\/]+$/, "");
}

export function cleanExplorerPath(value: string) {
  return value.trim().replace(/^"(.*)"$/, "$1");
}

export function joinServerFolderPath(root: string, names: string[]) {
  const base = normalizeServerRoot(root);
  if (names.some((name) => !name || name === "." || name === ".." || /[\\/]/.test(name))) throw new Error("Nume de subfolder invalid.");
  if (!names.length) return base;
  const separator = base.startsWith("/") && !base.startsWith("//") ? "/" : "\\";
  return base.replace(/[\\/]+$/, "") + separator + names.join(separator);
}

export function suggestedServerRoot(path: string, folderName: string) {
  const unquoted = path.trim().replace(/^"(.*)"$/, "$1").replace(/[\\/]+$/, "");
  const segments = unquoted.split(/[\\/]/);
  const index = segments.findIndex((name, position) => position > (unquoted.startsWith("\\\\") ? 2 : 0) && name.toLocaleLowerCase() === folderName.toLocaleLowerCase());
  const name = segments.at(-1);
  const candidate = name?.toLocaleLowerCase() === folderName.toLocaleLowerCase() ? unquoted
    : index >= 0 ? segments.slice(0, index + 1).join(unquoted.includes("\\") ? "\\" : "/") : "";
  try { return normalizeServerRoot(candidate); } catch { return ""; }
}
