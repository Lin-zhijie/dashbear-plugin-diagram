"""隔离的 v1 父窗口与真实内层 draw.io。所有动作发往同一临时工作区。"""
import hashlib
import json

from playwright.sync_api import expect


def open_host(context, url, root, docked=False):
    host = context.new_page()
    host.set_default_timeout(12000)
    host.on("console", lambda m: errors.append(m.text[:180]) if m.type == "error" else None)
    errors = []
    host.on("pageerror", lambda error: errors.append(str(error)))
    # 仅在测试路由中允许同源嵌入。生产独立版保持禁止嵌入。
    def allow_frame(route):
        response = route.fetch()
        headers = {**response.headers, "content-security-policy": "frame-ancestors 'self'"}
        route.fulfill(response=response, headers=headers)

    host.route("**/index.html?mode=embedded*", allow_frame)
    host.route("**/assets/items/*/*.png*", lambda route: route.fulfill(
        path=root / "diagrams/items" / route.request.url.split("/items/")[1].split("?")[0]))
    host.route("**/test-host*", lambda route: route.fulfill(content_type="text/html; charset=utf-8", body="""<!doctype html><style>body{margin:0}iframe{border:0;height:100vh;width:100%}</style>
    <script>
    const protocol="dashbear-plugin-bridge/v1", docked=location.search==="?docked";
    const post=(target,msg)=>target.postMessage({protocol,instanceId:target===frames[0]?"isolated":"detail",...msg},location.origin);
    const send=msg=>post(frames[0],msg);
    window.inspectorReads=0;
    window.toDetail=(event,payload)=>post(frames[1],{type:"event",event,payload});
    window.reports=[];
    window.results=[];
    window.galleryReads=0;
    window.emit=(event,payload)=>send({type:'event',event,payload});
    window.onmessage=async e=>{
      const detail=docked && e.source===frames[1];
      if((!detail && e.source!==frames[0]) || e.origin!==location.origin || e.data.protocol!==protocol)return;
      const reply=msg=>post(e.source,msg);
      const {type, event, payload, method, reqId, params}=e.data;
      if(type==="ready"){
        reply({type:"init",payload:{assetUrlBase:"/assets/",scope:{displayName:"隔离测试"},hostInspector:docked}});
        if(!docked) emit("open-object",{requestId:"init",kind:"diagram",path:"diagrams/items/fig1/diagram.drawio"});
        if(detail && window.latest) toDetail("inspector-sync",latest);
      }
      if(event==="inspector-sync"){
        window.latest=payload;
        if(frames[1]) toDetail(event,payload);
      }
      if(event==="inspector-action") emit(event,payload);
      if(method==="host.listPluginBacklinks") reply({type:"res",reqId,ok:true,result:{items:[]}});
      if(type==="event" && event==="page-context") reports.push(payload);
      if(type==="event" && event==="open-object-result") results.push({...payload,visible:reports.at(-1)?.key});
      if(method==="invoke"){
        if(params.action==="diagram.gallery") detail ? inspectorReads++ : galleryReads++;
        if(detail && params.action==="diagram.gallery" && window.failNextRead){
          window.failNextRead=false;
          reply({type:"res",reqId,ok:false,error:{message:"模拟读取失败"}});
          return;
        }
        if(window.failSave && params.action==="diagram.save"){
          reply({type:"res",reqId,ok:false,error:{message:"模拟保存失败"}});
          return;
        }
        const workspaceRoot=(await (await fetch('/api/state')).json()).workspaceRoot;
        const response=await fetch('/api/bridge/invoke',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({workspaceRoot,...params})});
        const result=await response.json();
        if(params.action==="diagram.gallery" && window.holdGallery){
          window.holdGallery=false;
          await new Promise(resolve=>window.releaseGallery=resolve);
        }
        reply({type:"res",reqId,ok:response.ok,result,error:{message:result.error}});
      }
    }
    </script><iframe src="/index.html?mode=embedded&instanceId=isolated"></iframe>"""))
    host.goto(url + ("/test-host?docked" if docked else "/test-host"))
    return host, errors


