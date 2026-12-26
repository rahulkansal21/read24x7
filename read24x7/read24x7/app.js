const base = atob("aHR0cHM6Ly93d3cuZ3N0YXRpYy5jb20vZmlyZWJhc2Vqcy8xMC4xMi4yLw==");
const { initializeApp } = await import(base + "firebase-app.js");
const { getAuth, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } = await import(base + "firebase-auth.js");
const { getFirestore, collection, addDoc, getDocs, doc, updateDoc, deleteDoc } = await import(base + "firebase-firestore.js");

const ADMIN_EMAIL = atob("cmFodWxrYW5zYWw0OTU2QGdtYWlsLmNvbQ==");

const firebaseConfig = {
  apiKey: "AIzaSyD6l_sggluFupFjyXUO-kjnrf2i_VJD8cU",
  authDomain: atob("cmVhZDI0eDctMTQ4ZTEuZmlyZWJhc2VhcHAuY29t"),
  projectId: "read24x7-148e1",
  storageBucket: atob("cmVhZDI0eDctMTQ4ZTEuZmlyZWJhc2VzdG9yYWdlLmFwcA=="),
  messagingSenderId: "170528800859",
  appId: "1:170528800859:web:600453eb544e186de7bf7e"
};

// Navigation & Filters
document.getElementById('navControls').innerHTML = '<button class="btn" id="openUploadBtn" style="display:none;">+ Add Quote / Book</button> <button class="btn btn-outline" id="openAuthBtn">Login / Sign Up</button> <button class="btn btn-outline" id="logoutBtn" style="display:none;">Logout</button>';

document.getElementById('filterContainer').innerHTML = ['All', 'Motivation', 'Wisdom', 'Books']
  .map((c, i) => '<button class="filter-btn ' + (i===0?'active':'') + '" data-cat="' + (c==='All'?'all':c) + '">' + c + '</button>').join('');

// Inject Spotlight Quote Banner & Public Library Section
const searchBox = document.querySelector('.search-box');
const spotlightDiv = document.createElement('div');
spotlightDiv.id = 'quoteSpotlight';
spotlightDiv.style.cssText = 'background:#F4ECE1; border:1px solid #8B4513; border-left:5px solid #8B4513; border-radius:8px; padding:1.3rem 1.5rem; margin-bottom:2.2rem;';
spotlightDiv.innerHTML = `
  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem; flex-wrap:wrap; gap:0.5rem;">
    <span style="font-size:0.8rem; font-weight:700; color:#8B4513; text-transform:uppercase; letter-spacing:0.5px;">Quote of the Moment (Auto-updates every 5 min)</span>
    <div style="display:flex; gap:0.5rem;">
      <button class="copy-btn" id="nextSpotBtn">Next Quote</button>
      <button class="copy-btn" id="copySpotBtn">Copy</button>
    </div>
  </div>
  <div id="spotText" style="font-size:1.18rem; font-style:italic; color:#2C221E; margin-bottom:0.4rem;">Loading quote...</div>
  <div id="spotAuthor" style="font-size:0.9rem; color:#6B5B53; font-weight:600;"></div>
`;
searchBox.parentNode.insertBefore(spotlightDiv, searchBox);

const mainEl = document.querySelector('main');
const pubSec = document.createElement('section');
pubSec.id = 'public-library-section';
pubSec.innerHTML = `
  <div class="section-header">
    <h2>Free Public Library (Online Read &amp; Download)</h2>
    <div class="filters" id="pubFilterContainer">
      <button class="filter-btn pub-btn active" data-topic="india">Indian Authors &amp; History</button>
      <button class="filter-btn pub-btn" data-topic="philosophy">Classic &amp; Philosophy</button>
      <button class="filter-btn pub-btn" data-topic="science">Science &amp; GK</button>
      <button class="filter-btn pub-btn" data-topic="biography">Self-Help &amp; Biography</button>
    </div>
  </div>
  <div class="books-grid" id="publicBooksContainer"><p style="color:#6B5B53;">Loading free books from library...</p></div>
`;
mainEl.appendChild(pubSec);

