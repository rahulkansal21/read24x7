// Wait until social.js finishes creating window.R24Social
while (!window.R24Social || !window.R24Social.base) {
  await new Promise(r => setTimeout(r, 50));
}
const S = window.R24Social;
const { onAuthStateChanged } = await import(S.base + "firebase-auth.js");
const {
  collection,
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  arrayUnion,
  arrayRemove
} = await import(S.base + "firebase-firestore.js");

const esc = (s = '') => (
  window.R24Security?.escapeHtml
    ? window.R24Security.escapeHtml(s)
    : String(s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]))
);
const safeSrc = (url = '') => {
  const s = String(url).trim();
  if (/^data:(image\/|application\/pdf)/i.test(s)) return s;
  const parsed = window.R24Security?.parseSafeHttpUrl ? window.R24Security.parseSafeHttpUrl(s) : null;
  if (parsed) return parsed.toString();
  return /^https?:\/\//i.test(s) ? s : '';
};
const canWrite = (key, gapMs = 2000) =>
  window.R24Security?.canWriteWithCooldown ? window.R24Security.canWriteWithCooldown(key, gapMs) : true;

const css = document.createElement('style');
css.innerHTML = `
  #igPage{display:none;position:fixed;inset:0;z-index:260;background:var(--bg-body);color:var(--text-main);flex-direction:column}
  .ig-top{display:flex;justify-content:space-between;align-items:center;padding:0.7rem 1rem;background:var(--bg-card);border-bottom:1px solid var(--border-soft)}
  .ig-wrap{display:flex;flex:1;overflow:hidden;max-width:1150px;width:100%;margin:0 auto;background:var(--bg-card)}
  .ig-side{width:330px;border-right:1px solid var(--border-soft);display:flex;flex-direction:column}
  .ig-pane{flex:1;display:flex;flex-direction:column;background:var(--bg-body)}
  .ig-tabs{display:flex;border-bottom:1px solid var(--border-soft)}
  .ig-tab{flex:1;padding:0.6rem;background:none;border:none;border-bottom:2px solid transparent;font-weight:600;font-size:0.8rem;color:var(--text-muted);cursor:pointer}
  .ig-tab.active{color:#E1306C;border-bottom-color:#E1306C}
  .ig-row{display:flex;align-items:center;justify-content:space-between;gap:0.6rem;padding:0.7rem 0.9rem;border-bottom:1px solid var(--border-soft);cursor:pointer}
  .ig-row:hover{background:var(--bg-body)}
  .m-menu{position:absolute;right:0;top:22px;background:var(--bg-card);color:var(--text-main);border:1px solid var(--border-soft);border-radius:8px;box-shadow:0 4px 14px rgba(0,0,0,0.2);z-index:40;min-width:115px}
  .m-menu button{display:block;width:100%;text-align:left;padding:0.45rem 0.7rem;background:none;border:none;color:inherit;font-size:0.78rem;cursor:pointer}
  @media(max-width:768px){.ig-side{width:100%}.ig-pane{display:none;width:100%}#igPage.open-chat .ig-side{display:none}#igPage.open-chat .ig-pane{display:flex}}
`;
document.head.appendChild(css);