def verify_inspector(context, url, root):
    host, errors = open_host(context, url, root, docked=True)
    try:
        gallery = host.frame_locator("iframe").first
        cards = gallery.locator("article .heading")
        cards.nth(1).wait_for()
        # 挂载详情，扣住第一次响应。在此期间模拟宿主刷新，并在真实画廊连续选两张图。
        host.evaluate("""() => {
          window.holdGallery=true;
          const frame=document.createElement("iframe");
          frame.src="/index.html?mode=embedded&instanceId=detail&panel=inspector";
          document.body.style.display="flex";
          document.body.append(frame);
        }""")
        host.wait_for_function("!!window.releaseGallery")
        host.evaluate('for(let i=0;i<5;i++) toDetail("refresh")')
        cards.first.click()
        host.wait_for_function("!!window.latest?.key")
        first = host.evaluate("latest.key")
        cards.nth(1).click()
        host.wait_for_function("first=>latest.key && latest.key!==first", arg=first)
        detail = host.frame_locator("iframe").nth(1)
        title = detail.locator(".drawer-head strong")
        host.evaluate("releaseGallery()")
        expect(title).to_have_text(cards.nth(1).inner_text())
        cards.first.click()
        host.wait_for_function("first=>latest.key===first", arg=first)
        expect(title).to_have_text(cards.first.inner_text())
        assert host.evaluate("inspectorReads") == 2

        # 区分取消选择、找不到图示与读取失败。恢复时保留最新选择。
        host.evaluate('toDetail("inspector-sync",{...latest,key:""})')
        detail.get_by_text("未选中图示", exact=True).wait_for()
        host.evaluate('toDetail("inspector-sync",{...latest,key:"missing"})')
        detail.get_by_text("未找到选中的图示", exact=True).wait_for()
        host.evaluate('window.failNextRead=true; toDetail("refresh")')
        detail.get_by_text("图示详情读取失败", exact=True).wait_for()
        detail.get_by_role("button", name="重新读取").click()
        detail.get_by_text("未找到选中的图示", exact=True).wait_for()
        host.evaluate('toDetail("inspector-sync", latest)')
        expect(title).to_have_text(cards.first.inner_text())
        assert host.evaluate("inspectorReads") == 4
        assert not errors, errors
        print("docked inspector + queued refresh + selection", flush=True)
    except Exception:
        print("inspector failure", errors, host.evaluate("({inspectorReads,latest})"),
              host.frames[-1].locator("body").inner_text()[:220], flush=True)
        raise
    finally:
        host.close()


