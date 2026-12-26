const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const { initializeApp } = await import(base + "firebase-app.js");
const { getAuth, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail } = await import(base + "firebase-auth.js");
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

document.getElementById('navControls').innerHTML = `
  <button class="btn" id="openUploadBtn" style="display:none;">+ Add Quote / Book</button>
  <button class="btn btn-outline" id="openProfileBtn" style="display:none;">My Profile</button>
  <button class="btn btn-outline" id="openAuthBtn">Login / Sign Up</button>
  <button class="copy-btn" id="logoutBtn" style="display:none;">Logout</button>
`;

document.getElementById('filterContainer').innerHTML = ['All', 'Motivation', 'Wisdom', 'Books']
  .map((c, i) => '<button class="filter-btn ' + (i===0?'active':'') + '" data-cat="' + (c==='All'?'all':c) + '">' + c + '</button>').join('');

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
searchBox.parentNode.insertBefore(spotlightDiv, searchBox);

const booksHeader = document.querySelector('#books-section .section-header');
const subjBar = document.createElement('div');
subjBar.className = 'filters';
subjBar.innerHTML = ['All', 'History', 'Indian Polity', 'Geography', 'Economics', 'Static GK', 'General Science', 'Daily Current Affairs']
  .map((s, i) => `<button class="filter-btn book-cat-btn ${i===0?'active':''}" data-bcat="${s==='All'?'all':s}">${s}</button>`).join('');
booksHeader.appendChild(subjBar);
document.getElementById('modalsRoot').innerHTML = `
  <div class="modal-overlay" id="authModal">
    <div class="modal-box">
      <span class="close-modal" data-close="authModal">&times;</span>
      <h3 id="authHeading" style="color:var(--brand-red); margin-bottom:0.8rem;">Login to Read24x7</h3>
      <button class="google-btn" id="googleLoginBtn">Continue with Google (Instant Verified)</button>
      <div style="text-align:center; font-size:0.78rem; color:var(--text-muted); margin:0.7rem 0;">— OR USE USERNAME / EMAIL —</div>
      <div id="signupOnlyFields" style="display:none;">
        <div class="form-group"><label>Full Name</label><input type="text" id="regName" placeholder="e.g. Rahul Sharma"></div>
        <div class="form-group"><label>Create Username (letters &amp; numbers only)</label><input type="text" id="regUsername" placeholder="e.g. rahul24x7"></div>
      </div>
      <div class="form-group"><label id="loginIdLabel">Username or Email</label><input type="text" id="authEmail" placeholder="Enter username or email"></div>
      <div class="form-group"><label>Password (min 6 chars)</label><input type="password" id="authPassword" placeholder="••••••••"></div>
      <p id="authMsg" style="color:#EF4444; font-size:0.82rem; margin-bottom:0.8rem;"></p>
      <button class="btn" style="width:100%;" id="authSubmitBtn">Login</button>
      <p style="text-align:center; font-size:0.82rem; margin-top:0.8rem; color:var(--text-muted);">
        <span id="toggleAuthText">New to Read24x7?</span>
        <button type="button" id="toggleAuthMode" style="background:none; border:none; color:var(--brand-red); font-weight:700; cursor:pointer; text-decoration:underline;">Create Verified Account</button>
      </p>
    </div>
  </div>

  <div class="modal-overlay" id="profileModal">
    <div class="modal-box">
      <span class="close-modal" data-close="profileModal">&times;</span>
      <h3 style="color:var(--brand-red); margin-bottom:0.3rem;">My Profile</h3>
      <p style="font-size:0.78rem; color:#10B981; font-weight:700; margin-bottom:1rem;">Verified Account</p>
      <div class="form-group"><label>Display Name</label><input type="text" id="profName"></div>
      <div class="form-group"><label>Username (@handle)</label><input type="text" id="profUsername"></div>
      <div class="form-group"><label>Exam Goal / Bio</label><input type="text" id="profGoal" placeholder="e.g. SSC CGL & Railway Aspirant"></div>
      <div class="form-group"><label>Email (Cannot be changed)</label><input type="text" id="profEmail" disabled style="opacity:0.7;"></div>
      <button class="btn" style="width:100%; margin-bottom:0.6rem;" id="saveProfileBtn">Save Profile Changes</button>
      <button class="btn btn-outline" style="width:100%;" id="resetPassBtn">Send Password Reset Email</button>
    </div>
  </div>

  <div class="modal-overlay" id="uploadModal">
    <div class="modal-box">
      <span class="close-modal" data-close="uploadModal">&times;</span>
      <h3 id="modalHeading" style="color:var(--brand-red); margin-bottom:0.5rem;">Add to Read24x7</h3>
      <input type="hidden" id="editDocId" value="">
      <div class="form-group" id="typeSelectorWrap"><label>What do you want to add?</label><select id="uploadType"><option value="quote">Quote</option><option value="book">Book PDF Link</option></select></div>
      <div id="quoteFields">
        <div class="form-group"><label>Quote Text</label><textarea id="qText" rows="3"></textarea></div>
        <div class="form-group"><label>Author</label><input type="text" id="qAuthor"></div>
        <div class="form-group"><label>Category</label><select id="qCategory"><option value="Motivation">Motivation</option><option value="Wisdom">Wisdom</option><option value="Books">Books</option></select></div>
      </div>
      <div id="bookFields" style="display:none;">
        <div class="form-group"><label>Book Title</label><input type="text" id="bTitle"></div>
        <div class="form-group"><label>Author</label><input type="text" id="bAuthor"></div>
        <div class="form-group"><label>Category</label><input type="text" id="bCategory" placeholder="e.g. Static GK, History"></div>
        <div class="form-group"><label>Short Description</label><textarea id="bDesc" rows="2"></textarea></div>
        <div class="form-group"><label>Google Drive PDF Link</label><input type="url" id="bLink" placeholder="Paste Google Drive link"></div>
      </div>
      <button class="btn" style="width:100%;" id="submitBtn">Save &amp; Submit</button>
    </div>
  </div>

  <div class="modal-overlay" id="quizModal">
    <div class="modal-box" style="max-width:560px;">
      <span class="close-modal" data-close="quizModal">&times;</span>
      <h3 id="quizTitle" style="color:var(--brand-red); margin-bottom:0.8rem;">Practice Quiz</h3>
      <div id="quizBody"></div>
      <button class="btn" style="width:100%; margin-top:1rem;" id="checkQuizBtn">Submit &amp; Check Score</button>
      <p id="quizScore" style="margin-top:0.8rem; font-weight:700; text-align:center; color:#10B981;"></p>
    </div>
  </div>
`;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
let isSignupMode = false, currentUserProfile = null;

