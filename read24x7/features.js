const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const { initializeApp, getApp, getApps } = await import(base + "firebase-app.js");
const { getAuth, onAuthStateChanged } = await import(base + "firebase-auth.js");
const {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  arrayUnion
} = await import(base + "firebase-firestore.js");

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

const canWrite = (key, gapMs = 2500) =>
  window.R24Security?.canWriteWithCooldown ? window.R24Security.canWriteWithCooldown(key, gapMs) : true;

function safeHttpsHref(raw, fallback = "https://ssc.gov.in") {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" ? u.href : fallback;
  } catch {
    return fallback;
  }
}

function escapeHtml(str = "") {
  return window.R24Security?.escapeHtml
    ? window.R24Security.escapeHtml(str)
    : String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Inject Govt. Exams, Leaderboard & Saved Notes buttons in Navbar
const nav = document.getElementById('mainNav');
if (nav && document.getElementById('navControls') && !document.getElementById('openExamsBtn')) {
  const extraNav = document.createElement('span');
  extraNav.style.cssText = 'display:inline-flex; gap:0.45rem; flex-wrap:wrap; align-items:center;';
  extraNav.innerHTML = `
    <button type="button" class="btn" style="background:linear-gradient(135deg,#059669,#10B981); padding:0.42rem 0.85rem; font-size:0.8rem;" id="openExamsBtn">Govt. Exams</button>
    <button type="button" class="copy-btn" id="openLeaderBtn">Leaderboard</button>
    <button type="button" class="copy-btn" id="openSavedBtn">Saved</button>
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
  const correctCount = Number(match[1]);
  const totalCount = Number(match[2]);
  if (totalCount <= 0 || correctCount <= 0 || correctCount > totalCount) return;
  if (!canWrite(`quizScore:${user.uid}`, 2500)) return;
  const pts = Math.min(correctCount * 10, 500);

  try {
    const uSnap = await getDoc(doc(db, "users", user.uid));
    const uname = (uSnap.exists() ? (uSnap.data().username || user.email.split('@')[0]) : user.email.split('@')[0]).slice(0, 40);
    const photo = uSnap.exists() ? (uSnap.data().photoURL || '') : '';
    const todayKey = new Date().toISOString().slice(0, 10);

    const lRef = doc(db, "leaderboard", user.uid);
    const lSnap = await getDoc(lRef);
    const prev = lSnap.exists() ? lSnap.data() : { points: 0, score: 0, quizzesTaken: 0, streak: 0, lastDay: '' };
    const prevPts = Math.trunc(Number(prev.points ?? prev.score ?? 0));
    const nextPts = Math.min(prevPts + Math.trunc(pts), 100000);
    const newStreak = (prev.lastDay === todayKey) ? (Math.trunc(Number(prev.streak)) || 1) : ((Math.trunc(Number(prev.streak)) || 0) + 1);

    await setDoc(lRef, {
      name: uname,
      username: uname,
      photoURL: safeHttpsHref(photo, ""),
      score: nextPts,
      points: nextPts,
      quizzesTaken: (Math.trunc(Number(prev.quizzesTaken)) || 0) + 1,
      streak: newStreak,
      lastDay: todayKey
    }, { merge: true });
  } catch (err) {
    console.warn("Leaderboard update blocked:", err?.code || err);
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
      const uname = escapeHtml(u.username || u.name || 'reader');
      const avatar = safeHttpsHref(u.photoURL, avatarBase + encodeURIComponent(uname));
      const pts = Number(u.points ?? u.score ?? 0);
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
          <span style="background:#EEF2FF; color:#1D3B8B; font-weight:800; font-size:0.82rem; padding:0.25rem 0.65rem; border-radius:12px;">${pts} pts</span>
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
    const titleText = titleEl.innerText.trim().slice(0, 180);
    const pdfBtn = card.querySelector('.btn-pdf');
    const shareUrl = safeHttpsHref(pdfBtn ? pdfBtn.href : siteHome, siteHome);
    const shareMsg = encodeURIComponent(titleText + " — Read & Download Free on Read24x7: " + shareUrl);
    const waLink = waPrefix + shareMsg;
    const tgLink = tgPrefix + encodeURIComponent(shareUrl) + "&text=" + encodeURIComponent(titleText);

    const bar = document.createElement('div');
    bar.className = 'share-save-bar';
    bar.style.cssText = 'display:flex; gap:0.4rem; margin-top:0.65rem; padding-top:0.55rem; border-top:1px dashed var(--border-soft); flex-wrap:wrap;';
    bar.innerHTML = `
      <a href="${waLink}" target="_blank" rel="noopener noreferrer" class="copy-btn" style="background:#DCFCE7; color:#166534; text-decoration:none;">WhatsApp</a>
      <a href="${tgLink}" target="_blank" rel="noopener noreferrer" class="copy-btn" style="background:#E0F2FE; color:#075985; text-decoration:none;">Telegram</a>
      <button type="button" class="copy-btn save-item-btn" data-save-title="${encodeURIComponent(titleText)}" data-save-url="${encodeURIComponent(shareUrl)}">Save</button>
    `;
    card.appendChild(bar);
  });
}
window.r24EnhanceCards = enhanceCards;
enhanceCards();

document.addEventListener('click', async (e) => {
  if (e.target.classList.contains('save-item-btn')) {
    const user = auth.currentUser;
    if (!user) return alert("Please Sign In with Google first to save bookmarks!");
    if (!canWrite(`save:${user.uid}`, 1500)) return;
    const title = decodeURIComponent(e.target.dataset.saveTitle || '').slice(0, 180);
    const url = safeHttpsHref(decodeURIComponent(e.target.dataset.saveUrl || siteHome), siteHome);
    try {
      await setDoc(doc(db, "users", user.uid), { savedItems: arrayUnion({ title, url }) }, { merge: true });
      e.target.innerText = "Saved!";
    } catch (err) {
      console.warn("Save bookmark error:", err);
      alert("Bookmark save nahi ho paya.");
    }
  }
});

document.getElementById('openSavedBtn')?.addEventListener('click', async () => {
  const user = auth.currentUser;
  if (!user) return alert("Please Sign In with Google first to view Saved Bookmarks!");
  const modal = document.getElementById('savedModal');
  const body = document.getElementById('savedListBody');
  if (modal) modal.style.display = 'flex';
  if (!body) return;
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    const items = snap.exists() ? (snap.data().savedItems || []) : [];
    body.innerHTML = items.length ? items.map(it => `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem; padding:0.7rem; border-bottom:1px solid var(--border-soft);">
        <div style="font-size:0.86rem; font-weight:600;">${escapeHtml(it.title || '')}</div>
        <a href="${safeHttpsHref(it.url, siteHome)}" target="_blank" rel="noopener noreferrer" class="btn" style="padding:0.3rem 0.7rem; font-size:0.78rem; text-decoration:none;">Open</a>
      </div>`).join('') : '<p style="text-align:center; color:var(--text-muted); padding:1rem;">No bookmarks yet. Click "Save" on any PDF or Quote!</p>';
  } catch (err) {
    console.warn("Saved bookmarks load error:", err);
    body.innerHTML = '<p style="color:#EF4444;">Unable to load saved bookmarks.</p>';
  }
});

// 4. 24x7 Graphical AI Study Tutor
const aiWidget = document.createElement('div');
aiWidget.innerHTML = `
  <button type="button" id="aiFloatBtn" style="position:fixed; bottom:20px; right:20px; z-index:180; background:linear-gradient(135deg,#1D3B8B,#2563EB); color:#fff; border:none; padding:0.75rem 1.25rem; border-radius:30px; font-family:'Poppins',sans-serif; font-weight:700; font-size:0.86rem; cursor:pointer; box-shadow:0 8px 22px rgba(29,59,139,0.4);">Ask AI Tutor</button>
  <div class="modal-overlay" id="aiBotModal">
    <div class="modal-box" style="max-width:540px; padding:1.2rem;">
      <span class="close-modal" data-close-feat="aiBotModal">&times;</span>
      <div style="display:flex; align-items:center; gap:0.6rem; border-bottom:1px solid var(--border-soft); padding-bottom:0.6rem; margin-bottom:0.6rem;">
        <div style="width:36px; height:36px; border-radius:50%; background:linear-gradient(135deg,#1D3B8B,#2563EB); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:0.85rem;">AI</div>
        <div>
          <h3 style="color:#1D3B8B; font-size:1.05rem; line-height:1.1;">Read24x7 Graphical AI Tutor</h3>
          <span style="font-size:0.72rem; color:#10B981; font-weight:600;">Online • Solves Photos, Graphs &amp; Exam Doubts</span>
        </div>
      </div>

      <div id="aiChatBox" style="height:310px; overflow-y:auto; background:var(--bg-body); border:1px solid var(--border-soft); border-radius:14px; padding:0.85rem; margin-bottom:0.6rem; display:flex; flex-direction:column; gap:0.75rem;">
        <div style="align-self:flex-start; background:var(--bg-card); border:1px solid var(--border-soft); padding:0.7rem 0.9rem; border-radius:14px 14px 14px 4px; max-width:86%; font-size:0.84rem;">
          <strong>AI Tutor:</strong> Namaste! Mujhse koi bhi question poochein, <strong>Photo</strong> upload karein, ya <strong>Graph / Diagram</strong> banwayein!
        </div>
      </div>

      <div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-bottom:0.55rem;">
        <button type="button" class="copy-btn ai-chip" data-prompt="Draw a labeled right-angled triangle and explain Pythagoras theorem">Triangle Graph</button>
        <button type="button" class="copy-btn ai-chip" data-prompt="Show a bar graph comparing GDP growth of India 2022 to 2026">Bar Chart</button>
        <button type="button" class="copy-btn ai-chip" data-prompt="Explain Article 356 in simple Hinglish bullets">Polity Trick</button>
      </div>

      <div id="aiImgPreviewWrap" style="display:none; align-items:center; justify-content:space-between; background:#EEF2FF; padding:0.35rem 0.7rem; border-radius:8px; margin-bottom:0.5rem; font-size:0.76rem; color:#1D3B8B;">
        <span id="aiImgName">Image attached</span>
        <button type="button" id="aiClearImg" style="background:none; border:none; color:#EF4444; font-weight:700; cursor:pointer;">Remove</button>
      </div>

      <div style="display:flex; gap:0.45rem; align-items:center;">
        <label for="aiImgInput" class="copy-btn" style="padding:0.62rem 0.8rem; cursor:pointer; margin:0; font-weight:700;">Photo</label>
        <input type="file" id="aiImgInput" accept="image/*" style="display:none;">
        <input type="text" id="aiQInput" maxlength="1000" placeholder="Ask question or request a graph..." style="flex:1; padding:0.62rem; border-radius:10px; border:1.5px solid var(--border-soft); background:var(--bg-body); color:var(--text-main); font-size:0.85rem;">
        <button type="button" class="btn" id="aiSendBtn">Send</button>
      </div>
    </div>
  </div>
`;
document.body.appendChild(aiWidget);

let aiImgBase64 = null, aiImgMime = null, aiImgDataUrl = null;

document.getElementById('aiFloatBtn')?.addEventListener('click', () => {
  const modal = document.getElementById('aiBotModal');
  if (modal) modal.style.display = 'flex';
});
document.querySelectorAll('.ai-chip').forEach(btn => {
  btn.addEventListener('click', () => {
    const inp = document.getElementById('aiQInput');
    if (inp) inp.value = btn.dataset.prompt || '';
    document.getElementById('aiSendBtn')?.click();
  });
});

document.getElementById('aiImgInput')?.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 800;
      const scale = img.width > maxW ? (maxW / img.width) : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      aiImgDataUrl = canvas.toDataURL('image/jpeg', 0.72);
      aiImgBase64 = aiImgDataUrl.split(',')[1];
      aiImgMime = 'image/jpeg';
      const nameEl = document.getElementById('aiImgName');
      const wrapEl = document.getElementById('aiImgPreviewWrap');
      if (nameEl) nameEl.innerText = `Ready: ${file.name.slice(0, 18)}`;
      if (wrapEl) wrapEl.style.display = 'flex';
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

document.getElementById('aiClearImg')?.addEventListener('click', () => {
  aiImgBase64 = null; aiImgMime = null; aiImgDataUrl = null;
  const inp = document.getElementById('aiImgInput');
  const wrap = document.getElementById('aiImgPreviewWrap');
  if (inp) inp.value = '';
  if (wrap) wrap.style.display = 'none';
});

function sanitizeSvg(svgRaw) {
  try {
    const docSvg = new DOMParser().parseFromString(svgRaw, "image/svg+xml");
    const svg = docSvg.querySelector("svg");
    if (!svg || docSvg.querySelector("parsererror")) return "";
    svg.querySelectorAll("script, foreignObject, iframe, object, embed").forEach(n => n.remove());
    svg.querySelectorAll("*").forEach(el => {
      [...el.attributes].forEach(attr => {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim().toLowerCase();
        if (name.startsWith("on") || ((name === "href" || name === "xlink:href") && val.startsWith("javascript:"))) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return new XMLSerializer().serializeToString(svg);
  } catch {
    return "";
  }
}

function formatAiReply(raw = "") {
  const svgMatch = String(raw).match(/<svg[\s\S]*?<\/svg>/i);
  const safeSvg = svgMatch ? sanitizeSvg(svgMatch[0]) : "";
  const cleanText = String(raw).replace(/<svg[\s\S]*?<\/svg>/gi, '').replace(/```html|```svg|```/gi, '').trim();
  const formatted = escapeHtml(cleanText)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
  return formatted + (safeSvg ? `<div style="margin-top:8px; overflow-x:auto;">${safeSvg}</div>` : '');
}

