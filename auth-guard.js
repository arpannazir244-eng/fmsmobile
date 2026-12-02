// ==========================================
// FMS WORKSPACE — AUTH & BACK-LOCK GUARD (auth-guard.js)
// Protects all app pages synchronously in <head>, across bfcache (pageshow),
// cross-tab sign-out (storage), and browser/device Back navigation after Sign Out.
// ==========================================
(() => {
  'use strict';

  const AUTH_KEY = 'nimbus_logged_in';
  const USER_KEY = 'nimbus_username';
  const JUST_LOCKED_KEY = 'nimbus_just_locked';

  function getLoginUrl(withLockedFlag) {
    return withLockedFlag ? 'login.html?locked=1' : 'login.html';
  }

  function isLoginPage() {
    const path = (window.location.pathname || '').toLowerCase();
    const file = path.split('/').pop() || '';
    return file === 'login.html';
  }

  function isLoggedIn() {
    try {
      return localStorage.getItem(AUTH_KEY) === 'true';
    } catch (e) {
      return false;
    }
  }

  function hideDocument() {
    try {
      document.documentElement.style.display = 'none';
    } catch (e) {}
  }

  function showDocument() {
    try {
      document.documentElement.style.display = '';
    } catch (e) {}
  }

  function redirectToLogin(withLockedFlag) {
    hideDocument();
    const target = getLoginUrl(!!withLockedFlag);
    try {
      window.location.replace(target);
    } catch (e) {
      window.location.href = target;
    }
  }

  function redirectToHome() {
    hideDocument();
    try {
      window.location.replace('index.html');
    } catch (e) {
      window.location.href = 'index.html';
    }
  }

  // Unified Sign Out helper for drawer, profile sheet, and standalone page handlers
  function fmsSignOut(options) {
    const opts = options || {};
    if (!opts.skipConfirm) {
      if (!window.confirm('Are you sure you want to sign out?')) return false;
    }
    try {
      localStorage.removeItem(AUTH_KEY);
      localStorage.removeItem(USER_KEY);
      sessionStorage.setItem(JUST_LOCKED_KEY, '1');
    } catch (e) {}
    redirectToLogin(true);
    return true;
  }

  window.fmsSignOut = fmsSignOut;
  window.fmsIsLoggedIn = isLoggedIn;

  // ---------- Login / Lock Screen Mode ----------
  if (isLoginPage()) {
    if (isLoggedIn()) {
      redirectToHome();
      return;
    }

    let lockNoticeShown = false;
    const cleanUrl = window.location.pathname + (window.location.hash || '');

    const armBackLock = () => {
      if (isLoggedIn()) return;
      try {
        history.replaceState({ nimbusLock: 'base' }, '', cleanUrl);
        history.pushState({ nimbusLock: 'guard' }, '', cleanUrl);
      } catch (e) {}
    };

    const maybeShowLockedToast = () => {
      let locked = false;
      try {
        if (window.location.search.indexOf('locked=1') !== -1 || sessionStorage.getItem(JUST_LOCKED_KEY) === '1') {
          locked = true;
          sessionStorage.removeItem(JUST_LOCKED_KEY);
        }
      } catch (e) {}

      if (locked && !lockNoticeShown) {
        lockNoticeShown = true;
        const displayMsg = () => {
          if (typeof window.showToast === 'function') {
            window.showToast('Signed out — session locked');
          } else {
            const toastEl = document.getElementById('toast');
            if (toastEl) {
              toastEl.textContent = 'Signed out — session locked';
              toastEl.classList.add('show');
              setTimeout(() => toastEl.classList.remove('show'), 2200);
            }
          }
        };
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', () => setTimeout(displayMsg, 80), { once: true });
        } else {
          setTimeout(displayMsg, 80);
        }
      }
    };

    maybeShowLockedToast();
    armBackLock();

    window.addEventListener('popstate', () => {
      if (isLoggedIn()) {
        redirectToHome();
        return;
      }
      try {
        history.pushState({ nimbusLock: 'guard' }, '', cleanUrl);
      } catch (e) {}
    });

    const rearmOnGesture = () => {
      if (isLoggedIn()) return;
      try {
        if (!history.state || history.state.nimbusLock !== 'guard') {
          history.pushState({ nimbusLock: 'guard' }, '', cleanUrl);
        }
      } catch (e) {}
    };
    window.addEventListener('pointerdown', rearmOnGesture, { passive: true });
    window.addEventListener('keydown', rearmOnGesture, { passive: true });

    window.addEventListener('pageshow', () => {
      if (isLoggedIn()) {
        redirectToHome();
      } else {
        showDocument();
        armBackLock();
      }
    });
    return;
  }

  // ---------- Protected App Page Mode ----------
  if (!isLoggedIn()) {
    redirectToLogin(false);
    return;
  }

  // Hide frozen DOM before entering bfcache so pressing Back after sign-out never flashes old content
  window.addEventListener('pagehide', () => {
    hideDocument();
  });

  window.addEventListener('pageshow', () => {
    if (!isLoggedIn()) {
      redirectToLogin(false);
    } else {
      showDocument();
    }
  });

  window.addEventListener('popstate', () => {
    if (!isLoggedIn()) redirectToLogin(false);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !isLoggedIn()) {
      redirectToLogin(false);
    }
  });

  window.addEventListener('focus', () => {
    if (!isLoggedIn()) redirectToLogin(false);
  });

  window.addEventListener('storage', (e) => {
    if ((!e.key || e.key === AUTH_KEY) && !isLoggedIn()) {
      redirectToLogin(false);
    }
  });
})();
