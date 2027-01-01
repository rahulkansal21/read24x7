const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const avatarUrl = atob("aHR0cHM6Ly9hcGkuZGljZWJlYXIuY29tLzcueC9pbml0aWFscy9zdmc/c2VlZD0=");
const SITE_ADMIN_EMAIL = atob("cmFodWxrYW5zYWw0OTU2QGdtYWlsLmNvbQ==");

const { initializeApp, getApp, getApps } = await import(base + "firebase-app.js");
const {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signOut
} = await import(base + "firebase-auth.js");
const {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  onSnapshot
} = await import(base + "firebase-firestore.js");

const firebaseConfig = {
  apiKey: "AIzaSyD6l_sgglUFupFJyXUO-kjnrF2i_VJD8cU",
  authDomain: atob("cmVhZDI0eDctMTQ4ZTEuZmlyZWJhc2VhcHAuY29t"),
  projectId: "read24x7-148e1",
  storageBucket: atob("cmVhZDI0eDctMTQ4ZTEuZmlyZWJhc2VzdG9yYWdlLmFwcA=="),
  messagingSenderId: "170528800859",
  appId: "1:170528800859:web:600453eb544e186de7bf7e"
};

const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const safeSrc = (url = '') => {
  const s = String(url).trim();
  if (window.R24Security?.parseSafeHttpUrl) {
    const parsed = window.R24Security.parseSafeHttpUrl(s);
    if (parsed) return parsed.toString();
  }
  return /^(https?:|data:image\/)/i.test(s) ? s : '';
};

const canWrite = (key, gapMs = 2500) =>
  window.R24Security?.canWriteWithCooldown ? window.R24Security.canWriteWithCooldown(key, gapMs) : true;

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const READ_STORAGE_KEY = 'r24_dm_last_read_v1';
const unreadListeners = new Set();

function loadReadMap(uid) {
  if (!uid) return {};
  try {
    const all = JSON.parse(localStorage.getItem(READ_STORAGE_KEY) || '{}');
    return all[uid] || {};
  } catch {
    return {};
  }
}

function saveReadMap(uid, map) {
  if (!uid) return;
  try {
    const all = JSON.parse(localStorage.getItem(READ_STORAGE_KEY) || '{}');
    all[uid] = map;
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(all));
  } catch {}
}

function notifyUnreadListeners() {
  const state = window.R24Social;
  const total = Object.values(state.unreadBySender || {}).reduce((a, b) => a + b, 0);
  const badge = document.getElementById('r24UnreadBadge');
  if (badge) {
    badge.textContent = total > 99 ? '99+' : String(total);
    badge.style.display = total > 0 ? 'inline-flex' : 'none';
  }
  unreadListeners.forEach(fn => {
    try { fn({ total, bySender: state.unreadBySender, lastMsgBySender: state.lastMsgBySender }); } catch {}
  });
}

let googleLoginPromise = null;

async function signInWithGoogleFirebase(openDash = true) {
  if (googleLoginPromise) return googleLoginPromise;
  googleLoginPromise = (async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred?.user || auth.currentUser;
      window.dispatchEvent(new Event('r24:google-login-done'));
      if (user) {
        try {
          await setDoc(doc(db, "users", user.uid), {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Reader'),
            photoURL: user.photoURL || '',
            lastLoginAt: Date.now()
          }, { merge: true });
        } catch (profileErr) {
          console.warn("User doc sync skipped:", profileErr?.code || profileErr);
        }
        window.r24SyncAuthUser?.(user, openDash);
      }
      return cred;
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        throw new Error('Google popup band ho gaya. Dobara try karein.');
      }
      if (code === 'auth/popup-blocked') {
        throw new Error('Browser ne Google popup block kiya hai. Popups allow karein.');
      }
      if (code === 'auth/cancelled-popup-request') {
        throw new Error('Pehle se ek Google login request chal rahi hai.');
      }
      throw err;
    } finally {
      googleLoginPromise = null;
    }
  })();
  return googleLoginPromise;
}

async function signOutGoogleFirebase() {
  try {
    await signOut(auth);
  } finally {
    window.r24SyncAuthUser?.(null, false);
  }
}