document.getElementById('toggleAuthMode').onclick = () => {
  isSignupMode = !isSignupMode;
  document.getElementById('signupOnlyFields').style.display = isSignupMode ? 'block' : 'none';
  document.getElementById('authHeading').innerText = isSignupMode ? 'Create Verified Account' : 'Login to Read24x7';
  document.getElementById('loginIdLabel').innerText = isSignupMode ? 'Valid Email Address' : 'Username or Email';
  document.getElementById('authEmail').placeholder = isSignupMode ? 'you@gmail.com' : 'Enter username or email';
  document.getElementById('authSubmitBtn').innerText = isSignupMode ? 'Sign Up & Send Verification Link' : 'Login';
  document.getElementById('toggleAuthText').innerText = isSignupMode ? 'Already have an account?' : 'New to Read24x7?';
  document.getElementById('toggleAuthMode').innerText = isSignupMode ? 'Login here' : 'Create Verified Account';
  document.getElementById('authMsg').innerText = '';
};

async function ensureUserProfile(user) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) { currentUserProfile = snap.data(); }
  else {
    const baseUser = (user.email.split('@')[0]).toLowerCase().replace(/[^a-z0-9]/g, '') + Math.floor(100 + Math.random() * 900);
    currentUserProfile = { email: user.email, displayName: user.displayName || user.email.split('@')[0], username: baseUser, examTarget: "Learner & Reader", createdAt: Date.now() };
    await setDoc(ref, currentUserProfile);
  }
  document.getElementById('openProfileBtn').innerText = `@${currentUserProfile.username}`;
}

