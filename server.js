const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

let senderSocket = null;
const viewerSockets = new Set();

io.on("connection", (socket) => {
  console.log("connected:", socket.id);

  socket.on("register-sender", () => {
    senderSocket = socket;
    console.log("sender registered:", socket.id);
    viewerSockets.forEach(v => v.emit("sender-ready"));
  });

  socket.on("register-viewer", () => {
    viewerSockets.add(socket);
    console.log("viewer registered:", socket.id);
    if (senderSocket) {
      senderSocket.emit("viewer-joined");
    } else {
      socket.emit("wait-for-sender");
    }
  });

  // offer goes only to viewers
  socket.on("offer", (data) => {
    console.log("offer from sender -> viewers");
    viewerSockets.forEach(v => v.emit("offer", data));
  });

  // answer goes only to sender
  socket.on("answer", (data) => {
    console.log("answer from viewer -> sender");
    if (senderSocket) senderSocket.emit("answer", data);
  });

  // ice goes to the other role
  socket.on("ice-candidate", (data) => {
    if (socket === senderSocket) {
      viewerSockets.forEach(v => v.emit("ice-candidate", data));
    } else {
      if (senderSocket) senderSocket.emit("ice-candidate", data);
    }
  });

  socket.on("disconnect", () => {
    if (socket === senderSocket) senderSocket = null;
    viewerSockets.delete(socket);
    console.log("disconnected:", socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => console.log("Server running on port", PORT));
