const TRUSTED_HOSTS = new Set([
  "read24x7.vercel.app",
  "drive.google.com",
  "docs.google.com",
  "archive.org",
  "meet.jit.si"
]);

export function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

export function setSafeText(el, value = "") {
  if (el) el.textContent = String(value ?? "");
}

export function parseSafeHttpUrl(rawUrl = "") {
  try {
    const parsed = new URL(String(rawUrl).trim());
    if (parsed.protocol !== "https:") return null;
    return parsed;
  } catch {
    return null;
  }
}

function ensureLinkWarningModal() {
  if (document.getElementById("r24ExtLinkModal")) return;
  const wrap = document.createElement("div");
  wrap.innerHTML = `
    <div class="modal-overlay" id="r24ExtLinkModal" style="z-index:600;">
      <div class="modal-box" style="max-width:420px;">
        <span class="close-modal" id="r24ExtLinkClose">&times;</span>
        <h3 style="color:var(--brand-red);margin-bottom:0.4rem;">External Link Warning</h3>
        <p style="font-size:0.82rem;color:var(--text-muted);margin-bottom:0.6rem;">
          Aap Read24x7 ke bahar ek link khol rahe hain. Verify kar lein ki ye trusted source hai:
        </p>
        <div id="r24ExtLinkPreview" style="word-break:break-all;font-size:0.78rem;background:var(--bg-body);padding:0.6rem;border-radius:8px;border:1px solid var(--border-soft);margin-bottom:0.9rem;"></div>
        <div style="display:flex;gap:0.5rem;justify-content:flex-end;">
          <button type="button" class="copy-btn" id="r24ExtLinkCancel">Cancel</button>
          <a id="r24ExtLinkGo" href="#" target="_blank" rel="noopener noreferrer nofollow" class="btn" style="text-decoration:none;">Continue</a>
        </div>
      </div>
    </div>`;
  document.body.appendChild(wrap);

  const close = () => {
    const m = document.getElementById("r24ExtLinkModal");
    if (m) m.style.display = "none";
  };
  document.getElementById("r24ExtLinkClose")?.addEventListener("click", close);
  document.getElementById("r24ExtLinkCancel")?.addEventListener("click", close);
  document.getElementById("r24ExtLinkGo")?.addEventListener("click", close);
}

export function renderSafeMessageElement(rawText = "") {
  const container = document.createElement("div");
  const text = String(rawText ?? "");
  const urlRegex = /(https?:\/\/[^\s<>"']+)/gi;
  let lastIndex = 0;

  for (const match of text.matchAll(urlRegex)) {
    const matchText = match[0];
    const index = match.index ?? 0;
    if (index > lastIndex) {
      container.appendChild(document.createTextNode(text.slice(lastIndex, index)));
    }

    const parsed = parseSafeHttpUrl(matchText);
    if (!parsed) {
      container.appendChild(document.createTextNode(matchText));
    } else if (TRUSTED_HOSTS.has(parsed.hostname.toLowerCase())) {
      const a = document.createElement("a");
      a.href = parsed.toString();
      a.textContent = parsed.toString();
      a.target = "_blank";
      a.rel = "noopener noreferrer nofollow";
      a.style.color = "var(--brand-blue)";
      container.appendChild(a);
    } else {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-btn";
      btn.style.padding = "0.1rem 0.45rem";
      btn.style.fontSize = "0.75rem";
      btn.textContent = `External Link (${parsed.hostname})`;
      btn.addEventListener("click", () => {
        ensureLinkWarningModal();
        const preview = document.getElementById("r24ExtLinkPreview");
        const go = document.getElementById("r24ExtLinkGo");
        const modal = document.getElementById("r24ExtLinkModal");
        if (preview) preview.textContent = parsed.toString();
        if (go) go.href = parsed.toString();
        if (modal) modal.style.display = "flex";
      });
      container.appendChild(btn);
    }
    lastIndex = index + matchText.length;
  }

  if (lastIndex < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
  return container;
}

const lastWriteByKey = new Map();
export function canWriteWithCooldown(key, minGapMs = 2500) {
  const now = Date.now();
  const prev = lastWriteByKey.get(key) || 0;
  if (now - prev < minGapMs) return false;
  lastWriteByKey.set(key, now);
  return true;
}

window.R24Security = {
  escapeHtml,
  setSafeText,
  parseSafeHttpUrl,
  renderSafeMessageElement,
  canWriteWithCooldown
};
