const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const { initializeApp } = await import(base + "firebase-app.js");
const { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } = await import(base + "firebase-auth.js");
const { getFirestore, collection, addDoc, getDocs, doc, setDoc, getDoc, updateDoc, deleteDoc, query, where } = await import(base + "firebase-firestore.js");

const ADMIN_EMAIL = atob("cmFodWxrYW5zYWw0OTU2QGdtYWlsLmNvbQ==");

const firebaseConfig = {
  apiKey: "AIzaSyD6l_sgglUFupFJyXUO-kjnrF2i_VJD8cU",
  authDomain: atob("cmVhZDI0eDctMTQ4ZTEuZmlyZWJhc2VhcHAuY29t"),
  projectId: "read24x7-148e1",
  storageBucket: atob("cmVhZDI0eDctMTQ4ZTEuZmlyZWJhc2VzdG9yYWdlLmFwcA=="),
  messagingSenderId: "170528800859",
  appId: "1:170528800859:web:600453eb544e186de7bf7e"
};

const ALLOWED_PDF_HOSTS = [
  "read24x7.vercel.app",
  "drive.google.com",
  "docs.google.com",
  "archive.org",
  "gutenberg.org",
  "www.gutenberg.org"
];

const escText = (s = '') => (
  window.R24Security?.escapeHtml
    ? window.R24Security.escapeHtml(s)
    : String(s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]))
);

const canWrite = (key, gapMs = 2500) =>
  window.R24Security?.canWriteWithCooldown ? window.R24Security.canWriteWithCooldown(key, gapMs) : true;

function normalizePdfUrl(rawUrl) {
  if (!rawUrl) return "";
  const s = String(rawUrl).trim();
  if (s.startsWith("/pdfs/") || s.startsWith("./pdfs/")) {
    return s.replace(/^\.\//, "/");
  }
  try {
    const u = new URL(s);
    if (u.protocol !== "https:") return "";
    const ok = ALLOWED_PDF_HOSTS.some(h => u.hostname === h || u.hostname.endsWith("." + h));
    return ok ? u.toString() : "";
  } catch {
    return "";
  }
}

document.getElementById('navControls').innerHTML = `
  <button class="btn" id="openUploadBtn" style="display:none;">+ Add Quote / Book</button>
  <button class="btn btn-outline" id="openProfileBtn" style="display:none;">My Profile</button>
  <button class="btn btn-outline" id="openAuthBtn">Login / Sign Up</button>
  <button class="copy-btn" id="logoutBtn" style="display:none;">Logout</button>
`;

document.getElementById('filterContainer').innerHTML = ['All', 'Motivation', 'Wisdom', 'Books']
  .map((c, i) => '<button class="filter-btn ' + (i === 0 ? 'active' : '') + '" data-cat="' + (c === 'All' ? 'all' : c) + '">' + c + '</button>').join('');

const searchBox = document.querySelector('.search-box');
const spotlightDiv = document.createElement('div');
spotlightDiv.id = 'quoteSpotlight';
spotlightDiv.style.cssText = 'background:var(--bg-card); border:1px solid var(--border-soft); border-left:5px solid #D92B2B; border-radius:16px; padding:1.3rem 1.5rem; margin-bottom:2rem; box-shadow:var(--shadow-card);';
spotlightDiv.innerHTML = `
  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem; flex-wrap:wrap; gap:0.5rem;">
    <span style="font-size:0.78rem; font-weight:700; color:#D92B2B; text-transform:uppercase;">Quote of the Moment (Auto-updates every 5 min)</span>
    <div style="display:flex; gap:0.5rem;"><button class="copy-btn" id="nextSpotBtn">Next Quote</button><button class="copy-btn" id="copySpotBtn">Copy</button></div>
  </div>
  <div id="spotText" style="font-size:1.12rem; font-style:italic; margin-bottom:0.4rem;">Loading quote...</div>
  <div id="spotAuthor" style="font-size:0.86rem; color:var(--text-muted); font-weight:600;"></div>
`;
searchBox?.parentNode?.insertBefore(spotlightDiv, searchBox);

const booksHeader = document.querySelector('#books-section .section-header');
const subjBar = document.createElement('div');
subjBar.className = 'filters';
subjBar.innerHTML = ['All', 'History', 'Indian Polity', 'Geography', 'Economics', 'Static GK', 'General Science', 'Daily Current Affairs']
  .map((s, i) => `<button class="filter-btn book-cat-btn ${i === 0 ? 'active' : ''}" data-bcat="${s === 'All' ? 'all' : s}">${s}</button>`).join('');
booksHeader?.appendChild(subjBar);

document.getElementById('modalsRoot').innerHTML = `
  <div class="modal-overlay" id="authModal">
    <div class="modal-box" style="text-align:center;">
      <span class="close-modal" data-close="authModal">&times;</span>
      <h3 style="color:var(--brand-red); margin-bottom:0.4rem;">Sign In to Read24x7</h3>
      <p style="font-size:0.82rem; color:var(--text-muted); margin-bottom:1.2rem;">100% Verified Google Sign-In — No Fake Accounts</p>
      <button class="google-btn" id="googleLoginBtn" style="display:flex; align-items:center; justify-content:center; gap:10px; font-size:0.95rem;">
        <strong>G</strong> Continue with Google
      </button>
      <p id="authMsg" style="color:#EF4444; font-size:0.82rem; margin-top:0.6rem;"></p>
    </div>
  </div>

  <div class="modal-overlay" id="profileModal">
    <div class="modal-box">
      <span class="close-modal" data-close="profileModal">&times;</span>
      <h3 style="color:var(--brand-red); margin-bottom:0.3rem;">My Profile</h3>
      <p style="font-size:0.78rem; color:#10B981; font-weight:700; margin-bottom:1rem;">Verified Google Account</p>
      <div class="form-group"><label>Display Name</label><input type="text" id="profName" maxlength="80"></div>
      <div class="form-group"><label>Username (@handle)</label><input type="text" id="profUsername" maxlength="30"></div>
      <div class="form-group"><label>Exam Goal / Bio</label><input type="text" id="profGoal" maxlength="160" placeholder="e.g. SSC CGL & Railway Aspirant"></div>
      <div class="form-group"><label>Email</label><input type="text" id="profEmail" disabled style="opacity:0.7;"></div>
      <button class="btn" style="width:100%;" id="saveProfileBtn">Save Profile Changes</button>
    </div>
  </div>

  <div class="modal-overlay" id="uploadModal">
    <div class="modal-box">
      <span class="close-modal" data-close="uploadModal">&times;</span>
      <h3 id="modalHeading" style="color:var(--brand-red); margin-bottom:0.5rem;">Add to Read24x7</h3>
      <input type="hidden" id="editDocId" value="">
      <div class="form-group" id="typeSelectorWrap"><label>What do you want to add?</label><select id="uploadType"><option value="quote">Quote</option><option value="book">Book PDF Link</option></select></div>
      <div id="quoteFields">
        <div class="form-group"><label>Quote Text</label><textarea id="qText" rows="3" maxlength="600"></textarea></div>
        <div class="form-group"><label>Author</label><input type="text" id="qAuthor" maxlength="120"></div>
        <div class="form-group"><label>Category</label><select id="qCategory"><option value="Motivation">Motivation</option><option value="Wisdom">Wisdom</option><option value="Books">Books</option></select></div>
      </div>
      <div id="bookFields" style="display:none;">
        <div class="form-group"><label>Book Title</label><input type="text" id="bTitle" maxlength="180"></div>
        <div class="form-group"><label>Author</label><input type="text" id="bAuthor" maxlength="120"></div>
        <div class="form-group"><label>Category</label><input type="text" id="bCategory" maxlength="60" placeholder="e.g. Static GK, History"></div>
        <div class="form-group"><label>Short Description</label><textarea id="bDesc" rows="2" maxlength="500"></textarea></div>
        <div class="form-group"><label>Google Drive PDF Link</label><input type="url" id="bLink" maxlength="500" placeholder="Paste Google Drive link"></div>
      </div>
      <button class="btn" style="width:100%;" id="submitBtn">Save &amp; Submit</button>
    </div>
  </div>

  <div class="modal-overlay" id="quizModal">
    <div class="modal-box" style="max-width:600px;">
      <span class="close-modal" data-close="quizModal">&times;</span>
      <h3 id="quizTitle" style="color:var(--brand-red); margin-bottom:0.5rem;">Practice Quiz</h3>

      <div id="quizSummary" style="display:none; padding:0.85rem 1rem; border-radius:12px; background:var(--bg-body); border:1px solid var(--border-soft); margin-bottom:0.9rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
          <strong id="quizScore" style="font-size:1rem; color:#10B981;"></strong>
          <span id="quizAccuracy" style="font-size:0.8rem; font-weight:700; color:var(--brand-blue);"></span>
        </div>
        <div id="quizFilterBar" style="display:flex; gap:0.4rem; margin-top:0.65rem; flex-wrap:wrap;">
          <button type="button" class="filter-btn active" data-qfilter="all">All</button>
          <button type="button" class="filter-btn" data-qfilter="wrong">Wrong Only</button>
          <button type="button" class="filter-btn" data-qfilter="correct">Correct Only</button>
        </div>
      </div>

      <div id="quizBody"></div>

      <div style="display:flex; gap:0.5rem; margin-top:1rem; flex-wrap:wrap;">
        <button class="btn" style="flex:1;" id="checkQuizBtn">Submit &amp; Check Score</button>
        <button class="btn btn-outline" id="retryQuizBtn" style="display:none;">Retry Quiz</button>
      </div>
    </div>
  </div>
`;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
let currentUserProfile = null;

async function ensureUserProfile(user) {
  try {
    const ref = doc(db, "users", user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      currentUserProfile = snap.data();
    } else {
      const baseUser = (user.email.split('@')[0]).toLowerCase().replace(/[^a-z0-9]/g, '') + Math.floor(100 + Math.random() * 900);
      currentUserProfile = {
        email: user.email,
        displayName: user.displayName || user.email.split('@')[0],
        username: baseUser,
        examTarget: "Learner & Reader",
        photoURL: user.photoURL || "",
        createdAt: Date.now()
      };
      await setDoc(ref, currentUserProfile);
    }
    if (currentUserProfile?.username) {
      document.getElementById('openProfileBtn').innerText = `@${currentUserProfile.username}`;
    }
  } catch (err) {
    console.warn("Profile sync skipped:", err?.code || err);
  }
}

onAuthStateChanged(auth, async (user) => {
  const loggedIn = Boolean(user);
  document.getElementById('openAuthBtn').style.display = loggedIn ? 'none' : 'inline-block';
  document.getElementById('openUploadBtn').style.display = loggedIn ? 'inline-block' : 'none';
  document.getElementById('openProfileBtn').style.display = loggedIn ? 'inline-block' : 'none';
  document.getElementById('logoutBtn').style.display = loggedIn ? 'inline-block' : 'none';
  const adminPanel = document.getElementById('adminPanel');
  if (adminPanel) {
    adminPanel.style.display = (loggedIn && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) ? 'block' : 'none';
  }
  if (loggedIn) await ensureUserProfile(user);
  loadFromDatabase();
});

document.getElementById('googleLoginBtn').onclick = async () => {
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    document.getElementById('authModal').style.display = 'none';
  } catch (err) {
    document.getElementById('authMsg').innerText = err.message;
  }
};

