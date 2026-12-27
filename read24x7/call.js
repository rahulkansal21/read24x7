const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  addDoc,
  getDocs
} = await import(base + "firebase-firestore.js");

const RTC_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" }
  ]
};

function getSocial() {
  return window.R24Social || null;
}

function buildDmThreadId(uidA, uidB) {
  return [String(uidA || ""), String(uidB || "")].sort().join("_");
}

function ensureCallUi() {
  if (document.getElementById("r24CallRoot")) return;

  const root = document.createElement("div");
  root.id = "r24CallRoot";
  root.innerHTML = `
    <div id="r24IncomingBanner" style="display:none; position:fixed; top:16px; right:16px; z-index:500; background:#111827; color:#fff; border:1px solid #374151; border-left:4px solid #10B981; border-radius:14px; padding:0.85rem 1rem; box-shadow:0 14px 30px rgba(0,0,0,0.35); min-width:270px;">
      <div id="r24IncomingTitle" style="font-weight:700; font-size:0.9rem; margin-bottom:0.2rem;">Incoming Call</div>
      <div id="r24IncomingMeta" style="font-size:0.76rem; color:#D1D5DB; margin-bottom:0.65rem;">Read24x7 DM</div>
      <div style="display:flex; gap:0.5rem;">
        <button type="button" id="r24AcceptCallBtn" class="btn" style="background:#10B981; padding:0.38rem 0.8rem; font-size:0.78rem;">Accept</button>
        <button type="button" id="r24RejectCallBtn" class="btn" style="background:#EF4444; padding:0.38rem 0.8rem; font-size:0.78rem;">Decline</button>
      </div>
    </div>

    <div class="modal-overlay" id="r24CallModal" style="z-index:520;">
      <div class="modal-box" style="max-width:720px; background:#0F172A; color:#F8FAFC; border:1px solid #1E293B;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.7rem;">
          <div>
            <div id="r24CallTitle" style="font-weight:700; font-size:0.98rem;">Call</div>
            <div id="r24CallStatus" style="font-size:0.75rem; color:#94A3B8;">Connecting...</div>
          </div>
          <button type="button" id="r24HangupBtn" class="btn" style="background:#EF4444; padding:0.4rem 0.85rem; font-size:0.8rem;">End Call</button>
        </div>

        <div id="r24RtcStage" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:0.65rem; background:#020617; padding:0.65rem; border-radius:12px; min-height:240px;">
          <video id="r24RemoteVideo" autoplay playsinline style="width:100%; height:240px; object-fit:cover; border-radius:10px; background:#0F172A;"></video>
          <video id="r24LocalVideo" autoplay playsinline muted style="width:100%; height:240px; object-fit:cover; border-radius:10px; background:#1E293B;"></video>
        </div>

        <div id="r24GroupCallStage" style="display:none; height:420px; border-radius:12px; overflow:hidden; background:#020617;">
          <iframe id="r24JitsiFrame" allow="camera; microphone; fullscreen; display-capture" style="width:100%; height:100%; border:0;"></iframe>
        </div>

        <div id="r24RtcControls" style="display:flex; gap:0.55rem; justify-content:center; margin-top:0.8rem;">
          <button type="button" id="r24MuteBtn" class="copy-btn">Mute Mic</button>
          <button type="button" id="r24CamBtn" class="copy-btn">Turn Cam Off</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  document.getElementById("r24MuteBtn")?.addEventListener("click", toggleMute);
  document.getElementById("r24CamBtn")?.addEventListener("click", toggleCam);
  document.getElementById("r24HangupBtn")?.addEventListener("click", () => endCall(true));
  document.getElementById("r24RejectCallBtn")?.addEventListener("click", rejectIncomingCall);
  document.getElementById("r24AcceptCallBtn")?.addEventListener("click", acceptIncomingCall);
}

let pc = null;
let localStream = null;
let activeCallDocRef = null;
let callDocUnsub = null;
let remoteCandUnsub = null;
let incomingWatcherUnsub = null;
let lastWatcherSig = "";
let pendingIncoming = null;
let isMuted = false;
let isCamOff = false;

function setCallModalOpen(open) {
  const m = document.getElementById("r24CallModal");
  if (m) m.style.display = open ? "flex" : "none";
}

function toggleMute() {
  if (!localStream) return;
  isMuted = !isMuted;
  localStream.getAudioTracks().forEach(t => { t.enabled = !isMuted; });
  const btn = document.getElementById("r24MuteBtn");
  if (btn) btn.textContent = isMuted ? "Unmute Mic" : "Mute Mic";
}

function toggleCam() {
  if (!localStream) return;
  isCamOff = !isCamOff;
  localStream.getVideoTracks().forEach(t => { t.enabled = !isCamOff; });
  const btn = document.getElementById("r24CamBtn");
  if (btn) btn.textContent = isCamOff ? "Turn Cam On" : "Turn Cam Off";
}

async function setupPeerConnection(callDocRef, isCaller) {
  pc = new RTCPeerConnection(RTC_CONFIG);

  localStream.getTracks().forEach(track => pc.addTrack(track, localStream));

  const remoteVideo = document.getElementById("r24RemoteVideo");
  const remoteStream = new MediaStream();
  if (remoteVideo) remoteVideo.srcObject = remoteStream;

  pc.ontrack = (ev) => {
    ev.streams[0]?.getTracks().forEach(track => remoteStream.addTrack(track));
  };

  const candCol = collection(callDocRef, isCaller ? "callerCandidates" : "calleeCandidates");
  const remoteCandCol = collection(callDocRef, isCaller ? "calleeCandidates" : "callerCandidates");

  pc.onicecandidate = async (ev) => {
    if (ev.candidate) {
      await addDoc(candCol, ev.candidate.toJSON()).catch(() => {});
    }
  };

  remoteCandUnsub = onSnapshot(
    remoteCandCol,
    (snap) => {
      snap.docChanges().forEach(async (ch) => {
        if (ch.type === "added" && pc) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(ch.doc.data()));
          } catch {}
        }
      });
    },
    () => {}
  );
}

async function startDmCall(targetUser, withVideo = false) {
  const social = getSocial();
  const me = social?.auth?.currentUser;
  if (!me || !targetUser?.uid) return alert("Login aur valid user zaroori hai.");

  ensureCallUi();
  await endCall(false);

  const threadId = buildDmThreadId(me.uid, targetUser.uid);
  const callDocRef = doc(social.db, "chats", threadId, "calls", "active");
  activeCallDocRef = callDocRef;

  isMuted = false;
  isCamOff = !withVideo;
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: withVideo });
  } catch {
    alert("Mic/Camera permission allow karein ya device check karein.");
    return;
  }

  const localVideo = document.getElementById("r24LocalVideo");
  if (localVideo) localVideo.srcObject = localStream;

  document.getElementById("r24RtcStage").style.display = "grid";
  document.getElementById("r24RtcControls").style.display = "flex";
  document.getElementById("r24GroupCallStage").style.display = "none";
  document.getElementById("r24CallTitle").textContent = `${withVideo ? "Video" : "Audio"} Call • @${targetUser.username || targetUser.uid}`;
  document.getElementById("r24CallStatus").textContent = "Ringing...";
  setCallModalOpen(true);

  await setupPeerConnection(callDocRef, true);

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  await setDoc(callDocRef, {
    callerUid: me.uid,
    callerName: me.displayName || me.email || "User",
    calleeUid: targetUser.uid,
    withVideo,
    status: "ringing",
    offer: { type: offer.type, sdp: offer.sdp },
    updatedAt: Date.now()
  });

  callDocUnsub = onSnapshot(
    callDocRef,
    async (snap) => {
      const data = snap.data();
      if (!data) return;
      if (data.status === "ended" || data.status === "declined") {
        await endCall(false);
        return;
      }
      if (data.answer && pc && !pc.currentRemoteDescription) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
          document.getElementById("r24CallStatus").textContent = "Connected";
        } catch {}
      }
    },
    () => {}
  );
}

async function rejectIncomingCall() {
  const banner = document.getElementById("r24IncomingBanner");
  if (banner) banner.style.display = "none";
  if (pendingIncoming?.ref) {
    await updateDoc(pendingIncoming.ref, { status: "declined", updatedAt: Date.now() }).catch(() => {});
  }
  pendingIncoming = null;
}

async function acceptIncomingCall() {
  const social = getSocial();
  const me = social?.auth?.currentUser;
  if (!me || !pendingIncoming) return;

  const banner = document.getElementById("r24IncomingBanner");
  if (banner) banner.style.display = "none";

  const { ref, data } = pendingIncoming;
  pendingIncoming = null;
  activeCallDocRef = ref;

  const withVideo = Boolean(data.withVideo);
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: withVideo });
  } catch {
    alert("Mic/Camera permission allow karein.");
    return;
  }

  const localVideo = document.getElementById("r24LocalVideo");
  if (localVideo) localVideo.srcObject = localStream;

  document.getElementById("r24RtcStage").style.display = "grid";
  document.getElementById("r24RtcControls").style.display = "flex";
  document.getElementById("r24GroupCallStage").style.display = "none";
  document.getElementById("r24CallTitle").textContent = `${withVideo ? "Video" : "Audio"} Call • ${data.callerName || "User"}`;
  document.getElementById("r24CallStatus").textContent = "Connected";
  setCallModalOpen(true);

  await setupPeerConnection(ref, false);
  await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await updateDoc(ref, {
    status: "connected",
    answer: { type: answer.type, sdp: answer.sdp },
    updatedAt: Date.now()
  });

  callDocUnsub = onSnapshot(
    ref,
    (snap) => {
      const d = snap.data();
      if (!d || d.status === "ended") endCall(false);
    },
    () => {}
  );
}

async function endCall(updateRemote) {
  if (callDocUnsub) { callDocUnsub(); callDocUnsub = null; }
  if (remoteCandUnsub) { remoteCandUnsub(); remoteCandUnsub = null; }
  if (pc) { pc.close(); pc = null; }
  if (localStream) {
    localStream.getTracks().forEach(t => t.stop());
    localStream = null;
  }

  if (updateRemote && activeCallDocRef) {
    await updateDoc(activeCallDocRef, { status: "ended", updatedAt: Date.now() }).catch(() => {});
    const subCols = ["callerCandidates", "calleeCandidates"];
    for (const sc of subCols) {
      const snap = await getDocs(collection(activeCallDocRef, sc)).catch(() => null);
      if (snap) await Promise.all(snap.docs.map(d => deleteDoc(d.ref).catch(() => {})));
    }
  }
  activeCallDocRef = null;

  const frame = document.getElementById("r24JitsiFrame");
  if (frame) frame.src = "about:blank";
  setCallModalOpen(false);
}

function startGroupCall(group, withVideo = true) {
  const social = getSocial();
  const me = social?.auth?.currentUser;
  if (!me || !group?.id) return alert("Login aur valid group zaroori hai.");

  ensureCallUi();
  endCall(false);

  const roomName = encodeURIComponent(`Read24x7_Group_${group.id}`);
  const displayName = encodeURIComponent(me.displayName || me.email?.split("@")[0] || "Member");
  const audioOnlyParam = withVideo ? "" : "#config.startWithVideoMuted=true";
  const url = `https://meet.jit.si/${roomName}?userInfo.displayName="${displayName}"${audioOnlyParam}`;

  document.getElementById("r24RtcStage").style.display = "none";
  document.getElementById("r24RtcControls").style.display = "none";
  document.getElementById("r24GroupCallStage").style.display = "block";
  document.getElementById("r24CallTitle").textContent = `Group ${withVideo ? "Video" : "Audio"} Call • ${group.name || group.id}`;
  document.getElementById("r24CallStatus").textContent = "Live Room";

  const frame = document.getElementById("r24JitsiFrame");
  if (frame) frame.src = url;
  setCallModalOpen(true);

  if (social?.db) {
    setDoc(doc(social.db, "study_groups", group.id, "calls", "active"), {
      roomUrl: url,
      withVideo,
      startedBy: me.uid,
      status: "live",
      updatedAt: Date.now()
    }, { merge: true }).catch(() => {});
  }
}

