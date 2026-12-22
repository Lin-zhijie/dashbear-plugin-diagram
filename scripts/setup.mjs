import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
// 只安装本仓依赖，不自动修改全局 PATH。
for (const args of [
  ["ci", "--include=dev"],
  ["run", "build"],
]) {
  const win = process.platform === "win32";
  execFileSync(
    win ? "cmd.exe" : "npm",
    win ? ["/d", "/c", "npm.cmd", ...args] : args,
    {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      stdio: "inherit",
      windowsHide: true,
    },
  );
}