document.getElementById('openProfileBtn').onclick = () => {
  if (!auth.currentUser || !currentUserProfile) return;
  document.getElementById('profName').value = currentUserProfile.displayName || '';
  document.getElementById('profUsername').value = currentUserProfile.username || '';
  document.getElementById('profGoal').value = currentUserProfile.examTarget || '';
  document.getElementById('profEmail').value = auth.currentUser.email;
  document.getElementById('profileModal').style.display = 'flex';
};

document.getElementById('saveProfileBtn').onclick = async () => {
  const user = auth.currentUser; if (!user) return;
  if (!canWrite(`profileSave:${user.uid}`, 3000)) return alert("Thoda wait karein.");
  const newName = document.getElementById('profName').value.trim().slice(0, 80);
  const newUname = document.getElementById('profUsername').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 30);
  const newGoal = document.getElementById('profGoal').value.trim().slice(0, 160);
  if (newUname.length < 3) return alert("Username must be at least 3 characters.");
  if (newUname !== currentUserProfile?.username) {
    const qSnap = await getDocs(query(collection(db, "users"), where("username", "==", newUname)));
    if (!qSnap.empty) return alert("This username is already taken!");
  }
  currentUserProfile = { ...(currentUserProfile || {}), displayName: newName, username: newUname, examTarget: newGoal };
  await setDoc(doc(db, "users", user.uid), { displayName: newName, username: newUname, examTarget: newGoal }, { merge: true });
  document.getElementById('openProfileBtn').innerText = `@${newUname}`;
  document.getElementById('profileModal').style.display = 'none';
  alert("Profile updated!");
};

const defaultQuotes = [
  { id: 'demo1', text: "Arise, awake, and stop not till the goal is reached.", author: "Swami Vivekananda", category: "Motivation", isDemo: true },
  { id: 'demo2', text: "Dream, dream, dream. Dreams transform into thoughts and thoughts result in action.", author: "Dr. A.P.J. Abdul Kalam", category: "Motivation", isDemo: true },
  { id: 'demo3', text: "Success is the sum of small efforts, repeated day in and day out.", author: "Robert Collier", category: "Motivation", isDemo: true },
  { id: 'demo4', text: "Education is the most powerful weapon which you can use to change the world.", author: "Nelson Mandela", category: "Wisdom", isDemo: true },
  { id: 'demo5', text: "A room without books is like a body without a soul.", author: "Marcus Tullius Cicero", category: "Books", isDemo: true },
  { id: 'demo6', text: "Discipline is choosing between what you want now and what you want most.", author: "Abraham Lincoln", category: "Wisdom", isDemo: true },
  { id: 'demo7', text: "The secret of getting ahead is getting started.", author: "Mark Twain", category: "Motivation", isDemo: true },
  { id: 'demo8', text: "Today a reader, tomorrow a leader.", author: "Margaret Fuller", category: "Books", isDemo: true },
  { id: 'demo9', text: "Difficult roads often lead to beautiful destinations.", author: "Unknown", category: "Motivation", isDemo: true },
  { id: 'demo10', text: "Knowledge speaks, but wisdom listens.", author: "Jimi Hendrix", category: "Wisdom", isDemo: true }
];
const defaultBooks = [{ id: 'demo1', title: "Meditations", author: "Marcus Aurelius", category: "Philosophy", description: "Stoic philosophy.", pdfLink: atob("aHR0cHM6Ly93d3cuZ3V0ZW5iZXJnLm9yZy9lYm9va3MvMjY4MA=="), isDemo: true }];

let allQuotes = [...defaultQuotes], allBooks = [...defaultBooks], trackQuizItems = [];
let activeCategory = 'all', activeBookCat = 'all', currentSpotQuote = null, activeQuizData = [];
let activeQuizFilter = 'all';
let lastQuizResults = [];

async function loadDailyTrackJson(track) {
  const url = track === 'jee' ? './jee-daily.json' : './neet-daily.json';
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    trackQuizItems = data.map((item, i) => ({
      id: `${track}_day_${item.day || i + 1}`,
      title: `Day ${item.day || i + 1} • ${item.topic || track.toUpperCase()}`,
      quiz: Array.isArray(item.quiz) ? item.quiz : []
    }));
    return data;
  } catch {
    return [];
  }
}

window.R24StudyTracks = { loadDailyTrackJson };

function getNextUniqueQuote() {
  if (!allQuotes.length) return null;
  let seen = JSON.parse(localStorage.getItem('r24_seen_quotes') || '[]');
  let unseen = allQuotes.filter(q => !seen.includes(q.id));
  if (!unseen.length) {
    seen = [];
    unseen = [...allQuotes];
  }
  const picked = unseen[Math.floor(Math.random() * unseen.length)];
  seen.push(picked.id);
  localStorage.setItem('r24_seen_quotes', JSON.stringify(seen));
  return picked;
}

function showRandomSpotlight() {
  if (!allQuotes.length) return;
  currentSpotQuote = getNextUniqueQuote();
  if (!currentSpotQuote) return;
  document.getElementById('spotText').innerText = `"${currentSpotQuote.text}"`;
  document.getElementById('spotAuthor').innerText = `— ${currentSpotQuote.author} (${currentSpotQuote.category})`;
}
showRandomSpotlight();

let lastSpotlightAt = Date.now();
setInterval(() => {
  if (!document.hidden && Date.now() - lastSpotlightAt >= 300000) {
    lastSpotlightAt = Date.now();
    showRandomSpotlight();
  }
}, 60000);

document.getElementById('nextSpotBtn').onclick = () => {
  lastSpotlightAt = Date.now();
  showRandomSpotlight();
};
document.getElementById('copySpotBtn').onclick = (e) => {
  if (!currentSpotQuote) return;
  navigator.clipboard.writeText(`"${currentSpotQuote.text}" — ${currentSpotQuote.author}`);
  e.target.innerText = "Copied!";
  setTimeout(() => e.target.innerText = "Copy", 1500);
};

