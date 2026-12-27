const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const { getApp } = await import(base + "firebase-app.js");
const { getAuth } = await import(base + "firebase-auth.js");
const { getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, query, orderBy, onSnapshot, arrayUnion, arrayRemove } = await import(base + "firebase-firestore.js");

const app = getApp();
const auth = getAuth(app);
const db = getFirestore(app);

let allUsersCache = [];
let chatUnsub = null;

// Add "Find Readers & Chat" button in Navbar
const nav = document.getElementById('mainNav');
if (nav) {
  const commBtn = document.createElement('button');
  commBtn.className = 'copy-btn';
  commBtn.innerText = 'Find Readers & Chat';
  commBtn.onclick = openCommunityModal;
  nav.insertBefore(commBtn, document.getElementById('navControls'));
}

// Add Profile Photo & DOB inside My Profile Modal
const profModalBox = document.querySelector('#profileModal .modal-box');
if (profModalBox) {
  const extraFields = document.createElement('div');
  extraFields.innerHTML = `
    <div style="text-align:center; margin-bottom:0.8rem;">
      <img id="profAvatarPreview" src="https://dicebear.com" style="width:68px; height:68px; border-radius:50%; object-fit:cover; border:2px solid #D92B2B;">
    </div>
    <div class="form-group"><label>Profile Photo (Choose Image or Paste URL)</label>
      <input type="file" id="profPhotoFile" accept="image/*" style="margin-bottom:0.4rem;">
      <input type="url" id="profPhotoUrl" placeholder="Or paste image link">
    </div>
    <div class="form-group"><label>Date of Birth (DOB)</label><input type="date" id="profDob"></div>
  `;
  profModalBox.insertBefore(extraFields, profModalBox.querySelector('.form-group'));

  document.getElementById('profPhotoFile').onchange = (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 140; canvas.height = 140;
        canvas.getContext('2d').drawImage(img, 0, 0, 140, 140);
        const compressed = canvas.toDataURL('image/jpeg', 0.75);
        document.getElementById('profPhotoUrl').value = compressed;
        document.getElementById('profAvatarPreview').src = compressed;
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };
}
const socialRoot = document.createElement('div');
socialRoot.innerHTML = `
  <div class="modal-overlay" id="commModal">
    <div class="modal-box" style="max-width:520px;">
      <span class="close-modal" onclick="document.getElementById('commModal').style.display='none'">&times;</span>
      <h3 style="color:var(--brand-red); margin-bottom:0.7rem;">Discover Readers &amp; Creators</h3>
      <div class="form-group"><input type="text" id="userSearchInput" placeholder="Search by @username or name..."></div>
      <div id="userListContainer" style="max-height:360px; overflow-y:auto;">Loading users...</div>
    </div>
  </div>

  <div class="modal-overlay" id="publicUserModal">
    <div class="modal-box" style="text-align:center;">
      <span class="close-modal" onclick="document.getElementById('publicUserModal').style.display='none'">&times;</span>
      <img id="pubAvatar" src="" style="width:76px; height:76px; border-radius:50%; object-fit:cover; border:3px solid #D92B2B; margin-bottom:0.5rem;">
      <h3 id="pubName" style="margin-bottom:0.1rem;">Name</h3>
      <p id="pubHandle" style="color:var(--brand-red); font-weight:700; font-size:0.85rem; margin-bottom:0.4rem;">@username</p>
      <p id="pubBio" style="font-size:0.82rem; color:var(--text-muted); margin-bottom:0.3rem;"></p>
      <p id="pubDob" style="font-size:0.76rem; color:var(--text-muted); margin-bottom:0.8rem;"></p>
      <div style="display:flex; justify-content:center; gap:1.5rem; margin-bottom:1rem; font-size:0.85rem;">
        <div><strong id="pubFollowers">0</strong><br><span style="color:var(--text-muted);">Followers</span></div>
        <div><strong id="pubFollowing">0</strong><br><span style="color:var(--text-muted);">Following</span></div>
      </div>
      <div style="display:flex; gap:0.6rem; justify-content:center;">
        <button class="btn" id="pubFollowBtn">Follow</button>
        <button class="btn btn-outline" id="pubMsgBtn">Message</button>
      </div>
    </div>
  </div>

  <div class="modal-overlay" id="chatModal">
    <div class="modal-box" style="max-width:460px;">
      <span class="close-modal" onclick="closeChatModal()">&times;</span>
      <h3 id="chatHeader" style="color:var(--brand-red); margin-bottom:0.6rem;">Direct Chat</h3>
      <div id="chatMessages" style="height:280px; overflow-y:auto; background:var(--bg-body); border:1px solid var(--border-soft); border-radius:12px; padding:0.8rem; margin-bottom:0.8rem; display:flex; flex-direction:column; gap:0.5rem;"></div>
      <div style="display:flex; gap:0.5rem;">
        <input type="text" id="chatInput" placeholder="Write a message..." style="flex:1; padding:0.6rem; border-radius:8px; border:1px solid var(--border-soft); background:var(--bg-body); color:var(--text-main);">
        <button class="btn" id="sendChatBtn">Send</button>
      </div>
    </div>
  </div>
`;
document.body.appendChild(socialRoot);

