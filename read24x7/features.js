const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const { getApp } = await import(base + "firebase-app.js");
const { getAuth } = await import(base + "firebase-auth.js");
const { getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, increment, query, orderBy, limit, arrayUnion, arrayRemove } = await import(base + "firebase-firestore.js");

const app = getApp();
const auth = getAuth(app);
const db = getFirestore(app);

// Inject Govt. Exams, Leaderboard & Saved Notes buttons in Navbar
const nav = document.getElementById('mainNav');
if (nav) {
  const extraNav = document.createElement('span');
  extraNav.style.cssText = 'display:inline-flex; gap:0.45rem; flex-wrap:wrap; align-items:center;';
  extraNav.innerHTML = `
    <button class="btn" style="background:linear-gradient(135deg,#059669,#10B981); padding:0.42rem 0.85rem; font-size:0.8rem;" id="openExamsBtn">Govt. Exams</button>
    <button class="copy-btn" id="openLeaderBtn">Leaderboard</button>
    <button class="copy-btn" id="openSavedBtn">Saved</button>
  `;
  nav.insertBefore(extraNav, document.getElementById('navControls'));
}

// Inject Modals for Govt Exams, Leaderboard & Saved Library
const featRoot = document.createElement('div');
featRoot.innerHTML = `
  <div class="modal-overlay" id="examsModal">
    <div class="modal-box" style="max-width:680px;">
      <span class="close-modal" onclick="document.getElementById('examsModal').style.display='none'">&times;</span>
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.8rem;">
        <h3 style="color:#059669;">Latest Govt. Exams &amp; Job Updates</h3>
        <span id="examsUpdatedTag" style="font-size:0.75rem; background:#D1FAE5; color:#065F46; padding:0.2rem 0.6rem; border-radius:12px; font-weight:700;">Live Updates</span>
      </div>
      <div id="examsListBody" style="max-height:420px; overflow-y:auto;">Loading latest exams...</div>
    </div>
  </div>

  <div class="modal-overlay" id="leaderModal">
    <div class="modal-box" style="max-width:480px;">
      <span class="close-modal" onclick="document.getElementById('leaderModal').style.display='none'">&times;</span>
      <h3 style="color:var(--brand-red); margin-bottom:0.3rem;">Top Quiz Champions</h3>
      <p style="font-size:0.8rem; color:var(--text-muted); margin-bottom:0.9rem;">Solve daily subject quizzes to climb the leaderboard!</p>
      <div id="leaderListBody" style="max-height:360px; overflow-y:auto;">Loading rankings...</div>
    </div>
  </div>

  <div class="modal-overlay" id="savedModal">
    <div class="modal-box" style="max-width:540px;">
      <span class="close-modal" onclick="document.getElementById('savedModal').style.display='none'">&times;</span>
      <h3 style="color:var(--brand-red); margin-bottom:0.7rem;">My Saved Bookmarks</h3>
      <div id="savedListBody" style="max-height:380px; overflow-y:auto;">Loading saved items...</div>
    </div>
  </div>
`;
document.body.appendChild(featRoot);
// 1. Govt. Exams Live Board
document.getElementById('openExamsBtn').onclick = async () => {
  document.getElementById('examsModal').style.display = 'flex';
  const body = document.getElementById('examsListBody');
  try {
    const snap = await getDoc(doc(db, "site_meta", "govt_exams"));
    if (!snap.exists()) return body.innerHTML = '<p>No exam updates available right now.</p>';
    const data = snap.data();
    document.getElementById('examsUpdatedTag').innerText = `Updated: ${data.updatedAt || 'Today'}`;
    body.innerHTML = (data.list || []).map(ex => `
      <div style="background:var(--bg-body); border:1px solid var(--border-soft); border-left:4px solid #059669; border-radius:12px; padding:0.9rem; margin-bottom:0.75rem;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem; flex-wrap:wrap;">
          <div>
            <div style="font-weight:700; font-size:0.98rem;">${ex.exam}</div>
            <div style="font-size:0.78rem; color:var(--text-muted);">${ex.org} • Qual: ${ex.qualification}</div>
          </div>
          <span style="background:#FEF3C7; color:#92400E; font-size:0.74rem; font-weight:700; padding:0.2rem 0.6rem; border-radius:8px;">Last Date: ${ex.lastDate}</span>
        </div>
        <div style="font-size:0.82rem; margin:0.45rem 0; color:var(--text-main);"><strong>Posts / Info:</strong> ${ex.posts}</div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:0.4rem;">
          <span style="font-size:0.75rem; color:#059669; font-weight:700;">Status: ${ex.status}</span>
          <a href="${ex.officialUrl || 'https://ssc.gov.in'}" target="_blank" rel="noopener" class="btn" style="padding:0.32rem 0.75rem; font-size:0.78rem; text-decoration:none;">Official Portal &rarr;</a>
        </div>
      </div>`).join('');
  } catch (err) { body.innerHTML = '<p style="color:#EF4444;">Unable to load exam updates.</p>'; }
};