// Modals
document.getElementById('modalsRoot').innerHTML = `
  <div class="modal-overlay" id="authModal">
    <div class="modal-box">
      <span class="close-modal" data-close="authModal">&times;</span>
      <h3 style="font-family:'Playfair Display',serif; color:var(--accent-leather); margin-bottom:1rem;">Join read24x7</h3>
      <button class="google-btn" id="googleLoginBtn">Continue with Google</button>
      <div style="text-align:center; font-size:0.8rem; color:var(--text-muted); margin:0.8rem 0;">— OR EMAIL &amp; PASSWORD —</div>
      <div class="form-group"><label>Email</label><input type="email" id="authEmail" placeholder="Enter your email"></div>
      <div class="form-group"><label>Password (min 6 chars)</label><input type="password" id="authPassword" placeholder="••••••••"></div>
      <p id="authMsg" style="color:var(--red-reject); font-size:0.85rem; margin-bottom:0.8rem;"></p>
      <div style="display:flex; gap:0.6rem;">
        <button class="btn" style="flex:1;" id="emailLoginBtn">Login</button>
        <button class="btn btn-outline" style="flex:1;" id="emailSignupBtn">Create Account</button>
      </div>
    </div>
  </div>
  <div class="modal-overlay" id="uploadModal">
    <div class="modal-box">
      <span class="close-modal" data-close="uploadModal">&times;</span>
      <h3 style="font-family:'Playfair Display',serif; color:var(--accent-leather); margin-bottom:0.5rem;">Add to read24x7</h3>
      <p style="font-size:0.82rem; color:var(--text-muted); margin-bottom:1rem;">Your upload appears after Admin approval.</p>
      <div class="form-group"><label>What do you want to add?</label><select id="uploadType"><option value="quote">Quote</option><option value="book">Book PDF Link</option></select></div>
      <div id="quoteFields">
        <div class="form-group"><label>Quote Text</label><textarea id="qText" rows="3"></textarea></div>
        <div class="form-group"><label>Author</label><input type="text" id="qAuthor"></div>
        <div class="form-group"><label>Category</label><select id="qCategory"><option value="Motivation">Motivation</option><option value="Wisdom">Wisdom</option><option value="Books">Books</option></select></div>
      </div>
      <div id="bookFields" style="display:none;">
        <div class="form-group"><label>Book Title</label><input type="text" id="bTitle"></div>
        <div class="form-group"><label>Author</label><input type="text" id="bAuthor"></div>
        <div class="form-group"><label>Category</label><input type="text" id="bCategory" placeholder="e.g. Exam Notes, History"></div>
        <div class="form-group"><label>Short Description</label><textarea id="bDesc" rows="2"></textarea></div>
        <div class="form-group"><label>Google Drive PDF Link</label><input type="url" id="bLink" placeholder="Paste Google Drive link"></div>
      </div>
      <button class="btn" style="width:100%;" id="submitBtn">Submit</button>
    </div>
  </div>
`;
let allQuotes = [
  { id: '1', text: "Arise, awake, and stop not till the goal is reached.", author: "Swami Vivekananda", category: "Motivation" },
  { id: '2', text: "A room without books is like a body without a soul.", author: "Marcus Tullius Cicero", category: "Books" },
  { id: '3', text: "Success is the sum of small efforts, repeated day in and day out.", author: "Robert Collier", category: "Motivation" },
  { id: '4', text: "Knowing yourself is the beginning of all wisdom.", author: "Aristotle", category: "Wisdom" },
  { id: '5', text: "Dream, dream, dream. Dreams transform into thoughts and thoughts result in action.", author: "A.P.J. Abdul Kalam", category: "Motivation" },
  { id: '6', text: "Education is the most powerful weapon which you can use to change the world.", author: "Nelson Mandela", category: "Wisdom" }
];

let allBooks = [
  { id: '1', title: "Meditations", author: "Marcus Aurelius", category: "Philosophy", description: "Stoic philosophy and self-discipline.", pdfLink: atob("aHR0cHM6Ly93d3cuZ3V0ZW5iZXJnLm9yZy9lYm9va3MvMjY4MA==") }
];

let activeCategory = 'all';
let currentSpotQuote = null;

function showRandomSpotlight() {
  if (!allQuotes.length) return;
  const idx = Math.floor(Math.random() * allQuotes.length);
  currentSpotQuote = allQuotes[idx];
  document.getElementById('spotText').innerText = `"${currentSpotQuote.text}"`;
  document.getElementById('spotAuthor').innerText = `— ${currentSpotQuote.author} (${currentSpotQuote.category})`;
}

// Auto-change every 5 minutes (300,000 ms) + on refresh
showRandomSpotlight();
setInterval(showRandomSpotlight, 300000);

