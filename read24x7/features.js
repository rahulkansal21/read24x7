const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const { initializeApp, getApp, getApps } = await import(base + "firebase-app.js");
const { getAuth, onAuthStateChanged } = await import(base + "firebase-auth.js");
const { getFirestore, collection, doc, getDoc, getDocs, setDoc, query, where, orderBy, limit, arrayUnion } = await import(base + "firebase-firestore.js");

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
  if (!canWrite(`quizScore:${user.uid}`, 4000)) return;
  const scoreTxt = document.getElementById('quizScore')?.innerText || '';
  const match = scoreTxt.match(/(\d+)\s*\/\s*(\d+)/);
  if (!match) return;
  const correctCount = Number(match[1]);
  const totalCount = Number(match[2]);
  if (totalCount <= 0 || correctCount <= 0 || correctCount > totalCount) return;
  const pts = Math.min(correctCount * 10, 500);

  try {
    const uSnap = await getDoc(doc(db, "users", user.uid));
    const uname = (uSnap.exists() ? (uSnap.data().username || user.email.split('@')[0]) : user.email.split('@')[0]).slice(0, 40);
    const photo = uSnap.exists() ? (uSnap.data().photoURL || '') : '';
    const todayKey = new Date().toISOString().slice(0, 10);

    const lRef = doc(db, "leaderboard", user.uid);
    const lSnap = await getDoc(lRef);
    const prev = lSnap.exists() ? lSnap.data() : { points: 0, score: 0, quizzesTaken: 0, streak: 0, lastDay: '' };
    const prevPts = Number(prev.points || prev.score || 0);
    const nextPts = Math.min(prevPts + pts, 100000);
    const newStreak = (prev.lastDay === todayKey) ? (Number(prev.streak) || 1) : ((Number(prev.streak) || 0) + 1);

    await setDoc(lRef, {
      name: uname,
      username: uname,
      photoURL: safeHttpsHref(photo, ""),
      score: nextPts,
      points: nextPts,
      quizzesTaken: (Number(prev.quizzesTaken) || 0) + 1,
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
setInterval(enhanceCards, 1800);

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
  <button id="aiFloatBtn" style="position:fixed; bottom:20px; right:20px; z-index:180; background:linear-gradient(135deg,#1D3B8B,#2563EB); color:#fff; border:none; padding:0.75rem 1.25rem; border-radius:30px; font-family:'Poppins',sans-serif; font-weight:700; font-size:0.86rem; cursor:pointer; box-shadow:0 8px 22px rgba(29,59,139,0.4);">Ask AI Tutor</button>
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
        <button class="btn" id="aiSendBtn">Send</button>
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

  try {
    const res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    botBubble.innerHTML = `<div style="font-size:0.72rem; font-weight:700; color:#D92B2B; margin-bottom:4px;">AI Tutor • ${escapeHtml(replyTime)}</div><div>${formatAiReply(data.reply || data.error || 'No response')}</div>`;
  } catch (e) {
    botBubble.innerHTML = '<span style="color:#EF4444;">Connection error, please try again.</span>';
  }
  box.scrollTop = box.scrollHeight;
});

// 5. Scoped Support Card Admin DM Hook (does not touch navbar or other buttons)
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
    } catch (_) {
      // Ignore if Firestore rules restrict email lookup
    }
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
  );const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const { initializeApp, getApp, getApps } = await import(base + "firebase-app.js");
const { getAuth, onAuthStateChanged } = await import(base + "firebase-auth.js");
const { getFirestore, collection, doc, getDoc, getDocs, setDoc, query, where, orderBy, limit, arrayUnion } = await import(base + "firebase-firestore.js");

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

// 3. Bookmarks & Fixed WhatsApp / Telegram Share Buttons (event-driven, no polling loop)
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
  <button id="aiFloatBtn" style="position:fixed; bottom:20px; right:20px; z-index:180; background:linear-gradient(135deg,#1D3B8B,#2563EB); color:#fff; border:none; padding:0.75rem 1.25rem; border-radius:30px; font-family:'Poppins',sans-serif; font-weight:700; font-size:0.86rem; cursor:pointer; box-shadow:0 8px 22px rgba(29,59,139,0.4);">Ask AI Tutor</button>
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
        <button class="btn" id="aiSendBtn">Send</button>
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

// 5. Scoped Support Card Admin DM Hook (debounced, no full-body polling)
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
    } catch (_) {
      // Ignore if Firestore rules restrict email lookup
    }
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
  const isAdmin = Boolean(user && user.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
  const savedBtn = document.getElementById('openSavedBtn');
  if (savedBtn) savedBtn.style.opacity = user ? '1' : '0.85';
  const examsTag = document.getElementById('examsUpdatedTag');
  if (examsTag && isAdmin) examsTag.title = 'Admin access active';
  scheduleSupportWire();
});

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

wireSupportAdminButton();
const supportObserver = new MutationObserver(() => wireSupportAdminButton());
supportObserver.observe(document.body, { childList: true, subtree: true });

onAuthStateChanged(auth, (user) => {
  const isAdmin = Boolean(user && user.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
  const savedBtn = document.getElementById('openSavedBtn');
  if (savedBtn) savedBtn.style.opacity = user ? '1' : '0.85';
  const examsTag = document.getElementById('examsUpdatedTag');
  if (examsTag && isAdmin) examsTag.title = 'Admin access active';
  wireSupportAdminButton();
});