const boxUi = document.createElement('div');
boxUi.innerHTML = `
  <div id="igPage">
    <div class="ig-top">
      <div style="display:flex;align-items:center;gap:0.6rem;"><button type="button" class="copy-btn" id="closeIgBtn">&larr; Home</button><strong>Read24x7 Direct</strong></div>
      <div style="display:flex;gap:0.4rem;"><button type="button" class="btn" id="newGrpOpenBtn" style="padding:0.4rem 0.8rem;font-size:0.78rem;">+ New Group</button><button type="button" class="copy-btn" onclick="document.getElementById('openProfileBtn')?.click()">Profile</button></div>
    </div>
    <div class="ig-wrap">
      <div class="ig-side">
        <div class="ig-tabs"><button type="button" class="ig-tab active" data-tab="chats">Chats</button><button type="button" class="ig-tab" data-tab="groups">Groups</button></div>
        <div style="padding:0.55rem;border-bottom:1px solid var(--border-soft);"><input type="text" id="igSearch" placeholder="Search readers or groups..." style="width:100%;padding:0.5rem;border-radius:8px;border:1px solid var(--border-soft);background:var(--bg-body);color:var(--text-main);"></div>
        <div id="igList" style="flex:1;overflow-y:auto;"></div>
      </div>
      <div class="ig-pane">
        <div id="igEmpty" style="flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;color:var(--text-muted);padding:1rem;text-align:center;"><strong>Select a Chat or Study Group</strong><p style="font-size:0.8rem;">Send Photos, PDFs, or Study Notes</p></div>
        <div id="igThread" style="display:none;flex-direction:column;height:100%;">
          <div id="igHead" style="padding:0.6rem 0.9rem;background:var(--bg-card);border-bottom:1px solid var(--border-soft);display:flex;justify-content:space-between;align-items:center;gap:0.5rem;"></div>
          <div id="igMsgs" style="flex:1;overflow-y:auto;padding:0.85rem;display:flex;flex-direction:column;gap:0.55rem;"></div>
          <div id="igReply" style="display:none;justify-content:space-between;background:#EEF2FF;padding:0.35rem 0.7rem;font-size:0.75rem;color:#1D3B8B;"></div>
          <div id="igFile" style="display:none;justify-content:space-between;background:#DCFCE7;padding:0.35rem 0.7rem;font-size:0.75rem;color:#166534;"><span id="igFileLbl"></span><button type="button" id="igFileClr" style="background:none;border:none;color:#DC2626;font-weight:700;cursor:pointer;">Remove</button></div>
          <div style="padding:0.55rem 0.75rem;background:var(--bg-card);border-top:1px solid var(--border-soft);display:flex;gap:0.4rem;align-items:center;">
            <label for="igFileInp" class="copy-btn" style="padding:0.55rem 0.7rem;cursor:pointer;margin:0;font-weight:700;">Photo/PDF</label>
            <input type="file" id="igFileInp" accept="image/*,application/pdf" style="display:none;">
            <input type="text" id="igTxtInp" maxlength="1000" placeholder="Write message..." style="flex:1;padding:0.58rem 0.8rem;border-radius:18px;border:1px solid var(--border-soft);background:var(--bg-body);color:var(--text-main);">
            <button type="button" class="btn" id="igSendBtn" style="border-radius:18px;">Send</button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="modal-overlay" id="newGrpModal" style="z-index:2147483647;"><div class="modal-box" style="max-width:400px;">
    <span class="close-modal" onclick="document.getElementById('newGrpModal').style.display='none'">&times;</span>
    <h3 style="color:var(--brand-red);margin-bottom:0.6rem;">Create Study Group</h3>
    <div class="form-group"><label>Group Name</label><input type="text" id="gNameInp" placeholder="e.g. SSC CGL 2026" maxlength="50"></div>
    <div class="form-group"><label>Topic</label><input type="text" id="gTopicInp" placeholder="e.g. Static GK" maxlength="40"></div>
    <div class="form-group"><label>Group DP</label><input type="file" id="gDpInp" accept="image/*"></div>
    <button type="button" class="btn" id="gCreateBtn" style="width:100%;">Create Group</button>
  </div></div>

  <div class="modal-overlay" id="grpInfoModal" style="z-index:2147483647;"><div class="modal-box" style="max-width:450px;">
    <span class="close-modal" onclick="document.getElementById('grpInfoModal').style.display='none'">&times;</span>
    <div style="display:flex;align-items:center;gap:0.7rem;margin-bottom:0.7rem;"><img id="giDp" src="" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:2px solid #D92B2B;"><div><h3 id="giTitle" style="color:var(--brand-red);"></h3><p id="giSub" style="font-size:0.75rem;color:var(--text-muted);"></p></div></div>
    <div id="giAdmBox" style="display:none;margin-bottom:0.6rem;">
      <div style="display:flex;gap:0.4rem;margin-bottom:0.4rem;"><input type="text" id="giRenameInp" maxlength="50" style="flex:1;padding:0.4rem;border-radius:6px;border:1px solid var(--border-soft);"><button type="button" class="copy-btn" id="giRenameBtn">Rename</button></div>
      <label style="font-size:0.74rem;color:#1D3B8B;font-weight:700;cursor:pointer;">Change DP: <input type="file" id="giDpFile" accept="image/*"></label>
    </div>
    <div style="display:flex;gap:0.4rem;margin-bottom:0.6rem;"><input type="text" id="giInvInp" readonly style="flex:1;font-size:0.74rem;padding:0.35rem;border-radius:6px;border:1px solid var(--border-soft);"><button type="button" class="copy-btn" id="giCopyInv">Copy Invite</button></div>
    <div id="giAddBox" style="margin-bottom:0.6rem;">
      <input type="text" id="giSearchMember" placeholder="Type name or @username to add..." autocomplete="off" style="width:100%;padding:0.45rem;border-radius:8px;border:1px solid var(--border-soft);">
      <div id="giDropList" style="display:none;max-height:140px;overflow-y:auto;border:1px solid var(--border-soft);border-radius:8px;margin-top:3px;background:var(--bg-card);"></div>
    </div>
    <div id="giMemList" style="max-height:160px;overflow-y:auto;border:1px solid var(--border-soft);border-radius:8px;padding:0.35rem;margin-bottom:0.7rem;"></div>
    <div style="display:flex;gap:0.5rem;"><button type="button" class="btn btn-outline" id="giLeaveBtn" style="flex:1;color:#EF4444;border-color:#EF4444;">Leave Group</button><button type="button" class="btn" id="giDelBtn" style="display:none;flex:1;background:#DC2626;">Delete Group</button></div>
  </div></div>`;