onAuthStateChanged(auth, async (user) => {
  if (user && !user.emailVerified) {
    document.getElementById('authMsg').style.color = '#EF4444';
    document.getElementById('authMsg').innerText = `Email not verified! Check ${user.email} inbox/spam and click the verification link first.`;
    await signOut(auth);
    return;
  }
  const loggedIn = Boolean(user && user.emailVerified);
  document.getElementById('openAuthBtn').style.display = loggedIn ? 'none' : 'inline-block';
  document.getElementById('openUploadBtn').style.display = loggedIn ? 'inline-block' : 'none';
  document.getElementById('openProfileBtn').style.display = loggedIn ? 'inline-block' : 'none';
  document.getElementById('logoutBtn').style.display = loggedIn ? 'inline-block' : 'none';
  document.getElementById('adminPanel').style.display = (loggedIn && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) ? 'block' : 'none';
  if (loggedIn) await ensureUserProfile(user);
  loadFromDatabase();
});
document.getElementById('googleLoginBtn').onclick = async () => {
  try { await signInWithPopup(auth, new GoogleAuthProvider()); document.getElementById('authModal').style.display = 'none'; }
  catch (err) { document.getElementById('authMsg').innerText = err.message; }
};

document.getElementById('authSubmitBtn').onclick = async () => {
  const msgEl = document.getElementById('authMsg'); msgEl.style.color = '#EF4444';
  const idInput = document.getElementById('authEmail').value.trim(), pw = document.getElementById('authPassword').value;
  if (isSignupMode) {
    const fullName = document.getElementById('regName').value.trim();
    const uname = document.getElementById('regUsername').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!fullName || uname.length < 3) return msgEl.innerText = "Enter Full Name and a Username (min 3 chars).";
    if (!idInput.includes('@')) return msgEl.innerText = "Please enter a valid Email address.";
    try {
      const qSnap = await getDocs(query(collection(db, "users"), where("username", "==", uname)));
      if (!qSnap.empty) return msgEl.innerText = "Username already taken! Choose another.";
      const cred = await createUserWithEmailAndPassword(auth, idInput, pw);
      await setDoc(doc(db, "users", cred.user.uid), { email: idInput, displayName: fullName, username: uname, examTarget: "Student", createdAt: Date.now() });
      await sendEmailVerification(cred.user);
      await signOut(auth);
      msgEl.style.color = '#10B981';
      msgEl.innerText = "Verification link sent to your email! Verify it first, then login.";
    } catch (err) { msgEl.innerText = err.message; }
  } else {
    try {
      let loginEmail = idInput;
      if (!idInput.includes('@')) {
        const qSnap = await getDocs(query(collection(db, "users"), where("username", "==", idInput.toLowerCase())));
        if (qSnap.empty) return msgEl.innerText = "Username not found!";
        loginEmail = qSnap.docs[0].data().email;
      }
      const cred = await signInWithEmailAndPassword(auth, loginEmail, pw);
      if (!cred.user.emailVerified) { await sendEmailVerification(cred.user); await signOut(auth); return msgEl.innerText = "Email not verified yet! Check your inbox."; }
      document.getElementById('authModal').style.display = 'none';
    } catch (err) { msgEl.innerText = err.message; }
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
  const newName = document.getElementById('profName').value.trim();
  const newUname = document.getElementById('profUsername').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const newGoal = document.getElementById('profGoal').value.trim();
  if (newUname.length < 3) return alert("Username must be at least 3 characters.");
  if (newUname !== currentUserProfile.username) {
    const qSnap = await getDocs(query(collection(db, "users"), where("username", "==", newUname)));
    if (!qSnap.empty) return alert("This username is already taken!");
  }
  currentUserProfile = { ...currentUserProfile, displayName: newName, username: newUname, examTarget: newGoal };
  await setDoc(doc(db, "users", user.uid), currentUserProfile, { merge: true });
  document.getElementById('openProfileBtn').innerText = `@${newUname}`;
  document.getElementById('profileModal').style.display = 'none';
  alert("Profile updated!");
};

