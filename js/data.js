(() => {
const STORAGE_KEYS = {
  EVENTS: 'kuri_prod_events_v1',
  APPLICATIONS: 'kuri_all_applications_v1',
  ORGANIZERS: 'kuri_organizers_v1',
};

let EVENTS_DATA = [];
let APPLICATIONS_DATA = [];

function profileKey(tgId) {
  return `kuri_profile_${tgId}`;
}

function passesKey(tgId) {
  return `kuri_passes_${tgId}`;
}

function verifiedKey(tgId) {
  return `kuri_verified_${tgId}`;
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function getEvents() {
  const list = readJson(STORAGE_KEYS.EVENTS, []);
  EVENTS_DATA = Array.isArray(list) ? list : [];
  return EVENTS_DATA;
}

function saveEvent(eventObj) {
  const events = getEvents();
  const idx = events.findIndex((e) => e.id === eventObj.id);
  const record = {
    status: 'OPEN',
    createdAt: new Date().toISOString(),
    ...eventObj,
  };
  if (idx >= 0) {
    events[idx] = { ...events[idx], ...record };
  } else {
    events.unshift(record);
  }
  writeJson(STORAGE_KEYS.EVENTS, events);
  EVENTS_DATA = events;
  return record;
}

function deleteEvent(eventId) {
  const events = getEvents().filter((e) => e.id !== eventId);
  writeJson(STORAGE_KEYS.EVENTS, events);
  EVENTS_DATA = events;
  return events;
}

function toggleEventStatus(eventId) {
  const events = getEvents();
  const target = events.find((e) => e.id === eventId);
  if (!target) return null;
  target.status = target.status === 'OPEN' ? 'CLOSED' : 'OPEN';
  writeJson(STORAGE_KEYS.EVENTS, events);
  EVENTS_DATA = events;
  return target;
}

function toggleEventFeatured(eventId) {
  const events = getEvents();
  const target = events.find((e) => e.id === eventId);
  if (!target) return null;
  target.featured = !target.featured;
  writeJson(STORAGE_KEYS.EVENTS, events);
  EVENTS_DATA = events;
  return target;
}

function getOrganizers() {
  const list = readJson(STORAGE_KEYS.ORGANIZERS, []);
  return Array.isArray(list) ? list : [];
}

function saveOrganizer(orgObj) {
  const list = getOrganizers();
  const idx = list.findIndex((o) => o.id === orgObj.id);
  const record = {
    status: 'PENDING',
    createdAt: new Date().toISOString(),
    ...orgObj,
  };
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...record };
  } else {
    list.unshift(record);
  }
  writeJson(STORAGE_KEYS.ORGANIZERS, list);
  return record;
}

function updateOrganizerStatus(orgId, status) {
  const list = getOrganizers();
  const target = list.find((o) => o.id === orgId);
  if (!target) return null;
  target.status = status;
  writeJson(STORAGE_KEYS.ORGANIZERS, list);
  return target;
}

function deleteOrganizer(orgId) {
  const list = getOrganizers().filter((o) => o.id !== orgId);
  writeJson(STORAGE_KEYS.ORGANIZERS, list);
  return list;
}

function getApplications() {
  const list = readJson(STORAGE_KEYS.APPLICATIONS, []);
  APPLICATIONS_DATA = Array.isArray(list) ? list : [];
  return APPLICATIONS_DATA;
}

function saveApplication(appObj) {
  const apps = getApplications();
  const idx = apps.findIndex((a) => a.passId === appObj.passId);
  const record = {
    checkedIn: false,
    checkedInAt: null,
    createdAt: new Date().toISOString(),
    ...appObj,
  };
  if (idx >= 0) {
    apps[idx] = { ...apps[idx], ...record };
  } else {
    apps.unshift(record);
  }
  writeJson(STORAGE_KEYS.APPLICATIONS, apps);
  APPLICATIONS_DATA = apps;

  if (record.tgId !== undefined && record.tgId !== null) {
    const userPasses = getUserPasses(record.tgId);
    const uIdx = userPasses.findIndex((p) => p.passId === record.passId);
    if (uIdx >= 0) {
      userPasses[uIdx] = { ...userPasses[uIdx], ...record };
    } else {
      userPasses.unshift(record);
    }
    writeJson(passesKey(record.tgId), userPasses);
  }

  return record;
}

function updateApplicationStatus(passId, status) {
  const apps = getApplications();
  const target = apps.find((a) => a.passId === passId);
  if (!target) return null;
  target.status = status;
  writeJson(STORAGE_KEYS.APPLICATIONS, apps);
  APPLICATIONS_DATA = apps;
  return target;
}

function markApplicationCheckedIn(passId) {
  const apps = getApplications();
  const target = apps.find((a) => a.passId === passId);
  if (!target) return null;
  target.checkedIn = true;
  target.checkedInAt = new Date().toISOString();
  writeJson(STORAGE_KEYS.APPLICATIONS, apps);
  APPLICATIONS_DATA = apps;
  return target;
}

function getEventApplicantCount(eventId) {
  return getApplications().filter((a) => a.eventId === eventId && a.status !== 'REJECTED').length;
}

function loadUserProfile(tgUser) {
  const tgId = tgUser?.id ?? 999999999;
  const saved = readJson(profileKey(tgId), null);
  const isFallback = Boolean(tgUser?.isFallback);
  const tgFullName = isFallback
    ? ''
    : [tgUser?.first_name, tgUser?.last_name].filter(Boolean).join(' ').trim();
  const tgHandle = isFallback || !tgUser?.username ? '' : `@${tgUser.username}`;

  const defaults = {
    tgId,
    fullName: tgFullName,
    handle: tgHandle,
    phone: '',
    organization: '',
    role: 'Backend / Cloud',
    github: '',
    photoUrl: tgUser?.photo_url || '',
  };

  if (!saved || typeof saved !== 'object') {
    return defaults;
  }

  return {
    ...defaults,
    ...saved,
    tgId,
    fullName: saved.fullName || defaults.fullName,
    handle: tgHandle || saved.handle || defaults.handle,
    photoUrl: tgUser?.photo_url || saved.photoUrl || '',
  };
}

function saveUserProfile(tgId, profile) {
  writeJson(profileKey(tgId), { ...profile, tgId });
}

function getUserPasses(tgId) {
  const allApps = getApplications().filter((a) => String(a.tgId) === String(tgId));
  const localPasses = readJson(passesKey(tgId), []);
  const byId = new Map();

  if (Array.isArray(localPasses)) {
    localPasses.forEach((p) => {
      if (String(p.tgId) === String(tgId)) {
        byId.set(p.passId, p);
      }
    });
  }

  allApps.forEach((a) => {
    const existing = byId.get(a.passId) || {};
    byId.set(a.passId, { ...existing, ...a });
  });

  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );
}

function getUserVerified(tgId) {
  const map = readJson(verifiedKey(tgId), {});
  return map && typeof map === 'object' ? map : {};
}

function saveUserVerified(tgId, verifiedMap) {
  writeJson(verifiedKey(tgId), verifiedMap || {});
}

// Hydrate initial arrays
getEvents();
getApplications();

window.KuriNewData = {
  STORAGE_KEYS,
  EVENTS_DATA,
  APPLICATIONS_DATA,
  getEvents,
  saveEvent,
  deleteEvent,
  toggleEventStatus,
  toggleEventFeatured,
  getOrganizers,
  saveOrganizer,
  updateOrganizerStatus,
  deleteOrganizer,
  getApplications,
  saveApplication,
  updateApplicationStatus,
  markApplicationCheckedIn,
  getEventApplicantCount,
  loadUserProfile,
  saveUserProfile,
  getUserPasses,
  getUserVerified,
  saveUserVerified,
};
})();