document.body.appendChild(boxUi);

let curTab = 'chats', newGrpDp = '', activeGid = null;

function notifyGroupsUpdated() {
  window.dispatchEvent(new CustomEvent('r24:groups-updated', { detail: { count: (S.groups || []).length } }));
  const statG = document.getElementById('statGroups');
  if (statG) statG.textContent = String((S.groups || []).length);
}

async function openIg() {
  const me = S.auth?.currentUser || JSON.parse(localStorage.getItem('r24_session_user') || 'null');
  if (!me) {
    if (typeof window.openLoginModal === 'function') window.openLoginModal();
    else alert("Please Sign In with Google first!");
    return;
  }
  await S.sync();
  const p = document.getElementById('igPage');
  p.classList.remove('open-chat');
  p.style.display = 'flex';
  renderSide();
}

const openBtn = document.getElementById('openIgMessengerBtn');
if (openBtn) openBtn.onclick = openIg;
document.getElementById('closeIgBtn').onclick = () => {
  if (S.activeThreadUnsub) { S.activeThreadUnsub(); S.activeThreadUnsub = null; }
  document.getElementById('igPage').style.display = 'none';
};
document.querySelectorAll('.ig-tab').forEach(t => t.onclick = () => {
  document.querySelectorAll('.ig-tab').forEach(x => x.classList.remove('active'));
  t.classList.add('active');
  curTab = t.dataset.tab;
  renderSide();
});
document.getElementById('igSearch').oninput = renderSide;

window.openIgDirectToUser = async (u) => {
  await openIg();
  S.markThreadRead?.(u.uid);
  openThread(
    collection(S.db, "chats", [S.auth.currentUser.uid, u.uid].sort().join('_'), "messages"),
    `@${u.username || 'user'}`,
    false,
    null,
    u.photoURL,
    [],
    u
  );
};

function renderSide() {
  const q = (document.getElementById('igSearch')?.value || '').toLowerCase();
  const box = document.getElementById('igList');
  const me = S.auth?.currentUser;
  if (!me || !box) return;

  if (curTab === 'groups') {
    const grps = (S.groups || []).filter(g => ((g.members || []).includes(me.uid) || S.isSiteAdmin?.(me)) && (g.name || '').toLowerCase().includes(q));
    box.innerHTML = grps.length ? grps.map(g => `
      <div class="ig-row" data-gid="${esc(g.id)}">
        <div style="display:flex;align-items:center;gap:0.6rem;">
          <img src="${esc(safeSrc(g.dp) || (S.avatarUrl + encodeURIComponent(g.name || 'G')))}" style="width:42px;height:42px;border-radius:50%;object-fit:cover;">
          <div>
            <div style="font-weight:700;font-size:0.86rem;">${esc(g.name)}</div>
            <div style="font-size:0.74rem;color:var(--text-muted);">${esc(g.topic || 'Study')} • ${(g.members || []).length} members</div>
          </div>
        </div>
        <span style="color:#E1306C;font-weight:700;font-size:0.75rem;">Open</span>
      </div>`).join('') : '<p style="text-align:center;color:var(--text-muted);padding:1.5rem;font-size:0.8rem;">No groups yet. Click + New Group!</p>';

    box.querySelectorAll('[data-gid]').forEach(r => r.onclick = () => {
      const g = (S.groups || []).find(x => x.id === r.dataset.gid);
      if (g) openThread(collection(S.db, "study_groups", g.id, "messages"), g.name, true, g.id, g.dp, g.admins || [g.adminUid], g);
    });
  } else {
    const us = (S.users || []).filter(u => u.uid !== me.uid && ((u.username || '').toLowerCase().includes(q) || (u.displayName || '').toLowerCase().includes(q)));
    box.innerHTML = us.length ? us.map(u => {
      const unread = S.getUnreadForUser ? S.getUnreadForUser(u.uid) : 0;
      const badge = unread > 0 ? `<span style="background:#E1306C;color:#fff;font-size:0.68rem;font-weight:800;padding:1px 6px;border-radius:999px;">${unread}</span>` : '';
      return `
      <div class="ig-row">
        <div style="display:flex;align-items:center;gap:0.6rem;flex:1;" data-duid="${esc(u.uid)}">
          <img src="${esc(safeSrc(u.photoURL) || (S.avatarUrl + encodeURIComponent(u.username || 'U')))}" style="width:42px;height:42px;border-radius:50%;object-fit:cover;">
          <div>
            <div style="font-weight:700;font-size:0.86rem;">${esc(u.displayName || 'Reader')} ${badge}</div>
            <div style="font-size:0.74rem;color:var(--brand-red);">@${esc(u.username || 'user')}</div>
          </div>
        </div>
        <button type="button" class="copy-btn" data-vuser="${esc(u.username)}">Profile</button>
      </div>`;
    }).join('') : '<p style="text-align:center;color:var(--text-muted);padding:1.5rem;font-size:0.8rem;">No readers found.</p>';

    box.querySelectorAll('[data-duid]').forEach(r => r.onclick = () => {
      const u = (S.users || []).find(x => x.uid === r.dataset.duid);
      if (u) {
        S.markThreadRead?.(u.uid);
        openThread(collection(S.db, "chats", [me.uid, u.uid].sort().join('_'), "messages"), `@${u.username || 'user'}`, false, null, u.photoURL, [], u);
      }
    });
  }
  notifyGroupsUpdated();
}