document.getElementById('aiSendBtn')?.addEventListener('click', async () => {
  const inp = document.getElementById('aiQInput');
  const q = (inp?.value || '').trim().slice(0, 1000);
  if (!q && !aiImgBase64) return;
  if (!canWrite("aiAsk", 2000)) return;
  const box = document.getElementById('aiChatBox');
  if (!box) return;
  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const safeImgDataUrl = /^data:image\/(jpeg|png|webp);base64,/i.test(String(aiImgDataUrl || '')) ? aiImgDataUrl : '';
  const userBubble = document.createElement('div');
  userBubble.style.cssText = 'align-self:flex-end; background:linear-gradient(135deg,#1D3B8B,#2563EB); color:#fff; padding:0.65rem 0.9rem; border-radius:14px 14px 4px 14px; max-width:82%; font-size:0.84rem; box-shadow:0 3px 10px rgba(29,59,139,0.2);';
  userBubble.innerHTML = `${safeImgDataUrl ? `<img src="${escapeHtml(safeImgDataUrl)}" style="max-width:100%; max-height:140px; border-radius:8px; display:block; margin-bottom:5px;">` : ''}<div>${escapeHtml(q || 'Verify this question image')}</div><div style="font-size:0.65rem; opacity:0.8; text-align:right; margin-top:3px;">You • ${escapeHtml(timeStr)}</div>`;
  box.appendChild(userBubble);

  const botBubble = document.createElement('div');
  botBubble.style.cssText = 'align-self:flex-start; background:var(--bg-card); border:1px solid var(--border-soft); border-left:4px solid #D92B2B; padding:0.75rem 0.95rem; border-radius:14px 14px 14px 4px; max-width:90%; font-size:0.84rem; line-height:1.55; box-shadow:var(--shadow-card);';
  botBubble.innerHTML = '<span style="color:var(--text-muted); font-style:italic;">AI Tutor is solving &amp; drawing...</span>';
  box.appendChild(botBubble);
  box.scrollTop = box.scrollHeight;

  const payload = { question: q, imageBase64: aiImgBase64, mimeType: aiImgMime };
  if (inp) inp.value = '';
  document.getElementById('aiClearImg')?.click();

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    botBubble.innerHTML = `<div style="font-size:0.72rem; font-weight:700; color:#D92B2B; margin-bottom:4px;">AI Tutor • ${escapeHtml(replyTime)}</div><div>${formatAiReply(data.reply || data.error || 'No response')}</div>`;
  } catch (e) {
    const msg = e?.name === 'AbortError' ? 'Request timed out, please try again.' : 'Connection error, please try again.';
    botBubble.innerHTML = `<span style="color:#EF4444;">${escapeHtml(msg)}</span>`;
  } finally {
    clearTimeout(timerId);
  }
  box.scrollTop = box.scrollHeight;
});

