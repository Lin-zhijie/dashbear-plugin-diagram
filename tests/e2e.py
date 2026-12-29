"""临时工作区的真实浏览器验收。仅在显式给定证据目录时保留截图和样图。"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile
from xml.etree import ElementTree

from playwright.sync_api import sync_playwright
from page_context import verify_inspector, verify_page


def example():
    labels = ["输入特征", "编码网络", "特征融合", "预测结果"]
    colors = ["#FFFFFF", "#1D4ED8", "#D97706", "#0F766E"]
    cells = ['<mxCell id="0"/><mxCell id="1" parent="0"/>']
    for i, label in enumerate(labels):
        font = "#FFFFFF" if i in (1, 3) else "#0F172A"
        style = f"rounded=1;arcSize=6;fillColor={colors[i]};fontColor={font};fontSize=18;fontStyle=1;strokeColor=#334155;strokeWidth=2;"
        cells.append(f'<mxCell id="a{i}" parent="1" value="{label}" vertex="1" style="{style}"><mxGeometry x="{i*208+32}" y="64" width="144" height="88" as="geometry"/></mxCell>')
        if i:
            cells.append(f'<mxCell id="e{i}" parent="1" source="a{i-1}" target="a{i}" edge="1" style="strokeWidth=2;strokeColor=#334155;endArrow=block;"><mxGeometry relative="1" as="geometry"/></mxCell>')
    return '<mxfile><diagram id="page" name="结构"><mxGraphModel><root>' + "".join(cells) + '</root></mxGraphModel></diagram></mxfile>'


def run(root, out):
    def cli(*args, fail=False):
        result = subprocess.run(["node", "dist/cli/main.js", *args, "--root", root, "--json"], capture_output=True, encoding="utf8")
        if fail:
            assert result.returncode, "已精修源图不应被覆盖"
            return json.loads(result.stderr)
        if result.returncode:
            raise RuntimeError(result.stderr)
        return json.loads(result.stdout)

    file = root / "example.drawio"
    file.write_text(example(), encoding="utf8")
    item = root / "diagrams/items/fig1"
    record = item / "record.json"
    source = item / "diagram.drawio"
    cli("create", "--key", "fig1", "--title", "图 1 · 多尺度特征融合架构", "--diagram-type", "architecture", "--file", file)
    page = cli("check", "--key", "fig1")["check"]["pages"][0]
    assert page["density"] == .75 and not page["overlapCount"] and not page["offPalette"]
    assert not page["dangling"] and not page["lowContrast"]
    render = cli("render", "fig1", "--formats", "png,svg,pdf")
    assert render["blocked"] == 0
    png = (item / "thumb.png").read_bytes()
    assert png.startswith(b"\x89PNG\r\n\x1a\n")
    size = struct.unpack(">II", png[16:24])
    assert size[0] > 750 and size[1] > 80
    svg = ElementTree.parse(item / "exports/figure.svg").getroot()
    assert svg.tag.endswith("svg") and svg.get("width")
    pdf = item / "exports/figure.pdf"
    assert pdf.read_bytes().startswith(b"%PDF-")
    metrics = {"check": page, "render": render, "PNG": size, "SVG": [svg.get("width"), svg.get("height")]}
    try:
        import pymupdf as fitz
        with fitz.open(pdf) as doc:
            assert len(doc) == 1
            metrics["PDF"] = {"points": list(doc[0].rect), "vectors": len(doc[0].get_drawings()), "text": doc[0].get_text()}
            assert metrics["PDF"]["vectors"] > 0
            doc[0].get_pixmap().save(out / "pdf-preview.png")
    except ImportError:
        pass
    for rel in ["diagram.drawio", "thumb.png", "exports/figure.svg", "exports/figure.pdf"]:
        shutil.copy(item / rel, out / Path(rel).name)
    print(json.dumps(metrics, ensure_ascii=False), flush=True)
    assert cli("render", "--all-stale")["count"] == 0
    # 变体单独落盘，不替换主图导出。后续缺件只补对应格式。
    cli("variant", "add", "--name", "parallel", "--key", "fig1", "--file", file)
    variant = cli("render", "fig1", "--variant", "parallel", "--formats=svg")
    assert (item / "variants/parallel/exports/figure.svg").stat().st_size > 500
    assert (item / "thumb.png").read_bytes() == png
    metrics["variant"] = variant["outputs"]
    (item / "exports/figure.svg").unlink()
    batch = cli("render", "--all-stale")
    assert batch["count"] == 1 and [f["format"] for f in batch["results"][0]["outputs"]] == ["svg"]
    metrics["batchRepaired"] = batch["count"]
    server = subprocess.Popen(["node", "dist/standalone/cli.js", "--root", root, "--port", "0"], stdout=subprocess.PIPE, encoding="utf8")
    try:
        url = server.stdout.readline().strip()
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--disable-background-networking"])
            context = browser.new_context(locale="zh-CN", viewport={"width": 1360, "height": 920}, service_workers="block")
            external = []
            def offline(route):
                if route.request.url.startswith(url + "/"):
                    route.continue_()
                else:
                    external.append(route.request.url[:75])
                    route.abort()
            context.route("**/*", offline)
            tab = context.new_page()
            tab.set_default_timeout(14000)
            errors = []
            renders = []
            bridge_calls = []
            def track(request):
                if request.url.endswith("/api/bridge/invoke") and request.method == "POST":
                    body = request.post_data_json
                    bridge_calls.append(body["action"])
                    if body["action"] in ("diagram.render", "diagram.saveExports"):
                        renders.append(body["payload"])
            tab.on("request", track)
            tab.on("pageerror", lambda e: errors.append(str(e)[:300]))
            tab.on("console", lambda m: errors.append(m.text[:250]) if m.type == "error" else None)
            tab.add_init_script("""window.events=[];addEventListener("message",e=>{try{const d=JSON.parse(e.data);if(d.event)events.push(d.event)}catch{}})""")
            def wait(expr):
                for _ in range(150):
                    if tab.evaluate(expr):
                        return
                    tab.wait_for_timeout(100)
                print(tab.locator("body").inner_text()[:800], tab.evaluate("events"))
                tab.screenshot(path=out / "failure.png")
                raise AssertionError(expr)
            tab.goto(url)
            wait("document.querySelector('article img')?.naturalWidth>750")
            assert bridge_calls == ["diagram.gallery"], bridge_calls
            def dimensions():
                return tab.locator("article").first.evaluate("""card => [card, card.querySelector('.preview'), card.querySelector('.heading')].map(e=>[e.offsetWidth,e.offsetHeight])""")
            card = tab.locator("article").first
            initial = dimensions()
            panel = tab.locator("#gallery-panel")
            categories = panel.get_by_role("tab", name="分类")
            details = panel.get_by_role("tab", name="图示详情")
            toggle = tab.get_by_role("button", name="分类与图示详情")
            assert categories.get_attribute("aria-selected") == "true"
            assert tab.locator("main").bounding_box()["x"] == 0
            assert panel.bounding_box()["x"] == tab.locator("main").bounding_box()["width"]
            assert panel.bounding_box()["width"] == 336
            handle = panel.get_by_role("separator")
            grip = handle.bounding_box()
            x, y = grip["x"] + grip["width"] / 2, grip["y"] + grip["height"] / 2
            tab.mouse.move(x, y)
            tab.mouse.down()
            tab.mouse.move(x - 40, y)
            tab.mouse.up()
            assert panel.bounding_box()["width"] == 376
            tab.reload()
            categories.wait_for()
            assert panel.bounding_box()["width"] == 376
            tab.get_by_role("button", name="样板库", exact=True).click()
            pattern = tab.locator(".pattern-detail-pane")
            assert pattern.bounding_box()["width"] == 376
            pattern.locator(".pattern-init-form").wait_for()
            pattern.get_by_role("separator").press("Home")
            assert pattern.bounding_box()["width"] == 256
            assert pattern.locator(".pattern-detail-scroll").evaluate("e => e.scrollWidth <= e.clientWidth")
            pattern.get_by_role("separator").dblclick()
            assert pattern.bounding_box()["width"] == 336
            tab.get_by_role("button", name="关闭样板库").click()
            assert panel.bounding_box()["width"] == 336
            initial_panel = panel.bounding_box()
            categories.press("End")
            assert details.get_attribute("aria-selected") == "true" and details.evaluate("e=>e===document.activeElement")
            details.press("ArrowLeft")
            assert categories.get_attribute("aria-selected") == "true"
            assert not tab.locator(".drawer").is_visible()
            card.locator(".heading").click()
            tab.locator(".drawer").wait_for()
            assert dimensions() == initial
            assert panel.bounding_box() == initial_panel
            assert details.get_attribute("aria-selected") == "true"
            tab.screenshot(path=out / "gallery.png")
            tab.get_by_role("button", name="关闭详情").click()
            # 收起面板后，新增的横向空间交给画廊，卡片和预览的高度保持不变。
            assert [h for _, h in dimensions()] == [h for _, h in initial]
            assert not panel.is_visible() and tab.locator("main").bounding_box()["width"] == 1360
            toggle.click()
            assert dimensions() == initial
            assert details.get_attribute("aria-selected") == "true"
            categories.click()
            panel.get_by_role("button", name="最近更新").click()
            card.locator(".heading").click()
            categories.click()
            assert "sel" in panel.get_by_role("button", name="最近更新").get_attribute("class")
            panel.get_by_role("button", name="已归档").click()
            details.click()
            panel.get_by_text("当前分类下没有图示").wait_for()
            categories.click()
            panel.get_by_role("button", name="全部活跃").click()
            panel.get_by_label("收起分类").click()
            metrics["galleryDimensions"] = initial
            card.hover()
            card.get_by_role("button", name="导出", exact=True).click()
            dialog = tab.get_by_role("dialog")
            confirm = dialog.get_by_role("button", name="导出", exact=True)
            assert confirm.is_disabled()
            dialog.get_by_role("checkbox", name="SVG").check()
            tab.screenshot(path=out / "export.png")
            tab.keyboard.press("Escape")
            dialog.wait_for(state="hidden")
            assert not renders and not tab.locator(".drawer").is_visible()
            card.locator(".visual").dblclick()
            tab.locator('iframe[data-stage="load"]').wait_for()
            frame = tab.frames[1]
            metrics["events"] = tab.evaluate("events")
            assert all(e in metrics["events"] for e in ["configure", "init", "load"])
            colors = frame.evaluate("ColorDialog.prototype.presetColors")
            print("events", metrics["events"], "colors", colors[:8], flush=True)
            assert colors[0] == "1D4ED8"
            metrics["palette"] = colors[:8]
            tab.screenshot(path=out / "editor.png")
            # 实际移动节点，让编辑器发出 autosave，再验证主动保存。
            shape = frame.get_by_text("输入特征", exact=True).first
            shape.click()
            tab.keyboard.press("ArrowDown")
            wait("events.includes('autosave')")
            wait("document.querySelector('[role=status]').innerText.includes('已保存') || !!document.querySelector('.error')")
            print("autosave", tab.locator("[role=status]").inner_text(), flush=True)
            assert not tab.locator(".error").count()
            preview = item / "preview.png"
            assert preview.is_file(), tab.locator("[role=status]").inner_text()
            assert json.loads(record.read_text(encoding="utf8"))["previewFromSha256"] == hashlib.sha256(source.read_bytes()).hexdigest()
            assert preview.read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
            assert (item / "thumb.png").read_bytes() == png
            tab.get_by_text("保存图示", exact=True).click()
            wait("document.querySelector('[role=status]').innerText.includes('已保存') || !!document.querySelector('.error')")
            assert not tab.locator(".error").count()
            saved = json.loads(record.read_text(encoding="utf8"))
            actual = hashlib.sha256(source.read_bytes()).hexdigest()
            assert saved["editedBy"] == "human" and saved["contentSha256"] == actual
            assert saved["previewFromSha256"] == actual
            assert actual != render["renderedFromSha256"]
            assert not renders
            assert saved["renderedFromSha256"] == render["renderedFromSha256"]
            assert set(cli("check", "--key", "fig1")["stale"]) == {"thumb.png", "exports/figure.svg", "exports/figure.pdf"}
            metrics.update(editedBy=saved["editedBy"], savedSha=actual, events=tab.evaluate("events"))
            tab.get_by_text("画廊", exact=True).click()
            preview_visible = """document.querySelector('article img[src*="preview.png"]')?.naturalWidth>0"""
            wait(preview_visible)
            tab.reload()
            wait(preview_visible)
            card.locator(".heading").click()
            wait("""document.querySelector('.drawer img[src*="preview.png"]')?.naturalWidth>0""")
            tab.screenshot(path=out / "saved-preview.png")
            metrics["savedPreview"] = {"bytes": preview.stat().st_size, "digest": saved["previewFromSha256"]}
            tab.get_by_role("button", name="关闭详情").click()
            tip = cli("update", "--key", "fig1", "--file", file, fail=True)
            assert "--variant" in tip["next"] and hashlib.sha256(source.read_bytes()).hexdigest() == actual
            metrics["protected"] = True
            def finish_export():
                confirm.click()
                dialog.get_by_role("button", name="完成").click(timeout=45000)
            before_svg = (item / "exports/figure.svg").read_bytes()
            card.hover()
            card.get_by_role("button", name="导出", exact=True).click()
            dialog.get_by_role("checkbox", name="PDF").check()
            assert not renders
            finish_export()
            assert renders == [{"key": "fig1", "formats": "pdf"}]
            assert set(cli("check", "--key", "fig1")["stale"]) == {"thumb.png", "exports/figure.svg"}
            assert (item / "thumb.png").read_bytes() == png and (item / "exports/figure.svg").read_bytes() == before_svg
            card.locator(".heading").click()
            tab.locator(".exports").get_by_role("button", name="导出", exact=True).click()
            dialog.get_by_role("checkbox", name="SVG").check()
            dialog.get_by_role("checkbox", name="PNG").check()
            assert len(renders) == 1
            finish_export()
            assert renders[-1] == {"key": "fig1", "formats": "svg,png"}
            wait("document.querySelector('article img')?.naturalWidth>750")
            assert not cli("check", "--key", "fig1")["stale"]
            tab.get_by_role("radio", name="parallel").check()
            tab.get_by_text("导出此变体", exact=True).click()
            dialog.get_by_role("checkbox", name="PNG").check()
            assert len(renders) == 2
            finish_export()
            assert renders[-1] == {"key": "fig1", "variant": "parallel", "formats": "png"}
            assert (item / "variants/parallel/thumb.png").is_file()
            # 导入不生成导出件。批量操作只处理选中格式中缺失或过期的部分。
            tab.locator('input[type=file]').set_input_files(file)
            tab.get_by_text("已导入源图副本", exact=True).wait_for()
            imported = next((root / "diagrams/items").glob("fig-*"))
            assert len(renders) == 3 and not (imported / "thumb.png").exists()
            current = (item / "thumb.png").stat().st_mtime_ns
            tab.get_by_role("button", name="批量导出").click()
            dialog.get_by_role("checkbox", name="PNG").check()
            assert len(renders) == 3
            finish_export()
            assert renders[-1] == {"allStale": True, "formats": "png"}
            assert (imported / "thumb.png").is_file()
            assert not (imported / "exports/figure.svg").exists()
            assert not (imported / "exports/figure.pdf").exists()
            assert (item / "thumb.png").stat().st_mtime_ns == current
            verify_inspector(context, url, root)
            verify_page(context, url, root, cli, file, out)
            # 切换到空课题并新建，检查新图人工身份与第二套色板。
            another = root / "other"
            another.mkdir()
            tab.locator(".workspace").click()
            tab.locator('input[name="root"]').fill(str(another))
            tab.locator("form button.primary").click()
            tab.locator(".workspace", has_text="other").wait_for()
            details.click()
            panel.get_by_text("当前分类下没有图示").wait_for()
            categories.click()
            tab.locator("header .primary").click()
            tab.locator('input[name="title"]').fill("新建图示")
            tab.locator('input[name="key"]').fill("fig2")
            tab.locator('select[name="palette"]').select_option("paul-tol-bright")
            tab.locator("form button.primary").click()
            tab.locator('iframe[data-stage="load"]').wait_for()
            assert tab.frames[1].evaluate("ColorDialog.prototype.presetColors[0]") == "4477AA"
            # 模拟预览接口异常。源图必须仍然保存，再次保存即可恢复预览。
            def fail_preview(route):
                if route.request.post_data_json["action"] == "diagram.savePreview":
                    route.fulfill(status=200, body="invalid response")
                else:
                    route.fallback()
            tab.route("**/api/bridge/invoke", fail_preview)
            tab.get_by_text("保存图示", exact=True).click()
            tab.get_by_text("已保存源图，预览未更新", exact=True).wait_for()
            assert (another / "diagrams/items/fig2/diagram.drawio").is_file()
            assert not (another / "diagrams/items/fig2/preview.png").exists()
            tab.unroute("**/api/bridge/invoke", fail_preview)
            tab.get_by_text("保存图示", exact=True).click()
            tab.get_by_text("已保存 · 预览已更新", exact=True).wait_for()
            print("new", tab.locator("[role=status]").inner_text())
            assert not tab.locator(".error").count()
            new_record = json.loads((another / "diagrams/items/fig2/record.json").read_text(encoding="utf8"))
            assert new_record["editedBy"] == "human"
            assert new_record["previewFromSha256"] == new_record["contentSha256"]
            assert (another / "diagrams/items/fig2/preview.png").is_file()
            assert not (another / "diagrams/items/fig2/thumb.png").exists()
            assert len(renders) == 4
            metrics["confirmedExports"] = renders
            assert not (root / "diagrams/items/fig2").exists()
            metrics["workspaceSwitch"] = True
            assert not errors, errors
            assert not external, external
            metrics["external"] = external
            print("saved", metrics["editedBy"], "protected", metrics["protected"], "external", external)
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)
    (out / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf8")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(dir=Path.cwd(), prefix=".test-") as work:
        output = Path(os.environ.get("DIAGRAM_EVIDENCE", work))
        output.mkdir(parents=True, exist_ok=True)
        run(Path(work), output)