async function createFirestoreGroup({ name, topic = 'Study', description = '', dp = '' }) {
  const cleanName = String(name || '').trim().slice(0, 50);
  const cleanTopic = String(topic || description || 'Study').trim().slice(0, 40);
  if (!cleanName) throw new Error("Enter group name!");

  const me = S.auth?.currentUser;
  if (!me) {
    if (typeof window.openLoginModal === 'function') window.openLoginModal();
    throw new Error("Please Sign In with Google first!");
  }
  if (!canWrite(`grpCreate:${me.uid}`, 4000)) {
    throw new Error("Thoda wait karein, group abhi create hua hai.");
  }

  await S.sync();
  const myP = (S.users || []).find(u => u.uid === me.uid);
  const sa = (S.users || []).find(u => S.isSiteAdmin?.(u));
  const mems = sa ? Array.from(new Set([me.uid, sa.uid])) : [me.uid];

  const ref = await addDoc(collection(S.db, "study_groups"), {
    name: cleanName,
    topic: cleanTopic,
    dp: dp || (S.avatarUrl + encodeURIComponent(cleanName)),
    createdBy: myP?.username || me.email?.split('@')[0] || 'user',
    adminUid: me.uid,
    admins: mems,
    members: mems,
    createdAt: Date.now()
  });

  await S.sync();
  curTab = 'groups';
  renderSide();
  return ref;
}

document.getElementById('newGrpOpenBtn').onclick = () => {
  document.getElementById('newGrpModal').style.display = 'flex';
};
document.getElementById('gDpInp').onchange = (e) => {
  if (e.target.files[0]) S.compressImg(e.target.files[0], 150, 0.75, (u) => newGrpDp = u);
};
document.getElementById('gCreateBtn').onclick = async () => {
  const name = document.getElementById('gNameInp').value.trim().slice(0, 50);
  const topic = (document.getElementById('gTopicInp').value.trim() || 'Study').slice(0, 40);
  try {
    const ref = await createFirestoreGroup({ name, topic, dp: newGrpDp });
    document.getElementById('gNameInp').value = '';
    document.getElementById('gTopicInp').value = '';
    document.getElementById('newGrpModal').style.display = 'none';
    newGrpDp = '';
    openGroupInfo(ref.id);
  } catch (err) {
    alert(err?.message || "Group create nahi ho paya.");
  }
};

