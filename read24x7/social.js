const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const avatarUrl = atob("aHR0cHM6Ly9hcGkuZGljZWJlYXIuY29tLzcueC9pbml0aWFscy9zdmc/c2VlZD0=");
const SITE_ADMIN_EMAIL = atob("cmFodWxrYW5zYWw0OTU2QGdtYWlsLmNvbQ==");

const { getApp } = await import(base + "firebase-app.js");
const { getAuth } = await import(base + "firebase-auth.js");
const { getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, onSnapshot, arrayUnion, arrayRemove } = await import(base + "firebase-firestore.js");

// Security helpers
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const safeSrc = (url = '') => {
  const s = String(url).trim();
  return /^(https?:|data:image\/)/i.test(s) ? s : '';
};

const app = getApp();
const auth = getAuth(app);
const db = getFirestore(app);

window.R24Social = { auth, db, base, avatarUrl, SITE_ADMIN_EMAIL, users: [], groups: [], chatUnsub: null, pendingFile: null };

window.R24Social.isSiteAdmin = (u) => Boolean(u && u.email && u.email.toLowerCase() === SITE_ADMIN_EMAIL.toLowerCase());

window.R24Social.compressImg = (file, maxW, q, cb) => {
  const r = new FileReader();
  r.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const s = img.width > maxW ? maxW / img.width : 1;
      const c = document.createElement('canvas');
      c.width = img.width * s;
      c.height = img.height * s;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      cb(c.toDataURL('image/jpeg', q));
    };
    img.src = ev.target.result;
  };
  r.readAsDataURL(file);
};

window.R24Social.sync = async () => {
  const [us, gs] = await Promise.all([
    getDocs(collection(db, "users")),
    getDocs(collection(db, "study_groups"))
  ]);
  window.R24Social.users = us.docs.map(d => ({ uid: d.id, ...d.data() }));
  window.R24Social.groups = gs.docs.map(d => ({ id: d.id, ...d.data() }));
};

const nav = document.getElementById('mainNav');
if (nav) {
  const btn = document.createElement('button');
  btn.className = 'btn';
  btn.id = 'openIgMessengerBtn';
  btn.style.cssText = 'background:linear-gradient(135deg,#E1306C,#C13584); padding:0.42rem 0.85rem; font-size:0.8rem;';
  btn.innerText = 'Messages & Groups';
  nav.insertBefore(btn, document.getElementById('navControls'));
}

const profBox = document.querySelector('#profileModal .modal-box');
if (profBox) {
  const div = document.createElement('div');
  div.innerHTML = `
    <div style="text-align:center;margin-bottom:0.7rem;"><img id="profAvatarPreview" src="${esc(avatarUrl)}R24" style="width:66px;height:66px;border-radius:50%;object-fit:cover;border:2px solid #D92B2B;"></div>
    <div class="form-group"><label>Profile Photo</label><input type="file" id="profPhotoFile" accept="image/*" style="margin-bottom:0.3rem;"><input type="url" id="profPhotoUrl" placeholder="Or paste image URL"></div>
    <div class="form-group"><label>Date of Birth (DOB)</label><input type="date" id="profDob"></div>`;
  profBox.insertBefore(div, profBox.querySelector('.form-group'));
  document.getElementById('profPhotoFile').onchange = (e) => {
    if (e.target.files[0]) {
      window.R24Social.compressImg(e.target.files[0], 150, 0.75, (u) => {
        document.getElementById('profPhotoUrl').value = u;
        document.getElementById('profAvatarPreview').src = u;
      });
    }
  };
}

const popDiv = document.createElement('div');
popDiv.innerHTML = `
  <div class="modal-overlay" id="pubUserModal" style="z-index:285;"><div class="modal-box" style="text-align:center;">
    <span class="close-modal" onclick="document.getElementById('pubUserModal').style.display='none'">&times;</span>
    <img id="puImg" src="" style="width:72px;height:72px;border-radius:50%;object-fit:cover;border:2px solid #D92B2B;margin-bottom:0.4rem;">
    <h3 id="puName"></h3><p id="puHandle" style="color:var(--brand-red);font-weight:700;font-size:0.84rem;"></p><p id="puBio" style="font-size:0.8rem;color:var(--text-muted);margin:0.3rem 0;"></p><p id="puDob" style="font-size:0.74rem;color:var(--text-muted);margin-bottom:0.7rem;"></p>
    <div style="display:flex;justify-content:center;gap:1.2rem;margin-bottom:0.8rem;font-size:0.84rem;"><span><strong id="puFlw">0</strong> Followers</span><span><strong id="puFlg">0</strong> Following</span></div>
    <div style="display:flex;gap:0.5rem;justify-content:center;"><button class="btn" id="puFlwBtn">Follow</button><button class="btn btn-outline" id="puMsgBtn">Message</button></div>
  </div></div>

  <div class="modal-overlay" id="imgViewModal" style="z-index:295;"><div class="modal-box" style="max-width:500px;text-align:center;">
    <span class="close-modal" onclick="document.getElementById('imgViewModal').style.display='none'">&times;</span>
    <img id="fullImgEl" src="" style="max-width:100%;max-height:65vh;border-radius:10px;margin-bottom:0.7rem;">
    <div><a id="dlImgEl" href="" download="read24x7.jpg" class="btn" style="text-decoration:none;">Download Image</a></div>
  </div></div>`;
