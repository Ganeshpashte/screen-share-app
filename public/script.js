const socket = io();
let peerConnection;
let localStream;

const config = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

const isViewer = !!document.getElementById("remoteVideo");
console.log("Role:", isViewer ? "VIEWER" : "SENDER");

if (isViewer) {
  socket.emit("register-viewer");
  console.log("Emitted register-viewer");
}

socket.on("wait-for-sender", () => {
  console.log("Got wait-for-sender");
  const el = document.getElementById("remoteVideo");
  if (el) el.insertAdjacentHTML("afterend", "<p id='status'>Waiting for sender...</p>");
});

socket.on("sender-ready", () => {
  console.log("Got sender-ready, re-registering viewer");
  const status = document.getElementById("status");
  if (status) status.remove();
  socket.emit("register-viewer");
});

async function startShare() {
  console.log("startShare called");
  localStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
  console.log("Got display stream:", localStream.getTracks());
  socket.emit("register-sender");
  await createAndSendOffer();
}

async function createAndSendOffer() {
  console.log("createAndSendOffer called");
  if (peerConnection) peerConnection.close();
  peerConnection = new RTCPeerConnection(config);

  peerConnection.onconnectionstatechange = () => {
    console.log("Sender PC state:", peerConnection.connectionState);
  };

  localStream.getTracks().forEach(track => {
    peerConnection.addTrack(track, localStream);
    console.log("Added track:", track.kind);
  });

  peerConnection.onicecandidate = event => {
    if (event.candidate) {
      console.log("Sender ICE candidate");
      socket.emit("ice-candidate", event.candidate);
    }
  };

  const offer = await peerConnection.createOffer();
  await peerConnection.setLocalDescription(offer);
  console.log("Offer created and sent");
  socket.emit("offer", offer);
}

socket.on("viewer-joined", async () => {
  console.log("viewer-joined received on sender");
  if (localStream) {
    setTimeout(async () => await createAndSendOffer(), 500);
  }
});

socket.on("offer", async (offer) => {
  console.log("Viewer got offer");
  if (peerConnection) peerConnection.close();
  peerConnection = new RTCPeerConnection(config);

  peerConnection.onconnectionstatechange = () => {
    console.log("Viewer PC state:", peerConnection.connectionState);
  };

  peerConnection.ontrack = event => {
    console.log("Viewer got track:", event.track.kind, "streams:", event.streams.length);
    const video = document.getElementById("remoteVideo");
    video.srcObject = event.streams[0];
    video.play().catch(e => console.log("play error:", e));
    console.log("Set video srcObject");
  };

  peerConnection.onicecandidate = event => {
    if (event.candidate) {
      console.log("Viewer ICE candidate");
      socket.emit("ice-candidate", event.candidate);
    }
  };

  await peerConnection.setRemoteDescription(offer);
  console.log("Viewer set remote description");
  const answer = await peerConnection.createAnswer();
  await peerConnection.setLocalDescription(answer);
  console.log("Viewer answer created and sent");
  socket.emit("answer", answer);
});

socket.on("answer", async (answer) => {
  console.log("Sender got answer");
  await peerConnection.setRemoteDescription(answer);
  console.log("Sender set remote description (answer)");
});

socket.on("ice-candidate", async (candidate) => {
  console.log("Got ICE candidate");
  if (peerConnection) await peerConnection.addIceCandidate(candidate);
});
