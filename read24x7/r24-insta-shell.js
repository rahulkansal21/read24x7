(() => {
  if (window.__r24InstaShellLoaded) return;
  window.__r24InstaShellLoaded = true;

  const style = document.createElement('style');
  style.textContent = `
    html, body { max-width: 100%; overflow-x: hidden; }
    .modal-overlay.r24-insta-sheet { padding: 0; align-items: stretch; justify-content: center; }
    .modal-overlay.r24-insta-sheet .modal-box {
      width: 100vw; max-width: 980px; height: 100dvh; max-height: 100dvh;
      border-radius: 0; margin: 0; display: flex; flex-direction: column;
    }
    @media (min-width: 900px) {
      .modal-overlay.r24-insta-sheet { padding: 16px; align-items: center; }
      .modal-overlay.r24-insta-sheet .modal-box { height: 92dvh; border-radius: 18px; }
    }
    .r24-mention-link { color: #1D3B8B; font-weight: 700; cursor: pointer; text-decoration: none; }
    .r24-mention-link:hover { text-decoration: underline; }
  `;
  document.head.appendChild(style);

  function getHandleFromPath() {
    const match = window.location.pathname.match(/^\/u\/([^/]+)/);
    return match?.[1] ? decodeURIComponent(match[1]) : '';
  }

  function openProfileByHandle(rawHandle, opts = {}) {
    const handle = String(rawHandle || '').replace(/^@/, '').trim();
    if (!handle) return;

    if (!opts.skipUrl) {
      try {
        const nextUrl = `/u/${encodeURIComponent(handle)}`;
        if (window.location.pathname !== nextUrl) {
          window.history.pushState({ r24User: handle }, '', nextUrl);
        }
      } catch (_) {}
    }

    if (typeof window.openPubUser === 'function') {
      window.openPubUser(handle, { skipUrl: true });
    }
  }

  // Fallback delegation only if social.js didn't already consume the click
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return;
    const target = e.target.closest('[data-username], [data-vuser], [data-view-user], .r24-mention-link, .pub-user-link');
    if (!target) return;
    const handle = target.dataset.username || target.dataset.vuser || target.dataset.viewUser || target.textContent;
    if (handle && handle.trim().length <= 40) {
      e.preventDefault();
      openProfileByHandle(handle);
    }
  });

  window.addEventListener('popstate', () => {
    const handle = getHandleFromPath();
    if (handle) openProfileByHandle(handle, { skipUrl: true });
  });

  // Direct /u/<username> load support once auth/openPubUser is ready
  const initialHandle = getHandleFromPath();
  if (initialHandle) {
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (typeof window.openPubUser === 'function') {
        clearInterval(timer);
        openProfileByHandle(initialHandle, { skipUrl: true });
      } else if (tries > 40) {
        clearInterval(timer);
      }
    }, 250);
  }

  window.R24InstaShell = { openProfileByHandle };
})();
