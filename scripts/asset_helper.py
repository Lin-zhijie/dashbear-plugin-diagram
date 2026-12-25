#!/usr/bin/env python3
"""
DashBear 绘图台位图素材溯源管道辅助脚本：
1. crop-pdf: 基于 PyMuPDF (fitz) 从公开论文/白皮书 PDF 精准裁剪 300 DPI 高清 PNG；
2. pack-png: 基于 Pillow 将任意格式或超大图片缩放/优化为 <1.8 MB 的 PNG。
外部依赖缺失时返回结构化 JSON 错误，不阻断插件主程序运行。
"""
import argparse
import json
import sys
from pathlib import Path


def fail(msg: str, code: int = 1):
    print(json.dumps({"ok": False, "error": msg}, ensure_ascii=False))
    sys.exit(code)


def cmd_crop_pdf(args):
    try:
        import fitz  # PyMuPDF
    except Exception:
        fail("未检测到 PyMuPDF (fitz)，请安装：pip install pymupdf")
    pdf_path = Path(args.pdf)
    if not pdf_path.is_file():
        fail(f"PDF 文件不存在：{pdf_path}")
    doc = fitz.open(str(pdf_path))
    try:
        page_idx = args.page - 1
        if page_idx < 0 or page_idx >= len(doc):
            fail(f"页码越界：{args.page}（文档共 {len(doc)} 页）")
        page = doc[page_idx]
        rect = page.rect
        if args.rect:
            parts = [float(x.strip()) for x in args.rect.split(",")]
            if len(parts) != 4:
                fail("rect 参数需要 4 个逗号分隔数字：x0,y0,x1,y1（支持 0-1 归一化比例或 pt 坐标）")
            x0, y0, x1, y1 = parts
            if max(abs(x0), abs(y0), abs(x1), abs(y1)) <= 1.0:
                rect = fitz.Rect(
                    rect.x0 + rect.width * x0,
                    rect.y0 + rect.height * y0,
                    rect.x0 + rect.width * x1,
                    rect.y0 + rect.height * y1,
                )
            else:
                rect = fitz.Rect(x0, y0, x1, y1)
        zoom = max(72, min(600, args.dpi)) / 72.0
        mat = fitz.Matrix(zoom, zoom)
        pix = page.get_pixmap(matrix=mat, clip=rect, alpha=False)
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        pix.save(str(out_path))
        print(
            json.dumps(
                {
                    "ok": True,
                    "out": str(out_path),
                    "widthPx": pix.width,
                    "heightPx": pix.height,
                    "dpi": args.dpi,
                    "page": args.page,
                    "sizeBytes": out_path.stat().st_size,
                },
                ensure_ascii=False,
            )
        )
    finally:
        doc.close()


def cmd_pack_png(args):
    try:
        from PIL import Image
    except Exception:
        fail("未检测到 Pillow (PIL)，请安装：pip install pillow")
    src = Path(args.image)
    if not src.is_file():
        fail(f"图片文件不存在：{src}")
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(str(src)) as im:
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        max_w = args.max_width
        cur = im.copy()
        if max_w and cur.width > max_w:
            ratio = max_w / float(cur.width)
            cur = cur.resize((max_w, max(1, int(cur.height * ratio))), Image.LANCZOS)
        cur.save(str(out_path), format="PNG", optimize=True)
        # 若仍超体积上限，逐步按 0.85 比例收缩直至达标
        attempts = 0
        while out_path.stat().st_size > args.max_bytes and cur.width > 320 and attempts < 6:
            attempts += 1
            nw = max(320, int(cur.width * 0.85))
            nh = max(1, int(cur.height * 0.85))
            cur = cur.resize((nw, nh), Image.LANCZOS)
            cur.save(str(out_path), format="PNG", optimize=True)
        print(
            json.dumps(
                {
                    "ok": True,
                    "out": str(out_path),
                    "widthPx": cur.width,
                    "heightPx": cur.height,
                    "sizeBytes": out_path.stat().st_size,
                },
                ensure_ascii=False,
            )
        )


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_crop = sub.add_parser("crop-pdf")
    p_crop.add_argument("--pdf", required=True)
    p_crop.add_argument("--page", type=int, default=1)
    p_crop.add_argument("--rect", default="")
    p_crop.add_argument("--dpi", type=int, default=300)
    p_crop.add_argument("--out", required=True)

    p_pack = sub.add_parser("pack-png")
    p_pack.add_argument("--image", required=True)
    p_pack.add_argument("--out", required=True)
    p_pack.add_argument("--max-width", type=int, default=1800)
    p_pack.add_argument("--max-bytes", type=int, default=int(1.8 * 1024 * 1024))

    args = parser.parse_args()
    if args.cmd == "crop-pdf":
        cmd_crop_pdf(args)
    elif args.cmd == "pack-png":
        cmd_pack_png(args)


if __name__ == "__main__":
    main()
