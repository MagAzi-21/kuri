(() => {
const {
  STORAGE_KEYS,
  EVENTS_DATA,
  DEFAULT_PROFILE,
  SEED_PASSES,
} = window.KuriNewData;
const {
  initTelegram,
  setTelegramThemeColors,
  hapticImpact,
  hapticNotification,
  showBackButton,
  hideBackButton,
  openTelegramLink,
  showScanQrPopup,
  closeMiniApp,
} = window.KuriNewTelegram;
const {
  renderEventsFeedView,
  renderRunsView,
  renderEventDetailView,
  renderMyPassView,
  renderProfileView,
  showToast,
} = window.KuriNewUI;

function loadInitialProfile(tgUser) {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROFILE));
  } catch {
    saved = null;
  }

  const base = saved ? { ...DEFAULT_PROFILE, ...saved } : { ...DEFAULT_PROFILE };

  if (tgUser && !tgUser.isFallback) {
    const tgFullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim();
    const tgHandle = tgUser.username ? `@${tgUser.username}` : base.handle;
    return {
      ...base,
      tgId: tgUser.id,
      fullName: tgFullName || base.fullName,
      handle: tgHandle,
      photoUrl: tgUser.photo_url || '',
    };
  }

  return base;
}

function loadSavedPasses() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PASSES);
    return raw ? JSON.parse(raw) : [...SEED_PASSES];
  } catch {
    return [...SEED_PASSES];
  }
}

function loadVerifiedChannels() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.CHANNEL_VERIFIED) || '{}');
    if (parsed === true) return { tg_channel: true };
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadSavedTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  } catch {
    return 'dark';
  }
}

const state = {
  theme: loadSavedTheme(),
  activeTab: 'events',
  selectedFilter: 'All',
  activeEventId: null,
  verifiedChannels: loadVerifiedChannels(),
  verifyingChannels: {},
  eligibilityChecks: {},
  eligibilityUnlocked: false,
  selectedRole: 'Backend / Cloud',
  squadMode: 'Solo',
  generatedSquadCode: 'KURI-' + Math.floor(100 + Math.random() * 900),
  organizerMode: false,
  profile: { ...DEFAULT_PROFILE },
  passes: loadSavedPasses(),
  isTelegramEnv: false,
};

let countdownInterval = null;

function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', isDark ? '#000000' : '#ffffff');
  }

  const iconEl = document.getElementById('themeToggleIcon');
  if (iconEl) {
    iconEl.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  setTelegramThemeColors(theme);
}

function toggleTheme() {
  hapticImpact('light');
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(STORAGE_KEYS.THEME, state.theme);
  } catch {
    // Ignore storage quota errors
  }
  applyTheme(state.theme);
}

function initApp() {
  const { user, isTelegramEnv } = initTelegram();
  state.isTelegramEnv = isTelegramEnv;
  state.profile = loadInitialProfile(user);
  state.selectedRole = state.profile.role || 'Backend / Cloud';
  applyTheme(state.theme);

  const subtitle = document.getElementById('tgChromeSubtitle');
  if (subtitle) {
    subtitle.textContent = isTelegramEnv ? 'bot • mini app' : 'preview • mini app';
  }

  syncHeaderUser();
  updatePassBadge();
  updateChromeButtons();
  render();
  startCountdownTimer();
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(state.profile));
    localStorage.setItem(STORAGE_KEYS.PASSES, JSON.stringify(state.passes));
    localStorage.setItem(STORAGE_KEYS.CHANNEL_VERIFIED, JSON.stringify(state.verifiedChannels));
  } catch {
    // Ignore storage quota errors
  }
  syncHeaderUser();
  updatePassBadge();
}

function syncHeaderUser() {
  const firstName = state.profile.fullName.trim().split(' ')[0] || 'Builder';
  const initials = state.profile.fullName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'KC';

  const nameEl = document.getElementById('headerUserName');
  const handleEl = document.getElementById('headerUserHandle');
  const avatarEl = document.getElementById('headerAvatar');

  if (nameEl) nameEl.textContent = firstName;
  if (handleEl) handleEl.textContent = state.profile.handle;
  if (avatarEl) {
    if (state.profile.photoUrl) {
      avatarEl.innerHTML = `<img src="${state.profile.photoUrl}" alt="${firstName}" class="w-full h-full object-cover" />`;
    } else {
      avatarEl.textContent = initials;
    }
  }
}

