"""只从父进程指定的临时回环源加载编辑器。XML 通过 stdin 进入，结果从 stdout 返回。
支持可选 grayscale（去色灰度核验 PNG）与 targetWidthMm（按目标印刷栏宽 300 DPI 等比缩印 PNG）。"""
import base64
import json
import sys

from playwright.sync_api import sync_playwright


def render(job):
    base = job["base"]
    formats = list(job["formats"])
    grayscale = bool(job.get("grayscale", False))
    target_width_mm = job.get("targetWidthMm")
    need_svg = ("svg" in formats) or ("pdf" in formats) or grayscale or bool(target_width_mm)
    blocked = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=["--disable-background-networking", "--disable-component-update", "--disable-sync"])
        context = browser.new_context(service_workers="block", locale="zh-CN", viewport={"width": 1280, "height": 960})

        def intercept(route):
            url = route.request.url
            if url.startswith(base + "/"):
                route.continue_()
            else:
                blocked.append(url.split(":")[0])
                route.abort()

        context.route("**/*", intercept)
        context.route_web_socket("**/*", lambda ws: ws.close())
        page = context.new_page()
        page.on("pageerror", lambda e: print(str(e)[:300], file=sys.stderr))
        page.goto(base + "/")
        # 通过 draw.io 的嵌入协议导出，让图形和浏览器编辑器共用布局算法。
        result = page.evaluate("""async ({xml,formats,needSvg})=>{
         const f=document.createElement("iframe"), results={}
         let pending,done
         function send(data){f.contentWindow.postMessage(JSON.stringify(data),location.origin)}
         const queue=[]
         if(needSvg)queue.push("svg")
         if(formats.includes("png"))queue.push("png")
         return new Promise((resolve,reject)=>{
           const timer=setTimeout(()=>reject(Error("draw.io 渲染超时 "+(pending||"init"))),30000)
           function next(){
             pending=queue.shift()
             if(!pending){clearTimeout(timer);resolve(results);return}
             send({action:"export",format:pending,scale:pending==="png"?2:1,border:6,background:"#ffffff",embedImages:true})
           }
           addEventListener("message",event=>{
             if(event.source!==f.contentWindow||event.origin!==location.origin)return
             let d;try{d=JSON.parse(event.data)}catch{return}
             if(d.error){reject(Error(String(d.error)));return}
             if(d.event==="configure")send({action:"configure",config:{compressXml:false}})
             if(d.event==="init")send({action:"load",xml,autosave:0})
             if(d.event==="load"&&!done){done=true;next()}
             if(d.event==="export"&&pending){
               if(!d.data){reject(Error("无导出数据"));return}
               results[pending]=d.data;next()
             }
           })
           f.width="1240";f.height="900"
           f.src="/editor/index.html?embed=1&proto=json&configure=1&offline=1&spin=1&ui=min&lang=zh&plugins=0"
           document.body.append(f)
         })
        }""", {"xml": job["xml"], "formats": formats, "needSvg": need_svg})

        review_files = {}
        if "pdf" in formats or grayscale or target_width_mm:
            sheet = context.new_page()
            sheet.goto(base + "/")
            if "pdf" in formats:
                width, height = sheet.evaluate("""async src=>{
                  document.body.style.margin="0"
                  const img=new Image();img.src=src;await img.decode()
                  img.style.display="block";document.body.appendChild(img)
                  return [img.naturalWidth,img.naturalHeight]
                }""", result["svg"])
                pdf = sheet.pdf(width=f"{width}px", height=f"{height}px", print_background=True, page_ranges="1")
                result["pdf"] = "data:application/pdf;base64," + base64.b64encode(pdf).decode()

            if grayscale:
                review_files["grayscale"] = sheet.evaluate("""async src=>{
                  const img=new Image();img.src=src;await img.decode()
                  const w=Math.max(1,Math.round(img.naturalWidth*2))
                  const h=Math.max(1,Math.round(img.naturalHeight*2))
                  const c=document.createElement("canvas");c.width=w;c.height=h
                  const ctx=c.getContext("2d")
                  ctx.fillStyle="#ffffff";ctx.fillRect(0,0,w,h)
                  ctx.filter="grayscale(100%)"
                  ctx.drawImage(img,0,0,w,h)
                  return c.toDataURL("image/png")
                }""", result["svg"])

            if target_width_mm:
                target_px = max(120, round(float(target_width_mm) / 25.4 * 300))
                review_files["printScale"] = sheet.evaluate("""async ({src,targetPx})=>{
                  const img=new Image();img.src=src;await img.decode()
                  const scale=targetPx/Math.max(1,img.naturalWidth)
                  const w=targetPx
                  const h=Math.max(1,Math.round(img.naturalHeight*scale))
                  const c=document.createElement("canvas");c.width=w;c.height=h
                  const ctx=c.getContext("2d")
                  ctx.fillStyle="#ffffff";ctx.fillRect(0,0,w,h)
                  ctx.drawImage(img,0,0,w,h)
                  return c.toDataURL("image/png")
                }""", {"src": result["svg"], "targetPx": target_px})

        browser.close()
        return {
            "files": {k: result[k] for k in formats},
            "reviewFiles": review_files,
            "blocked": len(blocked),
        }


if __name__ == "__main__":
    sys.stdout.write(json.dumps(render(json.load(sys.stdin))))