// 5. Real WebRTC Call Engine (DM + Group Mesh Call + Fixed Video Track + Ringtone + Mute + Speaker + Flip)
const callRoot = document.createElement('div');
callRoot.innerHTML = `
  <div class="modal-overlay" id="r24CallModal" style="z-index:9999;">
    <div class="modal-box" style="max-width:480px; text-align:center;">
      <h3 id="r24CallTitle" style="color:var(--brand-red); margin-bottom:0.25rem;">Voice / Video Call</h3>
      <div id="r24CallPeer" style="font-size:0.86rem; font-weight:600; color:var(--text-muted); margin-bottom:0.2rem;"></div>
      <div id="r24CallStatus" style="font-size:0.82rem; font-weight:700; color:#1D3B8B; margin-bottom:0.85rem;">Connecting...</div>

      <div id="r24VideoStage" style="display:none; position:relative; background:#0F172A; border-radius:14px; overflow:hidden; margin-bottom:0.9rem; min-height:210px; max-height:300px;">
        <video id="r24RemoteVideo" autoplay playsinline style="width:100%; height:100%; object-fit:cover;"></video>
        <video id="r24LocalVideo" autoplay playsinline muted style="position:absolute; right:10px; bottom:10px; width:112px; height:76px; object-fit:cover; border-radius:10px; border:2px solid #fff; background:#1E293B;"></video>
      </div>
      <audio id="r24RemoteAudio" autoplay playsinline></audio>

      <div id="r24IncomingActions" style="display:none; justify-content:center; gap:0.75rem; margin-bottom:0.8rem;">
        <button type="button" class="btn" id="r24AcceptCallBtn" style="background:#059669;">Accept</button>
        <button type="button" class="btn" id="r24RejectCallBtn" style="background:#DC2626;">Decline</button>
      </div>

      <div style="display:flex; justify-content:center; gap:0.5rem; flex-wrap:wrap;">
        <button type="button" class="copy-btn" id="r24MuteBtn">Mute</button>
        <button type="button" class="copy-btn" id="r24SpeakerBtn">Speaker: On</button>
        <button type="button" class="copy-btn" id="r24CamBtn" style="display:none;">Cam Off</button>
        <button type="button" class="copy-btn" id="r24FlipBtn" style="display:none;">Flip</button>
        <button type="button" class="btn" id="r24HangupBtn" style="background:#DC2626;">End Call</button>
      </div>
    </div>
  </div>
`;
document.body.appendChild(callRoot);

const rtcConfig = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" }
  ]
};

let ringTimer = null, ringCtx = null;
function startRingtone(isIncoming = false) {
  stopRingtone();
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ringCtx = new AudioCtx();
    const playTone = () => {
      if (!ringCtx) return;
      const osc = ringCtx.createOscillator();
      const gain = ringCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = isIncoming ? 587.33 : 440;
      gain.gain.value = 0.05;
      osc.connect(gain);
      gain.connect(ringCtx.destination);
      osc.start();
      setTimeout(() => { try { osc.stop(); } catch (_) {} }, 450);
    };
    playTone();
    ringTimer = setInterval(playTone, isIncoming ? 1400 : 2200);
  } catch (_) {}
}
function stopRingtone() {
  if (ringTimer) { clearInterval(ringTimer); ringTimer = null; }
  if (ringCtx) { ringCtx.close().catch(() => {}); ringCtx = null; }
}

const DISMISSED_CALLS_KEY = "r24_dismissed_calls_v1";
const SESSION_BOOT_TS = Date.now();
const MAX_DM_RING_AGE_MS = 90 * 1000;
const MAX_GROUP_CALL_AGE_MS = 30 * 60 * 1000;

function getDismissedCalls() {
  try {
    const s = JSON.parse(sessionStorage.getItem(DISMISSED_CALLS_KEY) || "[]");
    const l = JSON.parse(localStorage.getItem(DISMISSED_CALLS_KEY) || "[]");
    return new Set([...s, ...l].map(String));
  } catch {
    return new Set();
  }
}