document.body.appendChild(popDiv);

window.openPubUser = async (h) => {
  await window.R24Social.sync();
  const t = window.R24Social.users.find(u => (u.username || '').toLowerCase() === String(h || '').toLowerCase());
  if (!t) return alert("User not found!");
  const me = auth.currentUser, flw = t.followers || [], flg = t.following || [], isF = me && flw.includes(me.uid);

  document.getElementById('puImg').src = safeSrc(t.photoURL) || (avatarUrl + encodeURIComponent(t.username || 'U'));
  document.getElementById('puName').innerText = t.displayName || t.username;
  document.getElementById('puHandle').innerText = `@${t.username}`;
  document.getElementById('puBio').innerText = t.examTarget || 'Member';
  document.getElementById('puDob').innerText = t.dob ? `DOB: ${t.dob}` : '';
  document.getElementById('puFlw').innerText = flw.length;
  document.getElementById('puFlg').innerText = flg.length;

  const fb = document.getElementById('puFlwBtn'), mb = document.getElementById('puMsgBtn');
  if (!me || me.uid === t.uid) {
    fb.style.display = 'none';
    mb.style.display = 'none';
  } else {
    fb.style.display = 'inline-block';
    mb.style.display = 'inline-block';
    fb.innerText = isF ? 'Unfollow' : 'Follow';
    fb.onclick = async () => {
      await updateDoc(doc(db, "users", t.uid), { followers: isF ? arrayRemove(me.uid) : arrayUnion(me.uid) });
      await updateDoc(doc(db, "users", me.uid), { following: isF ? arrayRemove(t.uid) : arrayUnion(t.uid) });
      window.openPubUser(h);
    };
    mb.onclick = () => {
      document.getElementById('pubUserModal').style.display = 'none';
      if (window.openIgDirectToUser) window.openIgDirectToUser(t);
    };
  }
  document.getElementById('pubUserModal').style.display = 'flex';
};

document.addEventListener('click', async (e) => {
  if (e.target.id === 'openProfileBtn' && auth.currentUser) {
    const s = await getDoc(doc(db, "users", auth.currentUser.uid));
    if (s.exists()) {
      const d = s.data();
      document.getElementById('profPhotoUrl').value = d.photoURL || '';
      document.getElementById('profDob').value = d.dob || '';
      document.getElementById('profAvatarPreview').src = safeSrc(d.photoURL) || (avatarUrl + encodeURIComponent(d.username || 'R24'));
    }
  }
  if (e.target.id === 'saveProfileBtn' && auth.currentUser) {
    const rawUrl = document.getElementById('profPhotoUrl').value.trim();
    const cleanUrl = rawUrl ? safeSrc(rawUrl) : '';
    await setDoc(doc(db, "users", auth.currentUser.uid), {
      photoURL: cleanUrl,
      dob: document.getElementById('profDob').value
    }, { merge: true });
    window.R24Social.sync();
  }
  const vUser = e.target.dataset?.vuser || e.target.dataset?.viewUser;
  if (vUser) window.openPubUser(vUser);

  if (e.target.dataset?.vimg) {
    const imgSafe = safeSrc(e.target.dataset.vimg);
    if (imgSafe) {
      document.getElementById('fullImgEl').src = imgSafe;
      document.getElementById('dlImgEl').href = imgSafe;
      document.getElementById('imgViewModal').style.display = 'flex';
    }
  }
});

// Optimized: Use single real-time listener instead of polling Firestore every 2.2s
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
      c.firstElementChild.appendChild(t);
    }
  });
};

onSnapshot(collection(db, "submissions"), (snap) => {
  submissionsMap = {};
  snap.forEach(d => {
    const data = d.data();
    submissionsMap[data.title || data.text] = data.submittedBy;
  });
  tagCards();
});

// Only re-check DOM (0 Firestore reads!)
setInterval(tagCards, 2500);

window.R24Social.sync();
