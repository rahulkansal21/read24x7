const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const avatarUrl = atob("aHR0cHM6Ly9hcGkuZGljZWJlYXIuY29tLzcueC9pbml0aWFscy9zdmc/c2VlZD0=");
const SITE_ADMIN_EMAIL = atob("cmFodWxrYW5zYWw0OTU2QGdtYWlsLmNvbQ==");

const { getApp } = await import(base + "firebase-app.js");
const { getAuth, onAuthStateChanged } = await import(base + "firebase-auth.js");
const { getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, query, orderBy, onSnapshot, arrayUnion, arrayRemove } = await import(base + "firebase-firestore.js");

const app = getApp();
const auth = getAuth(app);
const db = getFirestore(app);

let allUsersCache = [];
let allGroupsCache = [];
let chatUnsub = null;
let pendingFile = null;
let activeRoomMeta = null;

function isSiteAdmin(user) {
  return Boolean(user && user.email && user.email.toLowerCase() === SITE_ADMIN_EMAIL.toLowerCase());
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

// Navbar Button for Full-Screen Instagram-Style Messenger
const nav = document.getElementById('mainNav');
if (nav) {
  const msgNavBtn = document.createElement('button');
  msgNavBtn.className = 'btn';
  msgNavBtn.style.cssText = 'background:linear-gradient(135deg,#E1306C,#C13584); padding:0.42rem 0.85rem; font-size:0.8rem;';
  msgNavBtn.innerText = 'Messages & Groups';
  msgNavBtn.onclick = openFullMessenger;
  nav.insertBefore(msgNavBtn, document.getElementById('navControls'));
}

// Add Photo & DOB to Profile Modal
const profModalBox = document.querySelector('#profileModal .modal-box');
if (profModalBox) {
  const extraFields = document.createElement('div');
  extraFields.innerHTML = `
    <div style="text-align:center; margin-bottom:0.8rem;">
      <img id="profAvatarPreview" src="${avatarUrl}R24" style="width:68px; height:68px; border-radius:50%; object-fit:cover; border:2px solid #D92B2B;">
    </div>
    <div class="form-group"><label>Profile Photo (Gallery or URL)</label>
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
// Inject Full-Screen Instagram-Style Messenger Layout & Modals
const igStyle = document.createElement('style');
igStyle.innerHTML = `
  #igMessengerPage { display:none; position:fixed; inset:0; z-index:260; background:var(--bg-body); color:var(--text-main); flex-direction:column; }
  .ig-topbar { display:flex; justify-content:space-between; align-items:center; padding:0.75rem 1.1rem; background:var(--bg-card); border-bottom:1px solid var(--border-soft); gap:0.5rem; }
  .ig-shell { display:flex; flex:1; overflow:hidden; max-width:1200px; width:100%; margin:0 auto; background:var(--bg-card); border-left:1px solid var(--border-soft); border-right:1px solid var(--border-soft); }
  .ig-sidebar { width:340px; border-right:1px solid var(--border-soft); display:flex; flex-direction:column; background:var(--bg-card); }
  .ig-chatpane { flex:1; display:flex; flex-direction:column; background:var(--bg-body); position:relative; }
  .ig-tabs { display:flex; border-bottom:1px solid var(--border-soft); }
  .ig-tab { flex:1; padding:0.65rem; background:none; border:none; border-bottom:2.5px solid transparent; font-family:'Poppins',sans-serif; font-weight:600; font-size:0.8rem; color:var(--text-muted); cursor:pointer; }
  .ig-tab.active { color:#E1306C; border-bottom-color:#E1306C; }
  .ig-item { display:flex; align-items:center; justify-content:space-between; gap:0.65rem; padding:0.75rem 0.9rem; border-bottom:1px solid var(--border-soft); cursor:pointer; transition:0.15s; }
  .ig-item:hover { background:var(--bg-body); }
  .msg-menu-box { position:absolute; right:0; top:22px; background:var(--bg-card); color:var(--text-main); border:1px solid var(--border-soft); border-radius:8px; box-shadow:0 6px 18px rgba(0,0,0,0.18); z-index:30; min-width:110px; overflow:hidden; }
  .msg-menu-box button { display:block; width:100%; text-align:left; padding:0.45rem 0.75rem; background:none; border:none; color:inherit; font-size:0.78rem; cursor:pointer; font-family:'Poppins',sans-serif; }
  .msg-menu-box button:hover { background:var(--bg-body); }
  @media (max-width: 768px) {
    .ig-sidebar { width:100%; }
    .ig-chatpane { display:none; width:100%; }
    #igMessengerPage.chat-active .ig-sidebar { display:none; }
    #igMessengerPage.chat-active .ig-chatpane { display:flex; }
  }
`;
document.head.appendChild(igStyle);

const socialRoot = document.createElement('div');
socialRoot.innerHTML = `
  <div id="igMessengerPage">
    <div class="ig-topbar">
      <div style="display:flex; align-items:center; gap:0.6rem;">
        <button type="button" class="copy-btn" id="exitIgBtn">&larr; Home</button>
        <strong style="font-size:1rem;">Read24x7 Direct</strong>
      </div>
      <div style="display:flex; gap:0.45rem; align-items:center;">
        <button type="button" class="btn" id="openNewGrpModalBtn" style="padding:0.4rem 0.8rem; font-size:0.78rem;">+ New Group</button>
        <button type="button" class="copy-btn" onclick="document.getElementById('openProfileBtn')?.click()">Profile Menu</button>
      </div>
    </div>

    <div class="ig-shell">
      <div class="ig-sidebar">
        <div class="ig-tabs">
          <button type="button" class="ig-tab active" data-igtab="chats">Chats</button>
          <button type="button" class="ig-tab" data-igtab="groups">Groups</button>
          <button type="button" class="ig-tab" data-igtab="people">Find People</button>
        </div>
        <div style="padding:0.6rem; border-bottom:1px solid var(--border-soft);">
          <input type="text" id="igSidebarSearch" placeholder="Search users or groups..." style="width:100%; padding:0.5rem 0.75rem; border-radius:10px; border:1px solid var(--border-soft); background:var(--bg-body); color:var(--text-main); font-size:0.82rem;">
        </div>
        <div id="igSidebarList" style="flex:1; overflow-y:auto;"></div>
      </div>

      <div class="ig-chatpane">
        <div id="igEmptyState" style="flex:1; display:flex; flex-direction:column; justify-content:center; align-items:center; color:var(--text-muted); padding:1.5rem; text-align:center;">
          <div style="font-size:2rem; margin-bottom:0.4rem;">&#128172;</div>
          <strong>Your Study Messages &amp; Groups</strong>
          <p style="font-size:0.82rem; max-width:280px; margin-top:0.3rem;">Select a reader or study group from the list to send notes, photos, or PDFs.</p>
        </div>

        <div id="igActiveThread" style="display:none; flex-direction:column; height:100%;">
          <div id="igThreadHeader" style="padding:0.65rem 0.9rem; background:var(--bg-card); border-bottom:1px solid var(--border-soft); display:flex; justify-content:space-between; align-items:center;"></div>
          <div id="igMessagesBox" style="flex:1; overflow-y:auto; padding:0.9rem; display:flex; flex-direction:column; gap:0.6rem;"></div>
          <div id="igReplyBar" style="display:none; justify-content:space-between; align-items:center; background:#EEF2FF; border-left:3px solid #1D3B8B; padding:0.35rem 0.75rem; font-size:0.76rem; color:#1D3B8B;"></div>
          <div id="igFileBar" style="display:none; justify-content:space-between; align-items:center; background:#DCFCE7; padding:0.35rem 0.75rem; font-size:0.76rem; color:#166534;">
            <span id="igFileLabel">File ready</span>
            <button type="button" id="igCancelFile" style="background:none;border:none;color:#DC2626;font-weight:700;cursor:pointer;">Remove</button>
          </div>
          <div style="padding:0.6rem 0.8rem; background:var(--bg-card); border-top:1px solid var(--border-soft); display:flex; gap:0.45rem; align-items:center;">
            <label for="igAttachInp" class="copy-btn" style="padding:0.55rem 0.75rem; cursor:pointer; margin:0; font-weight:700;">Photo / PDF</label>
            <input type="file" id="igAttachInp" accept="image/*,application/pdf" style="display:none;">
            <input type="text" id="igMsgInp" placeholder="Message..." style="flex:1; padding:0.6rem 0.8rem; border-radius:20px; border:1px solid var(--border-soft); background:var(--bg-body); color:var(--text-main); font-size:0.85rem;">
            <button type="button" class="btn" id="igSendBtn" style="border-radius:20px; padding:0.55rem 1.1rem;">Send</button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="modal-overlay" id="createGrpModal" style="z-index:280;">
    <div class="modal-box" style="max-width:420px;">
      <span class="close-modal" onclick="document.getElementById('createGrpModal').style.display='none'">&times;</span>
      <h3 style="color:var(--brand-red); margin-bottom:0.7rem;">Create Study Group</h3>
      <div class="form-group"><label>Group Name</label><input type="text" id="newGroupName" placeholder="e.g. HSSC CET Mission 2026"></div>
      <div class="form-group"><label>Subject / Exam Topic</label><input type="text" id="newGroupTopic" placeholder="e.g. Static GK & Current Affairs"></div>
      <div class="form-group"><label>Group DP (Optional)</label><input type="file" id="newGroupDpFile" accept="image/*"></div>
      <button type="button" class="btn" id="createGroupBtn" style="width:100%;">Create Group</button>
    </div>
  </div>
`;
document.body.appendChild(socialRoot);
const extraModals = document.createElement('div');
extraModals.innerHTML = `
  <div class="modal-overlay" id="publicUserModal" style="z-index:280;">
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

  <div class="modal-overlay" id="imgViewerModal" style="z-index:290;">
    <div class="modal-box" style="max-width:520px; text-align:center;">
      <span class="close-modal" onclick="document.getElementById('imgViewerModal').style.display='none'">&times;</span>
      <img id="fullChatImg" src="" style="max-width:100%; max-height:65vh; border-radius:10px; margin-bottom:0.8rem;">
      <div><a id="downloadChatImgBtn" href="" download="read24x7-photo.jpg" class="btn" style="text-decoration:none; display:inline-block;">Download Photo</a></div>
    </div>
  </div>

  <div class="modal-overlay" id="grpManageModal" style="z-index:285;">
    <div class="modal-box" style="max-width:470px;">
      <span class="close-modal" onclick="document.getElementById('grpManageModal').style.display='none'">&times;</span>
      <div style="display:flex; align-items:center; gap:0.8rem; margin-bottom:0.8rem;">
        <img id="gmDpPreview" src="" style="width:56px; height:56px; border-radius:50%; object-fit:cover; border:2px solid #D92B2B;">
        <div style="flex:1;"><h3 id="gmTitle" style="color:var(--brand-red); line-height:1.2;">Group</h3><p id="gmSub" style="font-size:0.75rem; color:var(--text-muted);"></p></div>
      </div>
      <div id="gmAdminEditBox" style="display:none; background:var(--bg-body); padding:0.6rem; border-radius:10px; border:1px solid var(--border-soft); margin-bottom:0.7rem;">
        <div style="display:flex; gap:0.4rem; margin-bottom:0.4rem;">
          <input type="text" id="gmRenameInp" placeholder="Edit Group Name" style="flex:1; padding:0.4rem; border-radius:6px; border:1px solid var(--border-soft); font-size:0.8rem;">
          <button type="button" class="copy-btn" id="gmRenameBtn">Save</button>
        </div>
        <label style="font-size:0.74rem; color:#1D3B8B; font-weight:700; cursor:pointer;">Change Group DP: <input type="file" id="gmChangeDpFile" accept="image/*" style="font-size:0.72rem;"></label>
      </div>
      <div style="background:var(--bg-body); padding:0.6rem; border-radius:10px; border:1px solid var(--border-soft); margin-bottom:0.7rem;">
        <div style="font-size:0.74rem; font-weight:700; margin-bottom:0.25rem;">Invite Link:</div>
        <div style="display:flex; gap:0.4rem;">
          <input type="text" id="gmInviteInput" readonly style="flex:1; font-size:0.74rem; padding:0.38rem; border-radius:6px; border:1px solid var(--border-soft);">
          <button type="button" class="copy-btn" id="gmCopyInvite">Copy</button>
        </div>
      </div>
      <div id="gmAddWrap" style="margin-bottom:0.7rem; position:relative;">
        <div style="font-size:0.75rem; font-weight:700; margin-bottom:0.25rem;">Search &amp; Add Member:</div>
        <input type="text" id="gmAddUserInp" placeholder="Type name or @username to select..." autocomplete="off" style="width:100%; padding:0.48rem 0.7rem; border-radius:8px; border:1.5px solid var(--border-soft); font-size:0.82rem;">
        <div id="gmSearchDropdown" style="display:none; max-height:155px; overflow-y:auto; background:var(--bg-card); border:1px solid var(--border-soft); border-radius:8px; margin-top:4px; box-shadow:0 6px 16px rgba(0,0,0,0.12);"></div>
      </div>
      <div style="font-size:0.75rem; font-weight:700; margin-bottom:0.25rem;">Members &amp; Admins:</div>
      <div id="gmMembersList" style="max-height:165px; overflow-y:auto; margin-bottom:0.8rem; border:1px solid var(--border-soft); border-radius:8px; padding:0.35rem;"></div>
      <div style="display:flex; gap:0.5rem;">
        <button type="button" class="btn btn-outline" id="gmLeaveBtn" style="flex:1; border-color:#EF4444; color:#EF4444;">Leave Group</button>
        <button type="button" class="btn" id="gmDeleteBtn" style="display:none; flex:1; background:#DC2626;">Delete Group</button>
      </div>
    </div>
  </div>
`;
document.body.appendChild(extraModals);

let activeIgTab = 'chats';

async function refreshSocialData() {
  const uSnap = await getDocs(collection(db, "users"));
  allUsersCache = [];
  uSnap.forEach(d => allUsersCache.push({ uid: d.id, ...d.data() }));

  const gSnap = await getDocs(collection(db, "study_groups"));
  allGroupsCache = [];
  gSnap.forEach(d => allGroupsCache.push({ id: d.id, ...d.data() }));
}

async function openFullMessenger() {
  if (!auth.currentUser) return alert("Please Sign In with Google first to open Messages & Groups!");
  await refreshSocialData();
  const page = document.getElementById('igMessengerPage');
  page.classList.remove('chat-active');
  page.style.display = 'flex';
  renderIgSidebar();
}

document.getElementById('exitIgBtn').onclick = () => {
  if (chatUnsub) chatUnsub();
  document.getElementById('igMessengerPage').style.display = 'none';
};

document.querySelectorAll('.ig-tab').forEach(tab => {
  tab.onclick = () => {
    document.querySelectorAll('.ig-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    activeIgTab = tab.dataset.igtab;
    renderIgSidebar();
  };
});

document.getElementById('igSidebarSearch').oninput = renderIgSidebar;

function renderIgSidebar() {
  const q = document.getElementById('igSidebarSearch').value.toLowerCase();
  const listEl = document.getElementById('igSidebarList');
  const me = auth.currentUser;
  if (!me) return;

  if (activeIgTab === 'groups') {
    const myGrps = allGroupsCache.filter(g => ((g.members || []).includes(me.uid) || isSiteAdmin(me)) && g.name.toLowerCase().includes(q));
    listEl.innerHTML = myGrps.length ? myGrps.map(g => `
      <div class="ig-item" data-open-grp="${g.id}">
        <div style="display:flex; align-items:center; gap:0.65rem;">
          <img src="${g.dp || (avatarUrl + encodeURIComponent(g.name))}" style="width:44px; height:44px; border-radius:50%; object-fit:cover; border:1.5px solid #E1306C;">
          <div><div style="font-weight:700; font-size:0.88rem;">${g.name}</div><div style="font-size:0.74rem; color:var(--text-muted);">${g.topic} • ${(g.members || []).length} members</div></div>
        </div>
        <span style="font-size:0.75rem; color:#E1306C; font-weight:700;">Open &rarr;</span>
      </div>`).join('') : '<p style="text-align:center; color:var(--text-muted); padding:1.5rem; font-size:0.82rem;">No groups yet. Click "+ New Group" above!</p>';

    listEl.querySelectorAll('[data-open-grp]').forEach(row => {
      row.onclick = () => {
        const g = allGroupsCache.find(x => x.id === row.dataset.openGrp);
        if (g) startThread(collection(db, "study_groups", g.id, "messages"), g.name, true, g.id, g.dp, g.admins || [g.adminUid]);
      };
    });
  } else {
    const users = allUsersCache.filter(u => u.uid !== me.uid && ((u.username && u.username.toLowerCase().includes(q)) || (u.displayName && u.displayName.toLowerCase().includes(q))));
    listEl.innerHTML = users.length ? users.map(u => `
      <div class="ig-item">
        <div style="display:flex; align-items:center; gap:0.65rem; flex:1;" data-dm-uid="${u.uid}">
          <img src="${u.photoURL || (avatarUrl + (u.username || 'U'))}" style="width:44px; height:44px; border-radius:50%; object-fit:cover;">
          <div><div style="font-weight:700; font-size:0.88rem;">${u.displayName || 'Reader'}</div><div style="font-size:0.75rem; color:var(--brand-red);">@${u.username || 'user'}</div></div>
        </div>
        <button type="button" class="copy-btn" data-view-user="${u.username}">Profile</button>
      </div>`).join('') : '<p style="text-align:center; color:var(--text-muted); padding:1.5rem; font-size:0.82rem;">No readers found.</p>';

    listEl.querySelectorAll('[data-dm-uid]').forEach(row => {
      row.onclick = () => {
        const u = allUsersCache.find(x => x.uid === row.dataset.dmUid);
        if (!u) return;
        const chatId = [me.uid, u.uid].sort().join('_');
        startThread(collection(db, "chats", chatId, "messages"), `@${u.username}`, false, null, u.photoURL, []);
      };
    });
  }
}
document.getElementById('openNewGrpModalBtn').onclick = () => document.getElementById('createGrpModal').style.display = 'flex';
let newGroupDpData = "";
document.getElementById('newGroupDpFile').onchange = (e) => {
  const f = e.target.files[0]; if (f) compressImageFile(f, 150, 0.75, (url) => { newGroupDpData = url; });
};

document.getElementById('createGroupBtn').onclick = async () => {
  const me = auth.currentUser; if (!me) return;
  const name = document.getElementById('newGroupName').value.trim();
  const topic = document.getElementById('newGroupTopic').value.trim() || "General Study";
  if (!name) return alert("Enter group name!");
  await refreshSocialData();
  const myProf = allUsersCache.find(u => u.uid === me.uid);
  const siteAdminUser = allUsersCache.find(u => u.email && u.email.toLowerCase() === SITE_ADMIN_EMAIL.toLowerCase());
  const members = siteAdminUser ? Array.from(new Set([me.uid, siteAdminUser.uid])) : [me.uid];
  const admins = siteAdminUser ? Array.from(new Set([me.uid, siteAdminUser.uid])) : [me.uid];

  const docRef = await addDoc(collection(db, "study_groups"), {
    name, topic, dp: newGroupDpData || (avatarUrl + encodeURIComponent(name)),
    createdBy: myProf?.username || me.email.split('@')[0], adminUid: me.uid, admins, members, createdAt: Date.now()
  });
  document.getElementById('newGroupName').value = '';
  document.getElementById('newGroupTopic').value = '';
  newGroupDpData = "";
  document.getElementById('createGrpModal').style.display = 'none';
  await refreshSocialData();
  activeIgTab = 'groups';
  renderIgSidebar();
  openGroupManageModal(docRef.id);
};

// Live Sliding Search Dropdown to Add Members to Group
document.getElementById('gmAddUserInp').oninput = (e) => {
  const q = e.target.value.trim().replace(/^@/, '').toLowerCase();
  const drop = document.getElementById('gmSearchDropdown');
  if (!q || !activeRoomMeta?.groupId) { drop.style.display = 'none'; return; }
  const g = allGroupsCache.find(x => x.id === activeRoomMeta.groupId);
  const existing = g ? (g.members || []) : [];
  const matches = allUsersCache.filter(u => !existing.includes(u.uid) && ((u.username && u.username.toLowerCase().includes(q)) || (u.displayName && u.displayName.toLowerCase().includes(q))));
  drop.style.display = 'block';
  drop.innerHTML = matches.length ? matches.map(u => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:0.45rem 0.65rem; border-bottom:1px solid var(--border-soft); font-size:0.8rem;">
      <div style="display:flex; align-items:center; gap:0.5rem;">
        <img src="${u.photoURL || (avatarUrl + u.username)}" style="width:28px; height:28px; border-radius:50%; object-fit:cover;">
        <span><strong>${u.displayName}</strong> (@${u.username})</span>
      </div>
      <button type="button" class="btn" data-quick-add="${u.uid}" style="padding:0.25rem 0.65rem; font-size:0.74rem;">+ Add</button>
    </div>`).join('') : '<div style="padding:0.5rem; font-size:0.78rem; color:var(--text-muted); text-align:center;">No matching user found</div>';

  drop.querySelectorAll('[data-quick-add]').forEach(btn => {
    btn.onclick = async () => {
      await updateDoc(doc(db, "study_groups", activeRoomMeta.groupId), { members: arrayUnion(btn.dataset.quickAdd) });
      document.getElementById('gmAddUserInp').value = '';
      drop.style.display = 'none';
      await refreshSocialData();
      openGroupManageModal(activeRoomMeta.groupId);
    };
  });
};

async function openGroupManageModal(groupId) {
  await refreshSocialData();
  activeRoomMeta = { ...(activeRoomMeta || {}), groupId };
  const gRef = doc(db, "study_groups", groupId);
  const g = allGroupsCache.find(x => x.id === groupId);
  if (!g) return;
  const me = auth.currentUser, admins = g.admins || [g.adminUid];
  const amIAdmin = Boolean(me && (admins.includes(me.uid) || isSiteAdmin(me)));
  const inviteUrl = `${atob("aHR0cHM6Ly9yZWFkMjR4Ny52ZXJjZWwuYXBw")}/?join=${groupId}`;

  document.getElementById('gmDpPreview').src = g.dp || (avatarUrl + encodeURIComponent(g.name));
  document.getElementById('gmTitle').innerText = g.name;
  document.getElementById('gmSub').innerText = `${g.topic} • By @${g.createdBy}`;
  document.getElementById('gmInviteInput').value = inviteUrl;
  document.getElementById('gmCopyInvite').onclick = (e) => { navigator.clipboard.writeText(inviteUrl); e.target.innerText = "Copied!"; setTimeout(() => e.target.innerText = "Copy", 1500); };

  document.getElementById('gmAdminEditBox').style.display = amIAdmin ? 'block' : 'none';
  document.getElementById('gmAddWrap').style.display = amIAdmin ? 'block' : 'none';
  document.getElementById('gmDeleteBtn').style.display = amIAdmin ? 'inline-block' : 'none';
  document.getElementById('gmRenameInp').value = g.name;
  document.getElementById('gmSearchDropdown').style.display = 'none';

  document.getElementById('gmRenameBtn').onclick = async () => {
    const newName = document.getElementById('gmRenameInp').value.trim();
    if (newName) { await updateDoc(gRef, { name: newName }); openGroupManageModal(groupId); }
  };
  document.getElementById('gmChangeDpFile').onchange = (e) => {
    const f = e.target.files[0];
    if (f) compressImageFile(f, 150, 0.75, async (url) => { await updateDoc(gRef, { dp: url }); openGroupManageModal(groupId); });
  };

  document.getElementById('gmMembersList').innerHTML = (g.members || []).map(uid => {
    const u = allUsersCache.find(x => x.uid === uid) || { username: 'Member', displayName: 'Student' };
    const isTargetAdmin = admins.includes(uid) || (u.email && u.email.toLowerCase() === SITE_ADMIN_EMAIL.toLowerCase());
    const isSiteAdm = u.email && u.email.toLowerCase() === SITE_ADMIN_EMAIL.toLowerCase();
    let act = '';
    if (amIAdmin && uid !== me.uid && !isSiteAdm) {
      act += isTargetAdmin ? `<button type="button" data-demote="${uid}" style="background:none;border:none;color:#D97706;font-size:0.72rem;cursor:pointer;font-weight:700;">Remove Admin</button> ` : `<button type="button" data-promote="${uid}" style="background:none;border:none;color:#059669;font-size:0.72rem;cursor:pointer;font-weight:700;">Make Admin</button> `;
      act += `<button type="button" data-kick="${uid}" style="background:none;border:none;color:#EF4444;font-size:0.72rem;cursor:pointer;font-weight:700;">Kick</button>`;
    }
    return `<div style="display:flex; justify-content:space-between; align-items:center; padding:0.4rem; border-bottom:1px solid var(--border-soft); font-size:0.8rem;">
      <span><strong>${u.displayName}</strong> (@${u.username}) ${isTargetAdmin ? '<span style="background:#FEF3C7;color:#92400E;padding:1px 5px;border-radius:6px;font-size:0.68rem;font-weight:700;">Admin</span>' : ''}</span>
      <div>${act}</div>
    </div>`;
  }).join('');

  document.querySelectorAll('[data-promote]').forEach(b => b.onclick = async () => { await updateDoc(gRef, { admins: arrayUnion(b.dataset.promote) }); openGroupManageModal(groupId); });
  document.querySelectorAll('[data-demote]').forEach(b => b.onclick = async () => { await updateDoc(gRef, { admins: arrayRemove(b.dataset.demote) }); openGroupManageModal(groupId); });
  document.querySelectorAll('[data-kick]').forEach(b => b.onclick = async () => { await updateDoc(gRef, { members: arrayRemove(b.dataset.kick), admins: arrayRemove(b.dataset.kick) }); openGroupManageModal(groupId); });

  document.getElementById('gmLeaveBtn').onclick = async () => {
    if (!confirm("Leave this group?")) return;
    await updateDoc(gRef, { members: arrayRemove(me.uid), admins: arrayRemove(me.uid) });
    document.getElementById('grpManageModal').style.display = 'none';
    document.getElementById('igMessengerPage').classList.remove('chat-active');
    await refreshSocialData(); renderIgSidebar();
  };
  document.getElementById('gmDeleteBtn').onclick = async () => {
    if (!confirm("Delete this group permanently?")) return;
    await deleteDoc(gRef);
    document.getElementById('grpManageModal').style.display = 'none';
    document.getElementById('igMessengerPage').classList.remove('chat-active');
    await refreshSocialData(); renderIgSidebar();
  };
  document.getElementById('grpManageModal').style.display = 'flex';
}

function startThread(msgCol, title, isGroup, groupId, dpUrl, groupAdmins) {
  const me = auth.currentUser; if (!me) return;
  activeRoomMeta = { isGroup, groupId, groupAdmins };
  let replyToText = null;
  document.getElementById('igCancelFile').click();

  const page = document.getElementById('igMessengerPage');
  page.classList.add('chat-active');
  document.getElementById('igEmptyState').style.display = 'none';
  document.getElementById('igActiveThread').style.display = 'flex';

  const rightMenuBtn = isGroup
    ? `<button type="button" id="igGrpMenuBtn" class="copy-btn">Group Menu &#8942;</button>`
    : `<button type="button" id="igClearDmBtn" class="copy-btn" style="background:#FEE2E2;color:#DC2626;">Clear Chat</button>`;

  document.getElementById('igThreadHeader').innerHTML = `
    <div style="display:flex; align-items:center; gap:0.6rem;">
      <button type="button" id="igMobileBackBtn" class="copy-btn">&larr;</button>
      <img src="${dpUrl || (avatarUrl + encodeURIComponent(title))}" style="width:36px; height:36px; border-radius:50%; object-fit:cover;">
      <strong>${title}</strong>
    </div>
    ${rightMenuBtn}
  `;

  document.getElementById('igMobileBackBtn').onclick = () => page.classList.remove('chat-active');
  if (isGroup && groupId) document.getElementById('igGrpMenuBtn').onclick = () => openGroupManageModal(groupId);

  const replyBar = document.getElementById('igReplyBar'), msgInp = document.getElementById('igMsgInp');
  replyBar.style.display = 'none';
  const setReply = (txt) => {
    replyToText = txt.slice(0, 60);
    replyBar.style.display = 'flex';
  const setReply = (txt) => {
    replyToText = txt.slice(0, 60);
    replyBar.style.display = 'flex';
    replyBar.innerHTML = `<span>Replying: <em>"${replyToText}"</em></span><button type="button" id="igCancelReply" style="background:none;border:none;color:#EF4444;font-weight:700;cursor:pointer;">&times;</button>`;
    document.getElementById('igCancelReply').onclick = () => { replyToText = null; replyBar.style.display = 'none'; };
    msgInp.focus();
  };

  if (chatUnsub) chatUnsub();
  chatUnsub = onSnapshot(query(msgCol, orderBy("createdAt", "asc")), (snap) => {
    const box = document.getElementById('igMessagesBox');
    box.innerHTML = snap.empty ? '<p style="font-size:0.8rem; color:var(--text-muted); text-align:center;">No messages yet. Say hi or share a Photo/PDF!</p>' : '';
    const amIGrpAdmin = isGroup && ((groupAdmins || []).includes(me.uid) || isSiteAdmin(me));

    snap.forEach(d => {
      const m = d.data(), isMine = m.sender === me.uid;
      const canDelete = isMine || amIGrpAdmin || isSiteAdmin(me);
      const wrap = document.createElement('div');
      wrap.style.cssText = `align-self:${isMine ? 'flex-end' : 'flex-start'}; max-width:80%; position:relative; touch-action:pan-y;`;

      const bubble = document.createElement('div');
      bubble.style.cssText = `background:${isMine ? 'linear-gradient(135deg,#E1306C,#C13584)' : 'var(--bg-card)'}; color:${isMine ? '#fff' : 'var(--text-main)'}; padding:0.55rem 0.85rem; border-radius:16px; font-size:0.84rem; border:1px solid var(--border-soft); position:relative;`;

      const senderHdr = (isGroup && !isMine) ? `<div style="font-size:0.7rem; font-weight:700; color:#1D3B8B; margin-bottom:2px;">@${m.senderName || 'Student'}</div>` : '';
      const replyHdr = m.replyTo ? `<div style="font-size:0.72rem; opacity:0.88; background:rgba(0,0,0,0.14); padding:3px 7px; border-radius:6px; margin-bottom:4px; border-left:2px solid #FACC15;">&#8617; ${m.replyTo}</div>` : '';
      const imgHtml = m.image ? `<img src="${m.image}" data-view-img="${m.image}" style="max-width:100%; max-height:190px; border-radius:10px; display:block; margin-bottom:4px; cursor:pointer;">` : '';
      const pdfHtml = m.pdf ? `<div style="background:rgba(0,0,0,0.14); padding:0.45rem 0.65rem; border-radius:8px; margin-bottom:4px; display:flex; align-items:center; justify-content:space-between; gap:8px;"><span style="font-size:0.78rem; font-weight:700;">PDF: ${m.pdfName || 'Note.pdf'}</span><a href="${m.pdf}" download="${m.pdfName || 'read24x7.pdf'}" style="background:#FACC15; color:#132A6B; padding:2px 8px; border-radius:6px; font-size:0.72rem; font-weight:800; text-decoration:none;">Download</a></div>` : '';
      const txtHtml = m.text ? `<div>${m.text}</div>` : '';
      const viewOpt = m.image ? `<button type="button" data-view-img="${m.image}">View / Download</button>` : '';
      const delOpt = canDelete ? `<button type="button" class="act-del" style="color:#EF4444;">Delete Message</button>` : '';

      bubble.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;"><div style="flex:1;">${senderHdr}${replyHdr}${imgHtml}${pdfHtml}${txtHtml}</div><button type="button" class="msg-dots-btn" style="background:none; border:none; color:inherit; font-weight:800; cursor:pointer; padding:0 2px; opacity:0.85;">&#8942;</button></div><div class="msg-menu-box" style="display:none;"><button type="button" class="act-reply">Reply</button>${viewOpt}${delOpt}</div>`;

      const menuBox = bubble.querySelector('.msg-menu-box');
      bubble.querySelector('.msg-dots-btn').onclick = (ev) => {
        ev.stopPropagation();
        document.querySelectorAll('.msg-menu-box').forEach(b => { if (b !== menuBox) b.style.display = 'none'; });
        menuBox.style.display = menuBox.style.display === 'none' ? 'block' : 'none';
      };
      bubble.querySelector('.act-reply').onclick = () => { menuBox.style.display = 'none'; setReply(m.text || m.pdfName || '[Photo]'); };
      const delAct = bubble.querySelector('.act-del');
      if (delAct) delAct.onclick = () => deleteDoc(doc(msgCol, d.id));

      let startX = 0;
      wrap.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
      wrap.addEventListener('touchend', (e) => { if (e.changedTouches[0].clientX - startX > 45) setReply(m.text || m.pdfName || '[File]'); });

      wrap.appendChild(bubble);
      box.appendChild(wrap);
    });
    box.scrollTop = box.scrollHeight;

    const clearDm = document.getElementById('igClearDmBtn');
    if (clearDm) clearDm.onclick = () => { if (!snap.empty && confirm("Clear entire chat?")) snap.forEach(it => deleteDoc(doc(msgCol, it.id))); };
  });
  document.getElementById('igSendBtn').onclick = async () => {
    const txt = msgInp.value.trim();
    if (!txt && !pendingFile) return;
    const myProf = allUsersCache.find(u => u.uid === me.uid);
    const payload = { sender: me.uid, senderName: myProf?.username || me.email.split('@')[0], text: txt, createdAt: Date.now() };
    if (pendingFile) {
      if (pendingFile.kind === 'image') payload.image = pendingFile.dataUrl;
      if (pendingFile.kind === 'pdf') { payload.pdf = pendingFile.dataUrl; payload.pdfName = pendingFile.name; }
      document.getElementById('igCancelFile').click();
    }
    if (replyToText) { payload.replyTo = replyToText; replyToText = null; replyBar.style.display = 'none'; }
    msgInp.value = '';
    await addDoc(msgCol, payload);
  };
}

document.getElementById('igAttachInp').onchange = (e) => {
  const file = e.target.files[0]; if (!file) return;
  if (file.type === 'application/pdf') {
    if (file.size > 750 * 1024) return alert("PDF size 750 KB se kam hona chahiye!");
    const r = new FileReader();
    r.onload = (ev) => { pendingFile = { kind: 'pdf', dataUrl: ev.target.result, name: file.name }; document.getElementById('igFileLabel').innerText = `PDF: ${file.name.slice(0, 22)}`; document.getElementById('igFileBar').style.display = 'flex'; };
    r.readAsDataURL(file);
  } else {
    compressImageFile(file, 680, 0.74, (url) => { pendingFile = { kind: 'image', dataUrl: url, name: file.name || 'photo.jpg' }; document.getElementById('igFileLabel').innerText = `Photo: ${file.name.slice(0, 22)}`; document.getElementById('igFileBar').style.display = 'flex'; });
  }
};
document.getElementById('igCancelFile').onclick = () => { pendingFile = null; document.getElementById('igAttachInp').value = ''; document.getElementById('igFileBar').style.display = 'none'; };

document.addEventListener('click', async (e) => {
  document.querySelectorAll('.msg-menu-box').forEach(b => b.style.display = 'none');
  if (e.target.id === 'openProfileBtn' && auth.currentUser) {
    const snap = await getDoc(doc(db, "users", auth.currentUser.uid));
    if (snap.exists()) { const d = snap.data(); document.getElementById('profPhotoUrl').value = d.photoURL || ''; document.getElementById('profDob').value = d.dob || ''; document.getElementById('profAvatarPreview').src = d.photoURL || (avatarUrl + (d.username || 'R24')); }
  }
  if (e.target.id === 'saveProfileBtn' && auth.currentUser) {
    await setDoc(doc(db, "users", auth.currentUser.uid), { photoURL: document.getElementById('profPhotoUrl').value.trim(), dob: document.getElementById('profDob').value }, { merge: true });
    refreshSocialData();
  }
  if (e.target.dataset.viewUser) openPublicProfile(e.target.dataset.viewUser);
  if (e.target.dataset.viewImg) { document.getElementById('fullChatImg').src = e.target.dataset.viewImg; document.getElementById('downloadChatImgBtn').href = e.target.dataset.viewImg; document.getElementById('imgViewerModal').style.display = 'flex'; }
});

async function openPublicProfile(handle) {
  await refreshSocialData();
  const target = allUsersCache.find(u => u.username && u.username.toLowerCase() === handle.toLowerCase());
  if (!target) return alert("User not found!");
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
    fBtn.onclick = async () => { await updateDoc(doc(db, "users", target.uid), { followers: isFollowing ? arrayRemove(me.uid) : arrayUnion(me.uid) }); await updateDoc(doc(db, "users", me.uid), { following: isFollowing ? arrayRemove(target.uid) : arrayUnion(target.uid) }); openPublicProfile(handle); };
    mBtn.onclick = async () => { document.getElementById('publicUserModal').style.display = 'none'; await openFullMessenger(); const chatId = [me.uid, target.uid].sort().join('_'); startThread(collection(db, "chats", chatId, "messages"), `@${target.username}`, false, null, target.photoURL, []); };
  }
  document.getElementById('publicUserModal').style.display = 'flex';
}

setInterval(async () => {
  const snap = await getDocs(collection(db, "submissions"));
  const subMap = {}; snap.forEach(d => { subMap[d.data().title || d.data().text] = d.data().submittedBy; });
  document.querySelectorAll('.book-card, .quote-card').forEach(card => {
    if (card.querySelector('.uploader-tag')) return;
    const keyEl = card.querySelector('.book-title') || card.querySelector('.quote-text');
    if (!keyEl) return;
    const uploader = subMap[keyEl.innerText.replace(/^"|"$/g, '')];
    if (uploader && uploader.startsWith('@')) {
      const handle = uploader.slice(1), tag = document.createElement('div');
      tag.className = 'uploader-tag'; tag.style.cssText = 'font-size:0.75rem; margin-bottom:0.5rem; color:var(--text-muted);';
      tag.innerHTML = `Uploaded by <button type="button" data-view-user="${handle}" style="background:none;border:none;color:#1D3B8B;font-weight:700;cursor:pointer;text-decoration:underline;">@${handle}</button>`;
      card.firstElementChild.appendChild(tag);
    }
  });
}, 2200);

const joinParam = new URLSearchParams(window.location.search).get('join');
if (joinParam) {
  onAuthStateChanged(auth, async (user) => {
    if (!user) return alert("Sign In with Google to join the Study Group!");
    const gRef = doc(db, "study_groups", joinParam), gSnap = await getDoc(gRef);
    if (gSnap.exists()) { await updateDoc(gRef, { members: arrayUnion(user.uid) }); window.history.replaceState({}, document.title, window.location.pathname); await openFullMessenger(); startThread(collection(db, "study_groups", joinParam, "messages"), gSnap.data().name, true, joinParam, gSnap.data().dp, gSnap.data().admins || [gSnap.data().adminUid]); }
  });
}

refreshSocialData();