document.getElementById('resetPassBtn').onclick = async () => {
  if (!auth.currentUser) return;
  await sendPasswordResetEmail(auth, auth.currentUser.email);
  alert("Password reset link sent to " + auth.currentUser.email);
};

const defaultQuotes = [{ id: 'demo1', text: "Arise, awake, and stop not till the goal is reached.", author: "Swami Vivekananda", category: "Motivation", isDemo: true }];
const defaultBooks = [{ id: 'demo1', title: "Meditations", author: "Marcus Aurelius", category: "Philosophy", description: "Stoic philosophy.", pdfLink: atob("aHR0cHM6Ly93d3cuZ3V0ZW5iZXJnLm9yZy9lYm9va3MvMjY4MA=="), isDemo: true }];
let allQuotes = [...defaultQuotes], allBooks = [...defaultBooks], activeCategory = 'all', activeBookCat = 'all', currentSpotQuote = null, activeQuizData = [];

function showRandomSpotlight() {
  if (!allQuotes.length) return;
  currentSpotQuote = allQuotes[Math.floor(Math.random() * allQuotes.length)];
  document.getElementById('spotText').innerText = `"${currentSpotQuote.text}"`;
  document.getElementById('spotAuthor').innerText = `— ${currentSpotQuote.author} (${currentSpotQuote.category})`;
}
showRandomSpotlight(); setInterval(showRandomSpotlight, 300000);
document.getElementById('nextSpotBtn').onclick = showRandomSpotlight;
document.getElementById('copySpotBtn').onclick = (e) => { if (!currentSpotQuote) return; navigator.clipboard.writeText(`"${currentSpotQuote.text}" — ${currentSpotQuote.author}`); e.target.innerText = "Copied!"; setTimeout(() => e.target.innerText = "Copy", 1500); };

async function loadFromDatabase() {
  try {
    const snap = await getDocs(collection(db, "submissions"));
    const dbQuotes = [], dbBooks = [], pending = [];
    snap.forEach(d => { const item = { id: d.id, ...d.data() }; if (item.status === "approved") (item.type === "quote" ? dbQuotes : dbBooks).push(item); else if (item.status === "pending") pending.push(item); });
    dbBooks.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    allQuotes = dbQuotes.length ? dbQuotes : [...defaultQuotes]; allBooks = dbBooks.length ? dbBooks : [...defaultBooks];
    showRandomSpotlight();
    document.getElementById('pendingList').innerHTML = pending.length ? pending.map(i => `<div class="pending-item"><div><strong>[${i.type.toUpperCase()}]</strong> ${i.type==='quote' ? `"${i.text}" — ${i.author}` : `${i.title} (${i.pdfLink})`}<div style="font-size:0.8rem;color:var(--text-muted);">By: ${i.submittedBy}</div></div><div style="display:flex;gap:0.5rem;"><button class="btn btn-approve" data-approve="${i.id}">Approve</button><button class="btn btn-reject" data-delete="${i.id}">Delete</button></div></div>`).join('') : "No pending submissions right now.";
  } catch (err) { console.error(err); }
  renderAll();
}

function isAdminUser() { const u = auth.currentUser; return Boolean(u && u.email && u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()); }

