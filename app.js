const $ = id => document.getElementById(id);
const wsProtocol = location.protocol === "https:" ? "wss" : "ws";
let ws, room = "", pc = null, localStream = null, isBroadcaster = false;

function setStatus(text){ $("statusText").textContent = text; }
function send(data){ if(ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); }

function connect(roomId){
  room = roomId;
  ws = new WebSocket(`${wsProtocol}://${location.host}`);
  ws.onopen = () => { send({type:"join", room}); setStatus("Conectado"); };
  ws.onclose = () => setStatus("Desconectado");
  ws.onerror = () => setStatus("Erro de conexão");
  ws.onmessage = async e => {
    const m = JSON.parse(e.data);
    if(m.type==="joined"){
      $("roomLabel").textContent = room;
      $("peopleCount").textContent = `${m.count + 1} conectado${m.count ? "s" : ""}`;
    }
    if(m.type==="peer-joined"){
      $("peopleCount").textContent = "2 conectados";
      if(isBroadcaster) await makeOffer();
    }
    if(m.type==="peer-left"){
      $("peopleCount").textContent = "1 conectado";
      if(pc){ pc.close(); pc=null; }
      $("remoteVideo").style.display="none";
      $("emptyState").classList.remove("hidden");
      $("videoLabel").classList.add("hidden");
    }
    if(m.type==="offer") await receiveOffer(m.offer);
    if(m.type==="answer" && pc) await pc.setRemoteDescription(m.answer);
    if(m.type==="candidate" && pc){
      try{ await pc.addIceCandidate(m.candidate); }catch{}
    }
  };
}

function makePC(){
  if(pc) pc.close();
  pc = new RTCPeerConnection({
    iceServers:[
      {urls:"stun:stun.l.google.com:19302"},
      {urls:"stun:stun.cloudflare.com:3478"}
    ]
  });
  pc.onicecandidate = e => { if(e.candidate) send({type:"candidate", candidate:e.candidate}); };
  pc.ontrack = e => {
    $("remoteVideo").srcObject = e.streams[0];
    $("remoteVideo").style.display="block";
    $("emptyState").classList.add("hidden");
    $("videoLabel").classList.remove("hidden");
  };
  return pc;
}

async function makeOffer(){
  if(!localStream) return;
  makePC();
  localStream.getTracks().forEach(t=>pc.addTrack(t,localStream));
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  send({type:"offer", offer:pc.localDescription});
}

async function receiveOffer(offer){
  makePC();
  await pc.setRemoteDescription(offer);
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  send({type:"answer", answer:pc.localDescription});
}

async function share(){
  try{
    localStream = await navigator.mediaDevices.getDisplayMedia({
      video:{cursor:"always"},
      audio:true
    });
    isBroadcaster = true;
    localStream.getVideoTracks()[0].addEventListener("ended", stopShare);
    $("emptyState").classList.add("hidden");
    $("stopBtn").classList.remove("hidden");
    $("shareBtn2").classList.add("hidden");
    if(ws) await makeOffer();
  }catch(err){
    if(err.name !== "AbortError") alert("Não foi possível iniciar o compartilhamento.");
  }
}

function stopShare(){
  if(localStream) localStream.getTracks().forEach(t=>t.stop());
  localStream=null; isBroadcaster=false;
  if(pc){pc.close();pc=null}
  $("stopBtn").classList.add("hidden");
  $("shareBtn2").classList.remove("hidden");
  $("emptyState").classList.remove("hidden");
  $("remoteVideo").style.display="none";
}

$("joinBtn").onclick=()=>{
  const value=$("roomInput").value.trim();
  if(!value) return $("roomInput").focus();
  $("joinPanel").classList.add("hidden");
  $("roomPanel").classList.remove("hidden");
  $("leaveBtn").classList.remove("hidden");
  $("title").textContent="Sala: "+value;
  connect(value);
};
$("roomInput").addEventListener("keydown",e=>{if(e.key==="Enter")$("joinBtn").click()});
$("shareBtn").onclick=share;
$("shareBtn2").onclick=share;
$("stopBtn").onclick=stopShare;
$("copyBtn").onclick=async()=>{
  await navigator.clipboard.writeText(location.href.split("?")[0]+"?room="+encodeURIComponent(room));
  $("copyBtn").textContent="Copiado!";
  setTimeout(()=>$("copyBtn").textContent="Copiar código da sala",1200);
};
$("leaveBtn").onclick=()=>location.reload();

const params=new URLSearchParams(location.search);
if(params.get("room")){$("roomInput").value=params.get("room");$("joinBtn").click()}
