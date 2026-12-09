(() => {
  const STORAGE_KEYS = {
    EVENTS: 'kuri_prod_events_v1',
    APPLICATIONS: 'kuri_prod_applications_v1',
    PROFILE: 'kuri_tma_profile_v1',
    CHANNEL_VERIFIED: 'kuri_tma_channel_verified_v1',
    THEME: 'kuri_tma_theme_v1',
  };

  const DEFAULT_PROFILE = {
    tgId: 10029384,
    fullName: 'Builder',
    handle: '@kuri_builder',
    phone: '+251 ',
    organization: '',
    role: 'Backend / Cloud',
    github: '',
    photoUrl: '',
  };

  let EVENTS_DATA = [];
  let APPLICATIONS_DATA = [];

  function readJsonArray(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeJsonArray(key, list) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }

  function getEvents() {
    EVENTS_DATA = readJsonArray(STORAGE_KEYS.EVENTS);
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
    writeJsonArray(STORAGE_KEYS.EVENTS, events);
    EVENTS_DATA = events;
    return record;
  }

  function deleteEvent(eventId) {
    const events = getEvents().filter((e) => e.id !== eventId);
    writeJsonArray(STORAGE_KEYS.EVENTS, events);
    EVENTS_DATA = events;
    return events;
  }

  function toggleEventStatus(eventId) {
    const events = getEvents();
    const target = events.find((e) => e.id === eventId);
    if (!target) return null;
    target.status = target.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    writeJsonArray(STORAGE_KEYS.EVENTS, events);
    EVENTS_DATA = events;
    return target;
  }

  function getApplications() {
    APPLICATIONS_DATA = readJsonArray(STORAGE_KEYS.APPLICATIONS);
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
    writeJsonArray(STORAGE_KEYS.APPLICATIONS, apps);
    APPLICATIONS_DATA = apps;
    return record;
  }

  function updateApplicationStatus(passId, status) {
    const apps = getApplications();
    const target = apps.find((a) => a.passId === passId);
    if (!target) return null;
    target.status = status;
    writeJsonArray(STORAGE_KEYS.APPLICATIONS, apps);
    APPLICATIONS_DATA = apps;
    return target;
  }

  function markApplicationCheckedIn(passId) {
    const apps = getApplications();
    const target = apps.find((a) => a.passId === passId);
    if (!target) return null;
    target.checkedIn = true;
    target.checkedInAt = new Date().toISOString();
    writeJsonArray(STORAGE_KEYS.APPLICATIONS, apps);
    APPLICATIONS_DATA = apps;
    return target;
  }

  function getEventApplicantCount(eventId) {
    return getApplications().filter((a) => a.eventId === eventId && a.status !== 'REJECTED').length;
  }

  // Hydrate initial arrays from localStorage
  getEvents();
  getApplications();

  window.KuriNewData = {
    STORAGE_KEYS,
    EVENTS_DATA,
    APPLICATIONS_DATA,
    DEFAULT_PROFILE,
    getEvents,
    saveEvent,
    deleteEvent,
    toggleEventStatus,
    getApplications,
    saveApplication,
    updateApplicationStatus,
    markApplicationCheckedIn,
    getEventApplicantCount,
  };
})();