async function loadFromDatabase() {
  try {
    const appSnap = await getDocs(query(collection(db, "submissions"), where("status", "==", "approved")));
    const dbQuotes = [], dbBooks = [];
    appSnap.forEach(d => {
      const item = { id: d.id, ...d.data() };
      (item.type === "quote" ? dbQuotes : dbBooks).push(item);
    });
    dbBooks.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    allQuotes = [...dbQuotes, ...defaultQuotes];
    allBooks = dbBooks.length ? dbBooks : [...defaultBooks];
    showRandomSpotlight();

    let pendingHtml = "No pending submissions right now.";
    if (isAdminUser()) {
      try {
        const pendSnap = await getDocs(query(collection(db, "submissions"), where("status", "==", "pending")));
        const pending = pendSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        if (pending.length) {
          pendingHtml = pending.map(i => {
            const summary = i.type === 'quote'
              ? `"${escText(i.text)}" — ${escText(i.author)}`
              : `${escText(i.title)} (${escText(i.pdfLink)})`;
            return `<div class="pending-item"><div><strong>[${escText(String(i.type || '').toUpperCase())}]</strong> ${summary}<div style="font-size:0.8rem;color:var(--text-muted);">By: ${escText(i.submittedBy)}</div></div><div style="display:flex;gap:0.5rem;"><button class="btn btn-approve" data-approve="${escText(i.id)}">Approve</button><button class="btn btn-reject" data-delete="${escText(i.id)}">Delete</button></div></div>`;
          }).join('');
        }
      } catch (pErr) {
        console.warn("Pending queue error:", pErr);
      }
    }
    const pendingEl = document.getElementById('pendingList');
    if (pendingEl) pendingEl.innerHTML = pendingHtml;
  } catch (err) {
    console.error(err);
  }
  renderAll();
}

