const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const avatarUrl = atob("aHR0cHM6Ly9hcGkuZGljZWJlYXIuY29tLzcueC9pbml0aWFscy9zdmc/c2VlZD0=");
const { getApp } = await import(base + "firebase-app.js");
const { getAuth } = await import(base + "firebase-auth.js");
const { getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, query, orderBy, onSnapshot, arrayUnion, arrayRemove } = await import(base + "firebase-firestore.js");

const app = getApp();
const auth = getAuth(app);
const db = getFirestore(app);

let allUsersCache = [];
let chatUnsub = null;
let pendingChatImg = null;

const nav = document.getElementById('mainNav');
if (nav) {
  const commBtn = document.createElement('button');
  commBtn.className = 'copy-btn';
  commBtn.innerText = 'Readers & Groups';
  commBtn.onclick = openCommunityModal;
  nav.insertBefore(commBtn, document.getElementById('navControls'));
}

const profModalBox = document.querySelector('#profileModal .modal-box');
if (profModalBox) {
  const extraFields = document.createElement('div');
  extraFields.innerHTML = `
    <div style="text-align:center; margin-bottom:0.8rem;">
      <img id="profAvatarPreview" src="${avatarUrl}R24" style="width:68px; height:68px; border-radius:50%; object-fit:cover; border:2px solid #D92B2B;">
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
    compressImageFile(file, 150, 0.75, (dataUrl) => {
      document.getElementById('profPhotoUrl').value = dataUrl;
      document.getElementById('profAvatarPreview').src = dataUrl;
    });
  };
}

function compressImageFile(file, maxW, quality, cb) {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const scale = img.width > maxW ? (maxW / img.width) : 1;
      const canvas = document.createElement('canvas');
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      cb(canvas.toDataURL('image/jpeg', quality));
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}
const socialRoot = document.createElement('div');
socialRoot.innerHTML = `
  <div class="modal-overlay" id="commModal">
    <div class="modal-box" style="max-width:540px;">
      <span class="close-modal" onclick="document.getElementById('commModal').style.display='none'">&times;</span>
      <div style="display:flex; gap:0.5rem; margin-bottom:0.9rem; border-bottom:1px solid var(--border-soft); padding-bottom:0.6rem;">
        <button type="button" class="btn" id="tabReadersBtn" style="flex:1;">Find Readers</button>
        <button type="button" class="btn btn-outline" id="tabGroupsBtn" style="flex:1;">Study Groups</button>
      </div>
      <div id="readersTabBody">
        <div class="form-group"><input type="text" id="userSearchInput" placeholder="Search by @username or name..."></div>
        <div id="userListContainer" style="max-height:340px; overflow-y:auto;">Loading users...</div>
      </div>
      <div id="groupsTabBody" style="display:none;">
        <div style="background:var(--bg-body); padding:0.75rem; border-radius:12px; border:1px solid var(--border-soft); margin-bottom:0.8rem;">
          <div style="font-size:0.8rem; font-weight:700; margin-bottom:0.4rem; color:var(--brand-red);">+ Create New Study Group</div>
          <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
            <input type="text" id="newGroupName" placeholder="Group Name (e.g. SSC CGL 2026)" style="flex:1; min-width:160px; padding:0.5rem; border-radius:8px; border:1px solid var(--border-soft);">
            <input type="text" id="newGroupTopic" placeholder="Subject / Exam" style="width:130px; padding:0.5rem; border-radius:8px; border:1px solid var(--border-soft);">
            <button type="button" class="btn" id="createGroupBtn" style="padding:0.5rem 0.9rem;">Create</button>
          </div>
        </div>
        <div id="groupListContainer" style="max-height:290px; overflow-y:auto;">Loading study groups...</div>
      </div>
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
    <div class="modal-box" style="max-width:480px; padding:1.2rem;">
      <span class="close-modal" onclick="closeChatModal()">&times;</span>
      <div id="chatHeader" style="color:var(--brand-red); font-weight:700; margin-bottom:0.6rem;">Chat</div>
      <div id="chatMessages" style="height:290px; overflow-y:auto; background:var(--bg-body); border:1px solid var(--border-soft); border-radius:12px; padding:0.8rem; margin-bottom:0.55rem; display:flex; flex-direction:column; gap:0.55rem;"></div>
      <div id="chatReplyBar" style="display:none; justify-content:space-between; align-items:center; background:#EEF2FF; border-left:3px solid #1D3B8B; padding:0.35rem 0.65rem; border-radius:8px; margin-bottom:0.45rem; font-size:0.76rem; color:#1D3B8B;"></div>
      <div id="chatImgPreview" style="display:none; justify-content:space-between; align-items:center; background:#DCFCE7; padding:0.35rem 0.65rem; border-radius:8px; margin-bottom:0.45rem; font-size:0.76rem; color:#166534;">
        <span>Image ready to send</span>
        <button type="button" id="cancelChatImgBtn" style="background:none;border:none;color:#DC2626;font-weight:700;cursor:pointer;">Remove</button>
      </div>
      <div style="display:flex; gap:0.45rem; align-items:center;">
        <label for="chatImgFile" class="copy-btn" style="padding:0.58rem 0.75rem; cursor:pointer; margin:0; font-weight:700;">Photo</label>
        <input type="file" id="chatImgFile" accept="image/*" style="display:none;">
        <input type="text" id="chatInput" placeholder="Write a message..." style="flex:1; padding:0.6rem; border-radius:8px; border:1px solid var(--border-soft); background:var(--bg-body); color:var(--text-main);">
        <button class="btn" id="sendChatBtn">Send</button>
      </div>
    </div>
  </div>

  <div class="modal-overlay" id="imgViewerModal">
    <div class="modal-box" style="max-width:520px; text-align:center;">
      <span class="close-modal" onclick="document.getElementById('imgViewerModal').style.display='none'">&times;</span>
      <img id="fullChatImg" src="" style="max-width:100%; max-height:65vh; border-radius:10px; margin-bottom:0.8rem;">
      <div><a id="downloadChatImgBtn" href="" download="read24x7-study-note.jpg" class="btn" style="text-decoration:none; display:inline-block;">Download Image</a></div>
    </div>
  </div>
`;
document.body.appendChild(socialRoot);
async function refreshUsersCache() {
  const snap = await getDocs(collection(db, "users"));
  allUsersCache = [];
  snap.forEach(d => allUsersCache.push({ uid: d.id, ...d.data() }));
}

document.getElementById('chatImgFile').onchange = (e) => {
  const file = e.target.files[0]; if (!file) return;
  compressImageFile(file, 650, 0.72, (dataUrl) => {
    pendingChatImg = dataUrl;
    document.getElementById('chatImgPreview').style.display = 'flex';
  });
};
document.getElementById('cancelChatImgBtn').onclick = () => {
  pendingChatImg = null;
  document.getElementById('chatImgFile').value = '';
  document.getElementById('chatImgPreview').style.display = 'none';
};

document.addEventListener('click', async (e) => {
  if (e.target.id === 'openProfileBtn' && auth.currentUser) {
    const snap = await getDoc(doc(db, "users", auth.currentUser.uid));
    if (snap.exists()) {
      const d = snap.data();
      document.getElementById('profPhotoUrl').value = d.photoURL || '';
      document.getElementById('profDob').value = d.dob || '';
      document.getElementById('profAvatarPreview').src = d.photoURL || (avatarUrl + (d.username || 'R24'));
    }
  }
  if (e.target.id === 'saveProfileBtn' && auth.currentUser) {
    const photoURL = document.getElementById('profPhotoUrl').value.trim();
    const dob = document.getElementById('profDob').value;
    await setDoc(doc(db, "users", auth.currentUser.uid), { photoURL, dob }, { merge: true });
    refreshUsersCache();
  }
  if (e.target.dataset.viewUser) openPublicProfile(e.target.dataset.viewUser);
  if (e.target.dataset.viewImg) {
    document.getElementById('fullChatImg').src = e.target.dataset.viewImg;
    document.getElementById('downloadChatImgBtn').href = e.target.dataset.viewImg;
    document.getElementById('imgViewerModal').style.display = 'flex';
  }
});

async function attachUploaderBadges() {
  const snap = await getDocs(collection(db, "submissions"));
  const subMap = {};
  snap.forEach(d => { subMap[d.data().title || d.data().text] = d.data().submittedBy; });
  document.querySelectorAll('.book-card, .quote-card').forEach(card => {
    if (card.querySelector('.uploader-tag')) return;
    const keyEl = card.querySelector('.book-title') || card.querySelector('.quote-text');
    if (!keyEl) return;
    const uploader = subMap[keyEl.innerText.replace(/^"|"$/g, '')];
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
  loadStudyGroups();
}

document.getElementById('tabReadersBtn').onclick = () => {
  document.getElementById('readersTabBody').style.display = 'block';
  document.getElementById('groupsTabBody').style.display = 'none';
  document.getElementById('tabReadersBtn').className = 'btn';
  document.getElementById('tabGroupsBtn').className = 'btn btn-outline';
};
document.getElementById('tabGroupsBtn').onclick = () => {
  document.getElementById('readersTabBody').style.display = 'none';
  document.getElementById('groupsTabBody').style.display = 'block';
  document.getElementById('tabReadersBtn').className = 'btn btn-outline';
  document.getElementById('tabGroupsBtn').className = 'btn';
  loadStudyGroups();
};

document.getElementById('userSearchInput').oninput = (e) => renderUserDirectory(e.target.value.toLowerCase());

function renderUserDirectory(q) {
  const list = allUsersCache.filter(u => (u.username && u.username.toLowerCase().includes(q)) || (u.displayName && u.displayName.toLowerCase().includes(q)));
  document.getElementById('userListContainer').innerHTML = list.length ? list.map(u => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:0.65rem; border-bottom:1px solid var(--border-soft);">
      <div style="display:flex; align-items:center; gap:0.7rem;">
        <img src="${u.photoURL || (avatarUrl + (u.username || 'U'))}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;">
        <div><div style="font-weight:700; font-size:0.88rem;">${u.displayName || 'Reader'}</div><div style="font-size:0.76rem; color:var(--brand-red);">@${u.username || 'user'}</div></div>
      </div>
      <button class="copy-btn" data-view-user="${u.username}">View Profile</button>
    </div>`).join('') : '<p style="text-align:center; color:var(--text-muted); padding:1rem;">No users found.</p>';
}