window.R24Social = {
  auth,
  db,
  base,
  avatarUrl,
  SITE_ADMIN_EMAIL,
  users: [],
  groups: [],
  unreadBySender: {},
  lastMsgBySender: {},
  seenMsgIds: new Set(),
  chatUnsubs: [],
  chatUnsub: null,
  activeThreadUnsub: null,
  submissionsUnsub: null,
  pendingFile: null,
  loginWithGoogle: () => signInWithGoogleFirebase(true),
  logout: () => signOutGoogleFirebase()
};

window.R24Auth = {
  signInWithGoogle: () => signInWithGoogleFirebase(true),
  signOut: () => signOutGoogleFirebase()
};

window.addEventListener('r24:google-login-request', async (e) => {
  const onSuccess = e?.detail?.onSuccess;
  const statusEl = document.getElementById('r24LoginStatus');
  try {
    const cred = await signInWithGoogleFirebase(true);
    const user = cred?.user || auth.currentUser;
    if (user && typeof onSuccess === 'function') onSuccess(user);
  } catch (err) {
    if (statusEl) statusEl.textContent = err?.message || 'Google sign-in failed.';
  }
});

window.addEventListener('r24:google-logout-request', () => {
  signOutGoogleFirebase().catch(() => {});
});

window.R24Social.isSiteAdmin = (u) =>
  Boolean(u && u.email && u.email.toLowerCase() === SITE_ADMIN_EMAIL.toLowerCase());

window.R24Social.onUnreadChange = (fn) => {
  unreadListeners.add(fn);
  notifyUnreadListeners();
  return () => unreadListeners.delete(fn);
};

window.R24Social.getUnreadForUser = (senderUid) =>
  Number(window.R24Social.unreadBySender?.[senderUid] || 0);

window.R24Social.markThreadRead = (senderUid) => {
  const me = auth.currentUser;
  if (!me || !senderUid) return;
  const map = loadReadMap(me.uid);
  const latestTs = Number(window.R24Social.lastMsgBySender?.[senderUid]?.createdAt || Date.now());
  map[senderUid] = Math.max(Number(map[senderUid] || 0), latestTs);
  saveReadMap(me.uid, map);
  window.R24Social.unreadBySender[senderUid] = 0;
  notifyUnreadListeners();
  renderInboxTracker();
};

window.R24Social.compressImg = (file, maxW, q, cb) => {
  const r = new FileReader();
  r.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const s = img.width > maxW ? maxW / img.width : 1;
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      cb(c.toDataURL('image/jpeg', q));
    };
    img.src = ev.target.result;
  };
  r.readAsDataURL(file);
};

function ensureMessengerBadge() {
  const nav = document.getElementById('mainNav');
  const navControls = document.getElementById('navControls');
  let btn = document.getElementById('openIgMessengerBtn');

  if (!btn && nav && navControls) {
    btn = document.createElement('button');
    btn.className = 'btn';
    btn.id = 'openIgMessengerBtn';
    btn.style.cssText = 'position:relative; background:linear-gradient(135deg,#E1306C,#C13584); padding:0.42rem 0.85rem; font-size:0.8rem; display:inline-flex; align-items:center; gap:6px;';
    btn.textContent = 'Messages & Groups';
    nav.insertBefore(btn, navControls);
  }

  if (btn && !document.getElementById('r24UnreadBadge')) {
    const badge = document.createElement('span');
    badge.id = 'r24UnreadBadge';
    badge.textContent = '0';
    badge.style.cssText = 'display:none; min-width:18px; height:18px; padding:0 5px; border-radius:999px; background:#FACC15; color:#111827; font-size:0.7rem; font-weight:800; align-items:center; justify-content:center; margin-left:4px;';
    btn.appendChild(badge);
  }

  if (nav && navControls && !document.getElementById('r24MsgStatusBtn')) {
    const statusBtn = document.createElement('button');
    statusBtn.type = 'button';
    statusBtn.className = 'copy-btn';
    statusBtn.id = 'r24MsgStatusBtn';
    statusBtn.textContent = 'Msg Status';
    statusBtn.onclick = () => window.R24Social?.openInboxTracker?.();
    nav.insertBefore(statusBtn, navControls);
  }

  notifyUnreadListeners();
}