function markCallDismissed(callId) {
  if (!callId) return;
  const set = getDismissedCalls();
  set.add(String(callId));
  const list = [...set].slice(-200);
  try { sessionStorage.setItem(DISMISSED_CALLS_KEY, JSON.stringify(list)); } catch (_) {}
  try { localStorage.setItem(DISMISSED_CALLS_KEY, JSON.stringify(list)); } catch (_) {}
}

function isStaleCallDoc(data, maxAgeMs) {
  if (!data) return true;
  if (data.status && data.status !== "ringing" && data.status !== "active") return true;
  const ts = Number(data.createdAt || 0);
  if (!ts) return true;
  return (Date.now() - ts) > maxAgeMs;
}

const callState = {
  pc: null,
  localStream: null,
  chatId: null,
  callId: null,
  isVideo: false,
  facingMode: "user",
  muted: false,
  speakerOn: true,
  unsubCall: null,
  unsubRemoteCand: null,
  incomingUnsubs: [],
  pendingCandQueue: []
};

const groupCallState = {
  groupId: null,
  callId: null,
  isVideo: false,
  localStream: null,
  peers: new Map(),
  peerCleanups: new Map(),
  unsubPeers: null,
  tiles: new Map()
};

function makeDmChatId(uidA, uidB) {
  return [String(uidA || ""), String(uidB || "")].sort().join("_");
}

function setCallStatus(text) {
  const el = document.getElementById('r24CallStatus');
  if (el) el.innerText = text;
}

function setCallUiState({ peer, status, isVideo, incoming }) {
  document.getElementById('r24CallModal').style.display = 'flex';
  document.getElementById('r24CallTitle').innerText = isVideo ? 'Video Call' : 'Audio Call';
  document.getElementById('r24CallPeer').innerText = peer || '';
  setCallStatus(status || '');
  document.getElementById('r24VideoStage').style.display = isVideo ? 'block' : 'none';
  document.getElementById('r24CamBtn').style.display = isVideo ? 'inline-block' : 'none';
  document.getElementById('r24FlipBtn').style.display = isVideo ? 'inline-block' : 'none';
  document.getElementById('r24IncomingActions').style.display = incoming ? 'flex' : 'none';
}

async function getCallMediaStream(isVideo, facingMode = "user") {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera/Mic API unavailable (HTTPS required).");
  }
  if (!isVideo) {
    return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: { facingMode: { ideal: facingMode }, width: { ideal: 640 }, height: { ideal: 480 } }
    });
  } catch (err) {
    console.warn("Video getUserMedia failed, falling back to audio:", err?.name || err);
    alert(`Camera access nahi mila (${err?.name || "error"}) — audio call par fallback ho raha hai.`);
    return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  }
}

async function flushQueuedCandidates(pc) {
  while (callState.pendingCandQueue.length && pc.remoteDescription) {
    const cand = callState.pendingCandQueue.shift();
    try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) {}
  }
}

function renderGroupTiles() {
  const stage = document.getElementById('r24VideoStage');
  if (!stage) return;
  let grid = document.getElementById('r24GroupGrid');
  if (!grid) {
    grid = document.createElement('div');
    grid.id = 'r24GroupGrid';
    grid.style.cssText = 'display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:6px; padding:6px; height:100%; overflow:auto;';
    stage.appendChild(grid);
  }
  grid.innerHTML = '';
  groupCallState.tiles.forEach((entry, key) => {
    const tile = document.createElement('div');
    tile.style.cssText = 'position:relative; background:#1E293B; border-radius:10px; overflow:hidden; min-height:95px; display:flex; align-items:center; justify-content:center; color:#fff; font-size:0.75rem;';
    if (entry.stream && entry.isVideo) {
      const vid = document.createElement('video');
      vid.autoplay = true;
      vid.playsInline = true;
      vid.muted = key === 'local';
      vid.srcObject = entry.stream;
      vid.style.cssText = 'width:100%; height:100%; object-fit:cover;';
      tile.appendChild(vid);
      vid.play?.().catch(() => {});
    } else if (entry.stream) {
      const aud = document.createElement('audio');
      aud.autoplay = true;
      aud.playsInline = true;
      aud.muted = key === 'local';
      aud.srcObject = entry.stream;
      tile.appendChild(aud);
      aud.play?.().catch(() => {});
    }
    const label = document.createElement('span');
    label.textContent = entry.label;
    label.style.cssText = 'position:absolute; left:6px; bottom:6px; background:rgba(0,0,0,0.65); padding:2px 6px; border-radius:6px;';
    tile.appendChild(label);
    grid.appendChild(tile);
  });
}

async function cleanupDmCall(remoteUpdate = false) {
  stopRingtone();
  if (callState.callId) markCallDismissed(callState.callId);
  if (remoteUpdate && callState.chatId && callState.callId) {
    try {
      await updateDoc(doc(db, "chats", callState.chatId, "calls", callState.callId), { status: "ended", endedAt: Date.now() });
    } catch (_) {}
  }
  callState.unsubCall?.(); callState.unsubCall = null;
  callState.unsubRemoteCand?.(); callState.unsubRemoteCand = null;
  callState.pendingCandQueue = [];
  if (callState.pc) { callState.pc.close(); callState.pc = null; }
  if (callState.localStream) {
    callState.localStream.getTracks().forEach(t => t.stop());
    callState.localStream = null;
  }
  const localVid = document.getElementById('r24LocalVideo');
  const remoteVid = document.getElementById('r24RemoteVideo');
  if (localVid) localVid.srcObject = null;
  if (remoteVid) remoteVid.srcObject = null;
  callState.chatId = null;
  callState.callId = null;
  callState.isVideo = false;
  callState.muted = false;
  document.getElementById('r24MuteBtn').innerText = 'Mute';
  document.getElementById('r24CallModal').style.display = 'none';
}

async function cleanupGroupCall(remoteUpdate = true) {
  stopRingtone();
  const me = auth.currentUser;
  if (groupCallState.callId) markCallDismissed(groupCallState.callId);
  if (me && groupCallState.groupId && groupCallState.callId) {
    await setDoc(
      doc(db, "study_groups", groupCallState.groupId, "calls", groupCallState.callId, "peers", me.uid),
      { status: "left" },
      { merge: true }
    ).catch(() => {});
    if (remoteUpdate) {
      await updateDoc(
        doc(db, "study_groups", groupCallState.groupId, "calls", groupCallState.callId),
        { status: "ended", endedAt: Date.now() }
      ).catch(() => {});
    }
  }
  groupCallState.unsubPeers?.(); groupCallState.unsubPeers = null;
  groupCallState.peerCleanups.forEach(fn => { try { fn(); } catch (_) {} });
  groupCallState.peerCleanups.clear();
  groupCallState.peers.forEach(pc => pc.close());
  groupCallState.peers.clear();
  groupCallState.localStream?.getTracks().forEach(t => t.stop());
  groupCallState.localStream = null;
  groupCallState.groupId = null;
  groupCallState.callId = null;
  groupCallState.isVideo = false;
  groupCallState.tiles.clear();
  document.getElementById('r24GroupGrid')?.remove();
  document.getElementById('r24RemoteVideo').style.display = '';
  document.getElementById('r24LocalVideo').style.display = '';
  document.getElementById('r24CallModal').style.display = 'none';
}