document.getElementById('createGroupBtn').onclick = async () => {
  const me = auth.currentUser;
  if (!me) return alert("Please Sign In first to create a Study Group!");
  const name = document.getElementById('newGroupName').value.trim();
  const topic = document.getElementById('newGroupTopic').value.trim() || "General Study";
  if (!name) return alert("Enter a group name!");
  const myProf = allUsersCache.find(u => u.uid === me.uid);
  await addDoc(collection(db, "study_groups"), {
    name, topic, createdBy: myProf?.username || me.email.split('@')[0],
    members: [me.uid], createdAt: Date.now()
  });
  document.getElementById('newGroupName').value = '';
  document.getElementById('newGroupTopic').value = '';
  loadStudyGroups();
};

async function loadStudyGroups() {
  const box = document.getElementById('groupListContainer');
  if (!auth.currentUser) return box.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:1rem;">Please Sign In to join or view Study Groups.</p>';
  const snap = await getDocs(collection(db, "study_groups"));
  if (snap.empty) return box.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:1rem;">No study groups yet. Create the first one above!</p>';
  let html = '';
  snap.forEach(d => {
    const g = d.data(), count = (g.members || []).length;
    html += `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:0.7rem; border-bottom:1px solid var(--border-soft);">
        <div>
          <div style="font-weight:700; font-size:0.9rem;">${g.name}</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">${g.topic} • ${count} member(s) • By @${g.createdBy}</div>
        </div>
        <button class="btn" style="padding:0.35rem 0.8rem; font-size:0.78rem;" data-open-group="${d.id}" data-group-name="${encodeURIComponent(g.name)}">Open Group</button>
      </div>`;
  });
  box.innerHTML = html;
  box.querySelectorAll('[data-open-group]').forEach(btn => {
    btn.onclick = async () => {
      const gid = btn.dataset.openGroup, gname = decodeURIComponent(btn.dataset.groupName);
      await updateDoc(doc(db, "study_groups", gid), { members: arrayUnion(auth.currentUser.uid) });
      document.getElementById('commModal').style.display = 'none';
      openChatRoom(collection(db, "study_groups", gid, "messages"), `Group: ${gname}`, true);
    };
  });
}
async function openPublicProfile(handle) {
  await refreshUsersCache();
  const target = allUsersCache.find(u => u.username && u.username.toLowerCase() === handle.toLowerCase());
  if (!target) return alert("User profile not found!");
  const me = auth.currentUser, followers = target.followers || [], following = target.following || [], isFollowing = me && followers.includes(me.uid);

  document.getElementById('pubAvatar').src = target.photoURL || (avatarUrl + target.username);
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
    mBtn.onclick = () => {
      document.getElementById('publicUserModal').style.display = 'none';
      const chatId = [me.uid, target.uid].sort().join('_');
      openChatRoom(collection(db, "chats", chatId, "messages"), `Chat with @${target.username}`, false);
    };
  }
  document.getElementById('publicUserModal').style.display = 'flex';
}