async function refreshUsersCache() {
  const snap = await getDocs(collection(db, "users"));
  allUsersCache = [];
  snap.forEach(d => allUsersCache.push({ uid: d.id, ...d.data() }));
}

document.addEventListener('click', async (e) => {
  if (e.target.id === 'openProfileBtn' && auth.currentUser) {
    const snap = await getDoc(doc(db, "users", auth.currentUser.uid));
    if (snap.exists()) {
      const d = snap.data();
      document.getElementById('profPhotoUrl').value = d.photoURL || '';
      document.getElementById('profDob').value = d.dob || '';
      document.getElementById('profAvatarPreview').src = d.photoURL || `https://dicebear.com{d.username || 'R24'}`;
    }
  }
  if (e.target.id === 'saveProfileBtn' && auth.currentUser) {
    const photoURL = document.getElementById('profPhotoUrl').value.trim();
    const dob = document.getElementById('profDob').value;
    await setDoc(doc(db, "users", auth.currentUser.uid), { photoURL, dob }, { merge: true });
    refreshUsersCache();
  }
  if (e.target.dataset.viewUser) openPublicProfile(e.target.dataset.viewUser);
});
async function attachUploaderBadges() {
  const snap = await getDocs(collection(db, "submissions"));
  const subMap = {};
  snap.forEach(d => { subMap[d.data().title || d.data().text] = d.data().submittedBy; });

  document.querySelectorAll('.book-card, .quote-card').forEach(card => {
    if (card.querySelector('.uploader-tag')) return;
    const keyEl = card.querySelector('.book-title') || card.querySelector('.quote-text');
    if (!keyEl) return;
    const rawKey = keyEl.innerText.replace(/^"|"$/g, '');
    const uploader = subMap[rawKey];
    if (uploader && uploader.startsWith('@')) {
      const handle = uploader.slice(1);
      const tag = document.createElement('div');
      tag.className = 'uploader-tag';
      tag.style.cssText = 'font-size:0.75rem; margin-bottom:0.5rem; color:var(--text-muted);';
      tag.innerHTML = `Uploaded by <button type="button" data-view-user="${handle}" style="background:none;border:none;color:#1D3B8B;font-weight:700;cursor:pointer;text-decoration:underline;">@${handle}</button>`;
      card.firstElementChild.appendChild(tag);
    }
  });
}
setInterval(attachUploaderBadges, 2000);

async function openCommunityModal() {
  await refreshUsersCache();
  document.getElementById('commModal').style.display = 'flex';
  renderUserDirectory('');
}
document.getElementById('userSearchInput').oninput = (e) => renderUserDirectory(e.target.value.toLowerCase());