window.R24Social.sync = async () => {
  if (!auth.currentUser) return;
  try {
    const [us, gs] = await Promise.all([
      getDocs(collection(db, "users")),
      getDocs(collection(db, "study_groups"))
    ]);
    window.R24Social.users = us.docs.map(d => ({ uid: d.id, ...d.data() }));
    window.R24Social.groups = gs.docs.map(d => ({ id: d.id, ...d.data() }));
    startChatsListener(auth.currentUser);
    window.R24Call?.refreshWatchers?.();
    renderInboxTracker();
  } catch (err) {
    console.warn("Social sync skipped/blocked:", err.code || err);
  }
};

ensureMessengerBadge();
setTimeout(ensureMessengerBadge, 1500);

function mountProfileExtraFields() {
  const profBox = document.querySelector('#profileModal .modal-box');
  if (!profBox || document.getElementById('profPhotoUrl')) return false;

  const div = document.createElement('div');
  div.id = 'r24ExtraProfileFields';
  div.innerHTML = `
    <div style="text-align:center;margin-bottom:0.7rem;">
      <img id="profAvatarPreview" src="${esc(avatarUrl)}R24" style="width:66px;height:66px;border-radius:50%;object-fit:cover;border:2px solid #D92B2B;">
    </div>
    <div class="form-group">
      <label>Profile Photo</label>
      <input type="file" id="profPhotoFile" accept="image/*" style="margin-bottom:0.3rem;">
      <input type="url" id="profPhotoUrl" placeholder="Or paste image URL">
    </div>
    <div class="form-group">
      <label>Date of Birth (DOB)</label>
      <input type="date" id="profDob">
    </div>`;

  const firstGroup = profBox.querySelector('.form-group');
  if (firstGroup) profBox.insertBefore(div, firstGroup);
  else profBox.appendChild(div);

  document.getElementById('profPhotoFile')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    window.R24Social.compressImg(file, 150, 0.75, (u) => {
      const urlInput = document.getElementById('profPhotoUrl');
      const prevImg = document.getElementById('profAvatarPreview');
      if (urlInput) urlInput.value = u;
      if (prevImg) prevImg.src = u;
    });
  });

  return true;
}

if (!mountProfileExtraFields()) {
  const mo = new MutationObserver(() => {
    if (mountProfileExtraFields()) mo.disconnect();
  });
  mo.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => mo.disconnect(), 10000);
}

const popDiv = document.createElement('div');
popDiv.innerHTML = `
  <div class="modal-overlay r24-full" id="pubUserModal" style="z-index:2147483647;"><div class="modal-box" style="text-align:center;">
    <span class="close-modal" data-close-social="pubUserModal">&times;</span>
    <img id="puImg" src="" style="width:84px;height:84px;border-radius:50%;object-fit:cover;border:2px solid #D92B2B;margin:0.5rem auto 0.4rem;">
    <h3 id="puName"></h3><p id="puHandle" style="color:var(--brand-red);font-weight:700;font-size:0.86rem;"></p><p id="puBio" style="font-size:0.82rem;color:var(--text-muted);margin:0.35rem 0;"></p><p id="puDob" style="font-size:0.76rem;color:var(--text-muted);margin-bottom:0.75rem;"></p>
    <div style="display:flex;justify-content:center;gap:1.4rem;margin-bottom:0.9rem;font-size:0.88rem;"><span><strong id="puFlw">0</strong> Followers</span><span><strong id="puFlg">0</strong> Following</span></div>
    <div style="display:flex;gap:0.6rem;justify-content:center;flex-wrap:wrap;"><button type="button" class="btn" id="puFlwBtn">Follow</button><button type="button" class="btn btn-outline" id="puMsgBtn">Message</button></div>
  </div></div>

  <div class="modal-overlay r24-full" id="imgViewModal" style="z-index:295;"><div class="modal-box" style="text-align:center;justify-content:center;">
    <span class="close-modal" data-close-social="imgViewModal">&times;</span>
    <img id="fullImgEl" src="" style="max-width:100%;max-height:72dvh;object-fit:contain;border-radius:12px;margin:0 auto 0.85rem;">
    <div><a id="dlImgEl" href="" download="read24x7.jpg" class="btn" style="text-decoration:none;">Download Image</a></div>
  </div></div>

  <div class="modal-overlay r24-full" id="r24InboxModal" style="z-index:290;"><div class="modal-box">
    <span class="close-modal" data-close-social="r24InboxModal">&times;</span>
    <h3 style="color:var(--brand-red);margin-bottom:0.25rem;">Message Status (Unread vs No Msg)</h3>
    <p style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.75rem;">Naye messages wale users upar dikhenge. Click karke DM open karein.</p>
    <div id="r24InboxList" style="flex:1;overflow-y:auto;">Loading...</div>
  </div></div>`;
