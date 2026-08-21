const path = require("path");
const http = require("http");
const express = require("express");
const { WebSocketServer } = require("ws");

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const rooms = new Map();

app.use(express.static(path.join(__dirname, "public")));

wss.on("connection", ws => {
  let roomId = null;

  ws.on("message", raw => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === "join") {
      roomId = String(msg.room || "").trim().slice(0, 80);
      if (!roomId) return;
      if (!rooms.has(roomId)) rooms.set(roomId, new Set());
      const peers = rooms.get(roomId);
      ws.send(JSON.stringify({ type: "joined", room: roomId, count: peers.size }));
      for (const peer of peers) {
        peer.send(JSON.stringify({ type: "peer-joined" }));
      }
      peers.add(ws);
      return;
    }

    if (!roomId || !rooms.has(roomId)) return;
    for (const peer of rooms.get(roomId)) {
      if (peer !== ws && peer.readyState === 1) {
        peer.send(JSON.stringify(msg));
      }
    }
  });

  ws.on("close", () => {
    if (!roomId || !rooms.has(roomId)) return;
    const peers = rooms.get(roomId);
    peers.delete(ws);
    for (const peer of peers) {
      if (peer.readyState === 1) peer.send(JSON.stringify({ type: "peer-left" }));
    }
    if (!peers.size) rooms.delete(roomId);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`ScreenShare running on http://localhost:${PORT}`));
