import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

// 固定桌面包指纹，仅读取 webapp 与内层许可，绝不执行或分发桌面壳。
const expected =
  "6b1d4cffca0a0fca8314b48e1150af5cc3004aa6cd08acd8eb4b6d37c328de17";
export async function extractEditor() {
  const bytes = await readFile(
    process.env.DASHBEAR_DRAWIO_ASAR ||
      "C:/Program Files/draw.io/resources/app.asar",
  );
  if (createHash("sha256").update(bytes).digest("hex") !== expected)
    throw Error(
      "draw.io 32.5.5.0 的 app.asar 校验失败，请核对 DASHBEAR_DRAWIO_ASAR",
    );
  const start = 8 + bytes.readUInt32LE(4);
  const tree = JSON.parse(
    bytes.subarray(16, 16 + bytes.readUInt32LE(12)).toString(),
  ).files.drawio.files;
  function contents(v) {
    if (v.unpacked || v.link || v.offset == null) throw Error("不支持外部文件");
    const data = bytes.subarray(
      start + Number(v.offset),
      start + Number(v.offset) + v.size,
    );
    if (data.length !== v.size) throw Error("不完整的 ASAR 文件");
    return data;
  }
  const license = contents(tree.LICENSE).toString();
  if (
    contents(tree.VERSION).toString().trim() !== "32.5.5" ||
    !/Apache License\s+Version 2\.0/.test(license)
  )
    throw Error("draw.io webapp 版本或许可证不符");
  const dest = path.resolve("dist-ui/editor");
  let count = 0;
  async function copy(dir, node) {
    await mkdir(dir, { recursive: true });
    for (const [name, v] of Object.entries(node.files)) {
      if (/[/\\:]/.test(name) || name === ".." || name === ".")
        throw Error("非法资源路径");
      if (v.files) await copy(path.join(dir, name), v);
      else {
        await writeFile(path.join(dir, name), contents(v));
        count++;
      }
    }
  }
  await copy(dest, tree.src.files.main.files.webapp);
  const notice =
    "# draw.io webapp 32.5.5\n\n本工程向本机用户提供离线编辑能力。构建时从 draw.io Desktop 32.5.5.0 的 drawio/src/main/webapp 提取静态文件，保留 JGraph 的内层许可和各文件自身声明。未提取 Electron 桌面程序。仅在生成的 index.html 为离线环境加入本地内容策略。\n\n来源 https://github.com/jgraph/drawio ，ASAR SHA-256 为 " +
    expected +
    "。\n\n" +
    license.trim() +
    "\n";
  await writeFile("THIRD_PARTY_NOTICES.md", notice);
  await writeFile("dist-ui/THIRD_PARTY_NOTICES.md", notice);
  const index = path.join(dest, "index.html");
  const csp =
    "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; connect-src 'self' data: blob:; base-uri 'self'; form-action 'none'";
  await writeFile(
    index,
    (await readFile(index, "utf8")).replace(
      /<head>/i,
      '<head><meta http-equiv="Content-Security-Policy" content="' + csp + '">',
    ),
  );
  console.log(
    "draw.io webapp 32.5.5",
    count,
    "个静态文件，SHA-256 与许可已校验",
  );
}