// 2. Quiz Leaderboard & Streak Tracker
document.getElementById('checkQuizBtn')?.addEventListener('click', async () => {
  const user = auth.currentUser;
  if (!user) return;
  const scoreTxt = document.getElementById('quizScore')?.innerText || '';
  const match = scoreTxt.match(/(\d+)\s*\/\s*(\d+)/);
  if (!match) return;
  const pts = Number(match[1]) * 10;
  if (pts <= 0) return;

  const uSnap = await getDoc(doc(db, "users", user.uid));
  const uname = uSnap.exists() ? uSnap.data().username : user.email.split('@')[0];
  const photo = uSnap.exists() ? (uSnap.data().photoURL || '') : '';
  const todayKey = new Date().toISOString().slice(0, 10);

  const lRef = doc(db, "leaderboard", user.uid);
  const lSnap = await getDoc(lRef);
  const prev = lSnap.exists() ? lSnap.data() : { points: 0, quizzesTaken: 0, streak: 0, lastDay: '' };
  const newStreak = (prev.lastDay === todayKey) ? (prev.streak || 1) : ((prev.streak || 0) + 1);

  await setDoc(lRef, {
    username: uname,
    photoURL: photo,
    points: (prev.points || 0) + pts,
    quizzesTaken: (prev.quizzesTaken || 0) + 1,
    streak: newStreak,
    lastDay: todayKey
  }, { merge: true });
});

document.getElementById('openLeaderBtn').onclick = async () => {
  document.getElementById('leaderModal').style.display = 'flex';
  const body = document.getElementById('leaderListBody');
  try {
    const q = query(collection(db, "leaderboard"), orderBy("points", "desc"), limit(15));
    const snap = await getDocs(q);
    if (snap.empty) return body.innerHTML = '<p style="text-align:center; color:var(--text-muted);">No scores yet. Take a quiz to be #1!</p>';
    let rank = 1, html = '';
    snap.forEach(d => {
      const u = d.data();
      html += `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:0.65rem; border-bottom:1px solid var(--border-soft);">
          <div style="display:flex; align-items:center; gap:0.65rem;">
            <strong style="width:24px; color:var(--brand-red);">#${rank++}</strong>
            <img src="${u.photoURL || 'https://dicebear.com' + u.username}" style="width:36px; height:36px; border-radius:50%; object-fit:cover;">
            <div>
              <div style="font-weight:700; font-size:0.88rem;">@${u.username}</div>
              <div style="font-size:0.74rem; color:var(--text-muted);">Streak: ${u.streak || 1} day(s) • Quizzes: ${u.quizzesTaken || 1}</div>
            </div>
          </div>
          <span style="background:#EEF2FF; color:#1D3B8B; font-weight:800; font-size:0.82rem; padding:0.25rem 0.65rem; border-radius:12px;">${u.points} pts</span>
        </div>`;
    });
    body.innerHTML = html;
  } catch (err) { body.innerHTML = '<p>Unable to load leaderboard.</p>'; }
};
// 3. Bookmarks & WhatsApp / Telegram Share Buttons on Every Card
function enhanceCards() {
  document.querySelectorAll('.book-card, .quote-card').forEach(card => {
    if (card.querySelector('.share-save-bar')) return;
    const titleEl = card.querySelector('.book-title') || card.querySelector('.quote-text');
    if (!titleEl) return;
    const titleText = titleEl.innerText.trim();
    const pdfBtn = card.querySelector('.btn-pdf');
    const shareUrl = pdfBtn ? pdfBtn.href : 'https://vercel.app';
    const shareMsg = encodeURIComponent(`${titleText} — Read & Download Free on Read24x7: ${shareUrl}`);

    const bar = document.createElement('div');
    bar.className = 'share-save-bar';
    bar.style.cssText = 'display:flex; gap:0.4rem; margin-top:0.65rem; padding-top:0.55rem; border-top:1px dashed var(--border-soft); flex-wrap:wrap;';
    bar.innerHTML = `
           <a href="https://whatsapp.com{shareMsg}" target="_blank" rel="noopener" class="copy-btn" style="background:#DCFCE7; color:#166534; text-decoration:none;">WhatsApp</a>
      <a href="https://t.me{encodeURIComponent(shareUrl)}&text=${encodeURIComponent(titleText)}" target="_blank" rel="noopener" class="copy-btn" style="background:#E0F2FE; color:#075985; text-decoration:none;">Telegram</a>
      <button type="button" class="copy-btn save-item-btn" data-save-title="${encodeURIComponent(titleText)}" data-save-url="${encodeURIComponent(shareUrl)}">Save</button>
    `;
    card.appendChild(bar);
  });
}
setInterval(enhanceCards, 1800);

document.addEventListener('click', async (e) => {
  if (e.target.classList.contains('save-item-btn')) {
    const user = auth.currentUser;
    if (!user) return alert("Please Sign In with Google first to save bookmarks!");
    const title = decodeURIComponent(e.target.dataset.saveTitle);
    const url = decodeURIComponent(e.target.dataset.saveUrl);
    await setDoc(doc(db, "users", user.uid), { savedItems: arrayUnion({ title, url }) }, { merge: true });
    e.target.innerText = "Saved!";
  }
});

document.getElementById('openSavedBtn').onclick = async () => {
  const user = auth.currentUser;
  if (!user) return alert("Please Sign In with Google first to view Saved Bookmarks!");
  document.getElementById('savedModal').style.display = 'flex';
  const body = document.getElementById('savedListBody');
  const snap = await getDoc(doc(db, "users", user.uid));
  const items = snap.exists() ? (snap.data().savedItems || []) : [];
  body.innerHTML = items.length ? items.map(it => `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem; padding:0.7rem; border-bottom:1px solid var(--border-soft);">
      <div style="font-size:0.86rem; font-weight:600;">${it.title}</div>
      <a href="${it.url}" target="_blank" class="btn" style="padding:0.3rem 0.7rem; font-size:0.78rem; text-decoration:none;">Open</a>
    </div>`).join('') : '<p style="text-align:center; color:var(--text-muted); padding:1rem;">No bookmarks yet. Click "Save" on any PDF or Quote!</p>';
};