function updatePassBadge() {
  const badge = document.getElementById('passBadgeCount');
  if (!badge) return;
  if (state.passes.length > 0) {
    badge.textContent = state.passes.length;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

function render() {
  const viewport = document.getElementById('mainViewport');
  if (!viewport) return;

  if (state.activeEventId) {
    viewport.innerHTML = renderEventDetailView(state, state.activeEventId);
  } else if (state.activeTab === 'events') {
    viewport.innerHTML = renderEventsFeedView(state);
  } else if (state.activeTab === 'runs') {
    viewport.innerHTML = renderRunsView();
  } else if (state.activeTab === 'passes') {
    viewport.innerHTML = renderMyPassView(state);
  } else if (state.activeTab === 'profile') {
    viewport.innerHTML = renderProfileView(state);
  }

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }

  if (state.activeTab === 'passes' && !state.activeEventId) {
    generateAllPassQRs();
  }
  updateCountdownDisplay();
}

function updateChromeButtons() {
  const icon = document.getElementById('tgTopLeftIcon');
  const label = document.getElementById('tgTopLeftLabel');

  if (state.activeEventId) {
    if (icon) icon.setAttribute('data-lucide', 'arrow-left');
    if (label) label.textContent = 'Back';
    showBackButton(handleTopLeftAction);
  } else {
    if (icon) icon.setAttribute('data-lucide', 'x');
    if (label) label.textContent = 'Close';
    hideBackButton();
  }

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const isCurrent = !state.activeEventId && btn.dataset.tab === state.activeTab;
    btn.classList.toggle('text-[#C80000]', isCurrent);
    btn.classList.toggle('text-zinc-500', !isCurrent);
  });
}

function switchTab(tabName) {
  if (state.activeTab !== tabName || state.activeEventId) {
    hapticImpact('light');
  }
  state.activeTab = tabName;
  state.activeEventId = null;
  updateChromeButtons();
  render();
  const viewport = document.getElementById('mainViewport');
  if (viewport) viewport.scrollTop = 0;
}

function openEventDetail(eventId) {
  const ev = EVENTS_DATA.find((e) => e.id === eventId);
  if (!ev) return;

  hapticImpact('light');
  state.activeEventId = eventId;
  state.eligibilityChecks = {
    ...state.verifiedChannels,
  };
  state.eligibilityUnlocked = false;
  state.selectedRole = state.profile.role || 'Backend / Cloud';
  state.squadMode = ev.type === 'run' ? 'Create Squad' : 'Solo';
  state.generatedSquadCode = 'KURI-' + Math.floor(100 + Math.random() * 900);

  updateChromeButtons();
  render();
  const viewport = document.getElementById('mainViewport');
  if (viewport) viewport.scrollTop = 0;
}

function handleTopLeftAction() {
  hapticImpact('light');
  if (state.activeEventId) {
    state.activeEventId = null;
    updateChromeButtons();
    render();
  } else if (!closeMiniApp()) {
    showToast('Telegram Mini App minimized');
  }
}

function setFilter(filter) {
  hapticImpact('light');
  state.selectedFilter = filter;
  render();
}

function previewJoinSquad() {
  const val = document.getElementById('quickSquadInput')?.value.trim().toUpperCase();
  if (!val || val.length < 4) {
    hapticNotification('error');
    showToast('Enter a valid 6-character squad code');
    return;
  }
  openEventDetail('ethiobuild-cloud-run-2027');
  state.squadMode = 'Join Squad';
  setTimeout(() => {
    const joinInput = document.getElementById('squadCodeField');
    if (joinInput) joinInput.value = val;
  }, 50);
  showToast(`Squad ${val} ready — verify eligibility to join`);
}