async function cleanupAllCalls(remoteUpdate = false) {
  if (groupCallState.callId) await cleanupGroupCall(remoteUpdate);
  await cleanupDmCall(remoteUpdate);
}

async function setupPeerConnection(chatId, callId, isCaller, isVideo) {
  const stream = await getCallMediaStream(isVideo, callState.facingMode);
  const hasVideo = stream.getVideoTracks().length > 0;
  callState.localStream = stream;
  callState.isVideo = hasVideo;

  const localVid = document.getElementById('r24LocalVideo');
  const stage = document.getElementById('r24VideoStage');
  if (localVid) {
    localVid.srcObject = hasVideo ? stream : null;
    if (hasVideo) localVid.play?.().catch(() => {});
  }
  if (stage) stage.style.display = hasVideo ? 'block' : 'none';
  document.getElementById('r24CamBtn').style.display = hasVideo ? 'inline-block' : 'none';
  document.getElementById('r24FlipBtn').style.display = hasVideo ? 'inline-block' : 'none';
  document.getElementById('r24CallTitle').innerText = hasVideo ? 'Video Call' : 'Audio Call';

  const pc = new RTCPeerConnection(rtcConfig);
  callState.pc = pc;
  stream.getTracks().forEach(track => pc.addTrack(track, stream));

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "connected") setCallStatus("Connected");
    else if (pc.connectionState === "failed") setCallStatus("Connection failed (Network/Firewall)");
  };

  pc.ontrack = (ev) => {
    const remoteStream = ev.streams?.[0];
    if (!remoteStream) return;
    const remoteAudio = document.getElementById('r24RemoteAudio');
    const remoteVideo = document.getElementById('r24RemoteVideo');
    const hasRemoteVideo = remoteStream.getVideoTracks().length > 0 || ev.track?.kind === "video";

    if (remoteAudio) {
      remoteAudio.srcObject = remoteStream;
      remoteAudio.play?.().catch(() => {});
    }
    if (remoteVideo && hasRemoteVideo) {
      remoteVideo.srcObject = remoteStream;
      remoteVideo.play?.().catch(() => {});
      if (stage) stage.style.display = 'block';
      document.getElementById('r24CallTitle').innerText = 'Video Call';
    }
    setCallStatus("Connected");
  };

  const candCol = collection(db, "chats", chatId, "calls", callId, isCaller ? "callerCandidates" : "calleeCandidates");
  const remoteCandCol = collection(db, "chats", chatId, "calls", callId, isCaller ? "calleeCandidates" : "callerCandidates");

  pc.onicecandidate = async (ev) => {
    if (ev.candidate) await addDoc(candCol, ev.candidate.toJSON()).catch(() => {});
  };

  callState.unsubRemoteCand = onSnapshot(remoteCandCol, async (snap) => {
    for (const ch of snap.docChanges()) {
      if (ch.type !== "added" || !callState.pc) continue;
      const cand = ch.doc.data();
      if (callState.pc.remoteDescription) {
        try { await callState.pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) {}
      } else {
        callState.pendingCandQueue.push(cand);
      }
    }
  });

  return { pc, hasVideo };
}

async function ensureLocalGroupStream(isVideo) {
  if (groupCallState.localStream) return groupCallState.localStream;
  const stream = await getCallMediaStream(isVideo, callState.facingMode);
  const hasVideo = stream.getVideoTracks().length > 0;
  groupCallState.localStream = stream;
  groupCallState.isVideo = hasVideo;
  groupCallState.tiles.set('local', { label: 'You', stream, isVideo: hasVideo });
  renderGroupTiles();
  return stream;
}

async function attachGroupMeshPeer(groupId, callId, remoteUid, remoteName, initiator) {
  const me = auth.currentUser;
  if (!me || remoteUid === me.uid || groupCallState.peers.has(remoteUid)) return;

  const stream = await ensureLocalGroupStream(groupCallState.isVideo);
  const pc = new RTCPeerConnection(rtcConfig);
  groupCallState.peers.set(remoteUid, pc);
  stream.getTracks().forEach(t => pc.addTrack(t, stream));

  pc.ontrack = (ev) => {
    const remoteStream = ev.streams?.[0];
    if (!remoteStream) return;
    const hasRemoteVideo = remoteStream.getVideoTracks().length > 0 || groupCallState.isVideo;
    groupCallState.tiles.set(remoteUid, { label: remoteName || 'Member', stream: remoteStream, isVideo: hasRemoteVideo });
    renderGroupTiles();
  };

  const myPeerRef = doc(db, "study_groups", groupId, "calls", callId, "peers", me.uid);
  const remotePeerRef = doc(db, "study_groups", groupId, "calls", callId, "peers", remoteUid);
  const myCandCol = collection(myPeerRef, `cand_${remoteUid}`);
  const remoteCandCol = collection(remotePeerRef, `cand_${me.uid}`);

  pc.onicecandidate = async (ev) => {
    if (ev.candidate) await addDoc(myCandCol, ev.candidate.toJSON()).catch(() => {});
  };

  const unsubCand = onSnapshot(remoteCandCol, (snap) => {
    snap.docChanges().forEach(async (ch) => {
      if (ch.type === "added" && groupCallState.peers.get(remoteUid) === pc) {
        try { await pc.addIceCandidate(new RTCIceCandidate(ch.doc.data())); } catch (_) {}
      }
    });
  });

  const unsubSignal = onSnapshot(remotePeerRef, async (snap) => {
    const d = snap.data();
    if (!d) return;
    if (d.status === "left") {
      pc.close();
      groupCallState.peers.delete(remoteUid);
      groupCallState.tiles.delete(remoteUid);
      renderGroupTiles();
      groupCallState.peerCleanups.get(remoteUid)?.();
      groupCallState.peerCleanups.delete(remoteUid);
      return;
    }
    if (!initiator && d.offer && !pc.currentRemoteDescription) {
      await pc.setRemoteDescription(new RTCSessionDescription(d.offer)).catch(() => {});
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await setDoc(myPeerRef, { uid: me.uid, name: me.displayName || me.email, status: "active", answer: { type: answer.type, sdp: answer.sdp } }, { merge: true });
    }
    if (initiator && d.answer && !pc.currentRemoteDescription) {
      await pc.setRemoteDescription(new RTCSessionDescription(d.answer)).catch(() => {});
    }
  });

  groupCallState.peerCleanups.set(remoteUid, () => { unsubCand(); unsubSignal(); });

  if (initiator) {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await setDoc(myPeerRef, { uid: me.uid, name: me.displayName || me.email, status: "active", offer: { type: offer.type, sdp: offer.sdp } }, { merge: true });
  }
}