document.getElementById('nextSpotBtn').onclick = showRandomSpotlight;
document.getElementById('copySpotBtn').onclick = (e) => {
  if (!currentSpotQuote) return;
  navigator.clipboard.writeText(`"${currentSpotQuote.text}" — ${currentSpotQuote.author}`);
  e.target.innerText = "Copied!";
  setTimeout(() => e.target.innerText = "Copy", 1500);
};

// Fetch Free Books from Gutendex Public Library API
const gutendexBase = atob("aHR0cHM6Ly9ndXRlbmRleC5jb20vYm9va3MvP3NlYXJjaD0=");
async function loadPublicLibrary(topic = 'india') {
  const container = document.getElementById('publicBooksContainer');
  container.innerHTML = '<p style="color:#6B5B53;">Fetching books from Public Library...</p>';
  try {
    const res = await fetch(gutendexBase + encodeURIComponent(topic));
    const data = await res.json();
    const books = (data.results || []).slice(0, 6);
    if (!books.length) { container.innerHTML = '<p>No books found for this category.</p>'; return; }
    container.innerHTML = books.map(b => {
      const author = b.authors && b.authors.length ? b.authors[0].name : 'Classic Author';
      const readUrl = b.formats['text/html'] || b.formats['application/epub+zip'] || b.formats['text/plain; charset=us-ascii'] || '#';
      const subject = (b.subjects && b.subjects[0]) ? b.subjects[0].split('--')[0] : 'Public Domain';
      return `
        <div class="book-card">
          <div>
            <span class="book-badge">${subject}</span>
            <div class="book-title">${b.title}</div>
            <div class="book-author">By ${author}</div>
            <div class="book-desc">Free Public Domain Edition • Downloads: ${b.download_count.toLocaleString()}</div>
          </div>
          <a href="${readUrl}" target="_blank" rel="noopener" class="btn-pdf">Read / Download Free</a>
        </div>`;
    }).join('');
  } catch (err) {
    container.innerHTML = '<p style="color:#A63A3A;">Unable to load public library right now. Please check internet.</p>';
  }
}
loadPublicLibrary('india');

// Firebase Auth & Firestore
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

onAuthStateChanged(auth, (user) => {
  document.getElementById('openAuthBtn').style.display = user ? 'none' : 'inline-block';
  document.getElementById('openUploadBtn').style.display = user ? 'inline-block' : 'none';
  document.getElementById('logoutBtn').style.display = user ? 'inline-block' : 'none';
  document.getElementById('adminPanel').style.display = (user && user.email === ADMIN_EMAIL) ? 'block' : 'none';
  loadFromDatabase();
});

async function loadFromDatabase() {
  try {
    const snap = await getDocs(collection(db, "submissions"));
    if (!snap.empty) {
      const dbQuotes = [];
      const dbBooks = [];
      const pending = [];
      snap.forEach(d => {
        const item = { id: d.id, ...d.data() };
        if (item.status === "approved") (item.type === "quote" ? dbQuotes : dbBooks).push(item);
        else if (item.status === "pending") pending.push(item);
      });
      if (dbQuotes.length) { allQuotes = dbQuotes; showRandomSpotlight(); }
      if (dbBooks.length) allBooks = dbBooks;

      const pList = document.getElementById('pendingList');
      pList.innerHTML = pending.length ? pending.map(i => `
        <div class="pending-item">
          <div><strong>[${i.type.toUpperCase()}]</strong> ${i.type==='quote' ? `"${i.text}" — ${i.author}` : `${i.title} (${i.pdfLink})`}<div style="font-size:0.8rem;color:var(--text-muted);">By: ${i.submittedBy}</div></div>
          <div style="display:flex;gap:0.5rem;">
            <button class="btn btn-approve" data-approve="${i.id}">Approve</button>
            <button class="btn btn-reject" data-delete="${i.id}">Delete</button>
          </div>
        </div>`).join('') : "No pending submissions right now.";
    }
  } catch (err) { console.error(err); }
  renderAll();
}

function renderAll() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  document.getElementById('quotesContainer').innerHTML = allQuotes
    .filter(x => (activeCategory === 'all' || x.category === activeCategory) && (x.text.toLowerCase().includes(q) || x.author.toLowerCase().includes(q)))
    .map(x => `<div class="quote-card"><div class="quote-text">"${x.text}"</div><div class="quote-footer"><span>— ${x.author}</span><button class="copy-btn" data-copy="${encodeURIComponent(x.text + ' — ' + x.author)}">Copy</button></div></div>`).join('');
  document.getElementById('booksContainer').innerHTML = allBooks
    .filter(b => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || b.category.toLowerCase().includes(q))
    .map(b => `<div class="book-card"><div><span class="book-badge">${b.category}</span><div class="book-title">${b.title}</div><div class="book-author">By ${b.author}</div><div class="book-desc">${b.description||''}</div></div><a href="${b.pdfLink}" target="_blank" class="btn-pdf">Read / Download PDF</a></div>`).join('');
}