function verifyTelegramChannel(ruleId = 'tg_channel') {
  hapticImpact('light');
  const ev = EVENTS_DATA.find((e) => e.id === state.activeEventId);
  const rule = ev?.eligibility.find((r) => r.id === ruleId);
  const targetUrl = rule?.url || 'https://t.me/KuriCreatives';
  const handle = rule?.channelHandle || '@KuriCreatives';

  openTelegramLink(targetUrl);

  state.verifyingChannels[ruleId] = true;
  render();

  setTimeout(() => {
    state.verifyingChannels[ruleId] = false;
    state.verifiedChannels[ruleId] = true;
    state.eligibilityChecks[ruleId] = true;
    saveState();
    hapticNotification('success');
    showToast(`Membership in ${handle} verified`);
    render();
  }, 750);
}

function toggleEligibilityRule(ruleId) {
  hapticImpact('light');
  state.eligibilityChecks[ruleId] = !state.eligibilityChecks[ruleId];
  render();
}

function unlockApplicationForm() {
  hapticImpact('medium');
  state.eligibilityUnlocked = true;
  render();
}

function selectAppRole(role) {
  hapticImpact('light');
  state.selectedRole = role;
  render();
}

function setSquadMode(mode) {
  hapticImpact('light');
  state.squadMode = mode;
  render();
}

function updatePitchCounter() {
  const el = document.getElementById('appPitch');
  const counter = document.getElementById('pitchCounter');
  if (el && counter) {
    counter.textContent = `${el.value.length}/200`;
  }
}

function submitApplication(e, eventId) {
  e.preventDefault();
  const ev = EVENTS_DATA.find((item) => item.id === eventId);
  if (!ev) return;

  const fullName = document.getElementById('appFullName').value.trim();
  const handle = document.getElementById('appHandle').value.trim();
  const phone = document.getElementById('appPhone').value.trim();
  const org = document.getElementById('appOrg').value.trim();
  const github = document.getElementById('appGithub').value.trim();

  let squadCode = null;
  if (ev.type === 'run') {
    if (state.squadMode === 'Create Squad') {
      squadCode = state.generatedSquadCode;
    } else if (state.squadMode === 'Join Squad') {
      squadCode = (document.getElementById('squadCodeField')?.value || 'KURI-101').trim().toUpperCase();
    }
  }

  state.profile = {
    ...state.profile,
    fullName,
    handle,
    phone,
    organization: org,
    role: state.selectedRole,
    github,
  };

  const passId = 'KCE-2026-' + Math.floor(1000 + Math.random() * 9000);
  const newPass = {
    passId,
    eventId: ev.id,
    eventTitle: ev.title,
    dateDisplay: ev.dateDisplay,
    venue: ev.venue,
    attendeeName: fullName,
    handle,
    role: state.selectedRole,
    squadMode: state.squadMode,
    squadCode,
    status: ev.type === 'run' ? 'UNDER REVIEW' : 'CONFIRMED',
    checkedIn: false,
    checkedInAt: null,
    createdAt: new Date().toISOString(),
  };

  state.passes.unshift(newPass);
  saveState();
  hapticNotification('success');
  showToast(`Pass ${passId} generated!`);
  switchTab('passes');
}

function generateAllPassQRs() {
  state.passes.forEach((pass, idx) => {
    const container = document.getElementById(`qr-container-${idx}`);
    if (container && window.QRCode) {
      container.innerHTML = '';
      const payload = JSON.stringify({
        passId: pass.passId,
        tgId: state.profile.tgId,
        eventId: pass.eventId,
      });
      new window.QRCode(container, {
        text: payload,
        width: 132,
        height: 132,
        colorDark: '#000000',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M,
      });
    }
  });
}

function copyPassId(passId) {
  hapticImpact('light');
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(passId).catch(() => {});
  } else {
    const temp = document.createElement('textarea');
    temp.value = passId;
    document.body.appendChild(temp);
    temp.select();
    document.execCommand('copy');
    document.body.removeChild(temp);
  }
  showToast(`Copied ${passId} to clipboard`);
}

