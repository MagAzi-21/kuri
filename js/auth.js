(() => {
const AUTH_CONFIG = {
  SUPER_ADMIN_TG_IDS: [7474694472],
  SUPER_ADMIN_PASSCODE: 'KURI-SUPER-2026',
  SESSION_KEY: 'kuri_admin_session_v1',
};

function getOrganizersSafe() {
  return window.KuriNewData?.getOrganizers?.() || [];
}

function getSession() {
  try {
    const raw = sessionStorage.getItem(AUTH_CONFIG.SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(userObj) {
  try {
    sessionStorage.setItem(
      AUTH_CONFIG.SESSION_KEY,
      JSON.stringify({
        ...userObj,
        authenticated: true,
        signedInAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore storage errors
  }
}

function signOutOrganizer() {
  try {
    sessionStorage.removeItem(AUTH_CONFIG.SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

function checkAdminAuth(tgUser, isTelegramEnv) {
  // 1. Whitelisted Super Admin Telegram ID inside Telegram WebView
  if (isTelegramEnv && tgUser && AUTH_CONFIG.SUPER_ADMIN_TG_IDS.includes(Number(tgUser.id))) {
    return {
      authenticated: true,
      role: 'SUPER_ADMIN',
      id: `tg_${tgUser.id}`,
      tgId: tgUser.id,
      name: [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim() || 'Super Admin',
      orgName: 'Kuri Platform HQ',
      status: 'APPROVED',
      method: 'telegram_id',
    };
  }

  // 2. Active sessionStorage login
  const session = getSession();
  if (session && session.authenticated === true) {
    if (session.role === 'SUPER_ADMIN') {
      return {
        authenticated: true,
        role: 'SUPER_ADMIN',
        id: session.id || 'super_admin',
        tgId: session.tgId || null,
        name: session.name || 'Super Admin',
        orgName: 'Kuri Platform HQ',
        status: 'APPROVED',
        method: 'passcode',
      };
    }

    if (session.role === 'ORGANIZER') {
      const org = getOrganizersSafe().find((o) => o.id === session.id);
      if (!org || org.status !== 'APPROVED') {
        signOutOrganizer();
        return { authenticated: false, role: null, error: null };
      }
      return {
        authenticated: true,
        role: 'ORGANIZER',
        id: org.id,
        tgId: org.tgId,
        name: org.name,
        orgName: org.orgName,
        status: org.status,
        method: 'passcode',
      };
    }
  }

  // 3. Approved Organizer matching Telegram User ID inside Telegram WebView
  if (isTelegramEnv && tgUser && tgUser.id) {
    const org = getOrganizersSafe().find(
      (o) => String(o.tgId) === String(tgUser.id) && o.status === 'APPROVED'
    );
    if (org) {
      return {
        authenticated: true,
        role: 'ORGANIZER',
        id: org.id,
        tgId: org.tgId,
        name: org.name,
        orgName: org.orgName,
        status: org.status,
        method: 'telegram_id',
      };
    }
  }

  return { authenticated: false, role: null, error: null };
}

function signInOrganizer(identifier, passcode) {
  const cleanId = String(identifier || '').trim();
  const cleanCode = String(passcode || '').trim();

  if (!cleanId) {
    return { ok: false, error: 'Enter your name, organization, or Telegram ID.' };
  }
  if (!cleanCode) {
    return { ok: false, error: 'Enter your passcode.' };
  }

  // Super Admin login
  if (cleanCode === AUTH_CONFIG.SUPER_ADMIN_PASSCODE) {
    const superUser = {
      authenticated: true,
      role: 'SUPER_ADMIN',
      id: 'super_admin',
      tgId: null,
      name: cleanId,
      orgName: 'Kuri Platform HQ',
      status: 'APPROVED',
      method: 'passcode',
    };
    saveSession(superUser);
    return { ok: true, user: superUser };
  }

  // Standard Organizer login
  const lowerId = cleanId.toLowerCase();
  const org = getOrganizersSafe().find(
    (o) =>
      (String(o.name || '').toLowerCase() === lowerId ||
        String(o.orgName || '').toLowerCase() === lowerId ||
        String(o.tgId || '') === cleanId) &&
      o.passcode === cleanCode
  );

  if (!org) {
    return { ok: false, error: 'Invalid credentials or passcode.' };
  }
  if (org.status === 'PENDING') {
    return { ok: false, error: 'Your organizer account is PENDING Super Admin approval.' };
  }
  if (org.status === 'SUSPENDED') {
    return { ok: false, error: 'Your organizer account is SUSPENDED. Contact Super Admin.' };
  }

  const orgUser = {
    authenticated: true,
    role: 'ORGANIZER',
    id: org.id,
    tgId: org.tgId,
    name: org.name,
    orgName: org.orgName,
    status: org.status,
    method: 'passcode',
  };
  saveSession(orgUser);
  return { ok: true, user: orgUser };
}

function applyAsOrganizer({ name, orgName, tgId, passcode }) {
  const cleanName = String(name || '').trim();
  const cleanOrg = String(orgName || '').trim();
  const cleanTgId = String(tgId || '').trim();
  const cleanCode = String(passcode || '').trim();

  if (!cleanName || !cleanOrg || !cleanTgId || !cleanCode) {
    return { ok: false, error: 'All fields are required.' };
  }
  if (!/^\d+$/.test(cleanTgId)) {
    return { ok: false, error: 'Telegram User ID must be numeric.' };
  }
  if (cleanCode.length < 6) {
    return { ok: false, error: 'Passcode must be at least 6 characters.' };
  }
  if (cleanCode === AUTH_CONFIG.SUPER_ADMIN_PASSCODE) {
    return { ok: false, error: 'Please choose a different organizer passcode.' };
  }

  const existing = getOrganizersSafe().find(
    (o) => String(o.tgId) === cleanTgId || String(o.orgName).toLowerCase() === cleanOrg.toLowerCase()
  );
  if (existing) {
    return { ok: false, error: `An organizer application already exists for ${existing.orgName} (${existing.status}).` };
  }

  const record = window.KuriNewData.saveOrganizer({
    id: `org_${Date.now().toString(36)}`,
    name: cleanName,
    orgName: cleanOrg,
    tgId: Number(cleanTgId),
    passcode: cleanCode,
    status: 'PENDING',
  });

  return { ok: true, organizer: record };
}

window.KuriAdminAuth = {
  AUTH_CONFIG,
  checkAdminAuth,
  signInOrganizer,
  applyAsOrganizer,
  signOutOrganizer,
};
})();