document.getElementById('giSearchMember').oninput = (e) => {
  const q = e.target.value.trim().replace(/^@/, '').toLowerCase();
  const drop = document.getElementById('giDropList');
  if (!q || !activeGid) { drop.style.display = 'none'; return; }
  const g = (S.groups || []).find(x => x.id === activeGid);
  const ex = g ? (g.members || []) : [];
  const m = (S.users || []).filter(u => !ex.includes(u.uid) && ((u.username || '').toLowerCase().includes(q) || (u.displayName || '').toLowerCase().includes(q)));
  drop.style.display = 'block';
  drop.innerHTML = m.length ? m.map(u => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0.4rem 0.6rem;border-bottom:1px solid var(--border-soft);font-size:0.8rem;">
      <span><strong>${esc(u.displayName)}</strong> (@${esc(u.username)})</span>
      <button type="button" class="btn" data-addm="${esc(u.uid)}" style="padding:0.2rem 0.6rem;font-size:0.72rem;">+ Add</button>
    </div>`).join('') : '<div style="padding:0.4rem;font-size:0.76rem;text-align:center;">No user found</div>';

  drop.querySelectorAll('[data-addm]').forEach(b => b.onclick = async () => {
    await updateDoc(doc(S.db, "study_groups", activeGid), { members: arrayUnion(b.dataset.addm) });
    document.getElementById('giSearchMember').value = '';
    drop.style.display = 'none';
    openGroupInfo(activeGid);
  });
};

async function openGroupInfo(gid) {
  await S.sync();
  activeGid = gid;
  const gRef = doc(S.db, "study_groups", gid);
  const g = (S.groups || []).find(x => x.id === gid);
  const me = S.auth?.currentUser;
  if (!g) return;

  const adms = g.admins || [g.adminUid];
  const isAdm = Boolean(me && (adms.includes(me.uid) || S.isSiteAdmin?.(me)));
  const inv = `${atob("aHR0cHM6Ly9yZWFkMjR4Ny52ZXJjZWwuYXBw")}/?join=${encodeURIComponent(gid)}`;

  document.getElementById('giDp').src = safeSrc(g.dp) || (S.avatarUrl + encodeURIComponent(g.name || 'G'));
  document.getElementById('giTitle').innerText = g.name;
  document.getElementById('giSub').innerText = `${g.topic || 'Study'} • By @${g.createdBy || 'user'}`;
  document.getElementById('giInvInp').value = inv;
  document.getElementById('giCopyInv').onclick = (e) => {
    navigator.clipboard.writeText(inv);
    e.target.innerText = "Copied!";
    setTimeout(() => e.target.innerText = "Copy Invite", 1500);
  };
  document.getElementById('giAdmBox').style.display = isAdm ? 'block' : 'none';
  document.getElementById('giAddBox').style.display = isAdm ? 'block' : 'none';
  document.getElementById('giDelBtn').style.display = isAdm ? 'inline-block' : 'none';
  document.getElementById('giRenameInp').value = g.name;
  document.getElementById('giRenameBtn').onclick = async () => {
    const n = document.getElementById('giRenameInp').value.trim().slice(0, 50);
    if (n) { await updateDoc(gRef, { name: n }); openGroupInfo(gid); }
  };
  document.getElementById('giDpFile').onchange = (e) => {
    if (e.target.files[0]) S.compressImg(e.target.files[0], 150, 0.75, async (u) => {
      await updateDoc(gRef, { dp: u });
      openGroupInfo(gid);
    });
  };

  document.getElementById('giMemList').innerHTML = (g.members || []).map(uid => {
    const u = (S.users || []).find(x => x.uid === uid) || { username: 'User', displayName: 'Student' };
    const tAdm = adms.includes(uid) || S.isSiteAdmin?.(u);
    let btns = '';
    if (isAdm && uid !== me.uid && !S.isSiteAdmin?.(u)) {
      btns += tAdm
        ? `<button type="button" data-dem="${esc(uid)}" style="background:none;border:none;color:#D97706;font-size:0.7rem;cursor:pointer;">Remove Admin</button> `
        : `<button type="button" data-pro="${esc(uid)}" style="background:none;border:none;color:#059669;font-size:0.7rem;cursor:pointer;">Make Admin</button> `;
      btns += `<button type="button" data-kck="${esc(uid)}" style="background:none;border:none;color:#EF4444;font-size:0.7rem;cursor:pointer;">Kick</button>`;
    }
    return `<div style="display:flex;justify-content:space-between;align-items:center;padding:0.35rem;border-bottom:1px solid var(--border-soft);font-size:0.78rem;"><span><strong>${esc(u.displayName)}</strong> (@${esc(u.username)}) ${tAdm ? '👑' : ''}</span><div>${btns}</div></div>`;
  }).join('');

  document.querySelectorAll('[data-pro]').forEach(b => b.onclick = async () => { await updateDoc(gRef, { admins: arrayUnion(b.dataset.pro) }); openGroupInfo(gid); });
  document.querySelectorAll('[data-dem]').forEach(b => b.onclick = async () => { await updateDoc(gRef, { admins: arrayRemove(b.dataset.dem) }); openGroupInfo(gid); });
  document.querySelectorAll('[data-kck]').forEach(b => b.onclick = async () => { await updateDoc(gRef, { members: arrayRemove(b.dataset.kck), admins: arrayRemove(b.dataset.kck) }); openGroupInfo(gid); });
  document.getElementById('giLeaveBtn').onclick = async () => {
    if (confirm("Leave group?")) {
      await updateDoc(gRef, { members: arrayRemove(me.uid), admins: arrayRemove(me.uid) });
      document.getElementById('grpInfoModal').style.display = 'none';
      document.getElementById('igPage').classList.remove('open-chat');
      await S.sync();
      renderSide();
    }
  };
  document.getElementById('giDelBtn').onclick = async () => {
    if (confirm("Delete group?")) {
      await deleteDoc(gRef);
      document.getElementById('grpInfoModal').style.display = 'none';
      document.getElementById('igPage').classList.remove('open-chat');
      await S.sync();
      renderSide();
    }
  };
  document.getElementById('grpInfoModal').style.display = 'flex';
}

function openThread(msgCol, title, isGrp, gid, dp, gAdmins, targetMeta = null) {
  const me = S.auth?.currentUser;
  if (!me) return;
  let repTxt = null;
  let latestSnap = null;

  document.getElementById('igFileClr').click();
  const p = document.getElementById('igPage');
  p.classList.add('open-chat');
  document.getElementById('igEmpty').style.display = 'none';
  document.getElementById('igThread').style.display = 'flex';

  const callBtns = isGrp
    ? `<button type="button" id="igGrpAudio" class="copy-btn" style="padding:0.25rem 0.5rem;font-size:0.72rem;">Audio</button>
       <button type="button" id="igGrpVideo" class="copy-btn" style="padding:0.25rem 0.5rem;font-size:0.72rem;">Video</button>`
    : `<button type="button" id="igDmAudio" class="copy-btn" style="padding:0.25rem 0.5rem;font-size:0.72rem;">Audio</button>
       <button type="button" id="igDmVideo" class="copy-btn" style="padding:0.25rem 0.5rem;font-size:0.72rem;">Video</button>`;

  const rBtn = isGrp
    ? `<div style="display:flex;gap:0.35rem;align-items:center;">${callBtns}<button type="button" id="igGMenu" class="copy-btn">Group Menu &#8942;</button></div>`
    : `<div style="display:flex;gap:0.35rem;align-items:center;">${callBtns}<button type="button" id="igClrDm" class="copy-btn" style="color:#DC2626;">Clear</button></div>`;

  document.getElementById('igHead').innerHTML = `
    <div style="display:flex;align-items:center;gap:0.55rem;min-width:0;">
      <button type="button" id="igBack" class="copy-btn">&larr;</button>
      <img src="${esc(safeSrc(dp) || (S.avatarUrl + encodeURIComponent(title || 'C')))}" style="width:34px;height:34px;border-radius:50%;object-fit:cover;flex-shrink:0;">
      <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(title)}</strong>
    </div>${rBtn}`;

  document.getElementById('igBack').onclick = () => p.classList.remove('open-chat');

  if (isGrp && gid) {
    document.getElementById('igGMenu').onclick = () => openGroupInfo(gid);
    const grpObj = targetMeta && targetMeta.id ? targetMeta : { id: gid, name: title };
    document.getElementById('igGrpAudio')?.addEventListener('click', () => window.R24Call?.startGroupAudioCall?.(grpObj));
    document.getElementById('igGrpVideo')?.addEventListener('click', () => window.R24Call?.startGroupVideoCall?.(grpObj));
  } else {
    const peerObj = targetMeta && targetMeta.uid ? targetMeta : null;
    document.getElementById('igDmAudio')?.addEventListener('click', () => {
      if (!peerObj?.uid) return alert("User profile sync nahi hua.");
      window.R24Call?.startDmAudioCall?.(peerObj);
    });
    document.getElementById('igDmVideo')?.addEventListener('click', () => {
      if (!peerObj?.uid) return alert("User profile sync nahi hua.");
      window.R24Call?.startDmVideoCall?.(peerObj);
    });
  }

  const clrBtn = document.getElementById('igClrDm');
  if (clrBtn) {
    clrBtn.onclick = async () => {
      if (latestSnap && !latestSnap.empty && confirm("Clear chat?")) {
        for (const it of latestSnap.docs) {
          await deleteDoc(doc(msgCol, it.id));
        }
      }
    };
  }

  const rBar = document.getElementById('igReply');
  const inp = document.getElementById('igTxtInp');
  rBar.style.display = 'none';

  const setRep = (t) => {
    repTxt = String(t || '').slice(0, 55);
    rBar.style.display = 'flex';
    rBar.innerHTML = `<span>Reply: <em>"${esc(repTxt)}"</em></span><button type="button" id="igNoRep" style="background:none;border:none;color:#EF4444;font-weight:700;cursor:pointer;">&times;</button>`;
    document.getElementById('igNoRep').onclick = () => { repTxt = null; rBar.style.display = 'none'; };
    inp.focus();
  };

  if (S.activeThreadUnsub) S.activeThreadUnsub();
  S.activeThreadUnsub = onSnapshot(query(msgCol, orderBy("createdAt", "asc")), (snap) => {
    latestSnap = snap;
    if (!isGrp && targetMeta?.uid) S.markThreadRead?.(targetMeta.uid);

    const box = document.getElementById('igMsgs');
    box.innerHTML = snap.empty ? '<p style="font-size:0.8rem;color:var(--text-muted);text-align:center;">No messages yet!</p>' : '';
    const gAdm = isGrp && ((gAdmins || []).includes(me.uid) || S.isSiteAdmin?.(me));

    snap.forEach(d => {
      const m = d.data();
      const mine = m.sender === me.uid;
      const canDel = mine || gAdm || S.isSiteAdmin?.(me);
      const w = document.createElement('div');
      w.style.cssText = `align-self:${mine ? 'flex-end' : 'flex-start'};max-width:80%;position:relative;touch-action:pan-y;`;
      const b = document.createElement('div');
      b.style.cssText = `background:${mine ? 'linear-gradient(135deg,#E1306C,#C13584)' : 'var(--bg-card)'};color:${mine ? '#fff' : 'var(--text-main)'};padding:0.5rem 0.8rem;border-radius:14px;font-size:0.84rem;border:1px solid var(--border-soft);`;

      const imgSafe = safeSrc(m.image);
      const pdfSafe = safeSrc(m.pdf);
      const sTag = (isGrp && !mine) ? `<div style="font-size:0.68rem;font-weight:700;color:#1D3B8B;">@${esc(m.senderName || 'User')}</div>` : '';
      const rTag = m.replyTo ? `<div style="font-size:0.7rem;background:rgba(0,0,0,0.14);padding:2px 6px;border-radius:5px;margin-bottom:3px;border-left:2px solid #FACC15;">&#8617; ${esc(m.replyTo)}</div>` : '';
      const iTag = imgSafe ? `<img src="${esc(imgSafe)}" data-vimg="${esc(imgSafe)}" style="max-width:100%;max-height:180px;border-radius:8px;display:block;margin-bottom:3px;cursor:pointer;">` : '';
      const pTag = pdfSafe ? `<div style="background:rgba(0,0,0,0.14);padding:0.4rem 0.6rem;border-radius:8px;margin-bottom:3px;display:flex;align-items:center;justify-content:space-between;gap:6px;"><span style="font-size:0.76rem;font-weight:700;">PDF: ${esc(m.pdfName || 'Note.pdf')}</span><a href="${esc(pdfSafe)}" download="${esc(m.pdfName || 'note.pdf')}" style="background:#FACC15;color:#132A6B;padding:2px 7px;border-radius:5px;font-size:0.7rem;font-weight:800;text-decoration:none;">Download</a></div>` : '';
      const vOpt = imgSafe ? `<button type="button" data-vimg="${esc(imgSafe)}">View / Save</button>` : '';
      const dOpt = canDel ? `<button type="button" class="mdel" style="color:#EF4444;">Delete</button>` : '';

      b.innerHTML = `<div style="display:flex;justify-content:space-between;gap:6px;"><div class="msg-body" style="flex:1;">${sTag}${rTag}${iTag}${pTag}</div><button type="button" class="mdots" style="background:none;border:none;color:inherit;font-weight:800;cursor:pointer;">&#8942;</button></div><div class="m-menu" style="display:none;"><button type="button" class="mrep">Reply</button>${vOpt}${dOpt}</div>`;

      if (m.text) {
        const bodyEl = b.querySelector('.msg-body');
        const txtNode = window.R24Security?.renderSafeMessageElement
          ? window.R24Security.renderSafeMessageElement(m.text)
          : (() => {
              const div = document.createElement('div');
              div.textContent = String(m.text);
              return div;
            })();
        bodyEl?.appendChild(txtNode);
      }

      const mn = b.querySelector('.m-menu');
      b.querySelector('.mdots').onclick = (ev) => {
        ev.stopPropagation();
        document.querySelectorAll('.m-menu').forEach(x => { if (x !== mn) x.style.display = 'none'; });
        mn.style.display = mn.style.display === 'none' ? 'block' : 'none';
      };
      b.querySelector('.mrep').onclick = () => {
        mn.style.display = 'none';
        setRep(m.text || m.pdfName || '[File]');
      };
      if (b.querySelector('.mdel')) {
        b.querySelector('.mdel').onclick = () => deleteDoc(doc(msgCol, d.id));
      }

      let sx = 0;
      w.addEventListener('touchstart', e => sx = e.touches[0].clientX, { passive: true });
      w.addEventListener('touchend', e => { if (e.changedTouches[0].clientX - sx > 45) setRep(m.text || '[File]'); });
      w.appendChild(b);
      box.appendChild(w);
    });
    box.scrollTop = box.scrollHeight;
  });

  const sendMessage = async () => {
    const txt = inp.value.trim().slice(0, 1000);
    if (!txt && !S.pendingFile) return;
    if (!canWrite(`msg:${me.uid}`, 1200)) return;
    const myP = (S.users || []).find(u => u.uid === me.uid);
    const pay = { sender: me.uid, senderName: myP?.username || 'user', text: txt, createdAt: Date.now() };
    if (S.pendingFile) {
      if (S.pendingFile.kind === 'image') pay.image = S.pendingFile.dataUrl;
      else { pay.pdf = S.pendingFile.dataUrl; pay.pdfName = S.pendingFile.name; }
      document.getElementById('igFileClr').click();
    }
    if (repTxt) { pay.replyTo = repTxt; repTxt = null; rBar.style.display = 'none'; }
    inp.value = '';
    await addDoc(msgCol, pay);
  };

  document.getElementById('igSendBtn').onclick = sendMessage;
  inp.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };
}