function sharePassInvite(title) {
  hapticImpact('light');
  const shareUrl = encodeURIComponent('https://t.me/KuriCreatives');
  const shareText = encodeURIComponent(
    `I'm attending "${title}" with Kuri Creatives & Events! Join @KuriCreatives to register.`
  );
  openTelegramLink(`https://t.me/share/url?url=${shareUrl}&text=${shareText}`);
  showToast(`Opened Telegram share sheet for "${title}"`);
}

function saveBuilderProfile(e) {
  e.preventDefault();
  state.profile.fullName = document.getElementById('profName').value.trim();
  state.profile.organization = document.getElementById('profOrg').value.trim();
  state.profile.github = document.getElementById('profGithub').value.trim();
  saveState();
  hapticNotification('success');
  showToast('Builder profile saved');
  render();
}

function toggleOrganizerMode() {
  hapticImpact('medium');
  state.organizerMode = !state.organizerMode;
  render();
}

function processCheckInInput(rawInput) {
  const input = String(rawInput || '').trim();
  let targetId = input.toUpperCase();

  if (input.startsWith('{')) {
    try {
      const parsed = JSON.parse(input);
      if (parsed.passId) {
        targetId = String(parsed.passId).trim().toUpperCase();
      }
    } catch {
      hapticNotification('error');
      showToast('Invalid QR JSON payload');
      return false;
    }
  }

  if (!targetId) {
    targetId = (state.passes[0]?.passId || '').toUpperCase();
  }

  const pass = state.passes.find((p) => p.passId.toUpperCase() === targetId);
  if (!pass) {
    hapticNotification('error');
    showToast(`Pass ID "${targetId}" not found`);
    return false;
  }

  pass.checkedIn = true;
  pass.checkedInAt = new Date().toISOString();
  saveState();
  hapticNotification('success');
  showToast(`VERIFIED: ${pass.attendeeName} checked in!`);
  render();
  return true;
}

function scanAttendeeQr() {
  hapticImpact('light');
  const opened = showScanQrPopup('Scan Kuri Creatives Attendee Pass', (scannedText) => {
    processCheckInInput(scannedText);
    return true;
  });

  if (!opened) {
    showToast('Camera QR scanner unavailable in browser — enter Pass ID below');
    document.getElementById('scanPassInput')?.focus();
  }
}

function verifyDoorPass() {
  const input = document.getElementById('scanPassInput');
  processCheckInInput(input?.value || '');
}

function startCountdownTimer() {
  updateCountdownDisplay();
  countdownInterval = setInterval(updateCountdownDisplay, 1000);
}

function updateCountdownDisplay() {
  const daysEl = document.getElementById('cd-days');
  if (!daysEl) return;

  const target = new Date('2026-12-18T14:00:00+03:00').getTime();
  const diff = Math.max(0, target - Date.now());

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / 1000 / 60) % 60);
  const secs = Math.floor((diff / 1000) % 60);

  daysEl.textContent = String(days).padStart(2, '0');
  const hoursEl = document.getElementById('cd-hours');
  const minsEl = document.getElementById('cd-mins');
  const secsEl = document.getElementById('cd-secs');
  if (hoursEl) hoursEl.textContent = String(hours).padStart(2, '0');
  if (minsEl) minsEl.textContent = String(mins).padStart(2, '0');
  if (secsEl) secsEl.textContent = String(secs).padStart(2, '0');
}

// Expose handlers globally for inline event bindings across ES modules
Object.assign(window, {
  switchTab,
  openEventDetail,
  handleTopLeftAction,
  setFilter,
  previewJoinSquad,
  verifyTelegramChannel,
  toggleEligibilityRule,
  unlockApplicationForm,
  selectAppRole,
  setSquadMode,
  updatePitchCounter,
  submitApplication,
  copyPassId,
  sharePassInvite,
  saveBuilderProfile,
  toggleOrganizerMode,
  scanAttendeeQr,
  verifyDoorPass,
  toggleTheme,
  showToast,
});

window.addEventListener('DOMContentLoaded', initApp);
})();