// Events
document.getElementById('searchInput').onkeyup = renderAll;
document.getElementById('openAuthBtn').onclick = () => document.getElementById('authModal').style.display = 'flex';
document.getElementById('openUploadBtn').onclick = () => document.getElementById('uploadModal').style.display = 'flex';
document.getElementById('logoutBtn').onclick = () => signOut(auth);
document.getElementById('uploadType').onchange = (e) => {
  document.getElementById('quoteFields').style.display = e.target.value === 'quote' ? 'block' : 'none';
  document.getElementById('bookFields').style.display = e.target.value === 'book' ? 'block' : 'none';
};

document.addEventListener('click', async (e) => {
  if (e.target.dataset.close) document.getElementById(e.target.dataset.close).style.display = 'none';
  if (e.target.classList.contains('filter-btn') && !e.target.classList.contains('pub-btn')) {
    document.querySelectorAll('.filter-btn:not(.pub-btn)').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    activeCategory = e.target.dataset.cat;
    renderAll();
  }
  if (e.target.classList.contains('pub-btn')) {
    document.querySelectorAll('.pub-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    loadPublicLibrary(e.target.dataset.topic);
  }
  if (e.target.dataset.copy) {
    navigator.clipboard.writeText(decodeURIComponent(e.target.dataset.copy));
    e.target.innerText = "Copied!";
    setTimeout(() => e.target.innerText = "Copy", 1500);
  }
  if (e.target.dataset.approve) { await updateDoc(doc(db, "submissions", e.target.dataset.approve), { status: "approved" }); loadFromDatabase(); }
  if (e.target.dataset.delete) { await deleteDoc(doc(db, "submissions", e.target.dataset.delete)); loadFromDatabase(); }
});

document.getElementById('googleLoginBtn').onclick = async () => {
  try { await signInWithPopup(auth, new GoogleAuthProvider()); document.getElementById('authModal').style.display = 'none'; }
  catch (err) { document.getElementById('authMsg').innerText = err.message; }
};
document.getElementById('emailSignupBtn').onclick = async () => {
  const em = document.getElementById('authEmail').value;
  const pw = document.getElementById('authPassword').value;
  try { await createUserWithEmailAndPassword(auth, em, pw); document.getElementById('authModal').style.display = 'none'; }
  catch (err) { document.getElementById('authMsg').innerText = err.message; }
};
document.getElementById('emailLoginBtn').onclick = async () => {
  const em = document.getElementById('authEmail').value;
  const pw = document.getElementById('authPassword').value;
  try { await signInWithEmailAndPassword(auth, em, pw); document.getElementById('authModal').style.display = 'none'; }
  catch (err) { document.getElementById('authMsg').innerText = err.message; }
};

document.getElementById('submitBtn').onclick = async () => {
  const user = auth.currentUser; if (!user) return;
  const type = document.getElementById('uploadType').value;
  const status = (user.email === ADMIN_EMAIL) ? "approved" : "pending";
  const payload = { type, status, submittedBy: user.email, createdAt: Date.now() };
  if (type === "quote") {
    payload.text = document.getElementById('qText').value.trim();
    payload.author = document.getElementById('qAuthor').value.trim() || "Unknown";
    payload.category = document.getElementById('qCategory').value;
    if (!payload.text) return alert("Quote likhein!");
  } else {
    payload.title = document.getElementById('bTitle').value.trim();
    payload.author = document.getElementById('bAuthor').value.trim() || "Unknown";
    payload.category = document.getElementById('bCategory').value.trim() || "General";
    payload.description = document.getElementById('bDesc').value.trim();
    payload.pdfLink = document.getElementById('bLink').value.trim();
    if (!payload.title || !payload.pdfLink) return alert("Book Title aur PDF Link zaroori hai!");
  }
  await addDoc(collection(db, "submissions"), payload);
  document.getElementById('uploadModal').style.display = 'none';
  alert(status === "approved" ? "Published live!" : "Submitted for Admin approval!");
  loadFromDatabase();
};

renderAll();