function renderUserDirectory(q) {
  const list = allUsersCache.filter(u => (u.username && u.username.toLowerCase().includes(q)) || (u.displayName && u.displayName.toLowerCase().includes(q)));
  document.getElementById('userListContainer').innerHTML = list.length ? list.map(u => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:0.7rem; border-bottom:1px solid var(--border-soft);">
      <div style="display:flex; align-items:center; gap:0.7rem;">
        <img src="${u.photoURL || 'https://dicebear.com' + (u.username||'U')}" style="width:42px; height:42px; border-radius:50%; object-fit:cover;">
        <div><div style="font-weight:700; font-size:0.9rem;">${u.displayName || 'Reader'}</div><div style="font-size:0.78rem; color:var(--brand-red);">@${u.username || 'user'}</div></div>
      </div>
      <button class="copy-btn" data-view-user="${u.username}">View Profile</button>
    </div>`).join('') : '<p style="text-align:center; color:var(--text-muted); padding:1rem;">No users found.</p>';
}

async function openPublicProfile(handle) {
  await refreshUsersCache();
  const target = allUsersCache.find(u => u.username && u.username.toLowerCase() === handle.toLowerCase());
  if (!target) return alert("User profile not found!");

  const me = auth.currentUser;
  const followers = target.followers || [], following = target.following || [];
  const isFollowing = me && followers.includes(me.uid);

  document.getElementById('pubAvatar').src = target.photoURL || `https://dicebear.com{target.username}`;
  document.getElementById('pubName').innerText = target.displayName || target.username;
  document.getElementById('pubHandle').innerText = `@${target.username}`;
  document.getElementById('pubBio').innerText = target.examTarget || 'Read24x7 Member';
  document.getElementById('pubDob').innerText = target.dob ? `DOB: ${target.dob}` : '';
  document.getElementById('pubFollowers').innerText = followers.length;
  document.getElementById('pubFollowing').innerText = following.length;

  const fBtn = document.getElementById('pubFollowBtn'), mBtn = document.getElementById('pubMsgBtn');
  if (!me || me.uid === target.uid) { fBtn.style.display = 'none'; mBtn.style.display = 'none'; }
  else {
    fBtn.style.display = 'inline-block'; mBtn.style.display = 'inline-block';
    fBtn.innerText = isFollowing ? 'Unfollow' : 'Follow';
    fBtn.onclick = async () => {
      await updateDoc(doc(db, "users", target.uid), { followers: isFollowing ? arrayRemove(me.uid) : arrayUnion(me.uid) });
      await updateDoc(doc(db, "users", me.uid), { following: isFollowing ? arrayRemove(target.uid) : arrayUnion(target.uid) });
      openPublicProfile(handle);
    };
    mBtn.onclick = () => { document.getElementById('publicUserModal').style.display = 'none'; openDirectChat(target); };
  }
  document.getElementById('publicUserModal').style.display = 'flex';
}

function openDirectChat(target) {
  const me = auth.currentUser;
  if (!me) return alert("Please login first to chat!");
  const chatId = [me.uid, target.uid].sort().join('_');
  let replyToText = null;

  const headerEl = document.getElementById('chatHeader');
  headerEl.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; width:100%; padding-right:22px;">
      <span>Chat with @${target.username}</span>
      <button type="button" id="clearAllChatBtn" class="copy-btn" style="background:#FEE2E2; color:#DC2626; font-size:0.72rem;">Clear Chat</button>
    </div>
  `;

  // Inject Reply Preview Bar above chatInput if not present
  const chatInputEl = document.getElementById('chatInput');
  let replyBar = document.getElementById('chatReplyBar');
  if (!replyBar) {
    replyBar = document.createElement('div');
    replyBar.id = 'chatReplyBar';
    replyBar.style.cssText = 'display:none; justify-content:space-between; align-items:center; background:#EEF2FF; border-left:3px solid #1D3B8B; padding:0.35rem 0.65rem; border-radius:8px; margin-bottom:0.45rem; font-size:0.76rem; color:#1D3B8B;';
    chatInputEl.parentElement.parentElement.insertBefore(replyBar, chatInputEl.parentElement);
  }
  replyBar.style.display = 'none';

  const setReply = (txt) => {
    replyToText = txt.slice(0, 65);
    replyBar.style.display = 'flex';
    replyBar.innerHTML = `<span>Replying to: <em>"${replyToText}"</em></span><button type="button" id="cancelReplyBtn" style="background:none;border:none;color:#EF4444;font-weight:700;cursor:pointer;">&times;</button>`;
    document.getElementById('cancelReplyBtn').onclick = () => { replyToText = null; replyBar.style.display = 'none'; };
    chatInputEl.focus();
  };

  document.getElementById('chatModal').style.display = 'flex';
  if (chatUnsub) chatUnsub();

  const msgCol = collection(db, "chats", chatId, "messages");
  const q = query(msgCol, orderBy("createdAt", "asc"));

  chatUnsub = onSnapshot(q, async (snap) => {
    const box = document.getElementById('chatMessages');
    box.innerHTML = snap.empty ? '<p style="font-size:0.8rem; color:var(--text-muted); text-align:center;">Say hi! Swipe right on any message to reply.</p>' : '';

    snap.forEach(d => {
      const m = d.data(), isMine = m.sender === me.uid;
      const wrap = document.createElement('div');
      wrap.style.cssText = `align-self:${isMine?'flex-end':'flex-start'}; max-width:80%; transition:transform 0.18s ease; touch-action:pan-y;`;

      const bubble = document.createElement('div');
      bubble.style.cssText = `background:${isMine?'#D92B2B':'var(--bg-card)'}; color:${isMine?'#fff':'var(--text-main)'}; padding:0.5rem 0.8rem; border-radius:12px; font-size:0.84rem; border:1px solid var(--border-soft);`;
      bubble.innerHTML = `
        ${m.replyTo ? `<div style="font-size:0.72rem; opacity:0.85; background:rgba(0,0,0,0.12); padding:3px 6px; border-radius:6px; margin-bottom:4px; border-left:2px solid #FACC15;">&#8617; ${m.replyTo}</div>` : ''}
        <div>${m.text}</div>
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:4px; font-size:0.68rem; opacity:0.85;">
          <button type="button" class="msg-reply-btn" style="background:none;border:none;color:inherit;cursor:pointer;text-decoration:underline;">Reply</button>
          ${isMine ? `<button type="button" class="msg-del-btn" style="background:none;border:none;color:#FDE047;cursor:pointer;text-decoration:underline;">Del</button>` : ''}
        </div>
      `;

      // Touch Swipe-to-Reply gesture for mobile
      let startX = 0;
      wrap.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
      wrap.addEventListener('touchmove', (e) => {
        const diff = e.touches[0].clientX - startX;
        if (diff > 10 && diff < 75) wrap.style.transform = `translateX(${diff}px)`;
      }, { passive: true });
      wrap.addEventListener('touchend', (e) => {
        const diff = e.changedTouches[0].clientX - startX;
        wrap.style.transform = 'translateX(0px)';
        if (diff > 45) setReply(m.text);
      });

      bubble.querySelector('.msg-reply-btn').onclick = () => setReply(m.text);
      const delBtn = bubble.querySelector('.msg-del-btn');
      if (delBtn) {
        delBtn.onclick = async () => {
          const { deleteDoc } = await import(base + "firebase-firestore.js");
          await deleteDoc(doc(db, "chats", chatId, "messages", d.id));
        };
      }

      wrap.appendChild(bubble);
      box.appendChild(wrap);
    });
    box.scrollTop = box.scrollHeight;

    document.getElementById('clearAllChatBtn').onclick = async () => {
      if (snap.empty || !confirm("Delete all messages in this chat?")) return;
      const { deleteDoc } = await import(base + "firebase-firestore.js");
      snap.forEach(item => deleteDoc(doc(db, "chats", chatId, "messages", item.id)));
    };
  });

  document.getElementById('sendChatBtn').onclick = async () => {
    const txt = chatInputEl.value.trim();
    if (!txt) return;
    chatInputEl.value = '';
    const payload = { sender: me.uid, text: txt, createdAt: Date.now() };
    if (replyToText) { payload.replyTo = replyToText; replyToText = null; replyBar.style.display = 'none'; }
    await addDoc(msgCol, payload);
  };
}

window.closeChatModal = () => { if (chatUnsub) chatUnsub(); document.getElementById('chatModal').style.display = 'none'; };
refreshUsersCache();
