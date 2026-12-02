const test = require("node:test");
const assert = require("node:assert/strict");
const {once} = require("node:events");
const {WebSocket} = require("ws");
const {createMonitor} = require("./server");

test("HTTP identity, sensor stream, missing replies and clean restart of scoring", {timeout: 5000}, async t => {
  const server = createMonitor().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const host = "127.0.0.1:" + server.address().port;
  assert.equal(await (await fetch("http://" + host + "/health")).text(), "forcefield-wifi-lab-v2");
  assert.match(await (await fetch("http://" + host)).text(), /Export recent JSON/);
  const viewer = new WebSocket("ws://" + host);
  t.after(() => viewer.terminate());
  await once(viewer, "open");
  const sensor = new WebSocket("ws://" + host + "/sensor");
  t.after(() => sensor.terminate());
  await once(sensor, "open");
  async function probe(latency) {
    const received = once(viewer, "message");
    sensor.send(JSON.stringify({target: "127.0.0.1", window: 40, latency}));
    return JSON.parse((await received)[0]);
  }
  assert.equal((await probe(1)).score, 0);
  assert.ok((await probe(12)).score > 0);
  assert.equal((await probe(null)).state, "NO REPLY");
  assert.equal((await probe(12)).score, 0);
  const closed = once(viewer, "message");
  sensor.close();
  assert.equal(JSON.parse((await closed)[0]).state, "DISCONNECTED");
});

test("external browser origin cannot open a sensor or subscribe", async t => {
  const server = createMonitor().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  for (const path of ["/", "/sensor"]) {
    const ws = new WebSocket("ws://127.0.0.1:" + server.address().port + path, {origin:"https://example.org"});
    await once(ws, "error");
    assert.notEqual(ws.readyState, WebSocket.OPEN);
  }
});