function renderAll() {
  const q = document.getElementById('searchInput').value.toLowerCase(), adminFlag = isAdminUser();
  document.getElementById('quotesContainer').innerHTML = allQuotes
    .filter(x => (activeCategory === 'all' || x.category === activeCategory) && (x.text.toLowerCase().includes(q) || x.author.toLowerCase().includes(q)))
    .map(x => `<div class="quote-card"><div class="quote-text">"${x.text}"</div><div class="quote-footer"><span>— ${x.author}</span><div style="display:flex;gap:0.4rem;"><button class="copy-btn" data-copy="${encodeURIComponent(x.text + ' — ' + x.author)}">Copy</button>${(adminFlag && !x.isDemo) ? `<button class="copy-btn" data-edit-q="${x.id}">Edit</button><button class="copy-btn" style="color:#EF4444;" data-delete="${x.id}">Del</button>` : ''}</div></div></div>`).join('');
  const filteredBooks = allBooks.filter(b => (activeBookCat === 'all' || (b.category && b.category.toLowerCase() === activeBookCat.toLowerCase())) && (b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || (b.category && b.category.toLowerCase().includes(q))));
  document.getElementById('booksContainer').innerHTML = filteredBooks.length ? filteredBooks.map(b => `
    <div class="book-card">
      <div><span class="book-badge">${b.category}</span><div class="book-title">${b.title}</div><div class="book-author">By ${b.author}</div><div class="book-desc">${b.description||''}</div></div>
      <div><a href="${b.pdfLink}" target="_blank" class="btn-pdf">Read / Download PDF</a>${b.quiz && b.quiz.length ? `<button class="btn btn-outline" style="width:100%;margin-top:0.5rem;" data-quiz="${b.id}">Take Practice Quiz (${b.quiz.length} Qs)</button>` : ''}${(adminFlag && !b.isDemo) ? `<div style="display:flex;gap:0.5rem;margin-top:0.6rem;"><button class="copy-btn" style="flex:1;" data-edit-b="${b.id}">Edit</button><button class="copy-btn" style="flex:1;color:#EF4444;" data-delete="${b.id}">Delete</button></div>` : ''}</div>
    </div>`).join('') : `<p style="color:var(--text-muted); grid-column:1/-1;">No PDFs found for "${activeBookCat}" yet.</p>`;
}