function watchIncomingDmCalls(user) {
  const peers = (window.R24Social?.users || []).filter(u => u.uid && u.uid !== user.uid);
  peers.forEach(peer => {
    const chatId = makeDmChatId(user.uid, peer.uid);
    const qCalls = query(
      collection(db, "chats", chatId, "calls"),
      where("calleeUid", "==", user.uid),
      where("status", "==", "ringing")
    );
    const unsub = onSnapshot(qCalls, (snap) => {
      const dismissed = getDismissedCalls();
      snap.docChanges().forEach((ch) => {
        if (ch.type !== "added" || callState.callId || groupCallState.callId) return;
        const d = ch.doc.data();
        if (!d?.offer || dismissed.has(ch.doc.id) || isStaleCallDoc(d, MAX_DM_RING_AGE_MS)) return;
        window._r24PendingCall = { chatId, snap: ch.doc };
        setCallUiState({
          peer: d.callerName || `@${peer.username || "User"}`,
          status: "Incoming call...",
          isVideo: Boolean(d.isVideo),
          incoming: true
        });
        startRingtone(true);
      });
    }, () => {});
    callState.incomingUnsubs.push(unsub);
  });
}

// Optional Web Push (FCM) token helper for closed-app / background call alerts
window.R24Push = {
  async registerToken(token) {
    const me = auth.currentUser;
    if (!me || !token) return;
    await setDoc(
      doc(db, "users", me.uid),
      { fcmTokens: arrayUnion(String(token).slice(0, 500)) },
      { merge: true }
    ).catch(() => {});
  }
};

