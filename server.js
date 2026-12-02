const fs = require("node:fs");
const http = require("node:http");
const { isIPv4 } = require("node:net");
const { WebSocketServer, WebSocket } = require("ws");
const page = fs.readFileSync(require.resolve("./index.html"));

function createMonitor() {
  const server = http.createServer((req, res) => {
    const host = req.headers.host;
    if (host !== "127.0.0.1:" + server.address().port && host !== "localhost:" + server.address().port) {
      res.writeHead(403).end();
    } else if (req.url === "/health") {
      res.end("forcefield-wifi-lab-v2");
    } else if (req.url === "/" || req.url === "/index.html") {
      res.writeHead(200, {"Content-Type": "text/html; charset=utf-8"}).end(page);
    } else {
      res.writeHead(404).end();
    }
  });
  const sockets = new WebSocketServer({noServer: true, maxPayload: 2048});
  let sensor;
  server.on("upgrade", (req, socket, head) => {
    const host = req.headers.host;
    const origin = req.headers.origin;
    const port = server.address().port;
    const local = host === "localhost:" + port || host === "127.0.0.1:" + port;
    const allowed = req.url === "/sensor" ? !origin && !sensor :
      req.url === "/" && (!origin || origin === "http://" + host);
    if (!local || !allowed) return socket.destroy();
    sockets.handleUpgrade(req, socket, head, ws => {
      ws.on("error", () => ws.terminate());
      if (req.url !== "/sensor") {
        ws.on("message", () => ws.close(1008, "Read only"));
        return;
      }
      sensor = ws;
      let target;
      let samples = [];
      let score = 0;
      function broadcast(event) {
        const data = JSON.stringify({...event, time: new Date().toISOString()});
        for (const client of sockets.clients) {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            if (client.bufferedAmount > 65536) client.terminate();
            else client.send(data);
          }
        }
      }
      ws.on("close", () => {
        sensor = undefined;
        broadcast({target, state: "DISCONNECTED"});
      });
      ws.on("message", raw => {
        let p;
        try { p = JSON.parse(raw); } catch { return ws.close(1007); }
        if (!p || typeof p.target !== "string" || !isIPv4(p.target) ||
            (target && target !== p.target) || !Number.isInteger(p.window) ||
            p.window < 2 || p.window > 500 || (p.latency !== null &&
            (!Number.isFinite(p.latency) || p.latency < 0))) return ws.close(1008);
        target = p.target;
        if (p.latency === null) {
          samples = [];
          score = 0;
          return broadcast({target, state: "NO REPLY", latency: null});
        }
        samples.push(p.latency);
        samples = samples.slice(-p.window);
        const mean = samples.reduce((sum, x) => sum + x, 0) / samples.length;
        const sd = Math.sqrt(samples.reduce((sum, x) => sum + (x - mean) ** 2, 0) / samples.length);
        const micro = .7 * Math.min(1, Math.abs(p.latency - mean) / 2) + .3 * Math.min(1, sd / 2);
        score = .9 * score + 2 * micro;
        broadcast({target, state: "SAMPLE", latency: p.latency, score, micro});
      });
    });
  });
  return server;
}

if (require.main === module) {
  const server = createMonitor();
  server.on("error", e => { console.error(e.message); process.exitCode = 1; });
  server.listen(8080, "127.0.0.1", () => console.log("http://127.0.0.1:8080"));
}
module.exports = {createMonitor};