window.selectSubject = (subj) => { activeBookCat = subj; document.querySelectorAll('.book-cat-btn').forEach(b => b.classList.toggle('active', b.dataset.bcat.toLowerCase() === subj.toLowerCase())); renderAll(); document.getElementById('books-section').scrollIntoView({ behavior: 'smooth' }); };
document.getElementById('searchInput').onkeyup = renderAll;
document.getElementById('openAuthBtn').onclick = () => { document.getElementById('authMsg').innerText = ''; document.getElementById('authModal').style.display = 'flex'; };
document.getElementById('logoutBtn').onclick = () => signOut(auth);
document.getElementById('openUploadBtn').onclick = () => {
  document.getElementById('editDocId').value = '';
  document.getElementById('modalHeading').innerText = 'Add to Read24x7';
  document.getElementById('typeSelectorWrap').style.display = 'block';
  ['qText','qAuthor','bTitle','bAuthor','bCategory','bDesc','bLink'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('uploadModal').style.display = 'flex';
};
document.getElementById('uploadType').onchange = (e) => {
  document.getElementById('quoteFields').style.display = e.target.value === 'quote' ? 'block' : 'none';
  document.getElementById('bookFields').style.display = e.target.value === 'book' ? 'block' : 'none';
};

document.addEventListener('click', async (e) => {
  if (e.target.dataset.close) document.getElementById(e.target.dataset.close).style.display = 'none';
  if (e.target.classList.contains('filter-btn') && !e.target.classList.contains('book-cat-btn')) {
    document.querySelectorAll('.filter-btn:not(.book-cat-btn)').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active'); activeCategory = e.target.dataset.cat; renderAll();
  }
  if (e.target.classList.contains('book-cat-btn')) {
    document.querySelectorAll('.book-cat-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active'); activeBookCat = e.target.dataset.bcat; renderAll();
  }
  if (e.target.dataset.copy) {
    navigator.clipboard.writeText(decodeURIComponent(e.target.dataset.copy));
    e.target.innerText = "Copied!"; setTimeout(() => e.target.innerText = "Copy", 1500);
  }
  if (e.target.dataset.approve && isAdminUser()) { await updateDoc(doc(db, "submissions", e.target.dataset.approve), { status: "approved" }); loadFromDatabase(); }
  if (e.target.dataset.delete && isAdminUser() && confirm("Delete this item?")) { await deleteDoc(doc(db, "submissions", e.target.dataset.delete)); loadFromDatabase(); }
  if (e.target.dataset.quiz) {
    const book = allBooks.find(b => b.id === e.target.dataset.quiz); if (!book || !book.quiz) return;
    activeQuizData = book.quiz; document.getElementById('quizTitle').innerText = book.title + " — Quiz"; document.getElementById('quizScore').innerText = '';
    document.getElementById('quizBody').innerHTML = activeQuizData.map((item, idx) => `<div style="margin-bottom:1rem;padding-bottom:0.8rem;border-bottom:1px dashed var(--border-soft);"><div style="font-weight:600;margin-bottom:0.4rem;">Q${idx+1}. ${item.q}</div>${item.options.map((opt, oi) => `<label style="display:block;font-size:0.9rem;margin:0.2rem 0;cursor:pointer;"><input type="radio" name="q_${idx}" value="${oi}"> ${opt}</label>`).join('')}</div>`).join('');
    document.getElementById('quizModal').style.display = 'flex';
  }
  if (e.target.dataset.editQ && isAdminUser()) {
    const item = allQuotes.find(q => q.id === e.target.dataset.editQ); if (!item) return;
    document.getElementById('editDocId').value = item.id; document.getElementById('modalHeading').innerText = 'Edit Quote';
    document.getElementById('typeSelectorWrap').style.display = 'none'; document.getElementById('uploadType').value = 'quote';
    document.getElementById('quoteFields').style.display = 'block'; document.getElementById('bookFields').style.display = 'none';
    document.getElementById('qText').value = item.text; document.getElementById('qAuthor').value = item.author; document.getElementById('qCategory').value = item.category;
    document.getElementById('uploadModal').style.display = 'flex';
  }
  if (e.target.dataset.editB && isAdminUser()) {
    const item = allBooks.find(b => b.id === e.target.dataset.editB); if (!item) return;
    document.getElementById('editDocId').value = item.id; document.getElementById('modalHeading').innerText = 'Edit Book';
    document.getElementById('typeSelectorWrap').style.display = 'none'; document.getElementById('uploadType').value = 'book';
    document.getElementById('quoteFields').style.display = 'none'; document.getElementById('bookFields').style.display = 'block';
    document.getElementById('bTitle').value = item.title; document.getElementById('bAuthor').value = item.author; document.getElementById('bCategory').value = item.category;
    document.getElementById('bDesc').value = item.description || ''; document.getElementById('bLink').value = item.pdfLink;
    document.getElementById('uploadModal').style.display = 'flex';
  }
});

document.getElementById('checkQuizBtn').onclick = () => {
  let score = 0; activeQuizData.forEach((item, idx) => { const sel = document.querySelector(`input[name="q_${idx}"]:checked`); if (sel && Number(sel.value) === item.ans) score++; });
  document.getElementById('quizScore').innerText = `Your Score: ${score} / ${activeQuizData.length}`;
};

document.getElementById('submitBtn').onclick = async () => {
  const user = auth.currentUser; if (!user || !user.emailVerified) return alert("Please verify your email first!");
  const editId = document.getElementById('editDocId').value, type = document.getElementById('uploadType').value;
  const status = isAdminUser() ? "approved" : "pending";
  const payload = { type, status };
  if (type === "quote") {
    payload.text = document.getElementById('qText').value.trim(); payload.author = document.getElementById('qAuthor').value.trim() || "Unknown"; payload.category = document.getElementById('qCategory').value;
    if (!payload.text) return alert("Quote likhein!");
  } else {
    payload.title = document.getElementById('bTitle').value.trim(); payload.author = document.getElementById('bAuthor').value.trim() || "Unknown";
    payload.category = document.getElementById('bCategory').value.trim() || "General"; payload.description = document.getElementById('bDesc').value.trim();
    payload.pdfLink = document.getElementById('bLink').value.trim();
    if (!payload.title || !payload.pdfLink) return alert("Book Title aur PDF Link zaroori hai!");
  }
  if (editId && isAdminUser()) { await updateDoc(doc(db, "submissions", editId), payload); alert("Updated!"); }
  else { payload.submittedBy = `@${currentUserProfile?.username || user.email}`; payload.createdAt = Date.now(); await addDoc(collection(db, "submissions"), payload); alert(status === "approved" ? "Published live!" : "Submitted for Admin approval!"); }
  document.getElementById('uploadModal').style.display = 'none'; loadFromDatabase();
};

renderAll();