window.R24Call = {
  async startPeerCall(peerUser, isVideo = false) {
    const me = auth.currentUser;
    if (!me) return alert("Pehle Google login karein.");
    const peerUid = peerUser?.uid || peerUser?.id;
    if (!peerUid || peerUid === me.uid) return alert("Valid peer user select karein.");

    const chatId = makeDmChatId(me.uid, peerUid);
    setCallUiState({
      peer: `@${peerUser?.username || peerUser?.displayName || "user"}`,
      status: "Requesting mic/cam...",
      isVideo,
      incoming: false
    });

    try {
      const { pc, hasVideo } = await setupPeerConnection(chatId, "pending", true, isVideo);
      const callRef = await addDoc(collection(db, "chats", chatId, "calls"), {
        callerUid: me.uid,
        callerName: me.displayName || me.email,
        calleeUid: peerUid,
        calleeName: peerUser?.username || peerUser?.displayName || "User",
        isVideo: hasVideo,
        status: "ringing",
        createdAt: Date.now()
      });

      callState.unsubRemoteCand?.();
      const candCol = collection(db, "chats", chatId, "calls", callRef.id, "callerCandidates");
      const remoteCandCol = collection(db, "chats", chatId, "calls", callRef.id, "calleeCandidates");
      pc.onicecandidate = async (ev) => {
        if (ev.candidate) await addDoc(candCol, ev.candidate.toJSON()).catch(() => {});
      };
      callState.unsubRemoteCand = onSnapshot(remoteCandCol, async (snap) => {
        for (const ch of snap.docChanges()) {
          if (ch.type !== "added" || !callState.pc) continue;
          const cand = ch.doc.data();
          if (callState.pc.remoteDescription) {
            try { await callState.pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) {}
          } else {
            callState.pendingCandQueue.push(cand);
          }
        }
      });

      callState.chatId = chatId;
      callState.callId = callRef.id;
      setCallStatus("Ringing...");
      startRingtone(false);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await updateDoc(callRef, { offer: { type: offer.type, sdp: offer.sdp } });

      callState.unsubCall = onSnapshot(callRef, async (snap) => {
        const data = snap.data();
        if (!data) return;
        if (data.status === "ended" || data.status === "declined") {
          await cleanupDmCall(false);
          return;
        }
        if (data.answer && !pc.currentRemoteDescription) {
          stopRingtone();
          setCallStatus("Connecting media...");
          await pc.setRemoteDescription(new RTCSessionDescription(data.answer)).catch(() => {});
          await flushQueuedCandidates(pc);
        }
      });
    } catch (err) {
      console.error("Call start failed:", err);
      alert(`Call start nahi ho payi: ${err?.message || err}`);
      await cleanupDmCall(false);
    }
  },

  startDmAudioCall(peerUser) { return this.startPeerCall(peerUser, false); },
  startDmVideoCall(peerUser) { return this.startPeerCall(peerUser, true); },

  async acceptIncoming(chatId, callDoc) {
    const data = callDoc.data();
    callState.chatId = chatId;
    callState.callId = callDoc.id;
    const requestedVideo = Boolean(data.isVideo);
    stopRingtone();
    setCallUiState({
      peer: data.callerName || "Caller",
      status: "Connecting...",
      isVideo: requestedVideo,
      incoming: false
    });

    try {
      const { pc } = await setupPeerConnection(chatId, callDoc.id, false, requestedVideo);
      await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
      await flushQueuedCandidates(pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await updateDoc(callDoc.ref, { status: "active", answer: { type: answer.type, sdp: answer.sdp } });
      setCallStatus("Connecting media...");

      callState.unsubCall = onSnapshot(callDoc.ref, async (s) => {
        if (s.data()?.status === "ended") await cleanupDmCall(false);
      });
    } catch (err) {
      console.error("Accept failed:", err);
      alert(`Call accept nahi ho payi: ${err?.message || err}`);
      await cleanupDmCall(true);
    }
  },

  async startGroupCall(groupObj, isVideo = false) {
    const me = auth.currentUser;
    if (!me) return alert("Pehle Google login karein.");
    const groupId = typeof groupObj === "string" ? groupObj : groupObj?.id;
    const groupName = typeof groupObj === "string" ? "Study Group" : (groupObj?.name || "Study Group");
    if (!groupId) return alert("Group ID missing hai.");

    const stream = await ensureLocalGroupStream(Boolean(isVideo));
    const hasVideo = stream.getVideoTracks().length > 0;
    const callRef = await addDoc(collection(db, "study_groups", groupId, "calls"), {
      groupId,
      groupName,
      hostUid: me.uid,
      isVideo: hasVideo,
      status: "active",
      createdAt: Date.now()
    });
    await this.joinGroupCall(groupId, callRef.id, groupName, hasVideo);
  },

  startGroupAudioCall(groupObj) { return this.startGroupCall(groupObj, false); },
  startGroupVideoCall(groupObj) { return this.startGroupCall(groupObj, true); },

  async joinGroupCall(groupId, callId, groupName = "Study Group", isVideo = false) {
    const me = auth.currentUser;
    if (!me) return alert("Pehle Google login karein.");
    stopRingtone();
    groupCallState.unsubPeers?.(); groupCallState.unsubPeers = null;
    groupCallState.groupId = groupId;
    groupCallState.callId = callId;
    groupCallState.isVideo = Boolean(isVideo);
    groupCallState.tiles.clear();

    setCallUiState({ peer: groupName, status: "Group Call Active", isVideo: Boolean(isVideo), incoming: false });
    document.getElementById('r24VideoStage').style.display = 'block';
    document.getElementById('r24RemoteVideo').style.display = 'none';
    document.getElementById('r24LocalVideo').style.display = 'none';

    await ensureLocalGroupStream(Boolean(isVideo));
    const myPeerRef = doc(db, "study_groups", groupId, "calls", callId, "peers", me.uid);
    await setDoc(myPeerRef, { uid: me.uid, name: me.displayName || me.email, status: "active", joinedAt: Date.now() }, { merge: true });

    const peersCol = collection(db, "study_groups", groupId, "calls", callId, "peers");
    groupCallState.unsubPeers = onSnapshot(peersCol, (snap) => {
      snap.docChanges().forEach((ch) => {
        const p = ch.doc.data();
        if (!p?.uid || p.uid === me.uid) return;
        if (ch.type === "removed" || p.status === "left") {
          groupCallState.peers.get(p.uid)?.close();
          groupCallState.peers.delete(p.uid);
          groupCallState.tiles.delete(p.uid);
          groupCallState.peerCleanups.get(p.uid)?.();
          groupCallState.peerCleanups.delete(p.uid);
          renderGroupTiles();
          return;
        }
        attachGroupMeshPeer(groupId, callId, p.uid, p.name || "Member", me.uid < p.uid);
      });
    });
  },

  refreshWatchers() {
    const user = auth.currentUser;
    callState.incomingUnsubs.forEach(fn => { try { fn(); } catch (_) {} });
    callState.incomingUnsubs = [];
    if (!user) return;

    watchIncomingDmCalls(user);

    const myGroups = (window.R24Social?.groups || []).filter(g => (g.members || []).includes(user.uid));
    myGroups.forEach(g => {
      const grpCallsQ = query(collection(db, "study_groups", g.id, "calls"), where("status", "==", "active"));
      const unsub = onSnapshot(grpCallsQ, (snap) => {
        const dismissed = getDismissedCalls();
        snap.docChanges().forEach((ch) => {
          if (ch.type !== "added" || callState.callId || groupCallState.callId) return;
          const d = ch.doc.data();
          if (!d || d.hostUid === user.uid || dismissed.has(ch.doc.id) || isStaleCallDoc(d, MAX_GROUP_CALL_AGE_MS)) return;
          if (Number(d.createdAt || 0) < SESSION_BOOT_TS - (5 * 60 * 1000)) return;
          window._r24PendingGroupCall = { groupId: g.id, callId: ch.doc.id, groupName: g.name || "Study Group", isVideo: Boolean(d.isVideo) };
          setCallUiState({ peer: `${g.name || "Group"} (${d.groupName || "Call"})`, status: "Incoming group call...", isVideo: Boolean(d.isVideo), incoming: true });
          startRingtone(true);
        });
      }, () => {});
      callState.incomingUnsubs.push(unsub);
    });
  }
};

document.getElementById('r24AcceptCallBtn')?.addEventListener('click', () => {
  if (window._r24PendingGroupCall) {
    const g = window._r24PendingGroupCall;
    window._r24PendingGroupCall = null;
    window.R24Call.joinGroupCall(g.groupId, g.callId, g.groupName, g.isVideo);
    return;
  }
  if (window._r24PendingCall) {
    const pending = window._r24PendingCall;
    window._r24PendingCall = null;
    window.R24Call.acceptIncoming(pending.chatId, pending.snap);
  }
});

document.getElementById('r24RejectCallBtn')?.addEventListener('click', async () => {
  const pendingGroup = window._r24PendingGroupCall;
  const pendingDm = window._r24PendingCall;
  window._r24PendingGroupCall = null;
  window._r24PendingCall = null;

  if (pendingGroup?.callId) {
    markCallDismissed(pendingGroup.callId);
    if (pendingGroup.groupId) {
      await updateDoc(
        doc(db, "study_groups", pendingGroup.groupId, "calls", pendingGroup.callId),
        { status: "ended", endedAt: Date.now() }
      ).catch(() => {});
    }
  }
  if (pendingDm?.snap) {
    markCallDismissed(pendingDm.snap.id);
    await updateDoc(pendingDm.snap.ref, { status: "declined", endedAt: Date.now() }).catch(() => {});
  }
  cleanupAllCalls(false);
});

document.getElementById('r24HangupBtn')?.addEventListener('click', () => cleanupAllCalls(true));

document.getElementById('r24MuteBtn')?.addEventListener('click', (e) => {
  const stream = groupCallState.localStream || callState.localStream;
  const track = stream?.getAudioTracks?.()[0];
  if (!track) return;
  callState.muted = !callState.muted;
  track.enabled = !callState.muted;
  e.target.innerText = callState.muted ? 'Unmute' : 'Mute';
});

document.getElementById('r24SpeakerBtn')?.addEventListener('click', async (e) => {
  callState.speakerOn = !callState.speakerOn;
  const audioEl = document.getElementById('r24RemoteAudio');
  if (audioEl) {
    audioEl.muted = false;
    audioEl.volume = callState.speakerOn ? 1 : 0.35;
    if (typeof audioEl.setSinkId === "function") {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter(d => d.kind === "audiooutput");
        const target = outputs.find(d => /speaker|loud/i.test(d.label)) || outputs[0];
        if (target) await audioEl.setSinkId(callState.speakerOn ? target.deviceId : "");
      } catch (_) {}
    }
  }
  e.target.innerText = callState.speakerOn ? 'Speaker: On' : 'Speaker: Soft';
});

document.getElementById('r24CamBtn')?.addEventListener('click', (e) => {
  const stream = groupCallState.localStream || callState.localStream;
  const track = stream?.getVideoTracks?.()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  e.target.innerText = track.enabled ? 'Cam Off' : 'Cam On';
});

let r24FlipInFlight = false;