document.body.appendChild(popDiv);

function formatMsgTime(ts) {
  if (!ts) return '';
  try {
    return new Date(Number(ts)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function renderInboxTracker() {
  const listEl = document.getElementById('r24InboxList');
  if (!listEl || !auth.currentUser) return;
  const me = auth.currentUser;
  const users = (window.R24Social.users || []).filter(u => u.uid !== me.uid);
  const unreadMap = window.R24Social.unreadBySender || {};
  const lastMap = window.R24Social.lastMsgBySender || {};

  const rows = users.map(u => {
    const unread = Number(unreadMap[u.uid] || 0);
    const last = lastMap[u.uid] || null;
    return { u, unread, last, ts: Number(last?.createdAt || 0) };
  }).sort((a, b) => (b.unread - a.unread) || (b.ts - a.ts));

  if (!rows.length) {
    listEl.innerHTML = '<p style="text-align:center;color:var(--text-muted);">No other users found.</p>';
    return;
  }

  listEl.innerHTML = rows.map(({ u, unread, last }) => {
    const handle = esc(u.username || u.uid);
    const name = esc(u.displayName || u.username || 'User');
    const avatar = safeSrc(u.photoURL) || (avatarUrl + encodeURIComponent(u.username || 'U'));
    const statusBadge = unread > 0
      ? `<span style="background:#FEE2E2;color:#991B1B;font-size:0.72rem;font-weight:800;padding:2px 8px;border-radius:999px;">${unread} New</span>`
      : `<span style="background:#F3F4F6;color:#4B5563;font-size:0.72rem;font-weight:600;padding:2px 8px;border-radius:999px;">No new msg</span>`;
    const preview = last
      ? `${esc(String(last.text || '').slice(0, 52))} · ${esc(formatMsgTime(last.createdAt))}`
      : 'Abhi tak koi message nahi aaya';

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;padding:0.65rem;border-bottom:1px solid var(--border-soft);${unread > 0 ? 'background:rgba(225,48,108,0.05);border-radius:10px;' : ''}">
        <div style="display:flex;align-items:center;gap:0.65rem;min-width:0;">
          <img src="${avatar}" style="width:38px;height:38px;border-radius:50%;object-fit:cover;flex-shrink:0;">
          <div style="min-width:0;">
            <div style="font-weight:700;font-size:0.86rem;">${name} <button type="button" data-vuser="${handle}" style="background:none;border:none;color:var(--brand-blue);font-weight:600;cursor:pointer;padding:0;">@${handle}</button></div>
            <div style="font-size:0.75rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${preview}</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.45rem;flex-shrink:0;">
          ${statusBadge}
          <button type="button" class="btn" style="padding:0.3rem 0.65rem;font-size:0.75rem;" data-open-dm-uid="${esc(u.uid)}">Open DM</button>
        </div>
      </div>`;
  }).join('');
}

window.R24Social.openInboxTracker = async () => {
  if (!auth.currentUser) return alert("Please login first!");
  await window.R24Social.sync();
  renderInboxTracker();
  const m = document.getElementById('r24InboxModal');
  if (m) m.style.display = 'flex';
};

function showToastAlert(title, bodyText) {
  let toast = document.getElementById('r24MsgToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'r24MsgToast';
    toast.style.cssText = 'position:fixed;bottom:76px;right:20px;z-index:400;max-width:300px;background:#111827;color:#fff;border-left:4px solid #E1306C;padding:0.7rem 0.9rem;border-radius:12px;box-shadow:0 10px 25px rgba(0,0,0,0.28);font-size:0.8rem;cursor:pointer;';
    toast.addEventListener('click', () => {
      toast.style.display = 'none';
      window.R24Social.openInboxTracker();
    });
    document.body.appendChild(toast);
  }
  const titleEl = document.createElement('div');
  titleEl.style.cssText = 'font-weight:700;color:#F9A8D4;margin-bottom:2px;';
  titleEl.textContent = String(title || '');
  const bodyEl = document.createElement('div');
  bodyEl.textContent = String(bodyText || '');
  toast.replaceChildren(titleEl, bodyEl);
  toast.style.display = 'block';
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { toast.style.display = 'none'; }, 4500);
}

function buildDmThreadId(uidA, uidB) {
  return [String(uidA || ""), String(uidB || "")].sort().join("_");
}

function startChatsListener(user) {
  if (Array.isArray(window.R24Social.chatUnsubs)) {
    window.R24Social.chatUnsubs.forEach(fn => { try { fn(); } catch {} });
  }
  window.R24Social.chatUnsubs = [];
  window.R24Social.chatUnsub = null;
  window.R24Social.unreadBySender = {};
  window.R24Social.lastMsgBySender = {};
  window.R24Social.seenMsgIds = new Set();
  notifyUnreadListeners();

  if (!user) return;

  const readMap = loadReadMap(user.uid);
  const peers = (window.R24Social.users || []).filter(u => u.uid && u.uid !== user.uid);
  if (!peers.length) return;

  const initialByPeer = new Map();

  peers.forEach(peer => {
    const threadId = buildDmThreadId(user.uid, peer.uid);
    const msgsRef = collection(db, "chats", threadId, "messages");
    initialByPeer.set(threadId, true);

    const unsub = onSnapshot(
      msgsRef,
      (snap) => {
        const isInitial = initialByPeer.get(threadId);
        let peerUnread = 0;
        let peerLast = null;

        snap.docChanges().forEach(ch => {
          if (ch.type !== 'added' && ch.type !== 'modified') return;
          const d = ch.doc.data() || {};
          const senderId = d.sender || d.senderId || d.fromUid || peer.uid;
          const ts = Number(d.createdAt || d.timestamp || 0);
          if (!senderId || senderId === user.uid) return;

          const key = `${threadId}_${ch.doc.id}`;
          const isNew = !window.R24Social.seenMsgIds.has(key);
          window.R24Social.seenMsgIds.add(key);

          if (!isInitial && isNew && ts > Number(readMap[peer.uid] || 0)) {
            const label = peer.displayName || peer.username || 'New User';
            showToastAlert(`New DM from ${label}`, String(d.text || d.message || 'Sent an attachment'));
            if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              new Notification(`Read24x7: ${label}`, { body: String(d.text || d.message || 'New message') });
            }
          }
        });

        snap.forEach(docSnap => {
          const d = docSnap.data() || {};
          const senderId = d.sender || d.senderId || d.fromUid || peer.uid;
          const ts = Number(d.createdAt || d.timestamp || 0);
          if (!senderId || senderId === user.uid) return;

          if (!peerLast || ts >= Number(peerLast.createdAt || 0)) {
            peerLast = { text: d.text || d.message || '', createdAt: ts };
          }
          if (ts > Number(readMap[peer.uid] || 0)) {
            peerUnread += 1;
          }
        });

        initialByPeer.set(threadId, false);
        if (peerLast) window.R24Social.lastMsgBySender[peer.uid] = peerLast;
        window.R24Social.unreadBySender[peer.uid] = peerUnread;
        notifyUnreadListeners();
        renderInboxTracker();
      },
      (err) => {
        if (err?.code !== 'permission-denied') {
          console.warn("Thread listener error:", threadId, err.code || err);
        }
      }
    );

    window.R24Social.chatUnsubs.push(unsub);
  });

  window.R24Social.chatUnsub = () => {
    (window.R24Social.chatUnsubs || []).forEach(fn => { try { fn(); } catch {} });
    window.R24Social.chatUnsubs = [];
  };
}

async function getFollowCounts(uid) {
  const [followersSnap, followingSnap] = await Promise.all([
    getDocs(query(collection(db, "follows"), where("targetUid", "==", uid))),
    getDocs(query(collection(db, "follows"), where("followerUid", "==", uid)))
  ]);
  return {
    followersCount: followersSnap.size,
    followingCount: followingSnap.size
  };
}

function syncProfileUrl(handle, replace = false) {
  const clean = String(handle || '').replace(/^@/, '').trim();
  if (!clean) return;
  const targetPath = `/u/${encodeURIComponent(clean)}`;
  if (window.location.pathname === targetPath) return;
  try {
    if (replace) window.history.replaceState({ r24User: clean }, '', targetPath);
    else window.history.pushState({ r24User: clean }, '', targetPath);
  } catch {}
}

window.openPubUser = async (h, opts = {}) => {
  const cleanHandle = String(h || '').replace(/^@/, '').trim();
  if (!cleanHandle) return;
  if (!opts.skipUrl) syncProfileUrl(cleanHandle, Boolean(opts.replaceUrl));

  if (!auth.currentUser) {
    if (typeof window.openLoginModal === 'function') window.openLoginModal();
    else alert("Please login first!");
    return;
  }
  await window.R24Social.sync();
  const t = window.R24Social.users.find(u => (u.username || '').toLowerCase() === cleanHandle.toLowerCase());
  if (!t) return alert("User not found!");
  const me = auth.currentUser;

  const followDocId = `${me.uid}_${t.uid}`;
  let isF = false;
  let counts = { followersCount: 0, followingCount: 0 };
  try {
    const [myFollowSnap, countRes] = await Promise.all([
      getDoc(doc(db, "follows", followDocId)),
      getFollowCounts(t.uid)
    ]);
    isF = myFollowSnap.exists();
    counts = countRes;
  } catch (err) {
    console.warn("Follow read error:", err?.code || err);
  }

  const puImg = document.getElementById('puImg');
  const puName = document.getElementById('puName');
  const puHandle = document.getElementById('puHandle');
  const puBio = document.getElementById('puBio');
  const puDob = document.getElementById('puDob');
  const puFlw = document.getElementById('puFlw');
  const puFlg = document.getElementById('puFlg');

  if (puImg) puImg.src = safeSrc(t.photoURL) || (avatarUrl + encodeURIComponent(t.username || 'U'));
  if (puName) puName.innerText = t.displayName || t.username;
  if (puHandle) puHandle.innerText = `@${t.username}`;
  if (puBio) puBio.innerText = t.examTarget || 'Member';
  if (puDob) puDob.innerText = t.dob ? `DOB: ${t.dob}` : '';
  if (puFlw) puFlw.innerText = counts.followersCount;
  if (puFlg) puFlg.innerText = counts.followingCount;

  const fb = document.getElementById('puFlwBtn');
  const mb = document.getElementById('puMsgBtn');
  if (fb && mb) {
    if (me.uid === t.uid) {
      fb.style.display = 'none';
      mb.style.display = 'none';
    } else {
      fb.style.display = 'inline-block';
      mb.style.display = 'inline-block';
      fb.disabled = false;
      fb.innerText = isF ? 'Following (Unfollow)' : 'Follow';
      fb.onclick = async () => {
        if (!canWrite(`follow:${me.uid}:${t.uid}`, 1200)) return;
        fb.disabled = true;
        try {
          const ref = doc(db, "follows", followDocId);
          if (isF) {
            await deleteDoc(ref);
          } else {
            await setDoc(ref, {
              followerUid: me.uid,
              targetUid: t.uid,
              createdAt: Date.now()
            });
          }
          await window.openPubUser(cleanHandle, { skipUrl: true });
        } catch (err) {
          console.warn("Follow write failed:", err?.code || err);
          alert(err?.code === 'permission-denied'
            ? "Firestore rules publish karein (follows collection missing)."
            : (err?.message || "Follow update nahi ho paya."));
        } finally {
          fb.disabled = false;
        }
      };
      mb.onclick = () => {
        window.R24Social.markThreadRead(t.uid);
        const pubModal = document.getElementById('pubUserModal');
        if (pubModal) pubModal.style.display = 'none';
        if (window.openIgDirectToUser) window.openIgDirectToUser(t);
      };
    }
  }
  const pubModal = document.getElementById('pubUserModal');
  if (pubModal) pubModal.style.display = 'flex';
};

document.addEventListener('click', async (e) => {
  const target = e.target;
  const closeId = target?.dataset?.closeSocial;
  if (closeId) {
    const el = document.getElementById(closeId);
    if (el) el.style.display = 'none';
    if (closeId === 'pubUserModal' && window.location.pathname.startsWith('/u/')) {
      try { window.history.pushState({}, '', '/'); } catch {}
    }
    return;
  }

  const dmUid = target?.dataset?.openDmUid;
  if (dmUid) {
    const userObj = (window.R24Social.users || []).find(u => u.uid === dmUid);
    window.R24Social.markThreadRead(dmUid);
    const inboxModal = document.getElementById('r24InboxModal');
    if (inboxModal) inboxModal.style.display = 'none';
    if (userObj && window.openIgDirectToUser) {
      window.openIgDirectToUser(userObj);
    } else if (userObj?.username && window.openPubUser) {
      window.openPubUser(userObj.username);
    }
    return;
  }

  if (target?.id === 'openProfileBtn' && auth.currentUser) {
    mountProfileExtraFields();
    try {
      const s = await getDoc(doc(db, "users", auth.currentUser.uid));
      if (s.exists()) {
        const d = s.data();
        const photoEl = document.getElementById('profPhotoUrl');
        const dobEl = document.getElementById('profDob');
        const prevEl = document.getElementById('profAvatarPreview');
        if (photoEl) photoEl.value = d.photoURL || '';
        if (dobEl) dobEl.value = d.dob || '';
        if (prevEl) {
          prevEl.src = safeSrc(d.photoURL) || (avatarUrl + encodeURIComponent(d.username || 'R24'));
        }
      }
    } catch (err) {
      console.warn("Profile load error:", err.code || err);
    }
  }

  if (target?.id === 'saveProfileBtn' && auth.currentUser) {
    if (!canWrite(`profile:${auth.currentUser.uid}`, 3000)) return;
    const rawUrl = (document.getElementById('profPhotoUrl')?.value || '').trim();
    const cleanUrl = rawUrl ? safeSrc(rawUrl) : '';
    const dobVal = (document.getElementById('profDob')?.value || '').slice(0, 10);
    try {
      await setDoc(doc(db, "users", auth.currentUser.uid), {
        photoURL: cleanUrl,
        dob: dobVal
      }, { merge: true });
      window.R24Social.sync();
    } catch (err) {
      console.warn("Profile save error:", err.code || err);
    }
  }

  const mentionEl = target?.closest?.('[data-vuser], [data-view-user], [data-username], .r24-mention-link, .pub-user-link');
  if (mentionEl) {
    const rawHandle = mentionEl.dataset.vuser || mentionEl.dataset.viewUser || mentionEl.dataset.username || mentionEl.textContent;
    if (rawHandle && rawHandle.trim().length <= 40) {
      e.preventDefault();
      window.openPubUser(rawHandle);
    }
    return;
  }

  if (target?.dataset?.vimg) {
    const imgSafe = safeSrc(target.dataset.vimg);
    if (imgSafe) {
      const fullImg = document.getElementById('fullImgEl');
      const dlImg = document.getElementById('dlImgEl');
      const imgModal = document.getElementById('imgViewModal');
      if (fullImg) fullImg.src = imgSafe;
      if (dlImg) dlImg.href = imgSafe;
      if (imgModal) imgModal.style.display = 'flex';
    }
  }
});

function linkifyMentionsInContainer(root) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent) continue;
    if (parent.closest('button, a, script, style, textarea, input, [data-vuser]')) continue;
    if (/@[a-zA-Z0-9._-]{2,32}/.test(node.nodeValue || '')) textNodes.push(node);
  }
  textNodes.forEach(tn => {
    const val = tn.nodeValue || '';
    const regex = /@([a-zA-Z0-9._-]{2,32})/g;
    let lastIdx = 0, match, frag = null;
    while ((match = regex.exec(val)) !== null) {
      if (!frag) frag = document.createDocumentFragment();
      if (match.index > lastIdx) frag.append(val.slice(lastIdx, match.index));
      const handle = match[1];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.vuser = handle;
      btn.className = 'r24-mention-link';
      btn.style.cssText = 'background:none;border:none;color:#1D3B8B;font-weight:700;cursor:pointer;padding:0;text-decoration:underline;';
      btn.textContent = `@${handle}`;
      frag.appendChild(btn);
      lastIdx = regex.lastIndex;
    }
    if (frag) {
      if (lastIdx < val.length) frag.append(val.slice(lastIdx));
      tn.replaceWith(frag);
    }
  });
}

let submissionsMap = {};
const tagCards = () => {
  document.querySelectorAll('.book-card, .quote-card').forEach(c => {
    if (!c.querySelector('.uploader-tag')) {
      const k = c.querySelector('.book-title') || c.querySelector('.quote-text');
      if (k) {
        const up = submissionsMap[k.innerText.replace(/^"|"$/g, '')];
        if (up && up.startsWith('@')) {
          const handle = up.slice(1);
          const t = document.createElement('div');
          t.className = 'uploader-tag';
          t.style.cssText = 'font-size:0.75rem;margin-bottom:0.4rem;color:var(--text-muted);';

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.vuser = handle;
          btn.style.cssText = 'background:none;border:none;color:#1D3B8B;font-weight:700;cursor:pointer;text-decoration:underline;';
          btn.textContent = up;

          t.append('By ', btn);
          c.firstElementChild?.appendChild(t);
        }
      }
    }
    linkifyMentionsInContainer(c);
  });
};
window.R24Social.tagCards = tagCards;

function startSubmissionsListener(user) {
  if (window.R24Social.submissionsUnsub) {
    window.R24Social.submissionsUnsub();
    window.R24Social.submissionsUnsub = null;
  }

  const isAdmin = window.R24Social.isSiteAdmin(user);
  const q = isAdmin
    ? collection(db, "submissions")
    : query(collection(db, "submissions"), where("status", "==", "approved"));

  window.R24Social.submissionsUnsub = onSnapshot(
    q,
    (snap) => {
      submissionsMap = {};
      snap.forEach(d => {
        const data = d.data();
        submissionsMap[data.title || data.text] = data.submittedBy;
      });
      tagCards();
    },
    (err) => {
      console.warn("Submissions snapshot blocked:", err.code || err);
    }
  );
}

window.addEventListener('popstate', () => {
  const m = window.location.pathname.match(/^\/u\/([^/]+)/);
  if (m?.[1]) window.openPubUser(decodeURIComponent(m[1]), { skipUrl: true });
});

onAuthStateChanged(auth, (user) => {
  ensureMessengerBadge();
  startSubmissionsListener(user);
  if (user) {
    window.dispatchEvent(new Event('r24:google-login-done'));
    window.r24SyncAuthUser?.(user, false);
    window.R24Social.sync();
    const initialMatch = window.location.pathname.match(/^\/u\/([^/]+)/);
    if (initialMatch?.[1]) {
      window.openPubUser(decodeURIComponent(initialMatch[1]), { skipUrl: true });
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  } else {
    window.r24SyncAuthUser?.(null, false);
    if (window.R24Social.chatUnsub) {
      window.R24Social.chatUnsub();
      window.R24Social.chatUnsub = null;
    }
    if (window.R24Social.activeThreadUnsub) {
      window.R24Social.activeThreadUnsub();
      window.R24Social.activeThreadUnsub = null;
    }
    window.R24Social.users = [];
    window.R24Social.groups = [];
    window.R24Social.unreadBySender = {};
    window.R24Social.lastMsgBySender = {};
    notifyUnreadListeners();
  }
});

// Event-driven card tagging instead of polling loop
let tagTimer = null;
const scheduleTagCards = () => {
  clearTimeout(tagTimer);
  tagTimer = setTimeout(tagCards, 120);
};
const cardObserver = new MutationObserver((mutations) => {
  const addedCards = mutations.some(m =>
    [...m.addedNodes].some(n => n.nodeType === 1 && (n.matches?.('.book-card, .quote-card') || n.querySelector?.('.book-card, .quote-card')))
  );
  if (addedCards) scheduleTagCards();
});
cardObserver.observe(document.body, { childList: true, subtree: true });
scheduleTagCards();