function openChatRoom(msgCol, titleText, isGroup) {
  const me = auth.currentUser;
  if (!me) return alert("Please login first!");
  let replyToText = null;
  document.getElementById('cancelChatImgBtn').click();

  const clearHtml = !isGroup ? `<button type="button" id="clearAllChatBtn" class="copy-btn" style="background:#FEE2E2; color:#DC2626; font-size:0.72rem;">Clear Chat</button>` : '';
  document.getElementById('chatHeader').innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center; width:100%; padding-right:22px;"><span>${titleText}</span>${clearHtml}</div>`;

  const replyBar = document.getElementById('chatReplyBar'), chatInputEl = document.getElementById('chatInput');
  replyBar.style.display = 'none';

  const setReply = (txt) => {
    replyToText = txt.slice(0, 60);
    replyBar.style.display = 'flex';
    replyBar.innerHTML = `<span>Replying: <em>"${replyToText}"</em></span><button type="button" id="cancelReplyBtn" style="background:none;border:none;color:#EF4444;font-weight:700;cursor:pointer;">&times;</button>`;
    document.getElementById('cancelReplyBtn').onclick = () => { replyToText = null; replyBar.style.display = 'none'; };
    chatInputEl.focus();
  };

  document.getElementById('chatModal').style.display = 'flex';
  if (chatUnsub) chatUnsub();

  chatUnsub = onSnapshot(query(msgCol, orderBy("createdAt", "asc")), (snap) => {
    const box = document.getElementById('chatMessages');
    box.innerHTML = snap.empty ? '<p style="font-size:0.8rem; color:var(--text-muted); text-align:center;">No messages yet. Share notes, photos, or doubts!</p>' : '';
    snap.forEach(d => {
      const m = d.data(), isMine = m.sender === me.uid;
      const wrap = document.createElement('div');
      wrap.style.cssText = `align-self:${isMine ? 'flex-end' : 'flex-start'}; max-width:82%; transition:transform 0.18s; touch-action:pan-y;`;
      const bubble = document.createElement('div');
      bubble.style.cssText = `background:${isMine ? '#D92B2B' : 'var(--bg-card)'}; color:${isMine ? '#fff' : 'var(--text-main)'}; padding:0.5rem 0.8rem; border-radius:12px; font-size:0.84rem; border:1px solid var(--border-soft);`;

      const senderTag = (isGroup && !isMine) ? `<div style="font-size:0.7rem; font-weight:700; color:#1D3B8B; margin-bottom:2px;">@${m.senderName || 'Student'}</div>` : '';
      const replyTag = m.replyTo ? `<div style="font-size:0.72rem; opacity:0.85; background:rgba(0,0,0,0.12); padding:3px 6px; border-radius:6px; margin-bottom:4px; border-left:2px solid #FACC15;">&#8617; ${m.replyTo}</div>` : '';
      const imgTag = m.image ? `<img src="${m.image}" data-view-img="${m.image}" style="max-width:100%; max-height:170px; border-radius:8px; display:block; margin-bottom:4px; cursor:pointer;">` : '';
      const txtTag = m.text ? `<div>${m.text}</div>` : '';
      const saveBtn = m.image ? `<button type="button" data-view-img="${m.image}" style="background:none;border:none;color:inherit;cursor:pointer;text-decoration:underline;">View/Save</button>` : '';
      const delBtnHtml = isMine ? `<button type="button" class="msg-del-btn" style="background:none;border:none;color:#FDE047;cursor:pointer;text-decoration:underline;">Del</button>` : '';

      bubble.innerHTML = `${senderTag}${replyTag}${imgTag}${txtTag}<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:4px; font-size:0.68rem; opacity:0.85;">${saveBtn}<button type="button" class="msg-reply-btn" style="background:none;border:none;color:inherit;cursor:pointer;text-decoration:underline;">Reply</button>${delBtnHtml}</div>`;

      let startX = 0;
      wrap.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
      wrap.addEventListener('touchend', (e) => { if (e.changedTouches[0].clientX - startX > 45) setReply(m.text || '[Photo]'); });
      bubble.querySelector('.msg-reply-btn').onclick = () => setReply(m.text || '[Photo]');
      const delBtn = bubble.querySelector('.msg-del-btn');
      if (delBtn) delBtn.onclick = () => deleteDoc(doc(msgCol, d.id));

      wrap.appendChild(bubble);
      box.appendChild(wrap);
    });
    box.scrollTop = box.scrollHeight;

    const clearBtn = document.getElementById('clearAllChatBtn');
    if (clearBtn) clearBtn.onclick = () => { if (!snap.empty && confirm("Delete all messages?")) snap.forEach(it => deleteDoc(doc(msgCol, it.id))); };
  });

  document.getElementById('sendChatBtn').onclick = async () => {
    const txt = chatInputEl.value.trim();
    if (!txt && !pendingChatImg) return;
    const myProf = allUsersCache.find(u => u.uid === me.uid);
    const payload = { sender: me.uid, senderName: myProf?.username || me.email.split('@')[0], text: txt, createdAt: Date.now() };
    if (pendingChatImg) { payload.image = pendingChatImg; document.getElementById('cancelChatImgBtn').click(); }
    if (replyToText) { payload.replyTo = replyToText; replyToText = null; replyBar.style.display = 'none'; }
    chatInputEl.value = '';
    await addDoc(msgCol, payload);
  };
}

window.closeChatModal = () => { if (chatUnsub) chatUnsub(); document.getElementById('chatModal').style.display = 'none'; };
refreshUsersCache();