document.getElementById('r24FlipBtn')?.addEventListener('click', async () => {
  if (r24FlipInFlight) return;

  const isGroupCall = Boolean(groupCallState.localStream || groupCallState.callId);
  const activeStream = isGroupCall ? groupCallState.localStream : callState.localStream;
  if (!activeStream) return;

  const currentVideoTrack = activeStream.getVideoTracks()[0];
  if (!currentVideoTrack) {
    alert("Is call mein active video track nahi hai.");
    return;
  }

  r24FlipInFlight = true;
  const wasCamEnabled = currentVideoTrack.enabled;
  const currentSettings = currentVideoTrack.getSettings?.() || {};
  const nextFacing = callState.facingMode === "user" ? "environment" : "user";
  let newStream = null;

  try {
    try {
      newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { exact: nextFacing }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
    } catch (_) {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter(d => d.kind === "videoinput");
      if (cams.length < 2) {
        alert("Sirf 1 hi camera mila — flip karne ke liye second camera chahiye.");
        return;
      }

      const currentIdx = cams.findIndex(c => c.deviceId && c.deviceId === currentSettings.deviceId);
      const nextCam = currentIdx >= 0
        ? cams[(currentIdx + 1) % cams.length]
        : cams.find(c => c.deviceId && c.deviceId !== currentSettings.deviceId);

      if (!nextCam?.deviceId || nextCam.deviceId === currentSettings.deviceId) {
        alert("Doosra camera switch nahi ho paya.");
        return;
      }

      newStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: nextCam.deviceId }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
    }

    const newTracks = newStream.getVideoTracks();
    const newTrack = newTracks[0];
    if (!newTrack) throw new Error("No video track in new stream");

    newTracks.slice(1).forEach(t => t.stop());
    newTrack.enabled = wasCamEnabled;

    const pcs = isGroupCall
      ? [...groupCallState.peers.values()]
      : (callState.pc ? [callState.pc] : []);

    let replacedAny = false;
    for (const pc of pcs) {
      const sender = pc.getSenders().find(s => s.track?.kind === "video");
      if (sender) {
        await sender.replaceTrack(newTrack);
        replacedAny = true;
      } else {
        const transceiver = pc.getTransceivers?.().find(t => t.receiver?.track?.kind === "video");
        if (transceiver?.sender) {
          await transceiver.sender.replaceTrack(newTrack);
          replacedAny = true;
        } else {
          pc.addTrack(newTrack, activeStream);
          replacedAny = true;
        }
      }
    }

    activeStream.removeTrack(currentVideoTrack);
    currentVideoTrack.stop();
    activeStream.addTrack(newTrack);
    callState.facingMode = nextFacing;

    if (isGroupCall) {
      groupCallState.isVideo = true;
      groupCallState.tiles.set('local', { label: 'You', stream: activeStream, isVideo: true });
      renderGroupTiles();
    } else {
      callState.isVideo = true;
      const localVid = document.getElementById('r24LocalVideo');
      if (localVid) {
        localVid.srcObject = activeStream;
        localVid.play?.().catch(() => {});
      }
    }

    if (pcs.length > 0 && !replacedAny) {
      console.warn("No RTCRtpSender with video track found to replace.");
    }
  } catch (err) {
    newStream?.getTracks().forEach(t => t.stop());
    console.warn("Flip camera failed:", err?.name || err);
    alert(`Camera flip nahi ho paya (${err?.name || err?.message || "error"}).`);
  } finally {
    r24FlipInFlight = false;
  }
});

// 6. Scoped Support Card Admin DM Hook
async function resolveAdminUser() {
  const social = window.R24Social;
  if (!social?.db) return null;

  await social.sync?.();
  const adminEmail = (social.SITE_ADMIN_EMAIL || ADMIN_EMAIL || "").toLowerCase();
  const users = social.users || [];

  let adminUser = users.find(
    (u) =>
      (u.email && u.email.toLowerCase() === adminEmail) ||
      u.role === "admin" ||
      u.isAdmin === true
  );

  if (!adminUser && adminEmail) {
    try {
      const snap = await getDocs(query(collection(db, "users"), where("email", "==", adminEmail)));
      if (!snap.empty) {
        const d = snap.docs[0];
        adminUser = { uid: d.id, ...d.data() };
      }
    } catch (_) {}
  }
  return adminUser || null;
}

window.openAdminDirectMessage = async function () {
  const social = window.R24Social;
  if (!social?.auth?.currentUser) {
    alert("Admin ko direct message karne ke liye pehle Google login karein.");
    document.getElementById("openAuthBtn")?.click();
    return;
  }
  const adminUser = await resolveAdminUser();
  if (adminUser && typeof window.openIgDirectToUser === "function") {
    window.openIgDirectToUser(adminUser);
    return;
  }
  if (adminUser?.username && typeof window.openPubUser === "function") {
    window.openPubUser(adminUser.username);
    return;
  }
  alert("Admin profile abhi directory mein sync nahi hua hai. Kripya Email Support use karein.");
};

function wireSupportAdminButton() {
  const headings = [...document.querySelectorAll("h1, h2, h3, h4, div, p, strong")];
  const supportCard = headings
    .find((el) => /^direct help on read24x7$/i.test((el.textContent || "").trim()))
    ?.closest("div[style], section, article, .card, .box");
  if (!supportCard) return;

  if (!supportCard.querySelector(".r24-admin-badge")) {
    const badge = document.createElement("div");
    badge.className = "r24-admin-badge";
    badge.style.cssText = "font-size:0.76rem; font-weight:700; color:#1D3B8B; margin:0.35rem 0 0.55rem;";
    badge.textContent = "Admin: Site Admin (Direct Support)";
    const desc = supportCard.querySelector("p");
    if (desc) desc.insertAdjacentElement("afterend", badge);
  }

  const btn = [...supportCard.querySelectorAll("button, a")].find((el) =>
    /open messages|message admin|direct message/i.test((el.textContent || "").trim())
  );

  if (btn && !btn.dataset.adminDmWired) {
    btn.dataset.adminDmWired = "1";
    btn.textContent = "Message Admin";
    btn.removeAttribute("href");
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      window.openAdminDirectMessage();
    }, true);
  }
}

let supportWireTimer = null;
function scheduleSupportWire() {
  clearTimeout(supportWireTimer);
  supportWireTimer = setTimeout(wireSupportAdminButton, 150);
}

wireSupportAdminButton();
const supportTarget = document.getElementById('modalsRoot')?.parentElement || document.body;
const supportObserver = new MutationObserver((mutations) => {
  const hasRelevantNode = mutations.some(m =>
    [...m.addedNodes].some(n => n.nodeType === 1 && (n.matches?.('[id*="support"], .card, .box, section') || n.querySelector?.('button, a, h3, h4')))
  );
  if (hasRelevantNode) scheduleSupportWire();
});
supportObserver.observe(supportTarget, { childList: true, subtree: true });

onAuthStateChanged(auth, (user) => {
  callState.incomingUnsubs.forEach(fn => { try { fn(); } catch (_) {} });
  callState.incomingUnsubs = [];

  const isAdmin = Boolean(user && user.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
  const savedBtn = document.getElementById('openSavedBtn');
  if (savedBtn) savedBtn.style.opacity = user ? '1' : '0.85';
  const examsTag = document.getElementById('examsUpdatedTag');
  if (examsTag && isAdmin) examsTag.title = 'Admin access active';
  scheduleSupportWire();

  if (!user) return;
  window.R24Call.refreshWatchers();
});
