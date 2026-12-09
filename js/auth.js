(() => {
// Whitelisted Telegram User IDs allowed automatic Organizer access inside Telegram WebView.
const ADMIN_IDS = [7474694472];
const ORGANIZER_PASSCODE = 'KURI-ADMIN-2026';
const ADMIN_SESSION_KEY = 'kuri_admin_session_v1';

function getSession() {
  try {
    const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function checkAdminAuth(tgUser, isTelegramEnv) {
  if (isTelegramEnv && tgUser && ADMIN_IDS.includes(Number(tgUser.id))) {
    return {
      authenticated: true,
      method: 'telegram_id',
      organizer: tgUser.username ? `@${tgUser.username}` : tgUser.first_name || 'Telegram Organizer',
    };
  }

  const session = getSession();
  if (session && session.authenticated === true) {
    return {
      authenticated: true,
      method: 'passcode',
      organizer: session.organizer || 'Kuri Organizer',
    };
  }

  return { authenticated: false, method: null, organizer: null };
}

function signInOrganizer(identifier, passcode) {
  const cleanId = String(identifier || '').trim();
  const cleanCode = String(passcode || '').trim();

  if (!cleanId) {
    return { ok: false, error: 'Enter your organizer email or username.' };
  }
  if (cleanCode !== ORGANIZER_PASSCODE) {
    return { ok: false, error: 'Invalid organizer passcode.' };
  }

  const payload = {
    authenticated: true,
    organizer: cleanId,
    signedInAt: new Date().toISOString(),
  };

  try {
    sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }

  return { ok: true, organizer: cleanId };
}

function signOutOrganizer() {
  try {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

window.KuriAdminAuth = {
  ADMIN_IDS,
  checkAdminAuth,
  signInOrganizer,
  signOutOrganizer,
};
})();