function watchIncomingDmCalls(force = false) {
  const social = getSocial();
  const me = social?.auth?.currentUser;
  if (!social?.db || !me) {
    if (incomingWatcherUnsub) { incomingWatcherUnsub(); incomingWatcherUnsub = null; }
    lastWatcherSig = "";
    return;
  }

  ensureCallUi();
  const peers = (social.users || [])
    .filter(u => u.uid && u.uid !== me.uid)
    .sort((a, b) => String(a.uid).localeCompare(String(b.uid)));
  const sig = `${me.uid}:${peers.map(p => p.uid).join(",")}`;
  if (!force && sig === lastWatcherSig && incomingWatcherUnsub) return;

  if (incomingWatcherUnsub) { incomingWatcherUnsub(); incomingWatcherUnsub = null; }
  lastWatcherSig = sig;

  const unsubs = peers.map(peer => {
    const threadId = buildDmThreadId(me.uid, peer.uid);
    const callRef = doc(social.db, "chats", threadId, "calls", "active");
    return onSnapshot(
      callRef,
      (snap) => {
        const data = snap.data();
        if (!data || data.status !== "ringing" || data.calleeUid !== me.uid) return;
        pendingIncoming = { ref: callRef, data };
        const banner = document.getElementById("r24IncomingBanner");
        const title = document.getElementById("r24IncomingTitle");
        const meta = document.getElementById("r24IncomingMeta");
        if (title) title.textContent = `Incoming ${data.withVideo ? "Video" : "Audio"} Call`;
        if (meta) meta.textContent = `From ${data.callerName || peer.username || "User"}`;
        if (banner) banner.style.display = "block";
      },
      () => {}
    );
  });

  incomingWatcherUnsub = () => unsubs.forEach(fn => { try { fn(); } catch {} });
}

