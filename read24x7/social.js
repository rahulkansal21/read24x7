const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const avatarUrl = atob("aHR0cHM6Ly9hcGkuZGljZWJlYXIuY29tLzcueC9pbml0aWFscy9zdmc/c2VlZD0=");
const SITE_ADMIN_EMAIL = atob("cmFodWxrYW5zYWw0OTU2QGdtYWlsLmNvbQ==");

const { initializeApp, getApp, getApps } = await import(base + "firebase-app.js");
const { getAuth, onAuthStateChanged } = await import(base + "firebase-auth.js");
const {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  arrayUnion,
  arrayRemove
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
  return /^(https?:|data:image\/)/i.test(s) ? s : '';
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

window.R24Social = {
  auth,
  db,
  base,
  avatarUrl,
  SITE_ADMIN_EMAIL,
  users: [],
  groups: [],
  chatUnsub: null,
  submissionsUnsub: null,
  pendingFile: null
};

window.R24Social.isSiteAdmin = (u) =>
  Boolean(u && u.email && u.email.toLowerCase() === SITE_ADMIN_EMAIL.toLowerCase());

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

window.R24Social.sync = async () => {
  if (!auth.currentUser) return;
  try {
    const [us, gs] = await Promise.all([
      getDocs(collection(db, "users")),
      getDocs(collection(db, "study_groups"))
    ]);
    window.R24Social.users = us.docs.map(d => ({ uid: d.id, ...d.data() }));
    window.R24Social.groups = gs.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn("Social sync skipped/blocked:", err.code || err);
  }
};

const nav = document.getElementById('mainNav');
if (nav && document.getElementById('navControls') && !document.getElementById('openIgMessengerBtn')) {
  const btn = document.createElement('button');
  btn.className = 'btn';
  btn.id = 'openIgMessengerBtn';
  btn.style.cssText = 'background:linear-gradient(135deg,#E1306C,#C13584); padding:0.42rem 0.85rem; font-size:0.8rem;';
  btn.innerText = 'Messages & Groups';
  nav.insertBefore(btn, document.getElementById('navControls'));
}

// Inject extra profile fields once #profileModal .modal-box is mounted by app.js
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
  <div class="modal-overlay" id="pubUserModal" style="z-index:285;"><div class="modal-box" style="text-align:center;">
    <span class="close-modal" data-close-social="pubUserModal">&times;</span>
    <img id="puImg" src="" style="width:72px;height:72px;border-radius:50%;object-fit:cover;border:2px solid #D92B2B;margin-bottom:0.4rem;">
    <h3 id="puName"></h3><p id="puHandle" style="color:var(--brand-red);font-weight:700;font-size:0.84rem;"></p><p id="puBio" style="font-size:0.8rem;color:var(--text-muted);margin:0.3rem 0;"></p><p id="puDob" style="font-size:0.74rem;color:var(--text-muted);margin-bottom:0.7rem;"></p>
    <div style="display:flex;justify-content:center;gap:1.2rem;margin-bottom:0.8rem;font-size:0.84rem;"><span><strong id="puFlw">0</strong> Followers</span><span><strong id="puFlg">0</strong> Following</span></div>
    <div style="display:flex;gap:0.5rem;justify-content:center;"><button class="btn" id="puFlwBtn">Follow</button><button class="btn btn-outline" id="puMsgBtn">Message</button></div>
  </div></div>

  <div class="modal-overlay" id="imgViewModal" style="z-index:295;"><div class="modal-box" style="max-width:500px;text-align:center;">
    <span class="close-modal" data-close-social="imgViewModal">&times;</span>
    <img id="fullImgEl" src="" style="max-width:100%;max-height:65vh;border-radius:10px;margin-bottom:0.7rem;">
    <div><a id="dlImgEl" href="" download="read24x7.jpg" class="btn" style="text-decoration:none;">Download Image</a></div>
  </div></div>`;
document.body.appendChild(popDiv);

window.openPubUser = async (h) => {
  if (!auth.currentUser) return alert("Please login first!");
  await window.R24Social.sync();
  const t = window.R24Social.users.find(u => (u.username || '').toLowerCase() === String(h || '').toLowerCase());
  if (!t) return alert("User not found!");
  const me = auth.currentUser;
  const flw = t.followers || [];
  const flg = t.following || [];
  const isF = flw.includes(me.uid);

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
  if (puFlw) puFlw.innerText = flw.length;
  if (puFlg) puFlg.innerText = flg.length;

  const fb = document.getElementById('puFlwBtn');
  const mb = document.getElementById('puMsgBtn');
  if (fb && mb) {
    if (me.uid === t.uid) {
      fb.style.display = 'none';
      mb.style.display = 'none';
    } else {
      fb.style.display = 'inline-block';
      mb.style.display = 'inline-block';
      fb.innerText = isF ? 'Unfollow' : 'Follow';
      fb.onclick = async () => {
        try {
          await updateDoc(doc(db, "users", t.uid), {
            followers: isF ? arrayRemove(me.uid) : arrayUnion(me.uid)
          });
          await updateDoc(doc(db, "users", me.uid), {
            following: isF ? arrayRemove(t.uid) : arrayUnion(t.uid)
          });
          window.openPubUser(h);
        } catch (err) {
          console.warn("Follow blocked by Firestore rules:", err.code || err);
          alert("Follow abhi Firestore rules se block hai.");
        }
      };
      mb.onclick = () => {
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
    const rawUrl = (document.getElementById('profPhotoUrl')?.value || '').trim();
    const cleanUrl = rawUrl ? safeSrc(rawUrl) : '';
    const dobVal = document.getElementById('profDob')?.value || '';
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

  const vUser = target?.dataset?.vuser || target?.dataset?.viewUser;
  if (vUser) window.openPubUser(vUser);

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

let submissionsMap = {};
const tagCards = () => {
  document.querySelectorAll('.book-card, .quote-card').forEach(c => {
    if (c.querySelector('.uploader-tag')) return;
    const k = c.querySelector('.book-title') || c.querySelector('.quote-text');
    if (!k) return;
    const up = submissionsMap[k.innerText.replace(/^"|"$/g, '')];
    if (up && up.startsWith('@')) {
      const handle = up.slice(1);
      const t = document.createElement('div');
      t.className = 'uploader-tag';
      t.style.cssText = 'font-size:0.75rem;margin-bottom:0.4rem;color:var(--text-muted);';
      t.innerHTML = `By <button type="button" data-vuser="${esc(handle)}" style="background:none;border:none;color:#1D3B8B;font-weight:700;cursor:pointer;text-decoration:underline;">${esc(up)}</button>`;
      c.firstElementChild?.appendChild(t);
    }
  });
};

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

onAuthStateChanged(auth, (user) => {
  startSubmissionsListener(user);
  if (user) {
    window.R24Social.sync();
  } else {
    window.R24Social.users = [];
    window.R24Social.groups = [];
    if (window.R24Social.chatUnsub) {
      window.R24Social.chatUnsub();
      window.R24Social.chatUnsub = null;
    }
  }
});

setInterval(tagCards, 2500);