function isAdminUser() {
  const u = auth.currentUser;
  return Boolean(u && u.email && u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

function renderAll() {
  const q = document.getElementById('searchInput').value.toLowerCase(), adminFlag = isAdminUser();
  document.getElementById('quotesContainer').innerHTML = allQuotes
    .filter(x => (activeCategory === 'all' || x.category === activeCategory) && (String(x.text || '').toLowerCase().includes(q) || String(x.author || '').toLowerCase().includes(q)))
    .map(x => `<div class="quote-card"><div class="quote-text">"${escText(x.text)}"</div><div class="quote-footer"><span>— ${escText(x.author)}</span><div style="display:flex;gap:0.4rem;"><button class="copy-btn" data-copy="${encodeURIComponent((x.text || '') + ' — ' + (x.author || ''))}">Copy</button>${(adminFlag && !x.isDemo) ? `<button class="copy-btn" data-edit-q="${escText(x.id)}">Edit</button><button class="copy-btn" style="color:#EF4444;" data-delete="${escText(x.id)}">Del</button>` : ''}</div></div></div>`).join('');

  const filteredBooks = allBooks.filter(b => (activeBookCat === 'all' || (b.category && b.category.toLowerCase() === activeBookCat.toLowerCase())) && (String(b.title || '').toLowerCase().includes(q) || String(b.author || '').toLowerCase().includes(q) || (b.category && b.category.toLowerCase().includes(q))));
  document.getElementById('booksContainer').innerHTML = filteredBooks.length
    ? filteredBooks.map(b => {
      const safePdf = normalizePdfUrl(b.pdfLink) || "#";
      return `
      <div class="book-card">
        <div><span class="book-badge">${escText(b.category)}</span><div class="book-title">${escText(b.title)}</div><div class="book-author">By ${escText(b.author)}</div><div class="book-desc">${escText(b.description || '')}</div></div>
        <div><a href="${escText(safePdf)}" target="_blank" rel="noopener noreferrer nofollow" class="btn-pdf">Read / Download PDF</a>${b.quiz && b.quiz.length ? `<button class="btn btn-outline" style="width:100%;margin-top:0.5rem;" data-quiz="${escText(b.id)}">Take Practice Quiz (${b.quiz.length} Qs)</button>` : ''}${(adminFlag && !b.isDemo) ? `<div style="display:flex;gap:0.5rem;margin-top:0.6rem;"><button class="copy-btn" style="flex:1;" data-edit-b="${escText(b.id)}">Edit</button><button class="copy-btn" style="flex:1;color:#EF4444;" data-delete="${escText(b.id)}">Delete</button></div>` : ''}</div>
      </div>`;
    }).join('')
    : `<p style="color:var(--text-muted); grid-column:1/-1;">No PDFs found for "${escText(activeBookCat)}" yet.</p>`;

  window.r24EnhanceCards?.();
}

function renderQuizQuestions(filter = 'all') {
  activeQuizFilter = filter;
  const body = document.getElementById('quizBody');
  if (!activeQuizData.length) return;

  const isSubmitted = lastQuizResults.length === activeQuizData.length;

  body.innerHTML = activeQuizData
    .map((item, idx) => {
      const res = lastQuizResults[idx];
      if (isSubmitted && filter === 'wrong' && res?.isCorrect) return '';
      if (isSubmitted && filter === 'correct' && !res?.isCorrect) return '';

      const correctIdx = Number(item.ans);
      const selectedIdx = res ? res.selected : null;
      const fallbackOpt = item.options?.[correctIdx] ?? '';
      const explanation =
        item.exp ||
        item.explanation ||
        item.reason ||
        `Correct answer is Option ${String.fromCharCode(65 + correctIdx)}: ${fallbackOpt}.`;

      const statusBadge = isSubmitted
        ? res?.isCorrect
          ? `<span style="background:#DCFCE7;color:#166534;font-size:0.72rem;font-weight:700;padding:2px 8px;border-radius:999px;">Correct</span>`
          : `<span style="background:#FEE2E2;color:#991B1B;font-size:0.72rem;font-weight:700;padding:2px 8px;border-radius:999px;">${selectedIdx === null ? 'Unattempted' : 'Wrong'}</span>`
        : '';

      const optionsHtml = (item.options || []).map((opt, oi) => {
        let rowStyle = 'display:flex;align-items:center;gap:0.45rem;font-size:0.88rem;margin:0.28rem 0;padding:0.38rem 0.55rem;border-radius:8px;border:1px solid transparent;cursor:pointer;';
        const checkedAttr = selectedIdx === oi ? 'checked' : '';
        const disabledAttr = isSubmitted ? 'disabled' : '';

        if (isSubmitted) {
          if (oi === correctIdx) {
            rowStyle += 'background:rgba(16,185,129,0.14);border-color:#10B981;font-weight:600;';
          } else if (oi === selectedIdx && oi !== correctIdx) {
            rowStyle += 'background:rgba(239,68,68,0.14);border-color:#EF4444;';
          }
        }

        const tag = isSubmitted && oi === correctIdx
          ? ` <span style="margin-left:auto;font-size:0.72rem;font-weight:700;color:#059669;">✓ Correct</span>`
          : isSubmitted && oi === selectedIdx && oi !== correctIdx
            ? ` <span style="margin-left:auto;font-size:0.72rem;font-weight:700;color:#DC2626;">✕ Your choice</span>`
            : '';

        return `<label style="${rowStyle}">
          <input type="radio" name="q_${idx}" value="${oi}" ${checkedAttr} ${disabledAttr}>
          <span>${String.fromCharCode(65 + oi)}. ${escText(opt)}</span>${tag}
        </label>`;
      }).join('');

      const expHtml = isSubmitted
        ? `<div style="margin-top:0.55rem;padding:0.6rem 0.75rem;border-radius:10px;background:rgba(29,59,139,0.07);border-left:3px solid var(--brand-blue);font-size:0.81rem;line-height:1.45;">
            <strong>Explanation:</strong> ${escText(explanation)}
          </div>`
        : '';

      return `<div style="margin-bottom:1rem;padding:0.85rem;border:1px solid var(--border-soft);border-radius:12px;background:var(--bg-body);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;margin-bottom:0.45rem;">
          <div style="font-weight:600;font-size:0.92rem;">Q${idx + 1}. ${escText(item.q)}</div>
          ${statusBadge}
        </div>
        ${optionsHtml}
        ${expHtml}
      </div>`;
    })
    .join('') || `<p style="color:var(--text-muted);text-align:center;padding:1rem;">No questions in "${escText(filter)}" filter.</p>`;
}

window.selectSubject = (subj) => {
  activeBookCat = subj;
  document.querySelectorAll('.book-cat-btn').forEach(b => b.classList.toggle('active', b.dataset.bcat.toLowerCase() === subj.toLowerCase()));
  renderAll();
  document.getElementById('books-section').scrollIntoView({ behavior: 'smooth' });
};
document.getElementById('searchInput').onkeyup = renderAll;
document.getElementById('openAuthBtn').onclick = () => { document.getElementById('authMsg').innerText = ''; document.getElementById('authModal').style.display = 'flex'; };
document.getElementById('logoutBtn').onclick = () => signOut(auth);
document.getElementById('openUploadBtn').onclick = () => {
  document.getElementById('editDocId').value = '';
  document.getElementById('modalHeading').innerText = 'Add to Read24x7';
  document.getElementById('typeSelectorWrap').style.display = 'block';
  ['qText', 'qAuthor', 'bTitle', 'bAuthor', 'bCategory', 'bDesc', 'bLink'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('uploadModal').style.display = 'flex';
};
document.getElementById('uploadType').onchange = (e) => {
  document.getElementById('quoteFields').style.display = e.target.value === 'quote' ? 'block' : 'none';
  document.getElementById('bookFields').style.display = e.target.value === 'book' ? 'block' : 'none';
};

document.addEventListener('click', async (e) => {
  if (e.target.dataset.close) document.getElementById(e.target.dataset.close).style.display = 'none';
  if (e.target.classList.contains('filter-btn') && !e.target.classList.contains('book-cat-btn') && !e.target.dataset.qfilter && !e.target.dataset.track) {
    document.querySelectorAll('.filter-btn:not(.book-cat-btn):not([data-qfilter]):not([data-track])').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    activeCategory = e.target.dataset.cat;
    renderAll();
  }
  if (e.target.classList.contains('book-cat-btn')) {
    document.querySelectorAll('.book-cat-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    activeBookCat = e.target.dataset.bcat;
    renderAll();
  }
  if (e.target.dataset.copy) {
    navigator.clipboard.writeText(decodeURIComponent(e.target.dataset.copy));
    e.target.innerText = "Copied!";
    setTimeout(() => e.target.innerText = "Copy", 1500);
  }
  if (e.target.dataset.approve && isAdminUser()) {
    await updateDoc(doc(db, "submissions", e.target.dataset.approve), { status: "approved" });
    loadFromDatabase();
  }
  if (e.target.dataset.delete && isAdminUser() && confirm("Delete this item?")) {
    await deleteDoc(doc(db, "submissions", e.target.dataset.delete));
    loadFromDatabase();
  }
  if (e.target.dataset.quiz) {
    const book = allBooks.find(b => b.id === e.target.dataset.quiz) || trackQuizItems.find(t => t.id === e.target.dataset.quiz);
    if (!book || !Array.isArray(book.quiz) || !book.quiz.length) return;
    activeQuizData = book.quiz;
    lastQuizResults = [];
    activeQuizFilter = 'all';

    document.getElementById('quizTitle').innerText = `${book.title} — Quiz`;
    document.getElementById('quizSummary').style.display = 'none';
    document.getElementById('checkQuizBtn').style.display = 'inline-block';
    document.getElementById('retryQuizBtn').style.display = 'none';
    document.querySelectorAll('#quizFilterBar .filter-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.qfilter === 'all')
    );

    renderQuizQuestions('all');
    document.getElementById('quizModal').style.display = 'flex';
  }
  if (e.target.dataset?.qfilter) {
    const qFilter = e.target.dataset.qfilter;
    document.querySelectorAll('#quizFilterBar .filter-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.qfilter === qFilter)
    );
    renderQuizQuestions(qFilter);
  }
  if (e.target.dataset.editQ && isAdminUser()) {
    const item = allQuotes.find(q => q.id === e.target.dataset.editQ); if (!item) return;
    document.getElementById('editDocId').value = item.id;
    document.getElementById('modalHeading').innerText = 'Edit Quote';
    document.getElementById('typeSelectorWrap').style.display = 'none';
    document.getElementById('uploadType').value = 'quote';
    document.getElementById('quoteFields').style.display = 'block';
    document.getElementById('bookFields').style.display = 'none';
    document.getElementById('qText').value = item.text;
    document.getElementById('qAuthor').value = item.author;
    document.getElementById('qCategory').value = item.category;
    document.getElementById('uploadModal').style.display = 'flex';
  }
  if (e.target.dataset.editB && isAdminUser()) {
    const item = allBooks.find(b => b.id === e.target.dataset.editB); if (!item) return;
    document.getElementById('editDocId').value = item.id;
    document.getElementById('modalHeading').innerText = 'Edit Book';
    document.getElementById('typeSelectorWrap').style.display = 'none';
    document.getElementById('uploadType').value = 'book';
    document.getElementById('quoteFields').style.display = 'none';
    document.getElementById('bookFields').style.display = 'block';
    document.getElementById('bTitle').value = item.title;
    document.getElementById('bAuthor').value = item.author;
    document.getElementById('bCategory').value = item.category;
    document.getElementById('bDesc').value = item.description || '';
    document.getElementById('bLink').value = item.pdfLink;
    document.getElementById('uploadModal').style.display = 'flex';
  }
});

document.getElementById('checkQuizBtn').onclick = () => {
  let score = 0;
  lastQuizResults = activeQuizData.map((item, idx) => {
    const sel = document.querySelector(`input[name="q_${idx}"]:checked`);
    const selected = sel ? Number(sel.value) : null;
    const isCorrect = selected !== null && selected === Number(item.ans);
    if (isCorrect) score++;
    return { selected, isCorrect };
  });

  const total = activeQuizData.length;
  const pct = total ? Math.round((score / total) * 100) : 0;

  document.getElementById('quizSummary').style.display = 'block';
  document.getElementById('quizScore').innerText = `Score: ${score} / ${total}`;
  document.getElementById('quizAccuracy').innerText = `Accuracy: ${pct}%`;
  document.getElementById('checkQuizBtn').style.display = 'none';
  document.getElementById('retryQuizBtn').style.display = 'inline-block';const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const { initializeApp } = await import(base + "firebase-app.js");
const { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } = await import(base + "firebase-auth.js");
const { getFirestore, collection, addDoc, getDocs, doc, setDoc, getDoc, updateDoc, deleteDoc, query, where } = await import(base + "firebase-firestore.js");

const ADMIN_EMAIL = atob("cmFodWxrYW5zYWw0OTU2QGdtYWlsLmNvbQ==");

const firebaseConfig = {
  apiKey: "AIzaSyD6l_sgglUFupFJyXUO-kjnrF2i_VJD8cU",
  authDomain: atob("cmVhZDI0eDctMTQ4ZTEuZmlyZWJhc2VhcHAuY29t"),
  projectId: "read24x7-148e1",
  storageBucket: atob("cmVhZDI0eDctMTQ4ZTEuZmlyZWJhc2VzdG9yYWdlLmFwcA=="),
  messagingSenderId: "170528800859",
  appId: "1:170528800859:web:600453eb544e186de7bf7e"
};

const ALLOWED_PDF_HOSTS = [
  "read24x7.vercel.app",
  "drive.google.com",
  "docs.google.com",
  "archive.org",
  "gutenberg.org",
  "www.gutenberg.org"
];

const escText = (s = '') => (
  window.R24Security?.escapeHtml
    ? window.R24Security.escapeHtml(s)
    : String(s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]))
);

const canWrite = (key, gapMs = 2500) =>
  window.R24Security?.canWriteWithCooldown ? window.R24Security.canWriteWithCooldown(key, gapMs) : true;

function normalizePdfUrl(rawUrl) {
  if (!rawUrl) return "";
  const s = String(rawUrl).trim();
  if (s.startsWith("/pdfs/") || s.startsWith("./pdfs/")) {
    return s.replace(/^\.\//, "/");
  }
  if (s.startsWith("pdfs/")) {
    return "/" + s;
  }
  try {
    const u = new URL(s);
    if (u.protocol !== "https:") return "";
    const ok = ALLOWED_PDF_HOSTS.some(h => u.hostname === h || u.hostname.endsWith("." + h));
    return ok ? u.toString() : "";
  } catch {
    return "";
  }
}

document.getElementById('navControls').innerHTML = `
  <button class="btn" id="openUploadBtn" style="display:none;">+ Add Quote / Book</button>
  <button class="btn btn-outline" id="openProfileBtn" style="display:none;">My Profile</button>
  <button class="btn btn-outline" id="openAuthBtn">Login / Sign Up</button>
  <button class="copy-btn" id="logoutBtn" style="display:none;">Logout</button>
`;

document.getElementById('filterContainer').innerHTML = ['All', 'Motivation', 'Wisdom', 'Books']
  .map((c, i) => '<button class="filter-btn ' + (i === 0 ? 'active' : '') + '" data-cat="' + (c === 'All' ? 'all' : c) + '">' + c + '</button>').join('');

const searchBox = document.querySelector('.search-box');
const spotlightDiv = document.createElement('div');
spotlightDiv.id = 'quoteSpotlight';
spotlightDiv.style.cssText = 'background:var(--bg-card); border:1px solid var(--border-soft); border-left:5px solid #D92B2B; border-radius:16px; padding:1.3rem 1.5rem; margin-bottom:2rem; box-shadow:var(--shadow-card);';
spotlightDiv.innerHTML = `
  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem; flex-wrap:wrap; gap:0.5rem;">
    <span style="font-size:0.78rem; font-weight:700; color:#D92B2B; text-transform:uppercase;">Quote of the Moment (Auto-updates every 5 min)</span>
    <div style="display:flex; gap:0.5rem;"><button class="copy-btn" id="nextSpotBtn">Next Quote</button><button class="copy-btn" id="copySpotBtn">Copy</button></div>
  </div>
  <div id="spotText" style="font-size:1.12rem; font-style:italic; margin-bottom:0.4rem;">Loading quote...</div>
  <div id="spotAuthor" style="font-size:0.86rem; color:var(--text-muted); font-weight:600;"></div>
`;
searchBox?.parentNode?.insertBefore(spotlightDiv, searchBox);

const booksHeader = document.querySelector('#books-section .section-header');
const subjBar = document.createElement('div');
subjBar.className = 'filters';
subjBar.innerHTML = ['All', 'History', 'Indian Polity', 'Geography', 'Economics', 'Static GK', 'General Science', 'Daily Current Affairs', 'JEE', 'NEET']
  .map((s, i) => `<button class="filter-btn book-cat-btn ${i === 0 ? 'active' : ''}" data-bcat="${s === 'All' ? 'all' : s}">${s}</button>`).join('');
booksHeader?.appendChild(subjBar);

document.getElementById('modalsRoot').innerHTML = `
  <div class="modal-overlay" id="authModal">
    <div class="modal-box" style="text-align:center;">
      <span class="close-modal" data-close="authModal">&times;</span>
      <h3 style="color:var(--brand-red); margin-bottom:0.4rem;">Sign In to Read24x7</h3>
      <p style="font-size:0.82rem; color:var(--text-muted); margin-bottom:1.2rem;">100% Verified Google Sign-In — No Fake Accounts</p>
      <button class="google-btn" id="googleLoginBtn" style="display:flex; align-items:center; justify-content:center; gap:10px; font-size:0.95rem;">
        <strong>G</strong> Continue with Google
      </button>
      <p id="authMsg" style="color:#EF4444; font-size:0.82rem; margin-top:0.6rem;"></p>
    </div>
  </div>

  <div class="modal-overlay" id="profileModal">
    <div class="modal-box">
      <span class="close-modal" data-close="profileModal">&times;</span>
      <h3 style="color:var(--brand-red); margin-bottom:0.3rem;">My Profile</h3>
      <p style="font-size:0.78rem; color:#10B981; font-weight:700; margin-bottom:1rem;">Verified Google Account</p>
      <div class="form-group"><label>Display Name</label><input type="text" id="profName" maxlength="80"></div>
      <div class="form-group"><label>Username (@handle)</label><input type="text" id="profUsername" maxlength="30"></div>
      <div class="form-group"><label>Exam Goal / Bio</label><input type="text" id="profGoal" maxlength="160" placeholder="e.g. SSC CGL & Railway Aspirant"></div>
      <div class="form-group"><label>Email</label><input type="text" id="profEmail" disabled style="opacity:0.7;"></div>
      <button class="btn" style="width:100%;" id="saveProfileBtn">Save Profile Changes</button>
    </div>
  </div>

  <div class="modal-overlay" id="uploadModal">
    <div class="modal-box">
      <span class="close-modal" data-close="uploadModal">&times;</span>
      <h3 id="modalHeading" style="color:var(--brand-red); margin-bottom:0.5rem;">Add to Read24x7</h3>
      <input type="hidden" id="editDocId" value="">
      <div class="form-group" id="typeSelectorWrap"><label>What do you want to add?</label><select id="uploadType"><option value="quote">Quote</option><option value="book">Book PDF Link</option></select></div>
      <div id="quoteFields">
        <div class="form-group"><label>Quote Text</label><textarea id="qText" rows="3" maxlength="600"></textarea></div>
        <div class="form-group"><label>Author</label><input type="text" id="qAuthor" maxlength="120"></div>
        <div class="form-group"><label>Category</label><select id="qCategory"><option value="Motivation">Motivation</option><option value="Wisdom">Wisdom</option><option value="Books">Books</option></select></div>
      </div>
      <div id="bookFields" style="display:none;">
        <div class="form-group"><label>Book Title</label><input type="text" id="bTitle" maxlength="180"></div>
        <div class="form-group"><label>Author</label><input type="text" id="bAuthor" maxlength="120"></div>
        <div class="form-group"><label>Category</label><input type="text" id="bCategory" maxlength="60" placeholder="e.g. Static GK, History, JEE, NEET"></div>
        <div class="form-group"><label>Short Description</label><textarea id="bDesc" rows="2" maxlength="500"></textarea></div>
        <div class="form-group"><label>Google Drive PDF Link</label><input type="url" id="bLink" maxlength="500" placeholder="Paste Google Drive link"></div>
      </div>
      <button class="btn" style="width:100%;" id="submitBtn">Save &amp; Submit</button>
    </div>
  </div>

  <div class="modal-overlay" id="quizModal">
    <div class="modal-box" style="max-width:600px;">
      <span class="close-modal" data-close="quizModal">&times;</span>
      <h3 id="quizTitle" style="color:var(--brand-red); margin-bottom:0.5rem;">Practice Quiz</h3>

      <div id="quizSummary" style="display:none; padding:0.85rem 1rem; border-radius:12px; background:var(--bg-body); border:1px solid var(--border-soft); margin-bottom:0.9rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
          <strong id="quizScore" style="font-size:1rem; color:#10B981;"></strong>
          <span id="quizAccuracy" style="font-size:0.8rem; font-weight:700; color:var(--brand-blue);"></span>
        </div>
        <div id="quizFilterBar" style="display:flex; gap:0.4rem; margin-top:0.65rem; flex-wrap:wrap;">
          <button type="button" class="filter-btn active" data-qfilter="all">All</button>
          <button type="button" class="filter-btn" data-qfilter="wrong">Wrong Only</button>
          <button type="button" class="filter-btn" data-qfilter="correct">Correct Only</button>
        </div>
      </div>

      <div id="quizBody"></div>

      <div style="display:flex; gap:0.5rem; margin-top:1rem; flex-wrap:wrap;">
        <button class="btn" style="flex:1;" id="checkQuizBtn">Submit &amp; Check Score</button>
        <button class="btn btn-outline" id="retryQuizBtn" style="display:none;">Retry Quiz</button>
      </div>
    </div>
  </div>
`;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
let currentUserProfile = null;

async function ensureUserProfile(user) {
  try {
    const ref = doc(db, "users", user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      currentUserProfile = snap.data();
    } else {
      const baseUser = (user.email.split('@')[0]).toLowerCase().replace(/[^a-z0-9]/g, '') + Math.floor(100 + Math.random() * 900);
      currentUserProfile = {
        email: user.email,
        displayName: user.displayName || user.email.split('@')[0],
        username: baseUser,
        examTarget: "Learner & Reader",
        photoURL: user.photoURL || "",
        createdAt: Date.now()
      };
      await setDoc(ref, currentUserProfile);
    }
    if (currentUserProfile?.username) {
      document.getElementById('openProfileBtn').innerText = `@${currentUserProfile.username}`;
    }
  } catch (err) {
    console.warn("Profile sync skipped:", err?.code || err);
  }
}

onAuthStateChanged(auth, async (user) => {
  const loggedIn = Boolean(user);
  document.getElementById('openAuthBtn').style.display = loggedIn ? 'none' : 'inline-block';
  document.getElementById('openUploadBtn').style.display = loggedIn ? 'inline-block' : 'none';
  document.getElementById('openProfileBtn').style.display = loggedIn ? 'inline-block' : 'none';
  document.getElementById('logoutBtn').style.display = loggedIn ? 'inline-block' : 'none';
  const adminPanel = document.getElementById('adminPanel');
  if (adminPanel) {
    adminPanel.style.display = (loggedIn && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) ? 'block' : 'none';
  }
  if (loggedIn) await ensureUserProfile(user);
  loadFromDatabase();
});

document.getElementById('googleLoginBtn').onclick = async () => {
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    document.getElementById('authModal').style.display = 'none';
  } catch (err) {
    document.getElementById('authMsg').innerText = err.message;
  }
};

document.getElementById('openProfileBtn').onclick = () => {
  if (!auth.currentUser || !currentUserProfile) return;
  document.getElementById('profName').value = currentUserProfile.displayName || '';
  document.getElementById('profUsername').value = currentUserProfile.username || '';
  document.getElementById('profGoal').value = currentUserProfile.examTarget || '';
  document.getElementById('profEmail').value = auth.currentUser.email;
  document.getElementById('profileModal').style.display = 'flex';
};

document.getElementById('saveProfileBtn').onclick = async () => {
  const user = auth.currentUser; if (!user) return;
  if (!canWrite(`profileSave:${user.uid}`, 3000)) return alert("Thoda wait karein.");
  const newName = document.getElementById('profName').value.trim().slice(0, 80);
  const newUname = document.getElementById('profUsername').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 30);
  const newGoal = document.getElementById('profGoal').value.trim().slice(0, 160);
  if (newUname.length < 3) return alert("Username must be at least 3 characters.");
  if (newUname !== currentUserProfile?.username) {
    const qSnap = await getDocs(query(collection(db, "users"), where("username", "==", newUname)));
    if (!qSnap.empty) return alert("This username is already taken!");
  }
  currentUserProfile = { ...(currentUserProfile || {}), displayName: newName, username: newUname, examTarget: newGoal };
  await setDoc(doc(db, "users", user.uid), { displayName: newName, username: newUname, examTarget: newGoal }, { merge: true });
  document.getElementById('openProfileBtn').innerText = `@${newUname}`;
  document.getElementById('profileModal').style.display = 'none';
  alert("Profile updated!");
};

const defaultQuotes = [
  { id: 'demo1', text: "Arise, awake, and stop not till the goal is reached.", author: "Swami Vivekananda", category: "Motivation", isDemo: true },
  { id: 'demo2', text: "Dream, dream, dream. Dreams transform into thoughts and thoughts result in action.", author: "Dr. A.P.J. Abdul Kalam", category: "Motivation", isDemo: true },
  { id: 'demo3', text: "Success is the sum of small efforts, repeated day in and day out.", author: "Robert Collier", category: "Motivation", isDemo: true },
  { id: 'demo4', text: "Education is the most powerful weapon which you can use to change the world.", author: "Nelson Mandela", category: "Wisdom", isDemo: true },
  { id: 'demo5', text: "A room without books is like a body without a soul.", author: "Marcus Tullius Cicero", category: "Books", isDemo: true },
  { id: 'demo6', text: "Discipline is choosing between what you want now and what you want most.", author: "Abraham Lincoln", category: "Wisdom", isDemo: true },
  { id: 'demo7', text: "The secret of getting ahead is getting started.", author: "Mark Twain", category: "Motivation", isDemo: true },
  { id: 'demo8', text: "Today a reader, tomorrow a leader.", author: "Margaret Fuller", category: "Books", isDemo: true },
  { id: 'demo9', text: "Difficult roads often lead to beautiful destinations.", author: "Unknown", category: "Motivation", isDemo: true },
  { id: 'demo10', text: "Knowledge speaks, but wisdom listens.", author: "Jimi Hendrix", category: "Wisdom", isDemo: true }
];
const defaultBooks = [{ id: 'demo1', title: "Meditations", author: "Marcus Aurelius", category: "Philosophy", description: "Stoic philosophy.", pdfLink: atob("aHR0cHM6Ly93d3cuZ3V0ZW5iZXJnLm9yZy9lYm9va3MvMjY4MA=="), isDemo: true }];

let allQuotes = [...defaultQuotes], allBooks = [...defaultBooks], trackQuizItems = [];
let activeCategory = 'all', activeBookCat = 'all', currentSpotQuote = null, activeQuizData = [];
let activeQuizFilter = 'all';
let lastQuizResults = [];

async function loadDailyTrackJson(track) {
  const url = track === 'jee' ? './jee-daily.json' : './neet-daily.json';
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    trackQuizItems = data.map((item, i) => ({
      id: `${track}_day_${item.day || i + 1}`,
      title: `Day ${item.day || i + 1} • ${item.topic || track.toUpperCase()}`,
      quiz: Array.isArray(item.quiz) ? item.quiz : []
    }));
    return data;
  } catch {
    return [];
  }
}

window.R24StudyTracks = { loadDailyTrackJson };

function getNextUniqueQuote() {
  if (!allQuotes.length) return null;
  let seen = JSON.parse(localStorage.getItem('r24_seen_quotes') || '[]');
  let unseen = allQuotes.filter(q => !seen.includes(q.id));
  if (!unseen.length) {
    seen = [];
    unseen = [...allQuotes];
  }
  const picked = unseen[Math.floor(Math.random() * unseen.length)];
  seen.push(picked.id);
  localStorage.setItem('r24_seen_quotes', JSON.stringify(seen));
  return picked;
}

function showRandomSpotlight() {
  if (!allQuotes.length) return;
  currentSpotQuote = getNextUniqueQuote();
  if (!currentSpotQuote) return;
  document.getElementById('spotText').innerText = `"${currentSpotQuote.text}"`;
  document.getElementById('spotAuthor').innerText = `— ${currentSpotQuote.author} (${currentSpotQuote.category})`;
}
showRandomSpotlight();

let lastSpotlightAt = Date.now();
setInterval(() => {
  if (!document.hidden && Date.now() - lastSpotlightAt >= 300000) {
    lastSpotlightAt = Date.now();
    showRandomSpotlight();
  }
}, 60000);

document.getElementById('nextSpotBtn').onclick = () => {
  lastSpotlightAt = Date.now();
  showRandomSpotlight();
};
document.getElementById('copySpotBtn').onclick = (e) => {
  if (!currentSpotQuote) return;
  navigator.clipboard.writeText(`"${currentSpotQuote.text}" — ${currentSpotQuote.author}`);
  e.target.innerText = "Copied!";
  setTimeout(() => e.target.innerText = "Copy", 1500);
};

async function loadFromDatabase() {
  try {
    const appSnap = await getDocs(query(collection(db, "submissions"), where("status", "==", "approved")));
    const dbQuotes = [], dbBooks = [];
    appSnap.forEach(d => {
      const item = { id: d.id, ...d.data() };
      (item.type === "quote" ? dbQuotes : dbBooks).push(item);
    });
    dbBooks.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    allQuotes = [...dbQuotes, ...defaultQuotes];
    allBooks = dbBooks.length ? dbBooks : [...defaultBooks];
    showRandomSpotlight();

    let pendingHtml = "No pending submissions right now.";
    if (isAdminUser()) {
      try {
        const pendSnap = await getDocs(query(collection(db, "submissions"), where("status", "==", "pending")));
        const pending = pendSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        if (pending.length) {
          pendingHtml = pending.map(i => {
            const summary = i.type === 'quote'
              ? `"${escText(i.text)}" — ${escText(i.author)}`
              : `${escText(i.title)} (${escText(i.pdfLink)})`;
            return `<div class="pending-item"><div><strong>[${escText(String(i.type || '').toUpperCase())}]</strong> ${summary}<div style="font-size:0.8rem;color:var(--text-muted);">By: ${escText(i.submittedBy)}</div></div><div style="display:flex;gap:0.5rem;"><button class="btn btn-approve" data-approve="${escText(i.id)}">Approve</button><button class="btn btn-reject" data-delete="${escText(i.id)}">Delete</button></div></div>`;
          }).join('');
        }
      } catch (pErr) {
        console.warn("Pending queue error:", pErr);
      }
    }
    const pendingEl = document.getElementById('pendingList');
    if (pendingEl) pendingEl.innerHTML = pendingHtml;
  } catch (err) {
    console.error(err);
  }
  renderAll();
}

function isAdminUser() {
  const u = auth.currentUser;
  return Boolean(u && u.email && u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

function renderAll() {
  const q = document.getElementById('searchInput').value.toLowerCase(), adminFlag = isAdminUser();
  document.getElementById('quotesContainer').innerHTML = allQuotes
    .filter(x => (activeCategory === 'all' || x.category === activeCategory) && (String(x.text || '').toLowerCase().includes(q) || String(x.author || '').toLowerCase().includes(q)))
    .map(x => `<div class="quote-card"><div class="quote-text">"${escText(x.text)}"</div><div class="quote-footer"><span>— ${escText(x.author)}</span><div style="display:flex;gap:0.4rem;"><button class="copy-btn" data-copy="${encodeURIComponent((x.text || '') + ' — ' + (x.author || ''))}">Copy</button>${(adminFlag && !x.isDemo) ? `<button class="copy-btn" data-edit-q="${escText(x.id)}">Edit</button><button class="copy-btn" style="color:#EF4444;" data-delete="${escText(x.id)}">Del</button>` : ''}</div></div></div>`).join('');

  const filteredBooks = allBooks.filter(b => (activeBookCat === 'all' || (b.category && b.category.toLowerCase() === activeBookCat.toLowerCase())) && (String(b.title || '').toLowerCase().includes(q) || String(b.author || '').toLowerCase().includes(q) || (b.category && b.category.toLowerCase().includes(q))));
  document.getElementById('booksContainer').innerHTML = filteredBooks.length
    ? filteredBooks.map(b => {
      const safePdf = normalizePdfUrl(b.pdfLink);
      const pdfActionHtml = safePdf
        ? `<a href="${escText(safePdf)}" target="_blank" rel="noopener noreferrer nofollow" class="btn-pdf">Read / Download PDF</a>`
        : `<button type="button" class="btn-pdf" disabled style="opacity:0.6;cursor:not-allowed;">PDF Link Missing</button>`;
      return `
      <div class="book-card">
        <div><span class="book-badge">${escText(b.category)}</span><div class="book-title">${escText(b.title)}</div><div class="book-author">By ${escText(b.author)}</div><div class="book-desc">${escText(b.description || '')}</div></div>
        <div>${pdfActionHtml}${b.quiz && b.quiz.length ? `<button class="btn btn-outline" style="width:100%;margin-top:0.5rem;" data-quiz="${escText(b.id)}">Take Practice Quiz (${b.quiz.length} Qs)</button>` : ''}${(adminFlag && !b.isDemo) ? `<div style="display:flex;gap:0.5rem;margin-top:0.6rem;"><button class="copy-btn" style="flex:1;" data-edit-b="${escText(b.id)}">Edit</button><button class="copy-btn" style="flex:1;color:#EF4444;" data-delete="${escText(b.id)}">Delete</button></div>` : ''}</div>
      </div>`;
    }).join('')
    : `<p style="color:var(--text-muted); grid-column:1/-1;">No PDFs found for "${escText(activeBookCat)}" yet.</p>`;

  window.r24EnhanceCards?.();
}

function renderQuizQuestions(filter = 'all') {
  activeQuizFilter = filter;
  const body = document.getElementById('quizBody');
  if (!activeQuizData.length) return;

  const isSubmitted = lastQuizResults.length === activeQuizData.length;

  body.innerHTML = activeQuizData
    .map((item, idx) => {
      const res = lastQuizResults[idx];
      if (isSubmitted && filter === 'wrong' && res?.isCorrect) return '';
      if (isSubmitted && filter === 'correct' && !res?.isCorrect) return '';

      const correctIdx = Number(item.ans);
      const selectedIdx = res ? res.selected : null;
      const fallbackOpt = item.options?.[correctIdx] ?? '';
      const explanation =
        item.exp ||
        item.explanation ||
        item.reason ||
        `Correct answer is Option ${String.fromCharCode(65 + correctIdx)}: ${fallbackOpt}.`;

      const statusBadge = isSubmitted
        ? res?.isCorrect
          ? `<span style="background:#DCFCE7;color:#166534;font-size:0.72rem;font-weight:700;padding:2px 8px;border-radius:999px;">Correct</span>`
          : `<span style="background:#FEE2E2;color:#991B1B;font-size:0.72rem;font-weight:700;padding:2px 8px;border-radius:999px;">${selectedIdx === null ? 'Unattempted' : 'Wrong'}</span>`
        : '';

      const optionsHtml = (item.options || []).map((opt, oi) => {
        let rowStyle = 'display:flex;align-items:center;gap:0.45rem;font-size:0.88rem;margin:0.28rem 0;padding:0.38rem 0.55rem;border-radius:8px;border:1px solid transparent;cursor:pointer;';
        const checkedAttr = selectedIdx === oi ? 'checked' : '';
        const disabledAttr = isSubmitted ? 'disabled' : '';

        if (isSubmitted) {
          if (oi === correctIdx) {
            rowStyle += 'background:rgba(16,185,129,0.14);border-color:#10B981;font-weight:600;';
          } else if (oi === selectedIdx && oi !== correctIdx) {
            rowStyle += 'background:rgba(239,68,68,0.14);border-color:#EF4444;';
          }
        }

        const tag = isSubmitted && oi === correctIdx
          ? ` <span style="margin-left:auto;font-size:0.72rem;font-weight:700;color:#059669;">✓ Correct</span>`
          : isSubmitted && oi === selectedIdx && oi !== correctIdx
            ? ` <span style="margin-left:auto;font-size:0.72rem;font-weight:700;color:#DC2626;">✕ Your choice</span>`
            : '';

        return `<label style="${rowStyle}">
          <input type="radio" name="q_${idx}" value="${oi}" ${checkedAttr} ${disabledAttr}>
          <span>${String.fromCharCode(65 + oi)}. ${escText(opt)}</span>${tag}
        </label>`;
      }).join('');

      const expHtml = isSubmitted
        ? `<div style="margin-top:0.55rem;padding:0.6rem 0.75rem;border-radius:10px;background:rgba(29,59,139,0.07);border-left:3px solid var(--brand-blue);font-size:0.81rem;line-height:1.45;">
            <strong>Explanation:</strong> ${escText(explanation)}
          </div>`
        : '';

      return `<div style="margin-bottom:1rem;padding:0.85rem;border:1px solid var(--border-soft);border-radius:12px;background:var(--bg-body);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;margin-bottom:0.45rem;">
          <div style="font-weight:600;font-size:0.92rem;">Q${idx + 1}. ${escText(item.q)}</div>
          ${statusBadge}
        </div>
        ${optionsHtml}
        ${expHtml}
      </div>`;
    })
    .join('') || `<p style="color:var(--text-muted);text-align:center;padding:1rem;">No questions in "${escText(filter)}" filter.</p>`;
}

window.selectSubject = (subj) => {
  activeBookCat = subj;
  document.querySelectorAll('.book-cat-btn').forEach(b => b.classList.toggle('active', b.dataset.bcat.toLowerCase() === subj.toLowerCase()));
  renderAll();
  document.getElementById('books-section').scrollIntoView({ behavior: 'smooth' });
};
document.getElementById('searchInput').onkeyup = renderAll;
document.getElementById('openAuthBtn').onclick = () => { document.getElementById('authMsg').innerText = ''; document.getElementById('authModal').style.display = 'flex'; };
document.getElementById('logoutBtn').onclick = () => signOut(auth);
document.getElementById('openUploadBtn').onclick = () => {
  document.getElementById('editDocId').value = '';
  document.getElementById('modalHeading').innerText = 'Add to Read24x7';
  document.getElementById('typeSelectorWrap').style.display = 'block';
  ['qText', 'qAuthor', 'bTitle', 'bAuthor', 'bCategory', 'bDesc', 'bLink'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('uploadModal').style.display = 'flex';
};
document.getElementById('uploadType').onchange = (e) => {
  document.getElementById('quoteFields').style.display = e.target.value === 'quote' ? 'block' : 'none';
  document.getElementById('bookFields').style.display = e.target.value === 'book' ? 'block' : 'none';
};

document.addEventListener('click', async (e) => {
  if (e.target.dataset.close) document.getElementById(e.target.dataset.close).style.display = 'none';
  if (e.target.classList.contains('filter-btn') && !e.target.classList.contains('book-cat-btn') && !e.target.dataset.qfilter && !e.target.dataset.track) {
    document.querySelectorAll('.filter-btn:not(.book-cat-btn):not([data-qfilter]):not([data-track])').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    activeCategory = e.target.dataset.cat;
    renderAll();
  }
  if (e.target.classList.contains('book-cat-btn')) {
    document.querySelectorAll('.book-cat-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    activeBookCat = e.target.dataset.bcat;
    renderAll();
  }
  if (e.target.dataset.copy) {
    navigator.clipboard.writeText(decodeURIComponent(e.target.dataset.copy));
    e.target.innerText = "Copied!";
    setTimeout(() => e.target.innerText = "Copy", 1500);
  }
  if (e.target.dataset.approve && isAdminUser()) {
    await updateDoc(doc(db, "submissions", e.target.dataset.approve), { status: "approved" });
    loadFromDatabase();
  }
  if (e.target.dataset.delete && isAdminUser() && confirm("Delete this item?")) {
    await deleteDoc(doc(db, "submissions", e.target.dataset.delete));
    loadFromDatabase();
  }
  if (e.target.dataset.quiz) {
    const book = allBooks.find(b => b.id === e.target.dataset.quiz) || trackQuizItems.find(t => t.id === e.target.dataset.quiz);
    if (!book || !Array.isArray(book.quiz) || !book.quiz.length) return;
    activeQuizData = book.quiz;
    lastQuizResults = [];
    activeQuizFilter = 'all';

    document.getElementById('quizTitle').innerText = `${book.title} — Quiz`;
    document.getElementById('quizSummary').style.display = 'none';
    document.getElementById('checkQuizBtn').style.display = 'inline-block';
    document.getElementById('retryQuizBtn').style.display = 'none';
    document.querySelectorAll('#quizFilterBar .filter-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.qfilter === 'all')
    );

    renderQuizQuestions('all');
    document.getElementById('quizModal').style.display = 'flex';
  }
  if (e.target.dataset?.qfilter) {
    const qFilter = e.target.dataset.qfilter;
    document.querySelectorAll('#quizFilterBar .filter-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.qfilter === qFilter)
    );
    renderQuizQuestions(qFilter);
  }
  if (e.target.dataset.editQ && isAdminUser()) {
    const item = allQuotes.find(q => q.id === e.target.dataset.editQ); if (!item) return;
    document.getElementById('editDocId').value = item.id;
    document.getElementById('modalHeading').innerText = 'Edit Quote';
    document.getElementById('typeSelectorWrap').style.display = 'none';
    document.getElementById('uploadType').value = 'quote';
    document.getElementById('quoteFields').style.display = 'block';
    document.getElementById('bookFields').style.display = 'none';
    document.getElementById('qText').value = item.text;
    document.getElementById('qAuthor').value = item.author;
    document.getElementById('qCategory').value = item.category;
    document.getElementById('uploadModal').style.display = 'flex';
  }
  if (e.target.dataset.editB && isAdminUser()) {
    const item = allBooks.find(b => b.id === e.target.dataset.editB); if (!item) return;
    document.getElementById('editDocId').value = item.id;
    document.getElementById('modalHeading').innerText = 'Edit Book';
    document.getElementById('typeSelectorWrap').style.display = 'none';
    document.getElementById('uploadType').value = 'book';
    document.getElementById('quoteFields').style.display = 'none';
    document.getElementById('bookFields').style.display = 'block';
    document.getElementById('bTitle').value = item.title;
    document.getElementById('bAuthor').value = item.author;
    document.getElementById('bCategory').value = item.category;
    document.getElementById('bDesc').value = item.description || '';
    document.getElementById('bLink').value = item.pdfLink;
    document.getElementById('uploadModal').style.display = 'flex';
  }
});

document.getElementById('checkQuizBtn').onclick = () => {
  let score = 0;
  lastQuizResults = activeQuizData.map((item, idx) => {
    const sel = document.querySelector(`input[name="q_${idx}"]:checked`);
    const selected = sel ? Number(sel.value) : null;
    const isCorrect = selected !== null && selected === Number(item.ans);
    if (isCorrect) score++;
    return { selected, isCorrect };
  });

  const total = activeQuizData.length;
  const pct = total ? Math.round((score / total) * 100) : 0;

  document.getElementById('quizSummary').style.display = 'block';
  document.getElementById('quizScore').innerText = `Score: ${score} / ${total}`;
  document.getElementById('quizAccuracy').innerText = `Accuracy: ${pct}%`;
  document.getElementById('checkQuizBtn').style.display = 'none';
  document.getElementById('retryQuizBtn').style.display = 'inline-block';

  renderQuizQuestions('all');
  document.querySelector('#quizModal .modal-box')?.scrollTo({ top: 0, behavior: 'smooth' });
};

document.getElementById('retryQuizBtn').onclick = () => {
  lastQuizResults = [];
  activeQuizFilter = 'all';
  document.getElementById('quizSummary').style.display = 'none';
  document.getElementById('checkQuizBtn').style.display = 'inline-block';
  document.getElementById('retryQuizBtn').style.display = 'none';
  renderQuizQuestions('all');
};

document.getElementById('submitBtn').onclick = async () => {
  const user = auth.currentUser; if (!user) return alert("Please login first!");
  if (!canWrite(`submit:${user.uid}`, 4000)) return alert("Thoda wait karein.");
  const editId = document.getElementById('editDocId').value, type = document.getElementById('uploadType').value;
  const status = isAdminUser() ? "approved" : "pending", payload = { type, status };
  if (type === "quote") {
    payload.text = document.getElementById('qText').value.trim().slice(0, 600);
    payload.author = (document.getElementById('qAuthor').value.trim() || "Unknown").slice(0, 120);
    payload.category = document.getElementById('qCategory').value;
    if (!payload.text) return alert("Quote likhein!");
  } else {
    payload.title = document.getElementById('bTitle').value.trim().slice(0, 180);
    payload.author = (document.getElementById('bAuthor').value.trim() || "Unknown").slice(0, 120);
    payload.category = (document.getElementById('bCategory').value.trim() || "General").slice(0, 60);
    payload.description = document.getElementById('bDesc').value.trim().slice(0, 500);
    payload.pdfLink = normalizePdfUrl(document.getElementById('bLink').value.trim());
    if (!payload.title || !payload.pdfLink) {
      return alert("Sirf allowed HTTPS PDF links (Read24x7, Google Drive, Docs, Archive.org, Gutenberg) allow hain!");
    }
  }
  if (editId && isAdminUser()) {
    await updateDoc(doc(db, "submissions", editId), payload);
    alert("Updated!");
  } else {
    payload.submittedBy = `@${currentUserProfile?.username || user.email}`;
    payload.createdAt = Date.now();
    await addDoc(collection(db, "submissions"), payload);
    alert(status === "approved" ? "Published live!" : "Submitted for Admin approval!");
  }
  document.getElementById('uploadModal').style.display = 'none';
  loadFromDatabase();
};

renderAll();

  renderQuizQuestions('all');
  document.querySelector('#quizModal .modal-box')?.scrollTo({ top: 0, behavior: 'smooth' });
};

document.getElementById('retryQuizBtn').onclick = () => {
  lastQuizResults = [];
  activeQuizFilter = 'all';
  document.getElementById('quizSummary').style.display = 'none';
  document.getElementById('checkQuizBtn').style.display = 'inline-block';
  document.getElementById('retryQuizBtn').style.display = 'none';
  renderQuizQuestions('all');
};

document.getElementById('submitBtn').onclick = async () => {
  const user = auth.currentUser; if (!user) return alert("Please login first!");
  if (!canWrite(`submit:${user.uid}`, 4000)) return alert("Thoda wait karein.");
  const editId = document.getElementById('editDocId').value, type = document.getElementById('uploadType').value;
  const status = isAdminUser() ? "approved" : "pending", payload = { type, status };
  if (type === "quote") {
    payload.text = document.getElementById('qText').value.trim().slice(0, 600);
    payload.author = (document.getElementById('qAuthor').value.trim() || "Unknown").slice(0, 120);
    payload.category = document.getElementById('qCategory').value;
    if (!payload.text) return alert("Quote likhein!");
  } else {
    payload.title = document.getElementById('bTitle').value.trim().slice(0, 180);
    payload.author = (document.getElementById('bAuthor').value.trim() || "Unknown").slice(0, 120);
    payload.category = (document.getElementById('bCategory').value.trim() || "General").slice(0, 60);
    payload.description = document.getElementById('bDesc').value.trim().slice(0, 500);
    payload.pdfLink = normalizePdfUrl(document.getElementById('bLink').value.trim());
    if (!payload.title || !payload.pdfLink) {
      return alert("Sirf allowed HTTPS PDF links (Read24x7, Google Drive, Docs, Archive.org, Gutenberg) allow hain!");
    }
  }
  if (editId && isAdminUser()) {
    await updateDoc(doc(db, "submissions", editId), payload);
    alert("Updated!");
  } else {
    payload.submittedBy = `@${currentUserProfile?.username || user.email}`;
    payload.createdAt = Date.now();
    await addDoc(collection(db, "submissions"), payload);
    alert(status === "approved" ? "Published live!" : "Submitted for Admin approval!");
  }
  document.getElementById('uploadModal').style.display = 'none';
  loadFromDatabase();
};

renderAll();
