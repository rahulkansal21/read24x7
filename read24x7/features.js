const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const { initializeApp, getApp, getApps } = await import(base + "firebase-app.js");
const { getAuth, onAuthStateChanged } = await import(base + "firebase-auth.js");
const { getFirestore, collection, doc, getDoc, getDocs, setDoc, query, orderBy, limit, arrayUnion } = await import(base + "firebase-firestore.js");

const ADMIN_EMAIL = atob("cmFodWxrYW5zYWw0OTU2QGdtYWlsLmNvbQ==");

const firebaseConfig = {
  apiKey: "AIzaSyD6l_sgglUFupFJyXUO-kjnrF2i_VJD8cU",
  authDomain: atob("cmVhZDI0eDctMTQ4ZTEuZmlyZWJhc2VhcHAuY29t"),
  projectId: "read24x7-148e1",
  storageBucket: atob("cmVhZDI0eDctMTQ4ZTEuZmlyZWJhc2VzdG9yYWdlLmFwcA=="),
  messagingSenderId: "170528800859",
  appId: "1:170528800859:web:600453eb544e186de7bf7e"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

function safeHttpsHref(raw, fallback = "https://ssc.gov.in") {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" ? u.href : fallback;
  } catch {
    return fallback;
  }
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Inject Govt. Exams, Leaderboard & Saved Notes buttons in Navbar
const nav = document.getElementById('mainNav');
if (nav && document.getElementById('navControls')) {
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
      <span class="close-modal" data-close-feat="examsModal">&times;</span>
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.8rem;">
        <h3 style="color:#059669;">Latest Govt. Exams &amp; Job Updates</h3>
        <span id="examsUpdatedTag" style="font-size:0.75rem; background:#D1FAE5; color:#065F46; padding:0.2rem 0.6rem; border-radius:12px; font-weight:700;">Live Updates</span>
      </div>
      <div id="examsListBody" style="max-height:420px; overflow-y:auto;">Loading latest exams...</div>
    </div>
  </div>

  <div class="modal-overlay" id="leaderModal">
    <div class="modal-box" style="max-width:480px;">
      <span class="close-modal" data-close-feat="leaderModal">&times;</span>
      <h3 style="color:var(--brand-red); margin-bottom:0.3rem;">Top Quiz Champions</h3>
      <p style="font-size:0.8rem; color:var(--text-muted); margin-bottom:0.9rem;">Solve daily subject quizzes to climb the leaderboard!</p>
      <div id="leaderListBody" style="max-height:360px; overflow-y:auto;">Loading rankings...</div>
    </div>
  </div>

  <div class="modal-overlay" id="savedModal">
    <div class="modal-box" style="max-width:540px;">
      <span class="close-modal" data-close-feat="savedModal">&times;</span>
      <h3 style="color:var(--brand-red); margin-bottom:0.7rem;">My Saved Bookmarks</h3>
      <div id="savedListBody" style="max-height:380px; overflow-y:auto;">Loading saved items...</div>
    </div>
  </div>
`;
document.body.appendChild(featRoot);

document.addEventListener('click', (e) => {
  const closeId = e.target?.dataset?.closeFeat;
  if (closeId) {
    const el = document.getElementById(closeId);
    if (el) el.style.display = 'none';
  }
});

// 1. Govt. Exams Live Board
document.getElementById('openExamsBtn')?.addEventListener('click', async () => {
  const modal = document.getElementById('examsModal');
  const body = document.getElementById('examsListBody');
  if (modal) modal.style.display = 'flex';
  if (!body) return;
  try {
    const snap = await getDoc(doc(db, "site_meta", "govt_exams"));
    if (!snap.exists()) {
      body.innerHTML = '<p>No exam updates available right now.</p>';
      return;
    }
    const data = snap.data();
    const tag = document.getElementById('examsUpdatedTag');
    if (tag) tag.innerText = `Updated: ${escapeHtml(data.updatedAt || 'Today')}`;
    body.innerHTML = (data.list || []).map(ex => `
      <div style="background:var(--bg-body); border:1px solid var(--border-soft); border-left:4px solid #059669; border-radius:12px; padding:0.9rem; margin-bottom:0.75rem;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem; flex-wrap:wrap;">
          <div>
            <div style="font-weight:700; font-size:0.98rem;">${escapeHtml(ex.exam || '')}</div>
            <div style="font-size:0.78rem; color:var(--text-muted);">${escapeHtml(ex.org || '')} • Qual: ${escapeHtml(ex.qualification || '')}</div>
          </div>
          <span style="background:#FEF3C7; color:#92400E; font-size:0.74rem; font-weight:700; padding:0.2rem 0.6rem; border-radius:8px;">Last Date: ${escapeHtml(ex.lastDate || '')}</span>
        </div>
        <div style="font-size:0.82rem; margin:0.45rem 0; color:var(--text-main);"><strong>Posts / Info:</strong> ${escapeHtml(ex.posts || '')}</div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:0.4rem;">
          <span style="font-size:0.75rem; color:#059669; font-weight:700;">Status: ${escapeHtml(ex.status || '')}</span>
          <a href="${safeHttpsHref(ex.officialUrl)}" target="_blank" rel="noopener noreferrer" class="btn" style="padding:0.32rem 0.75rem; font-size:0.78rem; text-decoration:none;">Official Portal &rarr;</a>
        </div>
      </div>`).join('');
  } catch (err) {
    console.warn("Exams load error:", err);
    body.innerHTML = '<p style="color:#EF4444;">Unable to load exam updates.</p>';
  }
});

// 2. Quiz Leaderboard & Streak Tracker
document.getElementById('checkQuizBtn')?.addEventListener('click', async () => {
  const user = auth.currentUser;
  if (!user) return;
  const scoreTxt = document.getElementById('quizScore')?.innerText || '';
  const match = scoreTxt.match(/(\d+)\s*\/\s*(\d+)/);
  if (!match) return;
  const pts = Number(match[1]) * 10;
  if (pts <= 0) return;

  try {
    const uSnap = await getDoc(doc(db, "users", user.uid));
    const uname = uSnap.exists() ? (uSnap.data().username || user.email.split('@')[0]) : user.email.split('@')[0];
    const photo = uSnap.exists() ? (uSnap.data().photoURL || '') : '';
    const todayKey = new Date().toISOString().slice(0, 10);

    const lRef = doc(db, "leaderboard", user.uid);
    const lSnap = await getDoc(lRef);
    const prev = lSnap.exists() ? lSnap.data() : { points: 0, quizzesTaken: 0, streak: 0, lastDay: '' };
    const newStreak = (prev.lastDay === todayKey) ? (prev.streak || 1) : ((prev.streak || 0) + 1);

    await setDoc(lRef, {
      username: uname,
      photoURL: safeHttpsHref(photo, ""),
      points: (prev.points || 0) + pts,
      quizzesTaken: (prev.quizzesTaken || 0) + 1,
      streak: newStreak,
      lastDay: todayKey
    }, { merge: true });
  } catch (err) {
    console.warn("Leaderboard update blocked:", err);
  }
});

document.getElementById('openLeaderBtn')?.addEventListener('click', async () => {
  const modal = document.getElementById('leaderModal');
  const body = document.getElementById('leaderListBody');
  if (modal) modal.style.display = 'flex';
  if (!body) return;
  try {
    const q = query(collection(db, "leaderboard"), orderBy("points", "desc"), limit(15));
    const snap = await getDocs(q);
    if (snap.empty) {
      body.innerHTML = '<p style="text-align:center; color:var(--text-muted);">No scores yet. Take a quiz to be #1!</p>';
      return;
    }
    let rank = 1, html = '';
    const avatarBase = atob("aHR0cHM6Ly9hcGkuZGljZWJlYXIuY29tLzcueC9pbml0aWFscy9zdmc/c2VlZD0=");
    snap.forEach(d => {
      const u = d.data();
      const uname = escapeHtml(u.username || 'reader');
      const avatar = safeHttpsHref(u.photoURL, avatarBase + encodeURIComponent(uname));
      html += `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:0.65rem; border-bottom:1px solid var(--border-soft);">
          <div style="display:flex; align-items:center; gap:0.65rem;">
            <strong style="width:24px; color:var(--brand-red);">#${rank++}</strong>
            <img src="${avatar}" style="width:36px; height:36px; border-radius:50%; object-fit:cover;">
            <div>
              <div style="font-weight:700; font-size:0.88rem;">@${uname}</div>
              <div style="font-size:0.74rem; color:var(--text-muted);">Streak: ${Number(u.streak || 1)} day(s) • Quizzes: ${Number(u.quizzesTaken || 1)}</div>
            </div>
          </div>
          <span style="background:#EEF2FF; color:#1D3B8B; font-weight:800; font-size:0.82rem; padding:0.25rem 0.65rem; border-radius:12px;">${Number(u.points || 0)} pts</span>
        </div>`;
    });
    body.innerHTML = html;
  } catch (err) {
    console.warn("Leaderboard load error:", err);
    body.innerHTML = '<p>Unable to load leaderboard.</p>';
  }
});

// 3. Bookmarks & Fixed WhatsApp / Telegram Share Buttons
const siteHome = atob("aHR0cHM6Ly9yZWFkMjR4Ny52ZXJjZWwuYXBw");
const waPrefix = atob("aHR0cHM6Ly9hcGkud2hhdHNhcHAuY29tL3NlbmQ/dGV4dD0=");
const tgPrefix = atob("aHR0cHM6Ly90Lm1lL3NoYXJlL3VybD91cmw9");

function enhanceCards() {
  document.querySelectorAll('.book-card, .quote-card').forEach(card => {
    if (card.querySelector('.share-save-bar')) return;
    const titleEl = card.querySelector('.book-title') || card.querySelector('.quote-text');
    if (!titleEl) return;
    const titleText =