document.getElementById('igFileInp').onchange = (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (f.type === 'application/pdf') {
    if (f.size > 700 * 1024) return alert("PDF must be under 700 KB!");
    const r = new FileReader();
    r.onload = ev => {
      S.pendingFile = { kind: 'pdf', dataUrl: ev.target.result, name: f.name };
      document.getElementById('igFileLbl').innerText = `PDF: ${f.name.slice(0, 20)}`;
      document.getElementById('igFile').style.display = 'flex';
    };
    r.readAsDataURL(f);
  } else {
    S.compressImg(f, 680, 0.74, u => {
      S.pendingFile = { kind: 'image', dataUrl: u, name: f.name || 'photo.jpg' };
      document.getElementById('igFileLbl').innerText = `Photo: ${f.name.slice(0, 20)}`;
      document.getElementById('igFile').style.display = 'flex';
    });
  }
};
document.getElementById('igFileClr').onclick = () => {
  S.pendingFile = null;
  document.getElementById('igFileInp').value = '';
  document.getElementById('igFile').style.display = 'none';
};
document.addEventListener('click', () => document.querySelectorAll('.m-menu').forEach(x => x.style.display = 'none'));

const jp = new URLSearchParams(window.location.search).get('join');
if (jp) {
  onAuthStateChanged(S.auth, async (u) => {
    if (!u) return alert("Sign In first!");
    const r = doc(S.db, "study_groups", jp);
    const s = await getDoc(r);
    if (s.exists()) {
      await updateDoc(r, { members: arrayUnion(u.uid) });
      window.history.replaceState({}, '', window.location.pathname);
      await openIg();
      openThread(collection(S.db, "study_groups", jp, "messages"), s.data().name, true, jp, s.data().dp, s.data().admins || [s.data().adminUid], { id: jp, ...s.data() });
    }
  });
}

// Expose public bridge for index.html modal & profile stats
window.R24Groups = Object.assign(window.R24Groups || {}, {
  get groups() { return S.groups || []; },
  openIg,
  openCreateModal: () => {
    document.getElementById('newGrpModal').style.display = 'flex';
  },
  createGroup: async ({ name, topic, description } = {}) => {
    const ref = await createFirestoreGroup({ name, topic, description });
    return ref;
  },
  openGroupInfo,
  render: renderSide
});
notifyGroupsUpdated();