def verify_page(context, url, root, cli, file, out):
    host, errors = open_host(context, url, root)
    plugin = host.frame_locator("iframe")
    source = root / "diagrams/items/fig1/diagram.drawio"
    digest = lambda: hashlib.sha256(source.read_bytes()).hexdigest()
    before = digest()
    def wait(expr):
        host.wait_for_function(expr)

    try:
        wait('reports.at(-1)?.key==="fig1"')
        wait('results.at(-1)?.requestId==="init"')
        assert host.evaluate('results.at(-1)') == dict(requestId="init", ok=True, key="fig1", visible="fig1")
        assert host.evaluate("galleryReads") == 1
        thumb = plugin.locator(".drawer img").get_attribute("src")
        # 第一次读取后才出现新分组。通知合并为一次追读，既不并发覆盖，也不丢变更。
        host.evaluate('window.holdGallery=true; emit("refresh")')
        wait("!!window.releaseGallery")
        cli("group", "create", "--group", "更新测试")
        host.evaluate('for(let i=0;i<5;i++) emit("refresh"); emit("open-object",{requestId:"queued",key:"fig1"})')
        host.evaluate('releaseGallery()')
        plugin.get_by_role("navigation").get_by_text("更新测试").wait_for()
        wait('results.at(-1)?.requestId==="queued" && results.at(-1).ok')
        assert host.evaluate("galleryReads") == 3
        assert plugin.locator(".drawer img").get_attribute("src") == thumb
        host.evaluate('emit("open-object",{requestId:"conflict",key:"other",path:"diagrams/items/fig1/diagram.drawio"})')
        wait('results.at(-1)?.requestId==="conflict" && results.at(-1).ok===false')
        host.evaluate('emit("open-object",{requestId:"absent",path:"diagrams/items/fig1/variants/missing.drawio"})')
        wait('results.at(-1)?.requestId==="absent" && !results.at(-1).ok')
        host.evaluate('emit("open-object",{requestId:"same",key:"fig1"})')
        wait('results.at(-1)?.requestId==="same" && results.at(-1).ok')
        initial = host.evaluate("reports.at(-1)")
        assert initial["path"] == "diagrams/items/fig1/diagram.drawio" and initial["revision"] == before
        plugin.locator(".drawer").get_by_role("button", name="编辑", exact=True).click()
        plugin.locator('iframe[data-stage="load"]').wait_for()
        editor = plugin.frame_locator(".editor > iframe")
        node = editor.get_by_text("输入特征", exact=True).first
        node.click()
        wait('reports.at(-1)?.selection?.includes("[a0] 输入特征")')
        host.keyboard.press("Control+a")
        wait('reports.at(-1)?.selection?.includes("连线 a0 → a1 [e1]")')
        node.click()
        host.keyboard.press("ArrowDown")
        wait('reports.some(r=>r?.dirty && r.revision)')
        wait('!reports.at(-1)?.dirty && reports.at(-1)?.revision!==' + json.dumps(before))
        after = digest()
        assert before != after and host.evaluate("reports.at(-1).revision") == after
        proposal = root / "proposal.drawio"
        proposal.write_text(file.read_text(encoding="utf8").replace("编码网络", "候选网络"), encoding="utf8")
        def add(name, base):
            cli("variant", "add", "--key", "fig1", "--name", name, "--file", proposal, "--base-sha256", base)
            host.evaluate('emit("refresh")')

        add("old", before)
        plugin.get_by_text("对照变体 · 2").click()
        dialog = plugin.get_by_role("dialog", name="对照变体")
        select = dialog.get_by_label("选择变体")
        select.select_option("old")
        dialog.get_by_text("候选基于旧版", exact=False).wait_for()
        button = dialog.get_by_role("button", name="备份并采用")
        assert button.is_disabled() and digest() == after
        dialog.frame_locator("iframe").last.get_by_text("候选网络", exact=True).first.wait_for()
        dialog.frame_locator("iframe").first.get_by_text("编码网络", exact=True).first.wait_for()
        host.screenshot(path=out / "comparison.png")
        dialog.get_by_label("关闭对照").click()
        add("fresh", after)
        host.set_viewport_size({"width": 540, "height": 800})
        plugin.get_by_text("对照变体 · 3").click()
        select.select_option("fresh")
        dialog.frame_locator("iframe").last.get_by_text("候选网络", exact=True).first.wait_for()
        host.screenshot(path=out / "comparison-narrow.png")
        button.click()
        wait('reports.at(-1)?.revision===' + json.dumps(hashlib.sha256(proposal.read_bytes()).hexdigest()))
        editor.get_by_text("候选网络", exact=True).first.wait_for()
        assert source.read_bytes() == proposal.read_bytes()
        adopted = digest()
        proposal.write_text(file.read_text(encoding="utf8"), encoding="utf8")
        add("blocked", adopted)
        host.evaluate("window.failSave=true")
        editor.get_by_text("候选网络", exact=True).first.click()
        host.keyboard.press("ArrowDown")
        plugin.get_by_text("模拟保存失败", exact=False).wait_for()
        assert host.evaluate("reports.at(-1).dirty")
        host.evaluate('emit("open-object", {requestId:"locked",key:"other"})')
        wait('results.at(-1)?.requestId==="locked" && !results.at(-1).ok')
        plugin.get_by_text("对照变体 · 4").click()
        select.select_option("blocked")
        dialog.get_by_text("还有更改未保存", exact=False).wait_for()
        assert button.is_disabled() and digest() == adopted
        dialog.get_by_label("关闭对照").click()
        host.evaluate("window.failSave=false")
        plugin.get_by_text("保存图示", exact=True).click()
        plugin.get_by_text("已保存 · 预览已更新", exact=True).wait_for()
        assert digest() != adopted
        plugin.get_by_label("返回画廊").click()
        plugin.locator(".drawer").wait_for()
        assert host.evaluate("reports.at(-1).revision") == digest()
        assert host.evaluate("reports.every(r=>r?.key==='fig1')")
        plugin.get_by_label("关闭详情").click()
        wait("reports.at(-1)===null")
        host.evaluate('emit("open-object",{path:"diagrams/items/fig1/variants/fresh.drawio"})')
        wait('reports.at(-1)?.key==="fig1"')
        plugin.get_by_label("标题", exact=True).fill("本地临时标题")
        wait("reports.at(-1)?.dirty")
        host.evaluate('emit("open-object", {key:"other"})')
        assert plugin.get_by_label("标题", exact=True).input_value() == "本地临时标题"
        assert "本地临时标题" not in host.evaluate("JSON.stringify(reports)")
        assert host.evaluate('reports.every(r=>!r?.dirty || !r.selection)')
        assert "mxGraphModel" not in host.evaluate("JSON.stringify(reports)")
        assert not errors, errors
        reports = host.evaluate("reports")
        (out / "page-context.json").write_text(json.dumps(reports, indent=2, ensure_ascii=False), encoding="utf8")
        print("embedded selection + draft + stale + adopt", len(reports), flush=True)
    except Exception:
        print("embed failure", errors, host.evaluate("reports.slice(-5)"), flush=True)
        host.screenshot(path=out / "page-context-failure.png")
        raise
    finally:
        host.close()