async function resolveUserByHandle(handle) {
  const social = getSocial();
  if (!social?.sync) return null;
  await social.sync();
  return (social.users || []).find(
    u => String(u.username || u.handle || "").toLowerCase() === handle
  ) || null;
}

function injectDmCallButtons() {
  const social = getSocial();
  const clearBtn = [...document.querySelectorAll("button")].find(
    b => (b.textContent || "").trim() === "Clear"
  );
  if (!clearBtn || !clearBtn.parentElement) return;

  const header = clearBtn.parentElement;
  if (header.querySelector("[data-r24-call-wrap='1']")) return;

  const handleMatch = (header.textContent || "").match(/@([a-zA-Z0-9._-]+)/);
  const handle = handleMatch ? handleMatch[1].toLowerCase() : "";
  if (!handle) return;

  const targetUser = (social?.users || []).find(
    u => String(u.username || u.handle || "").toLowerCase() === handle
  );

  const wrap = document.createElement("span");
  wrap.dataset.r24CallWrap = "1";
  wrap.style.cssText = "display:inline-flex; gap:0.35rem; margin-right:0.35rem;";

  const audioBtn = document.createElement("button");
  audioBtn.type = "button";
  audioBtn.className = "copy-btn";
  audioBtn.textContent = "Audio";
  audioBtn.onclick = async () => {
    const user = targetUser || (await resolveUserByHandle(handle));
    if (!user) return alert("User profile abhi sync nahi hua.");
    startDmCall(user, false);
  };

  const videoBtn = document.createElement("button");
  videoBtn.type = "button";
  videoBtn.className = "copy-btn";
  videoBtn.textContent = "Video";
  videoBtn.onclick = async () => {
    const user = targetUser || (await resolveUserByHandle(handle));
    if (!user) return alert("User profile abhi sync nahi hua.");
    startDmCall(user, true);
  };

  wrap.append(audioBtn, videoBtn);
  clearBtn.parentNode.insertBefore(wrap, clearBtn);
}

window.R24Call = {
  startDmAudioCall: (user) => startDmCall(user, false),
  startDmVideoCall: (user) => startDmCall(user, true),
  startGroupAudioCall: (group) => startGroupCall(group, false),
  startGroupVideoCall: (group) => startGroupCall(group, true),
  endCall: () => endCall(true),
  refreshWatchers: () => watchIncomingDmCalls(true)
};

document.addEventListener("DOMContentLoaded", () => {
  ensureCallUi();
  watchIncomingDmCalls(true);
  injectDmCallButtons();

  const mo = new MutationObserver(() => {
    injectDmCallButtons();
    watchIncomingDmCalls(false);
  });
  mo.observe(document.body, { childList: true, subtree: true });
});
