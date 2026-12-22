// 手工指定隔离目录后由 Electron 运行。以真实协议和插件工厂验证内层 iframe，不启动用户宿主。
const { app, BrowserWindow, protocol, session } = require("electron");
const path = require("node:path"),
  fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const root = process.env.DIAGRAM_PROBE_ROOT;
const work = fs.mkdtempSync(path.join(process.env.DIAGRAM_PROBE_DIR, "embed-"));
const log = { events: [], network: [], errors: [] };
const delay = (ms) => new Promise((ok) => setTimeout(ok, ms));
function finish(code) {
  fs.writeFileSync(process.env.DIAGRAM_PROBE_LOG, JSON.stringify(log, null, 2));
  app.exit(code);
}
protocol.registerSchemesAsPrivileged(
  ["dashbear-plugin-ui", "dashbear-plugin"].map((scheme) => ({
    scheme,
    privileges: {
      secure: true,
      standard: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  })),
);
app
  .whenReady()
  .then(async () => {
    const { createDashBearPlugin } = await import(
      pathToFileURL(path.join(root, "dist/plugin.js"))
    );
    const plugin = createDashBearPlugin();
    const call = (action, payload) =>
      plugin.handleBridgeAction(
        { workspaceRoot: work, scopeId: "probe", displayName: "测试课题" },
        action,
        payload,
      );
    await call("diagram.create", {
      key: "fig1",
      title: "嵌入式编辑器测试",
      xml: fs.readFileSync(process.env.DIAGRAM_PROBE_FIXTURE, "utf8"),
    });
    const { serveStatic } = await import(
      pathToFileURL(path.join(root, "dist/standalone/static.js"))
    );
    protocol.handle("dashbear-plugin-ui", async (request) => {
      const u = new URL(request.url);
      let response;
      const headers = new Headers();
      await serveStatic(u.pathname, {
        setHeader: (k, v) => headers.set(k, v),
        end: (data) => {
          headers.delete("Content-Security-Policy");
          response = new Response(data, { headers });
        },
      });
      return response ?? new Response(null, { status: 404 });
    });
    protocol.handle("dashbear-plugin", async (request) => {
      if (new URL(request.url).pathname !== "/probe/items/fig1/preview.png")
        return new Response(null, { status: 404 });
      return new Response(
        fs.readFileSync(path.join(work, "diagrams/items/fig1/preview.png")),
        { headers: { "Content-Type": "image/png" } },
      );
    });
    session.defaultSession.webRequest.onBeforeRequest((d, cb) => {
      const cancel = /^https?:/.test(d.url);
      if (cancel) log.network.push(d.url);
      cb({ cancel });
    });
    const win = new BrowserWindow({
      show: false,
      width: 1360,
      height: 850,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    });
    const web = win.webContents;
    web.on("console-message", (_, d) => {
      if (d.level === "error") log.errors.push(d.message.slice(0, 140));
    });
    // 通过 v1 消息握手，父页只转发 invoke。在独立的模拟宿主中观察视图行为。
    const html = path.join(work, "parent.html");
    fs.writeFileSync(
      html,
      '<style>body{margin:0}iframe{width:100%;height:100%;border:0}</style><script>let messages=[];window.onmessage=e=>{if(e.source===frames[0])messages.push(e.data)}</script><iframe src="dashbear-plugin-ui://diagram/index.html?mode=embedded&instanceId=test"></iframe>',
    );
    await win.loadFile(html);
    const outer = web.mainFrame.frames[0];
    const evaluate = (code) => outer.executeJavaScript(code);
    let step = 0;
    for (let i = 0; i < 220; i++) {
      const msgs = await web.executeJavaScript("messages.splice(0)");
      for (const m of msgs) {
        if (
          m.protocol !== "dashbear-plugin-bridge/v1" ||
          m.instanceId !== "test"
        )
          continue;
        const out = { protocol: m.protocol, instanceId: m.instanceId };
        if (m.type === "ready")
          Object.assign(out, {
            type: "init",
            payload: {
              scope: { displayName: "测试课题", scopeId: "probe" },
              assetUrlBase: "dashbear-plugin://diagram/probe/",
            },
          });
        else if (m.method === "invoke") {
          log.events.push(m.params.action);
          Object.assign(out, {
            type: "res",
            ok: true,
            reqId: m.reqId,
            result: await call(m.params.action, m.params.payload),
          });
        } else continue;
        await web.executeJavaScript(
          "frames[0].postMessage(" + JSON.stringify(out) + ",'*')",
        );
      }
      if (
        step === 0 &&
        (await evaluate("!!document.querySelector('article')"))
      ) {
        log.origin = await evaluate("location.origin");
        await evaluate(
          "document.querySelector('article .actions button').click()",
        );
        step = 1;
      } else if (
        step === 1 &&
        (await evaluate(
          "document.querySelector('iframe')?.dataset.stage==='load'",
        ))
      ) {
        log.editor = await outer.frames[0].executeJavaScript(
          "location.origin+' '+ColorDialog.prototype.presetColors[0]",
        );
        fs.writeFileSync(
          process.env.DIAGRAM_PROBE_SHOT,
          (await web.capturePage()).toPNG(),
        );
        await evaluate("document.querySelector('.editor .primary').click()");
        step = 2;
      } else if (
        step === 2 &&
        (await evaluate("document.body.innerText.includes('已保存')"))
      ) {
        await evaluate("document.querySelector('.editor button').click()");
        step = 3;
      } else if (
        step === 3 &&
        (await evaluate(
          "document.querySelector('article img')?.naturalWidth>0",
        ))
      ) {
        log.saved = (await call("diagram.show", { key: "fig1" })).editedBy;
        log.thumbnail = true;
        const previewOnly =
          log.events.includes("diagram.savePreview") &&
          !log.events.some((action) =>
            ["diagram.saveExports", "diagram.render"].includes(action),
          );
        return finish(
          log.saved === "human" && previewOnly && !log.network.length ? 0 : 1,
        );
      }
      await delay(90);
    }
    log.step = step;
    log.body = await evaluate("document.body.innerText.slice(0,500)");
    finish(1);
  })
  .catch((e) => {
    log.failure = String(e);
    finish(1);
  });
