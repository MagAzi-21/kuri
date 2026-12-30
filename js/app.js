(() => {
const {
  getEvents,
  saveEvent,
  uploadEventPoster,
  deleteEventPoster,
  deleteEvent,
  toggleEventStatus,
  toggleEventFeatured,
  getOrganizers,
  updateOrganizerStatus,
  deleteOrganizer,
  createStaffAccount,
  getApplications,
  saveApplication,
  updateApplicationStatus,
  removeApplication,
  scoreApplicants,
  generateEventFormWithAi,
  markApplicationCheckedIn,
  getEventApplicantCount,
  checkEventPriorityMembership,
  getSocialProofGallery,
  addSocialProofItem,
  updateSocialProofItem,
  deleteSocialProofItem,
  getEventPriorityMembers,
  saveEventPriorityMembers,
  removeEventPriorityMember,
  reconcileEventPriorityMatches,
  loadUserProfile,
  saveUserProfile,
  getUserPasses,
  getUserVerified,
  saveUserVerified,
} = window.KuriNewData;

const {
  initTelegram,
  getInitData,
  getTelegramColorScheme,
  setTelegramThemeColors,
  hapticImpact,
  hapticNotification,
  showBackButton,
  openTelegramLink,
  showScanQrPopup,
  closeMiniApp,
} = window.KuriNewTelegram;

const THEME_STORAGE_KEY = 'kuri_theme_mode';

const KURI_LOGO_IMG = `
  <img src="assets/darkmode-logo.png" alt="Kuri Creatives and Events" class="logo-dark kuri-logo-img" />
  <img src="assets/main-logo.png" alt="Kuri Creatives and Events" class="logo-light kuri-logo-img" />
`;

const PRESET_COMMUNITIES = [
  {
    id: 'tg_channel',
    handle: '@KuriCreatives',
    label: 'Join Kuri Creatives & Events — @KuriCreatives',
    url: 'https://t.me/KuriCreatives',
    defaultChecked: true,
  },
];
const DEFAULT_CUSTOM_QUESTIONS = [
  'I am an active university student or tech builder in Ethiopia',
  'I will bring a laptop or mobile device for the live session',
];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderEventOverview(value) {
  const text = String(value ?? '').replace(/\r\n?/g, '\n').trim();
  if (!text) return '';

  const headingPattern = /(^|\s)(About|Overview|Agenda|Who Should Apply|Who Can Apply|Eligibility|Requirements|What You(?:'|’)ll Learn):\s*/gi;
  const headings = Array.from(text.matchAll(headingPattern));
  const paragraph = (content) =>
    `<p class="whitespace-pre-line break-words">${escapeHtml(content)}</p>`;

  if (!headings.length) return paragraph(text);

  const sections = [];
  const introduction = text.slice(0, headings[0].index).trim();
  if (introduction) sections.push(paragraph(introduction));

  headings.forEach((match, index) => {
    const bodyStart = match.index + match[0].length;
    const nextStart = headings[index + 1]?.index ?? text.length;
    const body = text.slice(bodyStart, nextStart).trim();
    const heading = match[2];
    if (!body) return;

    if (heading.toLowerCase() === 'agenda') {
      const items = body
        .split(/\n|\s+-\s+/)
        .map((item) => item.replace(/^\s*[-•]\s*/, '').trim())
        .filter(Boolean);
      sections.push(`
        <section class="space-y-1.5">
          <h3 class="font-bold text-[11px] uppercase tracking-wide kuri-text-primary">Agenda</h3>
          <ul class="list-disc pl-5 space-y-1">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
        </section>
      `);
      return;
    }

    sections.push(`
      <section class="space-y-1">
        <h3 class="font-bold text-[11px] uppercase tracking-wide kuri-text-primary">${escapeHtml(heading)}</h3>
        ${paragraph(body)}
      </section>
    `);
  });

  return `<div class="space-y-3 min-w-0 text-xs kuri-text-secondary leading-relaxed">${sections.join('')}</div>`;
}

function renderEventCustomSections(event) {
  const sections = Array.isArray(event?.customSections) ? event.customSections : [];
  return sections
    .filter((section) => section && String(section.title || '').trim() && String(section.content || '').trim())
    .map((section) => {
      const title = escapeHtml(section.title.trim());
      const content = String(section.content).replace(/\r\n?/g, '\n').trim();
      const items = content.split('\n').map((item) => item.replace(/^\s*[-•]\s*/, '').trim()).filter(Boolean);
      const body = section.format === 'bullets'
        ? `<ul class="list-disc pl-5 space-y-1">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
        : `<p class="whitespace-pre-line break-words">${escapeHtml(content)}</p>`;
      return `<section class="space-y-1.5"><h3 class="font-bold text-[11px] uppercase tracking-wide kuri-text-primary">${title}</h3>${body}</section>`;
    })
    .join('');
}

function getEventScheduleLines(event, options = {}) {
  if (!getEventEnabledModules(event).schedule) return [];
  const includeDeadline = options.includeDeadline !== false;
  const hasEventDate = Boolean(event.eventDate || event.dateISO || (!event.scheduleMode && event.dateDisplay && event.dateDisplay !== 'TBA'));
  const hasDeadline = includeDeadline && Boolean(event.applicationDeadline);
  const mode = event.scheduleMode
    || (hasEventDate && hasDeadline ? 'both' : hasDeadline ? 'application_deadline' : 'event_datetime');
  const lines = [];
  if (mode === 'custom_text') {
    const text = event.scheduleText || (event.dateDisplay !== 'TBA' ? event.dateDisplay : '');
    if (text) lines.push({ icon: 'calendar-days', text });
    return lines;
  }
  if ((mode === 'event_datetime' || mode === 'both') && hasEventDate) {
    const text = event.dateDisplay && event.dateDisplay !== 'TBA'
      ? event.dateDisplay
      : formatDateDisplay(event.eventDate || event.dateISO);
    if (text) lines.push({ icon: 'calendar-days', text });
  }
  if (includeDeadline && (mode === 'application_deadline' || mode === 'both') && hasDeadline) {
    const deadline = new Date(event.applicationDeadline);
    if (!Number.isNaN(deadline.getTime())) {
      lines.push({ icon: 'clock', text: `Apply by ${deadline.toLocaleDateString()}` });
    }
  }
  return lines;
}

function getEventLocationText(event) {
  if (!getEventEnabledModules(event).location) return '';
  const mode = event.locationMode || (event.venue || event.city ? 'physical' : event.locationText ? 'custom' : 'physical');
  if (mode === 'online') return event.locationLabel || event.location || event.platformLabel || 'Online / Remote';
  if (mode === 'custom') return event.locationText || event.location || '';
  return [event.venue, event.city].filter(Boolean).join(', ') || event.location || '';
}

function renderEventMetadata(event, className = 'text-xs kuri-text-secondary', options = {}) {
  const lines = [
    ...getEventScheduleLines(event, options),
    ...(getEventLocationText(event) ? [{
      icon: 'map-pin',
      text: getEventLocationText(event),
      href: event.locationMode === 'online' ? event.locationLink : null,
    }] : []),
  ];
  if (!lines.length) return '';
  return `<div class="space-y-1.5 ${className}">${lines.map((line) => `
    <div class="flex min-w-0 items-start gap-2">
      <i data-lucide="${line.icon}" class="w-3.5 h-3.5 text-[#D20000] shrink-0 mt-0.5"></i>
      ${line.href && /^https?:\/\//i.test(line.href) ? `<a href="${escapeHtml(line.href)}" target="_blank" rel="noopener noreferrer" class="min-w-0 break-words underline decoration-[#D20000]/40 underline-offset-2">${escapeHtml(line.text)}</a>` : `<span class="min-w-0 break-words">${escapeHtml(line.text)}</span>`}
    </div>
  `).join('')}</div>`;
}

function resolveInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage errors
  }
  return getTelegramColorScheme() || 'dark';
}

function applyTheme(theme) {
  const isDark = theme !== 'light';
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.classList.toggle('light', !isDark);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', isDark ? '#000000' : '#FAFAFA');
  }

  const iconEl = document.getElementById('themeToggleIcon');
  if (iconEl) {
    iconEl.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  setTelegramThemeColors(isDark ? 'dark' : 'light');
}

function toggleTheme() {
  hapticImpact('light');
  const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Ignore storage errors
  }
  applyTheme(next);
}

function showToast(message, bannerId = 'toastBanner', textId = 'toastText', tone = 'default') {
  const banner = document.getElementById(bannerId) || document.getElementById('adminToast');
  const text = document.getElementById(textId) || document.getElementById('adminToastText');
  if (!banner || !text) return;

  text.textContent = message;
  if (banner.id === 'adminToast') {
    const dot = banner.querySelector('.w-2.h-2');
    const card = banner.firstElementChild;
    if (dot) {
      dot.className = `w-2 h-2 rounded-full shrink-0 ${tone === 'success' ? 'bg-emerald-500' : 'bg-[#D20000]'}`;
    }
    card?.classList.toggle('border-emerald-500/60', tone === 'success');
  }
  banner.classList.remove('opacity-0', '-translate-y-2');
  banner.classList.add('opacity-100', 'translate-y-0');

  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    banner.classList.remove('opacity-100', 'translate-y-0');
    banner.classList.add('opacity-0', '-translate-y-2');
  }, 3000);
}

function formatDateDisplay(datetimeLocal) {
  if (!datetimeLocal) return 'TBA';
  const dt = new Date(datetimeLocal);
  if (Number.isNaN(dt.getTime())) return datetimeLocal;
  return (
    dt.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }) + ' EAT'
  );
}

function formatDateTimeLocal(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 16);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function slugifyId(title) {
  const base = String(title || 'kuri-event')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${base || 'kuri-event'}-${Date.now().toString(36).slice(-4)}`;
}

function getCampaignLabel(campaignType) {
  return ({
    event: 'EVENT',
    recruitment: 'CORE TEAM RECRUITMENT',
    hackathon: 'HACKATHON',
    workshop: 'WORKSHOP',
    custom: 'CUSTOM APPLICATION',
  })[campaignType] || 'EVENT';
}

function getDefaultBadgeText(campaignType) {
  return ({
    event: 'Event',
    recruitment: 'Core Team',
    hackathon: 'Hackathon',
    workshop: 'Workshop',
    custom: 'Custom',
  })[campaignType] || 'Event';
}

function getCampaignTypeFromBadge(badgeText) {
  const value = String(badgeText || '').trim().toLowerCase();
  if (value === 'event') return 'event';
  if (value.includes('core team') || value.includes('recruit')) return 'recruitment';
  if (value.includes('hackathon')) return 'hackathon';
  if (value.includes('workshop')) return 'workshop';
  return 'custom';
}

const DEFAULT_ENABLED_MODULES = {
  badge: true,
  category: false,
  schedule: true,
  location: true,
  capacity: false,
  priorityQuota: false,
  poster: true,
  communityGate: false,
};

function getEventEnabledModules(event) {
  const savedModules = event?.enabledModules || event?.enabled_modules;
  if (savedModules && typeof savedModules === 'object' && !Array.isArray(savedModules)) {
    return { ...DEFAULT_ENABLED_MODULES, ...savedModules };
  }
  if (!event) return { ...DEFAULT_ENABLED_MODULES };

  const eligibility = Array.isArray(event.eligibility) ? event.eligibility : [];
  return {
    badge: Boolean(event.badgeText || event.campaignType || event.type),
    category: Boolean(event.category),
    schedule: Boolean(event.eventDate || event.dateISO || event.applicationDeadline || event.dateDisplay),
    location: Boolean(event.venue || event.city || event.location || event.locationText),
    capacity: event.capacity !== null && event.capacity !== undefined,
    priorityQuota: Boolean(event.priorityConfig?.enabled || event.priority_config?.enabled),
    poster: Boolean(event.posterUrl || event.bannerUrl || event.banner_url),
    communityGate: eligibility.length > 0
      || (Array.isArray(event.required_channels) && event.required_channels.length > 0)
      || (Array.isArray(event.eligibility_rules) && event.eligibility_rules.length > 0),
  };
}

function getEventBadgeText(event) {
  return String(event?.badgeText || getCampaignLabel(event?.campaignType) || '').trim();
}

function renderKuriSelect(id, value, options, config = {}) {
  const selected = options.find((option) => String(option.value) === String(value)) || options[0] || { value: '', label: 'Choose' };
  const widthClass = config.widthClass || 'w-full';
  const menuOptions = options.map((option) => `
    <button type="button" role="option" aria-selected="${String(option.value) === String(selected.value)}"
      data-value="${escapeHtml(option.value)}" data-label="${escapeHtml(option.label)}"
      onclick="selectKuriOption('${escapeHtml(id)}', this)"
      class="w-full min-h-[40px] text-left px-3 py-2 text-xs kuri-text-primary hover:bg-[#D20000]/10 dark:hover:bg-[#D20000]/20 aria-selected:bg-[#D20000]/10 aria-selected:text-[#D20000] transition">
      ${escapeHtml(option.label)}
    </button>
  `).join('');
  return `
    <div class="kuri-select relative ${widthClass}">
      <input type="hidden" id="${escapeHtml(id)}" ${config.name ? `name="${escapeHtml(config.name)}"` : ''}
        value="${escapeHtml(selected.value)}" ${config.onchange ? `onchange="${config.onchange}"` : ''} />
      <button type="button" id="${escapeHtml(id)}Button" aria-label="${escapeHtml(config.label || selected.label)}"
        aria-haspopup="listbox" aria-expanded="false" onclick="toggleKuriSelect('${escapeHtml(id)}')"
        class="w-full min-h-[40px] flex items-center justify-between gap-2 kuri-input border rounded-xl px-3 py-2 text-left text-xs kuri-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D20000]/40 ${config.className || ''}">
        <span id="${escapeHtml(id)}Label" class="truncate">${escapeHtml(selected.label)}</span>
        <i data-lucide="chevron-down" class="w-4 h-4 shrink-0 text-zinc-500"></i>
      </button>
      <div id="${escapeHtml(id)}Menu" role="listbox" class="hidden absolute top-full left-0 z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white/95 dark:bg-zinc-950/95 shadow-xl backdrop-blur-xl">
        ${menuOptions}
      </div>
    </div>
  `;
}

function toggleKuriSelect(id) {
  const menu = document.getElementById(`${id}Menu`);
  const button = document.getElementById(`${id}Button`);
  if (!menu || !button) return;
  const opening = menu.classList.contains('hidden');
  document.querySelectorAll('.kuri-select [role="listbox"]').forEach((list) => list.classList.add('hidden'));
  document.querySelectorAll('.kuri-select button[aria-haspopup="listbox"]').forEach((control) => control.setAttribute('aria-expanded', 'false'));
  menu.classList.toggle('hidden', !opening);
  button.setAttribute('aria-expanded', String(opening));
}

function selectKuriOption(id, optionButton) {
  const input = document.getElementById(id);
  const label = document.getElementById(`${id}Label`);
  const menu = document.getElementById(`${id}Menu`);
  const button = document.getElementById(`${id}Button`);
  if (!input || !label || !menu || !button) return;
  input.value = optionButton.dataset.value;
  label.textContent = optionButton.dataset.label;
  menu.querySelectorAll('[role="option"]').forEach((option) => {
    option.setAttribute('aria-selected', String(option === optionButton));
  });
  menu.classList.add('hidden');
  button.setAttribute('aria-expanded', 'false');
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function setKuriSelectValue(id, value) {
  const menu = document.getElementById(`${id}Menu`);
  const option = Array.from(menu?.querySelectorAll('[role="option"]') || [])
    .find((item) => item.dataset.value === String(value));
  if (option) selectKuriOption(id, option);
}

document.addEventListener('click', (event) => {
  if (event.target.closest('.kuri-select')) return;
  document.querySelectorAll('.kuri-select [role="listbox"]').forEach((menu) => menu.classList.add('hidden'));
  document.querySelectorAll('.kuri-select button[aria-haspopup="listbox"]').forEach((button) => button.setAttribute('aria-expanded', 'false'));
});

function getApplicationAnswerEntries(application) {
  const event = getEvents().find((item) => item.id === application.eventId);
  const questions = Array.isArray(event?.customQuestions) ? event.customQuestions : [];
  const answers = application.answers && typeof application.answers === 'object'
    ? application.answers
    : {};
  return questions
    .filter((question) => Object.prototype.hasOwnProperty.call(answers, question.id))
    .map((question) => ({ question, value: answers[question.id] }));
}

function renderApplicantAnswers(application) {
  const entries = getApplicationAnswerEntries(application);
  if (!entries.length) return '';
  return `
    <details class="kuri-surface border rounded-xl p-3">
      <summary class="cursor-pointer text-xs font-bold kuri-text-primary">Submitted Form Answers (${entries.length})</summary>
      <div class="mt-3 space-y-3">
        ${entries.map(({ question, value }) => {
          const values = Array.isArray(value) ? value : [value];
          const content = values.filter((item) => item !== null && item !== '').map((item) => {
            const text = String(item);
            if (/^https?:\/\//i.test(text)) {
              if (question.type === 'file_upload') {
                const fileName = decodeURIComponent(text.split('/').pop() || 'Uploaded file').replace(/^\w+-\d+-[a-z0-9]+-/, '');
                return `<a href="${escapeHtml(text)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg kuri-card border text-[11px] font-semibold text-[#D20000] dark:text-[#E10600] hover:opacity-85"><i data-lucide="file-text" class="w-3.5 h-3.5 shrink-0"></i><span>${escapeHtml(fileName || 'Open File')}</span></a>`;
              }
              return `<a href="${escapeHtml(text)}" target="_blank" rel="noopener noreferrer" class="text-[#D20000] dark:text-[#E10600] underline break-all">${escapeHtml(text)}</a>`;
            }
            if (question.type === 'multi_select') {
              return `<span class="inline-flex px-2 py-1 rounded-full bg-[#D20000]/10 text-[#D20000] dark:text-[#E10600] text-[10px] font-semibold">${escapeHtml(text)}</span>`;
            }
            return `<span class="text-xs kuri-text-primary whitespace-pre-wrap break-words">${escapeHtml(text)}</span>`;
          }).join(question.type === 'multi_select' ? ' ' : '');
          return `<div><div class="text-[10px] font-semibold kuri-text-secondary mb-1">${escapeHtml(question.label)}</div><div class="flex flex-wrap gap-1.5">${content || '<span class="text-xs text-zinc-500">No answer</span>'}</div></div>`;
        }).join('')}
      </div>
    </details>
  `;
}

function getEventRegistrationState(event) {
  if (!event) {
    return { isOpen: false, statusLabel: 'CLOSED', reason: 'This event is unavailable.' };
  }
  const modules = getEventEnabledModules(event);
  const now = Date.now();
  const scheduleActive = Boolean(modules.schedule) && event.scheduleMode !== 'custom_text';
  const deadlineMs = scheduleActive && event.applicationDeadline ? new Date(event.applicationDeadline).getTime() : NaN;
  const hasDeadline = Number.isFinite(deadlineMs);
  const deadlinePassed = hasDeadline && deadlineMs <= now;
  const rawEventDate = scheduleActive && !hasDeadline && event.scheduleMode !== 'application_deadline'
    ? (event.eventDate || event.dateISO)
    : null;
  const eventMs = rawEventDate ? new Date(rawEventDate).getTime() : NaN;
  const eventPassed = Number.isFinite(eventMs) && eventMs <= now;

  const cap = modules.capacity && Number.isFinite(Number(event.capacity)) && Number(event.capacity) > 0
    ? Number(event.capacity)
    : null;
  const count = getEventApplicantCount(event.id);
  const capacityFull = cap !== null && count >= cap;
  const isManuallyClosed = event.status !== 'OPEN';

  if (isManuallyClosed) {
    return {
      isOpen: false,
      statusLabel: eventPassed ? 'PAST EVENT' : 'CLOSED',
      reason: 'Registration has been closed by the organizer.',
    };
  }
  if (eventPassed) {
    return {
      isOpen: false,
      statusLabel: 'PAST EVENT',
      reason: 'Registration is closed because this event has already taken place.',
    };
  }
  if (deadlinePassed) {
    return {
      isOpen: false,
      statusLabel: 'REGISTRATION CLOSED',
      reason: 'The registration deadline for this event has passed.',
    };
  }
  if (capacityFull) {
    return {
      isOpen: false,
      statusLabel: 'FULL',
      reason: 'This event has reached its application capacity.',
    };
  }
  return { isOpen: true, statusLabel: 'OPEN', reason: '' };
}

function getOpenEvents() {
  return getEvents()
    .filter((event) => event.status === 'OPEN')
    .sort((a, b) => {
      const featDiff = (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
      if (featDiff !== 0) return featDiff;
      return new Date(a.dateISO || a.eventDate || 0) - new Date(b.dateISO || b.eventDate || 0);
    });
}

function getDisplayEvents() {
  return getEvents()
    .filter((event) => ['OPEN', 'CLOSED'].includes(event.status))
    .sort((a, b) => {
      const aOpen = getEventRegistrationState(a).isOpen ? 1 : 0;
      const bOpen = getEventRegistrationState(b).isOpen ? 1 : 0;
      if (bOpen !== aOpen) return bOpen - aOpen;
      if (aOpen === 1) {
        const featDiff = (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
        if (featDiff !== 0) return featDiff;
        return new Date(a.dateISO || a.eventDate || 0) - new Date(b.dateISO || b.eventDate || 0);
      }
      return new Date(b.dateISO || b.eventDate || b.createdAt || 0) - new Date(a.dateISO || a.eventDate || a.createdAt || 0);
    });
}

/* ============================================================================
 * 1. PUBLIC LANDING PAGE CONTROLLER (index.html)
 * ========================================================================== */

function initLandingScrollEffects() {
  const landing = document.getElementById('top');
  if (!landing || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
    return;
  }

  const revealSelectors = [
    '#top > section:first-child > .relative.z-10',
    '#events > div, #events > #landingEventsRoot',
    '#about > .relative.z-10 > div',
    '#ecosystem > div > .text-center, #ecosystem > div > .grid',
    '#programs > div > div.flex, #programs > div > .grid',
    '#capabilities > div > div > div',
    '#infrastructure > div > div > div',
    '#impact > .relative.z-10 > div:not(.glass-card), #impact > .relative.z-10 > .glass-card > div > div',
    '#founder > div > div > div',
    'footer > .relative.z-10 > .glass-card > div, footer > .relative.z-10 > .grid, footer > .relative.z-10 > .flex',
  ];
  const revealTargets = new Set();

  revealSelectors.forEach((selector) => {
    document.querySelectorAll(selector).forEach((element, index) => {
      element.classList.add('scroll-reveal');
      element.style.setProperty('--scroll-reveal-delay', `${Math.min(index * 70, 210)}ms`);
      revealTargets.add(element);
    });
  });

  const revealObserver = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );

  document.documentElement.classList.add('has-scroll-motion');
  revealTargets.forEach((element) => revealObserver.observe(element));

  const parallaxTargets = [
    { element: landing.querySelector('.hero-visual-img'), speed: 0.07, maxShift: 36, scale: 1.12 },
    {
      element: landing.querySelector('#infrastructure img[alt="Kuri Creatives and Events visual"]'),
      speed: 0.06,
      maxShift: 24,
      scale: 1.1,
    },
  ].filter((target) => target.element);

  parallaxTargets.forEach(({ element, scale }) => {
    element.classList.add('scroll-parallax');
    element.style.setProperty('--scroll-parallax-scale', scale);
  });

  let parallaxFramePending = false;
  const updateParallax = () => {
    const viewportCenter = window.innerHeight / 2;
    parallaxTargets.forEach(({ element, speed, maxShift }) => {
      const bounds = element.parentElement.getBoundingClientRect();
      const distanceFromCenter = viewportCenter - bounds.top - bounds.height / 2;
      const shift = Math.max(-maxShift, Math.min(maxShift, distanceFromCenter * speed));
      element.style.setProperty('--scroll-parallax-y', `${shift.toFixed(2)}px`);
    });
    parallaxFramePending = false;
  };
  const scheduleParallaxUpdate = () => {
    if (parallaxFramePending) return;
    parallaxFramePending = true;
    window.requestAnimationFrame(updateParallax);
  };

  window.addEventListener('scroll', scheduleParallaxUpdate, { passive: true });
  window.addEventListener('resize', scheduleParallaxUpdate);
  scheduleParallaxUpdate();
}

function renderLandingGallery() {
  const section = document.getElementById('gallery');
  const root = document.getElementById('landingGalleryRoot');
  if (!section || !root) return;

  const items = getSocialProofGallery();
  if (!items.length) {
    section.classList.add('hidden');
    root.innerHTML = '';
    return;
  }

  section.classList.remove('hidden');
  root.innerHTML = `
    <div class="relative space-y-4">
      ${items.length > 1 ? `
        <div class="hidden sm:flex items-center justify-end gap-2">
          <button type="button" onclick="scrollGalleryStrip(-1)" aria-label="Previous photos" class="w-9 h-9 rounded-full kuri-surface border flex items-center justify-center kuri-text-primary hover:border-[#D20000] transition">
            <i data-lucide="chevron-left" class="w-4 h-4"></i>
          </button>
          <button type="button" onclick="scrollGalleryStrip(1)" aria-label="Next photos" class="w-9 h-9 rounded-full kuri-surface border flex items-center justify-center kuri-text-primary hover:border-[#D20000] transition">
            <i data-lucide="chevron-right" class="w-4 h-4"></i>
          </button>
        </div>
      ` : ''}

      <div id="landingGalleryStrip" class="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2">
        ${items
          .map(
            (item) => `
          <button type="button" onclick="openGalleryLightbox('${escapeHtml(item.id)}')" class="group snap-start shrink-0 w-[76vw] sm:w-[270px] lg:w-[285px] flex flex-col kuri-card border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden text-left transition hover:border-[#D20000]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D20000]/60">
            <div class="w-full aspect-[3/4] bg-zinc-950 overflow-hidden">
              <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.event_label || item.caption || 'Kuri event check-in')}" loading="lazy" class="w-full h-full object-cover transition duration-300 group-hover:scale-[1.03]" />
            </div>
            ${(item.event_label || item.caption) ? `
              <div class="w-full p-3 space-y-1 border-t border-zinc-200 dark:border-zinc-800">
                ${item.event_label ? `<div class="text-xs font-bold kuri-text-primary line-clamp-2 flex items-start gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-[#D20000] shrink-0 mt-1.5"></span><span>${escapeHtml(item.event_label)}</span></div>` : ''}
                ${item.caption ? `<div class="text-[11px] kuri-text-secondary line-clamp-2">${escapeHtml(item.caption)}</div>` : ''}
              </div>
            ` : ''}
          </button>
        `
          )
          .join('')}
      </div>
    </div>
  `;
}

function scrollGalleryStrip(direction) {
  const strip = document.getElementById('landingGalleryStrip');
  if (!strip) return;
  strip.scrollBy({ left: direction * 300, behavior: 'smooth' });
}

let activeGalleryLightboxId = null;

function handleGalleryLightboxKeydown(e) {
  if (!activeGalleryLightboxId) return;
  if (e.key === 'Escape') {
    closeGalleryLightbox();
  } else if (e.key === 'ArrowRight') {
    stepGalleryLightbox(1);
  } else if (e.key === 'ArrowLeft') {
    stepGalleryLightbox(-1);
  }
}

function stepGalleryLightbox(delta) {
  const items = getSocialProofGallery();
  if (items.length <= 1) return;
  const idx = items.findIndex((entry) => entry.id === activeGalleryLightboxId);
  const currentIdx = idx >= 0 ? idx : 0;
  const nextIdx = (currentIdx + delta + items.length) % items.length;
  openGalleryLightbox(items[nextIdx].id);
}

function openGalleryLightbox(itemId) {
  const items = getSocialProofGallery();
  const idx = items.findIndex((entry) => entry.id === itemId);
  const item = idx >= 0 ? items[idx] : null;
  const root = document.getElementById('galleryLightboxRoot');
  if (!item || !root) return;
  activeGalleryLightboxId = item.id;
  document.removeEventListener('keydown', handleGalleryLightboxKeydown);
  document.addEventListener('keydown', handleGalleryLightboxKeydown);
  const hasMultiple = items.length > 1;
  root.innerHTML = `
    <div onclick="if (event.target === this) closeGalleryLightbox()" class="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Social proof photo preview">
      <div class="max-w-xl w-full space-y-3">
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            ${item.event_label ? `<div class="text-[10px] font-mono uppercase tracking-wider text-[#E10600] font-bold truncate">${escapeHtml(item.event_label)}</div>` : ''}
            ${item.caption ? `<div class="text-xs text-white font-medium truncate">${escapeHtml(item.caption)}</div>` : ''}
          </div>
          <div class="flex items-center gap-2 shrink-0">
            ${hasMultiple ? `<span class="text-[11px] font-mono text-zinc-400">${String(idx + 1).padStart(2, '0')} / ${String(items.length).padStart(2, '0')}</span>` : ''}
            <button type="button" onclick="closeGalleryLightbox()" class="w-9 h-9 rounded-full bg-zinc-900 border border-zinc-700 text-white flex items-center justify-center hover:bg-[#D20000] transition" aria-label="Close preview">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>
        </div>
        <div class="relative flex items-center justify-center">
          ${hasMultiple ? `
            <button type="button" onclick="stepGalleryLightbox(-1)" aria-label="Previous photo" class="absolute left-2 sm:left-3 z-10 w-10 h-10 rounded-full bg-black/75 border border-zinc-700 text-white flex items-center justify-center hover:bg-[#D20000] hover:border-[#D20000] transition active:scale-95">
              <i data-lucide="chevron-left" class="w-5 h-5"></i>
            </button>
          ` : ''}
          <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.event_label || item.caption || 'Kuri event check-in')}" class="w-full max-h-[80vh] object-contain rounded-2xl border border-zinc-800 bg-black" />
          ${hasMultiple ? `
            <button type="button" onclick="stepGalleryLightbox(1)" aria-label="Next photo" class="absolute right-2 sm:right-3 z-10 w-10 h-10 rounded-full bg-black/75 border border-zinc-700 text-white flex items-center justify-center hover:bg-[#D20000] hover:border-[#D20000] transition active:scale-95">
              <i data-lucide="chevron-right" class="w-5 h-5"></i>
            </button>
          ` : ''}
        </div>
      </div>
    </div>
  `;
  window.lucide?.createIcons?.();
}

function closeGalleryLightbox() {
  activeGalleryLightboxId = null;
  document.removeEventListener('keydown', handleGalleryLightboxKeydown);
  const root = document.getElementById('galleryLightboxRoot');
  if (root) root.innerHTML = '';
}

function getPastEvents() {
  return getDisplayEvents().filter((event) => event.status === 'CLOSED');
}

function renderLandingPastEvents(pastEvents) {
  const section = document.getElementById('past-events');
  const root = document.getElementById('landingPastEventsRoot');
  if (!section || !root) return;

  if (!pastEvents.length) {
    section.classList.add('hidden');
    root.innerHTML = '';
    return;
  }

  section.classList.remove('hidden');
  root.innerHTML = `
    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 min-w-0">
      ${pastEvents
        .map((ev) => {
          const regState = getEventRegistrationState(ev);
          const modules = getEventEnabledModules(ev);
          return `
            <div class="glass-card rounded-2xl p-5 flex min-w-0 w-full flex-col justify-between space-y-4 overflow-hidden opacity-90">
              <div class="space-y-3 min-w-0">
                <div class="flex min-w-0 flex-wrap items-start justify-between gap-2">
                  ${modules.badge && getEventBadgeText(ev) ? `<span class="max-w-full shrink-0 px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-[#D20000]/10 dark:bg-[#C80000]/20 text-[#D20000] dark:text-[#E10600] border border-[#D20000]/30">${escapeHtml(getEventBadgeText(ev))}</span>` : ''}
                  <span class="px-2 py-0.5 rounded-md kuri-surface border text-[9px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${escapeHtml(regState.statusLabel)}</span>
                  ${modules.category && ev.category ? `<span class="px-2 py-0.5 rounded-md kuri-surface border text-[9px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${escapeHtml(ev.category)}</span>` : ''}
                </div>
                <h3 class="min-w-0 break-words text-base font-extrabold tracking-tight kuri-text-primary leading-snug">${escapeHtml(ev.title)}</h3>
                ${modules.poster && (ev.posterUrl || ev.bannerUrl) ? `<img src="${escapeHtml(ev.posterUrl || ev.bannerUrl)}" alt="${escapeHtml(ev.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800" />` : ''}
                ${renderEventMetadata(ev, 'text-xs kuri-text-secondary', { includeDeadline: false })}
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderLandingEvents() {
  const root = document.getElementById('landingEventsRoot');
  renderLandingGallery();

  const openEvents = getOpenEvents();
  const pastEvents = getPastEvents();
  renderLandingPastEvents(pastEvents);
  if (!root) return;

  const totalPasses = getApplications().length;

  const statEventsEl = document.getElementById('heroStatEvents');
  const statPassesEl = document.getElementById('heroStatPasses');
  const bentoCountEl = document.getElementById('heroBentoCount');
  const bentoLabelEl = document.getElementById('heroBentoLabel');
  const displayEvents = getDisplayEvents();
  if (statEventsEl) statEventsEl.textContent = String(openEvents.length);
  if (statPassesEl) statPassesEl.textContent = String(totalPasses);
  if (bentoCountEl) bentoCountEl.textContent = openEvents.length > 0 ? `${openEvents.length} Open` : `${displayEvents.length} Hosted`;
  if (bentoLabelEl) {
    bentoLabelEl.textContent =
      openEvents.length > 0
        ? `Next: ${openEvents[0].title}`
        : displayEvents.length > 0
          ? `Latest: ${displayEvents[0].title}`
          : 'Follow @KuriCreatives for the next cohort announcement';
  }

  if (openEvents.length === 0) {
    root.innerHTML = `
      <div class="kuri-card border rounded-3xl p-8 sm:p-12 text-center space-y-5">
        <div class="w-12 h-12 rounded-2xl kuri-surface border flex items-center justify-center mx-auto text-[#D20000] dark:text-[#E10600]">
          <i data-lucide="calendar-clock" class="w-6 h-6"></i>
        </div>
        <div class="max-w-md mx-auto space-y-2">
          <h3 class="text-lg font-extrabold tracking-tight kuri-text-primary">No Open Events Posted Yet</h3>
          <p class="text-xs sm:text-sm kuri-text-secondary leading-relaxed">
            Follow <span class="kuri-text-primary font-semibold">@KuriCreatives</span> on Telegram for upcoming announcements.
          </p>
        </div>
        <div>
          <a href="https://t.me/KuriCreatives" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white text-xs font-bold transition shadow-md shadow-red-950/30">
            <i data-lucide="send" class="w-3.5 h-3.5"></i>
            <span>Follow @KuriCreatives on Telegram</span>
          </a>
        </div>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const nearest = openEvents[0] || null;
  const nearestModules = nearest ? getEventEnabledModules(nearest) : null;
  const nearestCount = nearest ? getEventApplicantCount(nearest.id) : 0;
  const nearestCap = nearest && nearestModules.capacity && Number.isFinite(Number(nearest.capacity)) && Number(nearest.capacity) > 0
    ? Number(nearest.capacity)
    : null;
  const nearestHasCountdown = Boolean(
    nearest
    && nearestModules.schedule
    && (nearest.dateISO || nearest.eventDate)
    && ['event_datetime', 'both', undefined].includes(nearest.scheduleMode)
  );
  const spotlightHtml = nearest ? `
    <div class="relative rounded-2xl kuri-surface border border-[#D20000]/40 p-5 flex min-w-0 w-full flex-col justify-between space-y-4 overflow-hidden shadow-lg">
      <div class="absolute -right-8 -top-8 w-36 h-36 bg-[#D20000]/10 dark:bg-[#C80000]/15 rounded-full blur-2xl pointer-events-none"></div>
      <div class="flex flex-col justify-between gap-4 flex-1 relative z-10">
        <div class="space-y-3 min-w-0">
          <div class="flex flex-wrap gap-2">
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#D20000] text-white text-[10px] font-mono font-bold uppercase tracking-wider">Next Opportunity</span>
            ${nearestModules.badge && getEventBadgeText(nearest) ? `<span class="inline-flex items-center px-2 py-0.5 rounded-md kuri-card border text-[9px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${escapeHtml(getEventBadgeText(nearest))}</span>` : ''}
            ${nearestModules.category && nearest.category ? `<span class="inline-flex items-center px-2 py-0.5 rounded-md kuri-card border text-[9px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${escapeHtml(nearest.category)}</span>` : ''}
          </div>
          <h3 class="min-w-0 break-words text-base font-extrabold tracking-tight kuri-text-primary leading-snug">${escapeHtml(nearest.title)}</h3>
          ${nearestModules.poster && (nearest.posterUrl || nearest.bannerUrl) ? `<img src="${escapeHtml(nearest.posterUrl || nearest.bannerUrl)}" alt="${escapeHtml(nearest.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800" />` : ''}
          <div class="text-xs kuri-text-secondary leading-relaxed min-w-0">${renderEventOverview(nearest.overview)}${renderEventCustomSections(nearest)}</div>
          ${renderEventMetadata(nearest, 'text-xs kuri-text-secondary')}
        </div>

        <div class="kuri-card border rounded-xl p-3.5 space-y-3">
          ${nearestHasCountdown ? `
          <div class="flex items-center justify-between text-[10px] font-mono kuri-text-secondary uppercase tracking-wider">
            <span>Starts In</span>
            <span class="text-[#D20000] dark:text-[#E10600]">EAT (UTC+3)</span>
          </div>
          <div class="grid grid-cols-4 gap-2 text-center font-mono">
            <div class="kuri-surface border rounded-lg py-2">
              <div id="land-cd-days" class="text-base font-bold kuri-text-primary">00</div>
              <div class="text-[9px] text-zinc-500">DAYS</div>
            </div>
            <div class="kuri-surface border rounded-lg py-2">
              <div id="land-cd-hours" class="text-base font-bold kuri-text-primary">00</div>
              <div class="text-[9px] text-zinc-500">HRS</div>
            </div>
            <div class="kuri-surface border rounded-lg py-2">
              <div id="land-cd-mins" class="text-base font-bold kuri-text-primary">00</div>
              <div class="text-[9px] text-zinc-500">MIN</div>
            </div>
            <div class="kuri-surface border rounded-lg py-2">
              <div id="land-cd-secs" class="text-base font-bold text-[#D20000] dark:text-[#E10600]">00</div>
              <div class="text-[9px] text-zinc-500">SEC</div>
            </div>
          </div>
          ` : `
          <div class="flex items-center justify-between text-xs kuri-text-secondary">
            <span>Applications Open</span>
            <span class="font-mono font-bold kuri-text-primary">${nearestCap ? `${nearestCount}/${nearestCap} seats` : `${nearestCount} registered`}</span>
          </div>
          `}
          <a href="app.html?startapp=event_${encodeURIComponent(nearest.id)}" class="w-full py-2.5 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-md shadow-red-950/30">
            <span>${escapeHtml(nearest.ctaLabel || 'View details')}</span>
            <i data-lucide="arrow-right" class="w-4 h-4"></i>
          </a>
        </div>
      </div>
    </div>
  ` : '';

  const gridOpenEvents = nearest ? openEvents.slice(1) : openEvents;
  root.innerHTML = `
    ${(spotlightHtml || gridOpenEvents.length) ? `
    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 min-w-0">
      ${spotlightHtml}
      ${gridOpenEvents
        .map((ev) => {
          const count = getEventApplicantCount(ev.id);
          const regState = getEventRegistrationState(ev);
          const modules = getEventEnabledModules(ev);
          const cap = modules.capacity && Number.isFinite(Number(ev.capacity)) && Number(ev.capacity) > 0
            ? Number(ev.capacity)
            : null;
          const pct = cap ? Math.min(100, Math.round((count / cap) * 100)) : 0;
          return `
            <div class="glass-card rounded-2xl p-5 flex min-w-0 w-full flex-col justify-between space-y-4 overflow-hidden ${regState.isOpen ? '' : 'opacity-90'}">
              <div class="space-y-3 min-w-0">
                <div class="flex min-w-0 flex-wrap items-start justify-between gap-2">
                  ${modules.badge && getEventBadgeText(ev) ? `<span class="max-w-full shrink-0 px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-[#D20000]/10 dark:bg-[#C80000]/20 text-[#D20000] dark:text-[#E10600] border border-[#D20000]/30">${escapeHtml(getEventBadgeText(ev))}</span>` : ''}
                  ${!regState.isOpen ? `<span class="px-2 py-0.5 rounded-md kuri-surface border text-[9px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${escapeHtml(regState.statusLabel)}</span>` : ''}
                  ${modules.category && ev.category ? `<span class="px-2 py-0.5 rounded-md kuri-surface border text-[9px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${escapeHtml(ev.category)}</span>` : ''}
                </div>
                <h3 class="min-w-0 break-words text-base font-extrabold tracking-tight kuri-text-primary leading-snug">${escapeHtml(ev.title)}</h3>
                ${modules.poster && (ev.posterUrl || ev.bannerUrl) ? `<img src="${escapeHtml(ev.posterUrl || ev.bannerUrl)}" alt="${escapeHtml(ev.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800" />` : ''}
                ${renderEventMetadata(ev, 'text-xs kuri-text-secondary', { includeDeadline: regState.isOpen })}
                ${regState.isOpen && (ev.overview || (Array.isArray(ev.customSections) && ev.customSections.length)) ? `<div class="text-xs kuri-text-secondary">${renderEventOverview(ev.overview)}${renderEventCustomSections(ev)}</div>` : ''}
              </div>

              ${regState.isOpen ? `
              <div class="min-w-0 space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
                ${(ev.prizeOrPerk || cap) ? `<div>
                  <div class="flex min-w-0 items-start justify-between gap-2 text-[11px] mb-1.5">
                    ${ev.prizeOrPerk ? `<span class="min-w-0 flex-1 break-words kuri-text-secondary">${escapeHtml(ev.prizeOrPerk)}</span>` : ''}
                    ${cap ? `<span class="shrink-0 font-mono kuri-text-primary">${count}/${cap}</span>` : ''}
                  </div>
                  ${cap ? `<div class="w-full h-1.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden"><div class="h-full bg-[#D20000] rounded-full" style="width: ${pct}%"></div></div>` : ''}
                </div>` : ''}
                <a href="app.html?startapp=event_${encodeURIComponent(ev.id)}" class="w-full min-w-0 py-2.5 rounded-xl kuri-surface hover:bg-[#D20000] hover:text-white border kuri-text-primary text-xs font-bold flex items-center justify-center gap-1.5 transition">
                  <span class="min-w-0 break-words text-center">${escapeHtml(ev.ctaLabel || 'View details')}</span>
                  <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
                </a>
              </div>
              ` : ''}
            </div>
          `;
        })
        .join('')}
    </div>
    ` : ''}
  `;

  if (window.lucide) window.lucide.createIcons();

  const targetMs = new Date(nearest.dateISO).getTime();
  const updateLandingCd = () => {
    const daysEl = document.getElementById('land-cd-days');
    if (!daysEl || Number.isNaN(targetMs)) return;
    const diff = Math.max(0, targetMs - Date.now());
    document.getElementById('land-cd-days').textContent = String(Math.floor(diff / 86400000)).padStart(2, '0');
    document.getElementById('land-cd-hours').textContent = String(Math.floor((diff / 3600000) % 24)).padStart(2, '0');
    document.getElementById('land-cd-mins').textContent = String(Math.floor((diff / 60000) % 60)).padStart(2, '0');
    document.getElementById('land-cd-secs').textContent = String(Math.floor((diff / 1000) % 60)).padStart(2, '0');
  };
  updateLandingCd();
  if (window._landingCdTimer) clearInterval(window._landingCdTimer);
  window._landingCdTimer = setInterval(updateLandingCd, 1000);
}

/* ============================================================================
 * 2. APPLICANT TELEGRAM MINI APP CONTROLLER (app.html)
 * ========================================================================== */

const appState = {
  tgUser: null,
  isTelegramEnv: false,
  activeTab: 'events',
  selectedFilter: 'All',
  activeEventId: null,
  verifiedChannels: {},
  verifyingChannels: {},
  submittingApplications: new Set(),
  eligibilityChecks: {},
  eligibilityUnlocked: false,
  selectedRole: 'Backend / Cloud',
  squadMode: 'Solo',
  generatedSquadCode: 'KURI-' + Math.floor(100 + Math.random() * 900),
  profile: {},
  passes: [],
};

function renderEmptyMiniAppState(title, subtitle) {
  return `
    <div class="kuri-card border rounded-3xl p-7 text-center space-y-4 fade-in mt-3">
      <div class="w-12 h-12 rounded-2xl kuri-surface border flex items-center justify-center mx-auto text-[#D20000] dark:text-[#E10600]">
        <i data-lucide="calendar-clock" class="w-6 h-6"></i>
      </div>
      <div class="space-y-1.5">
        <h2 class="text-base font-extrabold kuri-text-primary">${escapeHtml(title)}</h2>
        <p class="text-xs kuri-text-secondary leading-relaxed">${escapeHtml(subtitle)}</p>
      </div>
      <button type="button" onclick="openCommunityLink('https://t.me/KuriCreatives')" class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white text-xs font-bold transition active:scale-95 shadow-md shadow-red-950/30">
        <i data-lucide="send" class="w-3.5 h-3.5"></i>
        <span>Follow @KuriCreatives</span>
      </button>
    </div>
  `;
}

function renderMiniAppEventsView() {
  const openEvents = getOpenEvents();
  const displayEvents = getDisplayEvents();
  if (displayEvents.length === 0) {
    return `<div class="space-y-4 fade-in">${renderEmptyMiniAppState('No Open Events Yet', "You'll be notified via @KuriCreatives as soon as applications open.")}</div>`;
  }

  const featured = openEvents[0] || displayEvents[0];
  const featuredReg = getEventRegistrationState(featured);
  const categories = ['All', ...new Set(displayEvents
    .filter((event) => getEventEnabledModules(event).category)
    .map((event) => event.category)
    .filter(Boolean))];
  const featuredModules = getEventEnabledModules(featured);
  const featuredHasCountdown = featuredReg.isOpen
    && featuredModules.schedule
    && Boolean(featured.dateISO || featured.eventDate)
    && ['event_datetime', 'both', undefined].includes(featured.scheduleMode);
  const filteredEvents =
    appState.selectedFilter === 'All' || !categories.includes(appState.selectedFilter)
      ? displayEvents
      : displayEvents.filter((e) => e.category === appState.selectedFilter);

  return `
    <div class="space-y-5 fade-in">
      <div class="relative min-w-0 rounded-2xl kuri-surface border border-[#D20000]/40 p-4 overflow-hidden shadow-md">
        <div class="absolute -right-8 -top-8 w-36 h-36 bg-[#D20000]/10 dark:bg-[#C80000]/15 rounded-full blur-2xl pointer-events-none"></div>
        <div class="flex items-center justify-between gap-2 mb-3">
          <div class="flex flex-wrap gap-1.5">
            <span class="inline-flex items-center px-2.5 py-1 rounded-full ${featuredReg.isOpen ? 'bg-[#D20000] text-white' : 'kuri-card border kuri-text-secondary'} text-[10px] font-bold uppercase tracking-wider">${featuredReg.isOpen ? 'Featured' : escapeHtml(featuredReg.statusLabel)}</span>
            ${featuredModules.badge && getEventBadgeText(featured) ? `<span class="inline-flex items-center px-2.5 py-1 rounded-full kuri-card border text-[10px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${escapeHtml(getEventBadgeText(featured))}</span>` : ''}
            ${featuredModules.category && featured.category ? `<span class="inline-flex items-center px-2.5 py-1 rounded-full kuri-card border text-[10px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${escapeHtml(featured.category)}</span>` : ''}
          </div>
          <span></span>
        </div>

        ${featuredModules.poster && (featured.posterUrl || featured.bannerUrl) ? `<img src="${escapeHtml(featured.posterUrl || featured.bannerUrl)}" alt="${escapeHtml(featured.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800 mb-3" />` : ''}
        <h1 class="min-w-0 break-words text-lg font-extrabold kuri-text-primary tracking-tight leading-snug mb-1.5">${escapeHtml(featured.title)}</h1>
        ${featuredReg.isOpen ? `<div class="min-w-0 mb-3.5">${renderEventOverview(featured.overview)}${renderEventCustomSections(featured)}</div>` : ''}
        ${renderEventMetadata(featured, 'text-xs kuri-text-secondary mb-3.5', { includeDeadline: featuredReg.isOpen })}

        ${featuredHasCountdown ? `<div class="kuri-card border rounded-xl p-2.5 mb-3.5">
          <div class="flex items-center justify-between text-[10px] kuri-text-secondary uppercase tracking-wider font-semibold mb-1.5 px-1">
            <span>Starts In</span>
            <span class="font-mono text-[#D20000] dark:text-[#E10600]">EAT (UTC+3)</span>
          </div>
          <div class="grid grid-cols-4 gap-2 text-center font-mono" id="heroCountdown" data-target-iso="${escapeHtml(featured.dateISO || '')}">
            <div class="kuri-surface rounded-lg py-1.5 border">
              <div class="text-base font-bold kuri-text-primary" id="cd-days">00</div>
              <div class="text-[9px] text-zinc-500">DAYS</div>
            </div>
            <div class="kuri-surface rounded-lg py-1.5 border">
              <div class="text-base font-bold kuri-text-primary" id="cd-hours">00</div>
              <div class="text-[9px] text-zinc-500">HRS</div>
            </div>
            <div class="kuri-surface rounded-lg py-1.5 border">
              <div class="text-base font-bold kuri-text-primary" id="cd-mins">00</div>
              <div class="text-[9px] text-zinc-500">MIN</div>
            </div>
            <div class="kuri-surface rounded-lg py-1.5 border">
              <div class="text-base font-bold text-[#D20000] dark:text-[#E10600]" id="cd-secs">00</div>
              <div class="text-[9px] text-zinc-500">SEC</div>
            </div>
          </div>
        </div>` : ''}

        ${featuredReg.isOpen ? `
        <button onclick="openEventDetail('${escapeHtml(featured.id)}')" class="w-full py-3 px-4 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-md shadow-red-950/30">
          <span>${escapeHtml(featured.ctaLabel || 'View details')}</span>
          <i data-lucide="arrow-right" class="w-4 h-4"></i>
        </button>
        ` : ''}
      </div>

      <div>
        <div class="flex items-center justify-between mb-2.5">
          <h2 class="text-xs font-bold uppercase tracking-wider kuri-text-secondary">Events &amp; Programs</h2>
          <span class="text-[11px] font-mono text-zinc-500">${openEvents.length} Open • ${displayEvents.length} Total</span>
        </div>
        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          ${categories
            .map((f) => {
              const active = appState.selectedFilter === f;
              return `
                <button onclick="setFilter('${escapeHtml(f)}')" class="px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition active:scale-95 ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-white dark:text-black'
                    : 'kuri-card border kuri-text-secondary hover:opacity-85'
                }">${escapeHtml(f)}</button>
              `;
            })
            .join('')}
        </div>
      </div>

      <div class="space-y-3">
        ${filteredEvents
          .map((ev) => {
            const count = getEventApplicantCount(ev.id);
            const regState = getEventRegistrationState(ev);
            const modules = getEventEnabledModules(ev);
            const cap = modules.capacity && Number.isFinite(Number(ev.capacity)) && Number(ev.capacity) > 0
              ? Number(ev.capacity)
              : null;
            const pct = cap ? Math.min(100, Math.round((count / cap) * 100)) : 0;
            const alreadyApplied = appState.passes.some((p) => p.eventId === ev.id);
            return `
              <div onclick="openEventDetail('${escapeHtml(ev.id)}')" class="kuri-card min-w-0 w-full overflow-hidden border rounded-2xl p-4 cursor-pointer transition active:scale-[0.99] hover:border-[#D20000]/40 ${regState.isOpen ? '' : 'opacity-90'}">
                ${modules.poster && (ev.posterUrl || ev.bannerUrl) ? `<img src="${escapeHtml(ev.posterUrl || ev.bannerUrl)}" alt="${escapeHtml(ev.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800 mb-3" />` : ''}
                <div class="flex min-w-0 flex-wrap items-start justify-between gap-2 mb-2">
                  ${modules.badge && getEventBadgeText(ev) ? `<span class="px-2.5 py-0.5 rounded-md bg-[#D20000]/10 dark:bg-[#C80000]/20 text-[#D20000] dark:text-[#E10600] border border-[#D20000]/30 text-[10px] font-bold uppercase tracking-wider">${escapeHtml(getEventBadgeText(ev))}</span>` : ''}
                  ${!regState.isOpen ? `<span class="px-2.5 py-0.5 rounded-md kuri-surface border text-[10px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${escapeHtml(regState.statusLabel)}</span>` : ''}
                  ${modules.category && ev.category ? `<span class="px-2.5 py-0.5 rounded-md kuri-surface border text-[10px] font-bold kuri-text-secondary">${escapeHtml(ev.category)}</span>` : ''}
                  ${
                    alreadyApplied
                      ? `<span class="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-2 py-0.5 rounded-full"><i data-lucide="check-circle-2" class="w-3 h-3"></i> APPLIED</span>`
                      : ''
                  }
                </div>
                <h3 class="min-w-0 break-words text-[15px] font-bold kuri-text-primary leading-snug mb-2">${escapeHtml(ev.title)}</h3>
                ${renderEventMetadata(ev, 'text-xs kuri-text-secondary mb-3', { includeDeadline: regState.isOpen })}
                ${regState.isOpen && (ev.overview || (Array.isArray(ev.customSections) && ev.customSections.length)) ? `<div class="text-xs kuri-text-secondary mb-3">${renderEventOverview(ev.overview)}${renderEventCustomSections(ev)}</div>` : ''}
                ${regState.isOpen && (ev.prizeOrPerk || cap) ? `<div class="min-w-0 pt-2.5 border-t border-zinc-200 dark:border-zinc-800/80">
                  <div class="flex min-w-0 items-start justify-between gap-2 text-[11px] mb-1.5">
                    ${ev.prizeOrPerk ? `<span class="min-w-0 flex-1 break-words kuri-text-secondary font-medium">${escapeHtml(ev.prizeOrPerk)}</span>` : ''}
                    ${cap ? `<span class="shrink-0 font-mono kuri-text-primary">${count}/${cap}</span>` : ''}
                  </div>
                  ${cap ? `<div class="w-full h-1.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden"><div class="h-full bg-[#D20000] rounded-full" style="width: ${pct}%"></div></div>` : ''}
                </div>` : ''}
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

function renderMiniAppRunsView() {
  const runs = getOpenEvents().filter((e) => e.type === 'run');
  if (runs.length === 0) {
    return `<div class="space-y-4 fade-in">${renderEmptyMiniAppState('No Open Build Runs Yet', "You'll be notified via @KuriCreatives as soon as hackathon or sprint applications open.")}</div>`;
  }

  return `
    <div class="space-y-5 fade-in">
      <div class="kuri-surface border rounded-2xl p-4">
        <div class="flex items-center gap-2 text-[#D20000] dark:text-[#E10600] text-xs font-bold uppercase tracking-wider mb-1">
          <i data-lucide="terminal" class="w-4 h-4"></i>
          <span>Kuri Build Runs</span>
        </div>
        <h1 class="text-lg font-extrabold kuri-text-primary mb-1">Active Hackathons &amp; Sprints</h1>
        <p class="text-xs kuri-text-secondary leading-relaxed">Form an engineering squad, verify eligibility, and ship real software.</p>
      </div>

      ${runs
        .map(
          (run) => {
            const modules = getEventEnabledModules(run);
            return `
        <div class="kuri-card border rounded-2xl p-4 space-y-4">
          ${modules.poster && (run.posterUrl || run.bannerUrl) ? `<img src="${escapeHtml(run.posterUrl || run.bannerUrl)}" alt="${escapeHtml(run.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800" />` : ''}
          <div>
            ${modules.badge && getEventBadgeText(run) ? `<span class="inline-block px-2 py-0.5 rounded bg-[#D20000]/10 dark:bg-[#C80000]/20 border border-[#D20000]/30 text-[#D20000] dark:text-[#E10600] font-mono text-[10px] font-bold uppercase mb-1.5">${escapeHtml(getEventBadgeText(run))}</span>` : ''}
            <h2 class="text-base font-extrabold kuri-text-primary">${escapeHtml(run.title)}</h2>
          </div>
          ${renderEventMetadata(run, 'text-xs kuri-text-secondary')}
          ${run.prizeOrPerk ? `<div class="text-xs kuri-text-secondary">${escapeHtml(run.prizeOrPerk)}</div>` : ''}
          <div class="text-xs kuri-text-secondary">${renderEventOverview(run.overview)}${renderEventCustomSections(run)}</div>
          <button onclick="openEventDetail('${escapeHtml(run.id)}')" class="w-full py-3 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white font-bold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98]">
            <i data-lucide="users" class="w-4 h-4"></i>
            <span>${escapeHtml(run.ctaLabel || 'Open application')}</span>
          </button>
        </div>
      `;
          }
        )
        .join('')}

      <div class="kuri-surface border rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-bold uppercase tracking-wider kuri-text-primary">Have a Squad Invite Code?</h3>
          <span class="text-[10px] font-mono text-zinc-500">Format: KURI-XXX</span>
        </div>
        <div class="flex gap-2">
          <input id="quickSquadInput" type="text" placeholder="e.g. KURI-409" class="flex-1 kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-xs font-mono uppercase outline-none" />
          <button onclick="previewJoinSquad()" class="px-4 py-2.5 rounded-xl kuri-card border kuri-text-primary hover:opacity-85 text-xs font-bold transition active:scale-95">Join</button>
        </div>
      </div>
    </div>
  `;
}

function normalizeCustomQuestionOptions(rawOptions) {
  if (Array.isArray(rawOptions)) {
    return rawOptions.map((option) => String(option ?? '').trim()).filter(Boolean);
  }
  if (typeof rawOptions === 'string') {
    return rawOptions.split(',').map((option) => option.trim()).filter(Boolean);
  }
  return [];
}

function renderApplicationCustomFields(event, savedAnswers = {}) {
  const rawQuestions = Array.isArray(event?.customQuestions)
    ? event.customQuestions
    : Array.isArray(event?.custom_questions)
      ? event.custom_questions
      : [];
  const answers = savedAnswers && typeof savedAnswers === 'object' ? savedAnswers : {};
  return rawQuestions.map((rawQuestion, index) => {
    const question = rawQuestion && typeof rawQuestion === 'object' ? rawQuestion : { label: String(rawQuestion || '') };
    const rawId = question.id || `q_${index}`;
    const id = escapeHtml(rawId);
    const label = escapeHtml(question.label || 'Application question');
    const name = `customAnswer_${id}`;
    const controlId = `app_${String(rawId).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const requiredLabel = question.required ? '<span class="text-[#D20000]">*</span>' : '';
    const inputClass = 'mt-1 w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none';
    const qType = String(question.type || 'short_text').toLowerCase();
    const options = normalizeCustomQuestionOptions(question.options);
    const savedVal = answers[rawId];
    let control = '';
    if (qType === 'long_text' || qType === 'textarea') {
      control = `<textarea name="${name}" maxlength="5000" rows="4" placeholder="${escapeHtml(question.placeholder || '')}" ${question.required ? 'required' : ''} class="${inputClass} resize-y">${escapeHtml(savedVal ?? '')}</textarea>`;
    } else if (qType === 'number') {
      control = `<input name="${name}" type="number" step="1" value="${escapeHtml(savedVal ?? '')}" placeholder="${escapeHtml(question.placeholder || '')}" ${question.required ? 'required' : ''} class="${inputClass}" />`;
    } else if (qType === 'select' || qType === 'dropdown') {
      control = renderKuriSelect(controlId, savedVal ?? '', [
        { value: '', label: question.placeholder || 'Choose an option' },
        ...options.map((option) => ({ value: option, label: option })),
      ], { name, label: question.label || 'Choose an option', className: 'mt-1' });
    } else if (qType === 'multi_select') {
      const selectedSet = new Set(Array.isArray(savedVal) ? savedVal : []);
      control = `<div class="mt-2 flex flex-wrap gap-2">${options.map((option) => `
        <label class="inline-flex items-center gap-2 rounded-full kuri-card border px-3 py-2 text-xs kuri-text-primary cursor-pointer">
          <input type="checkbox" name="${name}" value="${escapeHtml(option)}" ${selectedSet.has(option) ? 'checked' : ''} class="accent-[#D20000]" />
          <span>${escapeHtml(option)}</span>
        </label>
      `).join('')}</div>`;
    } else if (qType === 'url' || qType === 'file_link') {
      control = `<input name="${name}" type="url" maxlength="1000" value="${escapeHtml(savedVal ?? '')}" placeholder="${escapeHtml(question.placeholder || 'https://')}" ${question.required ? 'required' : ''} class="${inputClass}" />`;
    } else if (qType === 'file_upload') {
      const existingUrl = typeof savedVal === 'string' && /^https?:\/\//i.test(savedVal) ? savedVal : '';
      const existingLabel = existingUrl ? decodeURIComponent(existingUrl.split('/').pop() || 'Uploaded file').replace(/^\w+-\d+-[a-z0-9]+-/, '') : '';
      control = `
        <div class="mt-1 space-y-2">
          <input type="hidden" name="${name}" value="${escapeHtml(existingUrl)}" data-file-upload-value="${id}" />
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.txt,.zip"
            onchange="handleApplicantFileUpload(this, '${id}', '${escapeHtml(event?.id || '')}')"
            class="block w-full text-xs kuri-text-secondary file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-zinc-300 dark:file:border-zinc-700 file:text-xs file:font-semibold file:kuri-card file:kuri-text-primary hover:file:opacity-85 cursor-pointer"
          />
          <div id="fileUploadStatus_${id}" class="text-[11px] kuri-text-secondary">
            ${existingUrl
              ? `<a href="${escapeHtml(existingUrl)}" target="_blank" rel="noopener noreferrer" class="text-[#D20000] dark:text-[#E10600] underline font-medium">Uploaded: ${escapeHtml(existingLabel || 'View file')}</a>`
              : 'Max 3 MB • PDF, image, Word doc, TXT, or ZIP'}
          </div>
        </div>
      `;
    } else {
      control = `<input name="${name}" type="text" maxlength="500" value="${escapeHtml(savedVal ?? '')}" placeholder="${escapeHtml(question.placeholder || '')}" ${question.required ? 'required' : ''} class="${inputClass}" />`;
    }
    return `<div><label class="block text-[11px] font-semibold kuri-text-secondary">${label} ${requiredLabel}</label>${question.helperText ? `<p class="text-[10px] kuri-text-secondary mt-1">${escapeHtml(question.helperText)}</p>` : ''}${control}</div>`;
  }).join('');
}

function getEventEligibilityRequirements(event) {
  if (!getEventEnabledModules(event).communityGate) {
    return { channels: [], rules: [], items: [] };
  }
  const legacyEligibility = Array.isArray(event.eligibility) ? event.eligibility : [];
  const normalizeRequirement = (requirement, type) => {
    const item = requirement && typeof requirement === 'object'
      ? requirement
      : { id: String(requirement), label: String(requirement) };
    const channelHandle = item.channelHandle
      || item.channel_handle
      || item.handle
      || (typeof requirement === 'string' && requirement.startsWith('@') ? requirement : undefined);
    const id = item.id
      || item.channelId
      || item.channel_id
      || item.chatId
      || item.chat_id
      || item.channel
      || item.key
      || item.value
      || channelHandle;
    return {
      ...item,
      id: id === undefined || id === null ? '' : String(id),
      label: item.label || channelHandle || String(id || ''),
      channelHandle,
      type,
    };
  };
  const channels = (Array.isArray(event.required_channels)
    ? event.required_channels
    : legacyEligibility.filter((rule) => rule.type === 'channel'))
    .map((channel) => normalizeRequirement(channel, 'channel'));
  const rules = (Array.isArray(event.eligibility_rules)
    ? event.eligibility_rules
    : legacyEligibility.filter((rule) => rule.type !== 'channel'))
    .map((rule) => normalizeRequirement(rule, 'toggle'));

  return { channels, rules, items: [...channels, ...rules] };
}

function isEligibilityChannelVerified(channel) {
  const verifiedChannels = appState.verifiedChannels;
  return verifiedChannels instanceof Set
    ? verifiedChannels.has(channel.id)
    : Boolean(verifiedChannels[channel.id]);
}

function renderMiniAppEventDetailView(eventId) {
  const ev = getEvents().find((e) => e.id === eventId);
  if (!ev) {
    return renderEmptyMiniAppState('Event Not Found', 'This event may have been closed or removed by the organizer.');
  }

  const existingPass = appState.passes.find((p) => p.eventId === eventId);
  const existingPassMode = existingPass?.passMode || ev.passMode || 'qr_entry';
  const existingPassUnlocked = existingPass
    && (existingPassMode === 'status_only' && existingPass.status === 'APPROVED'
      || ['APPROVED', 'CHECKED_IN'].includes(existingPass.status)
        && typeof existingPass.passCode === 'string'
        && existingPass.passCode.trim().length > 0);
  const eligibilityRequirements = getEventEligibilityRequirements(ev);
  const { channels, rules } = eligibilityRequirements;
  const hasEligibilityRequirements = channels.length > 0 || rules.length > 0;
  const modules = getEventEnabledModules(ev);
  const allPassed = channels.every(isEligibilityChannelVerified)
    && rules.every((rule) => Boolean(appState.eligibilityChecks[rule.id]));
  if (!hasEligibilityRequirements) appState.eligibilityUnlocked = true;

  const count = getEventApplicantCount(ev.id);
  const regState = getEventRegistrationState(ev);
  const cap = modules.capacity && Number.isFinite(Number(ev.capacity)) && Number(ev.capacity) > 0 ? Number(ev.capacity) : null;
  const campaignLabel = getEventBadgeText(ev) || getCampaignLabel(ev.campaignType) || 'EVENT';
  const roles = ['Frontend', 'Backend / Cloud', 'AI / ML', 'UI/UX', 'Product'];

  return `
    <div class="space-y-4 fade-in">
      <button onclick="handleTopLeftAction()" class="inline-flex items-center gap-1.5 text-xs font-semibold kuri-text-secondary hover:text-[#D20000] transition">
        <i data-lucide="arrow-left" class="w-4 h-4"></i>
        <span>Back to Feed</span>
      </button>

      <div class="kuri-card min-w-0 overflow-hidden border rounded-2xl p-4 space-y-3">
        <div class="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <div class="flex flex-wrap gap-1.5">
            ${modules.badge && getEventBadgeText(ev) ? `<span class="px-2.5 py-0.5 rounded-md bg-[#D20000]/10 dark:bg-[#C80000]/20 border border-[#D20000]/30 text-[#D20000] dark:text-[#E10600] text-[10px] font-bold uppercase tracking-wider">${escapeHtml(getEventBadgeText(ev))}</span>` : ''}
            ${!regState.isOpen ? `<span class="px-2.5 py-0.5 rounded-md kuri-surface border text-[10px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${escapeHtml(regState.statusLabel)}</span>` : ''}
            ${modules.category && ev.category ? `<span class="px-2.5 py-0.5 rounded-md kuri-surface border text-[10px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${escapeHtml(ev.category)}</span>` : ''}
          </div>
          ${cap ? `<span class="text-[11px] font-mono kuri-text-secondary">${count}/${cap} Registered</span>` : ''}
        </div>
        ${modules.poster && (ev.posterUrl || ev.bannerUrl) ? `<img src="${escapeHtml(ev.posterUrl || ev.bannerUrl)}" alt="${escapeHtml(ev.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800" />` : ''}
        <h1 class="min-w-0 break-words text-lg font-extrabold kuri-text-primary leading-snug">${escapeHtml(ev.title)}</h1>
        <div class="min-w-0 space-y-3 text-xs kuri-text-secondary leading-relaxed">${renderEventOverview(ev.overview)}${renderEventCustomSections(ev)}</div>
        ${renderEventMetadata(ev, 'text-xs kuri-text-secondary')}
        ${ev.prizeOrPerk ? `<div class="flex items-start gap-2.5 border-t border-zinc-200 dark:border-zinc-800 pt-2 text-xs kuri-text-secondary"><i data-lucide="award" class="w-4 h-4 text-[#D20000] shrink-0"></i><span>${escapeHtml(ev.prizeOrPerk)}</span></div>` : ''}
      </div>

      ${
        existingPass
          ? `
        <div class="kuri-surface border rounded-2xl p-4 space-y-3">
          <div class="flex items-center gap-2.5">
            <i data-lucide="${existingPass.status === 'REJECTED' ? 'circle-x' : 'clock-3'}" class="w-5 h-5 ${existingPass.status === 'REJECTED' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'} shrink-0"></i>
            <div>
              <div class="text-sm font-bold kuri-text-primary">${existingPass.status === 'REJECTED' ? 'Application Not Approved' : existingPassUnlocked ? 'Application Approved' : 'Application Under Review'}</div>
              <div class="text-xs kuri-text-secondary">${existingPass.status === 'REJECTED' ? 'This application was not approved by the organizer.' : existingPassUnlocked && existingPassMode === 'status_only' ? 'Your application approval is available in My Pass.' : existingPassUnlocked ? 'Your entry pass is available in My Pass.' : existingPassMode === 'status_only' ? 'Your application status will update after organizer review.' : 'Your QR entry pass will unlock once the organizer approves your application.'}</div>
            </div>
          </div>
          <button onclick="switchTab('passes')" class="w-full py-2.5 rounded-xl kuri-card border kuri-text-primary font-bold text-xs transition hover:opacity-85">View Application in My Pass</button>
        </div>
      `
          : !regState.isOpen
            ? `
        <div class="kuri-surface border rounded-2xl p-4 space-y-2.5">
          <div class="flex items-center gap-2.5">
            <i data-lucide="calendar-off" class="w-5 h-5 text-zinc-500 shrink-0"></i>
            <div>
              <div class="text-sm font-bold kuri-text-primary">${escapeHtml(regState.statusLabel)}</div>
              <div class="text-xs kuri-text-secondary">${escapeHtml(regState.reason)}</div>
            </div>
          </div>
        </div>
      `
            : `
        ${
          hasEligibilityRequirements
            ? `
        <div id="eligibilityGateCard" class="kuri-surface border ${allPassed ? 'border-emerald-500/60 dark:border-emerald-800/70' : ''} rounded-2xl p-4 space-y-3.5 transition">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i id="eligibilityGateIcon" data-lucide="shield-check" class="w-4 h-4 ${allPassed ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#D20000]'}"></i>
              <h2 class="text-xs font-extrabold uppercase tracking-wider kuri-text-primary">Step 1 • Eligibility Gate</h2>
            </div>
            <span id="eligibilityGateStatusBadge" class="text-[10px] font-mono px-2 py-0.5 rounded-full ${
              allPassed
                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60'
                : 'kuri-card kuri-text-secondary border'
            }">${allPassed ? 'ELIGIBLE' : 'REQUIRED'}</span>
          </div>

          <div class="space-y-2.5">
            ${
              eligibilityRequirements.items
                .map((rule) => {
                  if (rule.type === 'channel') {
                    const isVerified = isEligibilityChannelVerified(rule);
                    const isVerifying = Boolean(appState.verifyingChannels[rule.id]);
                    const handle = rule.channelHandle || '@KuriCreatives';
                    const url = rule.url || `https://t.me/${handle.replace(/^@/, '')}`;

                    return `
                        <div id="eligibility-channel-${escapeHtml(rule.id)}" class="${isVerified ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800/70' : 'kuri-card'} border rounded-xl p-3 space-y-2.5 transition">
                          <div class="flex items-start justify-between gap-2">
                            <span class="text-xs kuri-text-primary leading-snug">${escapeHtml(rule.label)}</span>
                            ${
                              isVerified
                                ? `<i data-lucide="check-circle-2" class="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"></i>`
                                : `<i data-lucide="lock" class="w-4 h-4 text-zinc-500 shrink-0 mt-0.5"></i>`
                            }
                          </div>
                          ${
                            isVerified
                              ? `
                            <div class="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                              <i data-lucide="check" class="w-3.5 h-3.5 shrink-0"></i>
                              <span>Verified ${escapeHtml(handle)} via Telegram API</span>
                            </div>
                          `
                              : `
                            <div class="grid grid-cols-2 gap-2">
                              <button type="button" onclick="openCommunityLink('${escapeHtml(url)}')" class="py-2 px-2.5 rounded-lg kuri-surface border kuri-text-primary text-[11px] font-semibold flex items-center justify-center gap-1.5 transition active:scale-[0.98]">
                                <i data-lucide="external-link" class="w-3.5 h-3.5 text-[#D20000]"></i>
                                <span>Open Channel / Group</span>
                              </button>
                              <button type="button" onclick="checkCommunityMembership('${escapeHtml(rule.id)}')" ${isVerifying ? 'disabled' : ''} class="py-2 px-2.5 rounded-lg bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] disabled:opacity-60 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition active:scale-[0.98]">
                                <i data-lucide="${isVerifying ? 'loader-2' : 'shield-check'}" class="w-3.5 h-3.5 ${isVerifying ? 'animate-spin' : ''}"></i>
                                <span>${isVerifying ? 'Checking...' : 'Check Membership'}</span>
                              </button>
                            </div>
                          `
                          }
                        </div>
                      `;
                  }

                  const checked = Boolean(appState.eligibilityChecks[rule.id]);
                  const safeRuleId = escapeHtml(rule.id);
                  return `
                        <label id="eligibility-rule-${safeRuleId}" for="eligibility-checkbox-${safeRuleId}" class="eligibility-rule-row kuri-card border rounded-xl p-3 select-none">
                          <span class="eligibility-rule-text text-xs kuri-text-primary leading-snug">${escapeHtml(rule.label)}</span>
                          <span class="eligibility-switch">
                            <input id="eligibility-checkbox-${safeRuleId}" type="checkbox" data-rule-id="${safeRuleId}" ${checked ? 'checked' : ''} onchange="toggleEligibilityRule('${safeRuleId}', this.checked)" class="eligibility-checkbox" />
                            <span class="toggle-track" aria-hidden="true">
                              <span class="toggle-thumb"></span>
                            </span>
                          </span>
                        </label>
                      `;
                })
                .join('')
            }
          </div>
        </div>
          `
            : ''
        }

        ${(() => {
          const savedDraft = getSavedApplicantDraft(ev.id);
          const draftVal = (key, fallback = '') => (savedDraft && savedDraft[key] !== undefined && savedDraft[key] !== null ? savedDraft[key] : fallback);
          const activeRole = draftVal('selectedRole', appState.selectedRole);
          const activeSquadMode = draftVal('squadMode', appState.squadMode);
          const pitchVal = draftVal('pitch', '');
          if (savedDraft?.selectedRole) appState.selectedRole = savedDraft.selectedRole;
          if (savedDraft?.squadMode) appState.squadMode = savedDraft.squadMode;
          return `
        <div id="step2ApplicationFormWrapper" class="${appState.eligibilityUnlocked || allPassed ? '' : 'hidden'}" style="padding-bottom: 96px;">
          <form id="applicantEventForm" oninput="scheduleApplicantDraftAutoSave('${escapeHtml(ev.id)}')" onchange="scheduleApplicantDraftAutoSave('${escapeHtml(ev.id)}')" onsubmit="submitApplication(event, '${escapeHtml(ev.id)}')" class="kuri-card border rounded-2xl p-4 space-y-4 fade-in">
            <div class="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div class="flex items-center gap-2">
                <i data-lucide="file-text" class="w-4 h-4 text-[#D20000]"></i>
                <h2 class="text-xs font-extrabold uppercase tracking-wider kuri-text-primary">${escapeHtml(campaignLabel)} APPLICATION</h2>
              </div>
              <span class="text-[10px] font-mono kuri-text-secondary">TG ID ${escapeHtml(appState.profile.tgId)}</span>
            </div>

            <div class="grid grid-cols-1 gap-3">
              <div>
                <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Full Name</label>
                <input type="text" id="appFullName" required value="${escapeHtml(draftVal('fullName', appState.profile.fullName))}" placeholder="e.g. Abebe Kebede" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-xs outline-none" />
              </div>
              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Telegram Handle</label>
                  <input type="text" id="appHandle" required value="${escapeHtml(draftVal('handle', appState.profile.handle))}" placeholder="e.g. @username" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-xs font-mono outline-none" />
                </div>
                <div>
                  <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Phone (+251)</label>
                  <input type="tel" id="appPhone" required value="${escapeHtml(draftVal('phone', appState.profile.phone))}" placeholder="e.g. +251 9XX XXX XXX" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-xs font-mono outline-none" />
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">University / Organization</label>
                <input type="text" id="appOrg" required value="${escapeHtml(draftVal('organization', appState.profile.organization))}" placeholder="e.g. University, Company, or Independent" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-xs outline-none" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold kuri-text-secondary mb-1.5">Primary Builder Role</label>
                <div class="flex flex-wrap gap-1.5">
                  ${roles
                    .map((r) => {
                      const isSel = activeRole === r;
                      return `<button type="button" onclick="selectAppRole('${r}')" class="px-3 py-1.5 rounded-lg text-xs font-semibold transition ${isSel ? 'bg-[#D20000] text-white' : 'kuri-surface border kuri-text-secondary hover:opacity-85'}">${r}</button>`;
                    })
                    .join('')}
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">GitHub or Portfolio URL</label>
                <input type="url" id="appGithub" required value="${escapeHtml(draftVal('github', appState.profile.github))}" placeholder="e.g. https://github.com/username" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-xs font-mono outline-none" />
              </div>
              ${renderApplicationCustomFields(ev, savedDraft?.answers)}
              ${
                ev.type === 'run'
                  ? `
                <div class="kuri-surface border rounded-xl p-3 space-y-2.5">
                  <label class="block text-[11px] font-bold uppercase tracking-wider kuri-text-primary">Squad Participation</label>
                  <div class="grid grid-cols-3 gap-1.5">
                    ${['Solo', 'Create Squad', 'Join Squad']
                      .map(
                        (mode) => `<button type="button" onclick="setSquadMode('${mode}')" class="py-2 px-2 rounded-lg text-[11px] font-semibold transition ${activeSquadMode === mode ? 'bg-zinc-900 text-white dark:bg-white dark:text-black' : 'kuri-card border kuri-text-secondary'}">${mode}</button>`
                      )
                      .join('')}
                  </div>
                  ${
                    activeSquadMode === 'Create Squad'
                      ? `<div class="flex items-center justify-between kuri-card border rounded-lg px-3 py-2"><span class="text-[11px] kuri-text-secondary">Your Invite Code:</span><span class="font-mono text-xs font-bold text-[#D20000] dark:text-[#E10600]">${escapeHtml(appState.generatedSquadCode)}</span></div>`
                      : ''
                  }
                  ${
                    activeSquadMode === 'Join Squad'
                      ? `<input type="text" id="squadCodeField" required value="${escapeHtml(draftVal('squadCode', ''))}" placeholder="Enter Squad Code (e.g. KURI-409)" class="w-full kuri-input border focus:border-[#D20000] rounded-lg px-3 py-2 text-xs font-mono uppercase outline-none" />`
                      : ''
                  }
                </div>
              `
                  : ''
              }
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-[11px] font-semibold kuri-text-secondary">What do you want to build or learn?</label>
                  <span id="pitchCounter" class="text-[10px] font-mono text-zinc-500">${pitchVal.length}/200</span>
                </div>
                <textarea id="appPitch" maxlength="200" rows="2" oninput="updatePitchCounter()" placeholder="Share what you are building or hoping to learn..." class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2 text-xs outline-none resize-none">${escapeHtml(pitchVal)}</textarea>
              </div>
            </div>

            ${(ev.priorityConfig?.enabled || ev.priority_config?.enabled) ? (() => {
              const rawLabel = (ev.priorityConfig?.label || ev.priority_config?.label || '').trim();
              const memberLabel = escapeHtml(!rawLabel || rawLabel.toLowerCase() === 'priority member' ? 'Partner Club' : rawLabel);
              return `
                <div id="priorityCheckCard" class="kuri-surface border rounded-xl p-3.5 space-y-2.5">
                  <div>
                    <div class="text-xs font-bold kuri-text-primary">Verify you are a member of ${memberLabel} <span class="text-[#D20000]">*</span></div>
                    <p class="text-[11px] kuri-text-secondary mt-0.5">Verifying your membership may increase your acceptance rate.</p>
                  </div>
                  <div class="flex gap-2 min-w-0">
                    <input id="priorityCheckInput" type="text" maxlength="160" value="${escapeHtml(draftVal('priorityCheckInput', ''))}" placeholder="Email, phone, or @handle" class="min-w-0 w-full flex-1 kuri-input border rounded-xl px-3 py-2 text-base sm:text-xs" />
                    <button id="priorityCheckBtn" type="button" onclick="handleApplicantPriorityCheck('${escapeHtml(ev.id)}')" class="shrink-0 min-h-[40px] px-4 rounded-xl kuri-card border text-xs font-bold kuri-text-primary hover:opacity-85 transition">Check</button>
                  </div>
                  <p id="priorityCheckResult" class="hidden text-xs font-medium"></p>
                </div>
              `;
            })() : ''}

            <button type="submit" class="w-full py-3.5 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] disabled:opacity-60 disabled:cursor-not-allowed text-white font-extrabold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-lg shadow-red-950/30">
              <i data-lucide="check-circle" class="w-4 h-4"></i>
              <span>${escapeHtml(ev.ctaLabel || 'Apply Now')}</span>
            </button>
          </form>
        </div>
        `;
        })()}
      `
      }
    </div>
  `;
}

function renderMiniAppPassesView() {
  if (appState.passes.length === 0) {
    return `
      <div class="kuri-card border rounded-2xl p-8 text-center space-y-4 fade-in mt-6">
        <div class="w-12 h-12 rounded-2xl kuri-surface border flex items-center justify-center mx-auto kuri-text-secondary">
          <i data-lucide="ticket" class="w-6 h-6"></i>
        </div>
        <div>
          <h2 class="text-base font-bold kuri-text-primary mb-1">No Applications Yet</h2>
          <p class="text-xs kuri-text-secondary">Your applications and approved entry passes will appear here.</p>
        </div>
        <button onclick="switchTab('events')" class="px-5 py-2.5 rounded-xl bg-[#D20000] text-white text-xs font-bold">Browse Events</button>
      </div>
    `;
  }

  return `
    <div class="space-y-5 fade-in">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-base font-extrabold kuri-text-primary">My Applications &amp; Passes</h1>
          <p class="text-xs kuri-text-secondary">Entry QR passes unlock after organizer approval.</p>
        </div>
        <span class="px-2.5 py-1 rounded-full kuri-surface border font-mono text-[11px] kuri-text-primary">${appState.passes.length} Total</span>
      </div>

      ${appState.passes
        .map((pass, idx) => {
          const passCampaign = getEvents().find((event) => event.id === pass.eventId);
          const passMode = pass.passMode || passCampaign?.passMode || 'qr_entry';
          const passUnlocked =
            passMode === 'status_only' && pass.status === 'APPROVED'
            || ['APPROVED', 'CHECKED_IN'].includes(pass.status)
              && typeof pass.passCode === 'string'
              && pass.passCode.trim().length > 0;
          if (pass.status === 'REJECTED') {
            return `
        <section class="kuri-card border border-red-200 dark:border-red-900/70 rounded-2xl p-5 space-y-3" aria-label="Application not approved">
          <div class="flex items-start gap-3">
            <i data-lucide="circle-x" class="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5"></i>
            <div class="min-w-0">
              <h2 class="text-sm font-bold kuri-text-primary">Application Not Approved</h2>
              <p class="text-sm font-semibold kuri-text-primary mt-1">${escapeHtml(pass.eventTitle)}</p>
              <p class="text-xs kuri-text-secondary mt-2">The organizer did not approve this application. No entry pass is available.</p>
            </div>
          </div>
        </section>
      `;
          }
          if (!passUnlocked) {
            if (pass.status === 'PENDING') {
              const submitted = new Date(pass.createdAt || '');
              const submittedLabel = Number.isNaN(submitted.getTime())
                ? 'Submission timestamp unavailable'
                : submitted.toLocaleString();
              return `
        <section class="kuri-card border border-amber-200 dark:border-amber-900/70 rounded-2xl p-5 space-y-3" aria-label="Application under review">
          <div class="flex items-start gap-3">
            <i data-lucide="clock-3" class="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"></i>
            <div class="min-w-0">
              <h2 class="text-sm font-bold kuri-text-primary">Application Under Review</h2>
              <p class="text-sm font-semibold kuri-text-primary mt-1">${escapeHtml(pass.eventTitle)}</p>
              <p class="text-[11px] kuri-text-secondary mt-1">Submitted ${escapeHtml(submittedLabel)}</p>
              <p class="text-xs kuri-text-secondary mt-2">${
                pass.passMode === 'digital_badge'
                  ? 'Your official acceptance credential will unlock after organizer approval.'
                  : pass.passMode === 'status_only'
                    ? 'Your application status will update after organizer review.'
                    : 'Your QR entry pass will unlock once the organizer approves your application.'
              }</p>
            </div>
          </div>
        </section>
      `;
            }
            return `
        <section class="kuri-card border rounded-2xl p-5 space-y-3" aria-label="Pass unavailable">
          <div class="flex items-start gap-3">
            <i data-lucide="ticket" class="w-5 h-5 kuri-text-secondary shrink-0 mt-0.5"></i>
            <div class="min-w-0">
              <h2 class="text-sm font-bold kuri-text-primary">Pass Not Available</h2>
              <p class="text-sm font-semibold kuri-text-primary mt-1">${escapeHtml(pass.eventTitle)}</p>
              <p class="text-xs kuri-text-secondary mt-2">A QR entry pass is only available after organizer approval.</p>
            </div>
          </div>
        </section>
      `;
          }
      if (passMode === 'digital_badge') {
        const answers = getApplicationAnswerEntries(pass);
        const track = answers.find(({ question }) => /track|role/i.test(question.label || ''))?.value;
        const trackLabel = (Array.isArray(track) ? track.join(', ') : track) || pass.role;
        return `
        <section class="kuri-card border border-emerald-300 dark:border-emerald-800 rounded-2xl overflow-hidden" aria-label="Official acceptance credential">
      <div class="h-1.5 bg-emerald-600"></div>
      <div class="p-5 space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-[10px] font-mono uppercase tracking-wider kuri-text-secondary">Kuri Creatives &amp; Events</div>
            <h2 class="mt-1 text-base font-extrabold kuri-text-primary">Official Acceptance Credential</h2>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-bold">VERIFIED</span>
        </div>
        <div class="kuri-surface border rounded-xl p-4 space-y-2">
          <div><div class="text-[10px] uppercase text-zinc-500">Campaign</div><div class="text-sm font-bold kuri-text-primary">${escapeHtml(pass.eventTitle)}</div></div>
          <div><div class="text-[10px] uppercase text-zinc-500">Accepted Applicant</div><div class="text-sm font-semibold kuri-text-primary">${escapeHtml(pass.attendeeName)}</div></div>
          ${trackLabel ? `<div><div class="text-[10px] uppercase text-zinc-500">Approved Track / Role</div><div class="text-sm font-semibold kuri-text-primary">${escapeHtml(trackLabel)}</div></div>` : ''}
          <div><div class="text-[10px] uppercase text-zinc-500">Credential ID</div><div class="font-mono text-sm font-bold text-[#D20000] dark:text-[#E10600]">${escapeHtml(pass.passCode)}</div></div>
        </div>
      </div>
        </section>
      `;
      }
      if (passMode === 'status_only') {
        return `
        <section class="kuri-card border border-emerald-300 dark:border-emerald-800 rounded-2xl p-5 space-y-3" aria-label="Application approved">
      <div class="flex items-center gap-3">
        <i data-lucide="badge-check" class="w-6 h-6 text-emerald-600 dark:text-emerald-400"></i>
        <div><h2 class="text-sm font-bold kuri-text-primary">Application Approved</h2><p class="text-xs kuri-text-secondary">${escapeHtml(pass.eventTitle)}</p></div>
      </div>
      <p class="text-xs kuri-text-secondary">Your application has been approved. This campaign uses status confirmation only; no QR pass is required.</p>
        </section>
      `;
      }
          return `
        <div class="kuri-card border rounded-3xl overflow-hidden shadow-md dark:shadow-xl">
          <div class="h-2 bg-gradient-to-r from-[#D20000] via-[#E10600] to-[#8a0000]"></div>
          <div class="p-5 space-y-4">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-[10px] font-mono kuri-text-secondary uppercase tracking-wider mb-1">KURI CREATIVES &amp; EVENTS</div>
                <h2 class="text-base font-extrabold kuri-text-primary leading-snug">${escapeHtml(pass.eventTitle)}</h2>
              </div>
              <span class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 ${
                pass.status === 'CHECKED_IN'
                  ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                  : pass.status === 'APPROVED'
                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70'
                    : 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70'
              }">${escapeHtml(pass.status)}</span>
            </div>

            <div class="grid grid-cols-2 gap-3 text-xs pt-1">
              <div>
                <div class="text-[10px] text-zinc-500 uppercase">Attendee</div>
                <div class="font-bold kuri-text-primary truncate">${escapeHtml(pass.attendeeName)}</div>
                <div class="text-[11px] font-mono kuri-text-secondary">${escapeHtml(pass.handle)}</div>
              </div>
              <div>
                <div class="text-[10px] text-zinc-500 uppercase">Track / Role</div>
                <div class="font-bold kuri-text-primary">${escapeHtml(pass.role)}</div>
                ${
                  pass.squadCode
                    ? `<div class="text-[11px] font-mono text-[#D20000] dark:text-[#E10600]">Squad: ${escapeHtml(pass.squadCode)}</div>`
                    : `<div class="text-[11px] font-mono kuri-text-secondary">Individual Pass</div>`
                }
              </div>
            </div>

            <div class="space-y-1 text-xs kuri-text-secondary kuri-surface rounded-xl p-3 border">
              <div class="flex items-center gap-2"><i data-lucide="calendar" class="w-3.5 h-3.5 text-[#D20000]"></i><span>${escapeHtml(pass.dateDisplay)}</span></div>
              <div class="flex items-center gap-2"><i data-lucide="map-pin" class="w-3.5 h-3.5 text-zinc-500"></i><span class="truncate">${escapeHtml(pass.venue)}</span></div>
            </div>

            <div class="ticket-divider my-2"></div>

            <div class="pt-2 flex flex-col items-center text-center">
              <div class="bg-white p-3 rounded-2xl border border-zinc-200 dark:border-transparent shadow-inner mb-2.5">
                <div id="qr-container-${idx}" class="qr-wrapper w-[132px] h-[132px]"></div>
              </div>
              <div class="font-mono text-xs font-bold kuri-text-primary tracking-wider">${escapeHtml(pass.passCode)}</div>
              <div class="text-[10px] text-zinc-500 mt-0.5">Entry Pass Code</div>
            </div>

            <div class="grid grid-cols-2 gap-2 pt-1">
              <button onclick="copyPassCode('${escapeHtml(pass.passCode)}')" class="py-2.5 px-3 rounded-xl kuri-surface border text-xs font-semibold kuri-text-primary flex items-center justify-center gap-1.5 transition active:scale-95 hover:opacity-85">
                <i data-lucide="copy" class="w-3.5 h-3.5"></i>
                <span>Copy Pass Code</span>
              </button>
              <button onclick="sharePassInvite('${escapeHtml(pass.eventTitle)}')" class="py-2.5 px-3 rounded-xl kuri-surface border text-xs font-semibold kuri-text-primary flex items-center justify-center gap-1.5 transition active:scale-95 hover:opacity-85">
                <i data-lucide="share-2" class="w-3.5 h-3.5"></i>
                <span>Share in TG</span>
              </button>
            </div>
          </div>
        </div>
      `;
        })
        .join('')}
    </div>
  `;
}

function renderMiniAppProfileView() {
  const displayName = appState.profile.fullName || `${appState.tgUser?.first_name || 'Guest'} ${appState.tgUser?.last_name || 'Builder'}`.trim();
  const displayHandle = appState.profile.handle || (appState.tgUser?.username ? `@${appState.tgUser.username}` : '@guest_builder');
  const initials =
    displayName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'GB';

  return `
    <div class="space-y-5 fade-in">
      <div class="kuri-card border rounded-2xl p-4 flex items-center gap-3.5">
        <div class="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#D20000] to-zinc-900 border border-red-500/30 flex items-center justify-center text-lg font-extrabold text-white shrink-0 overflow-hidden">
          ${
            appState.profile.photoUrl
              ? `<img src="${escapeHtml(appState.profile.photoUrl)}" alt="${escapeHtml(displayName)}" class="w-full h-full object-cover" />`
              : initials
          }
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <h1 class="text-base font-extrabold kuri-text-primary truncate">${escapeHtml(displayName)}</h1>
            <i data-lucide="badge-check" class="w-4 h-4 text-[#D20000] dark:text-[#E10600] shrink-0"></i>
          </div>
          <div class="text-xs font-mono kuri-text-secondary">${escapeHtml(displayHandle)} • ID ${escapeHtml(appState.profile.tgId)}</div>
          <div class="text-[11px] text-zinc-500 mt-0.5 truncate">${escapeHtml(appState.profile.organization || 'Set your organization below')}</div>
        </div>
      </div>

      <form onsubmit="saveBuilderProfile(event)" class="kuri-surface border rounded-2xl p-4 space-y-3.5">
        <div class="flex items-center justify-between">
          <h2 class="text-xs font-extrabold uppercase tracking-wider kuri-text-primary">Saved Builder Profile</h2>
          <span class="text-[10px] font-mono text-zinc-500">1-Tap Autofill</span>
        </div>

        <div class="space-y-3">
          <div>
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Full Name</label>
            <input type="text" id="profName" value="${escapeHtml(appState.profile.fullName)}" placeholder="e.g. Abebe Kebede" required class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2 text-xs outline-none" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">University / Organization</label>
            <input type="text" id="profOrg" value="${escapeHtml(appState.profile.organization)}" placeholder="e.g. University, Company, or Independent" required class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2 text-xs outline-none" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">GitHub / Portfolio URL</label>
            <input type="url" id="profGithub" value="${escapeHtml(appState.profile.github)}" placeholder="e.g. https://github.com/username" required class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2 text-xs font-mono outline-none" />
          </div>
        </div>

        <button type="submit" class="w-full py-2.5 rounded-xl kuri-card border kuri-text-primary hover:opacity-85 text-xs font-bold transition active:scale-95">Save Profile Defaults</button>
      </form>
    </div>
  `;
}

function syncMiniAppHeader() {
  const displayName = appState.profile.fullName || `${appState.tgUser?.first_name || 'Guest'} ${appState.tgUser?.last_name || 'Builder'}`.trim();
  const displayHandle = appState.profile.handle || (appState.tgUser?.username ? `@${appState.tgUser.username}` : '@guest_builder');
  const firstName = displayName.split(' ')[0] || 'Guest';
  const initials =
    displayName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'GB';

  const nameEl = document.getElementById('headerUserName');
  const handleEl = document.getElementById('headerUserHandle');
  const avatarEl = document.getElementById('headerAvatar');

  if (nameEl) nameEl.textContent = firstName;
  if (handleEl) handleEl.textContent = displayHandle;
  if (avatarEl) {
    if (appState.profile.photoUrl) {
      avatarEl.innerHTML = `<img src="${escapeHtml(appState.profile.photoUrl)}" alt="${escapeHtml(firstName)}" class="w-full h-full object-cover" />`;
    } else {
      avatarEl.textContent = initials;
    }
  }
}

function updatePassBadge() {
  const badge = document.getElementById('passBadgeCount');
  if (!badge) return;
  if (appState.passes.length > 0) {
    badge.textContent = appState.passes.length;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

function updateChromeButtons() {
  if (appState.isTelegramEnv) showBackButton(handleTopLeftAction);

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const isCurrent = !appState.activeEventId && btn.dataset.tab === appState.activeTab;
    btn.classList.toggle('text-[#D20000]', isCurrent);
    btn.classList.toggle('text-zinc-500', !isCurrent);
  });
}

function generateAllPassQRs() {
  appState.passes.forEach((pass, idx) => {
    if (
      !['APPROVED', 'CHECKED_IN'].includes(pass.status)
      || typeof pass.passCode !== 'string'
      || !pass.passCode.trim()
    ) return;
    const container = document.getElementById(`qr-container-${idx}`);
    if (container && window.QRCode) {
      container.innerHTML = '';
      const payload = JSON.stringify({
        passCode: pass.passCode,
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

function updateMiniAppCountdown() {
  const container = document.getElementById('heroCountdown');
  const daysEl = document.getElementById('cd-days');
  if (!container || !daysEl) return;

  const iso = container.getAttribute('data-target-iso');
  const target = iso ? new Date(iso).getTime() : NaN;
  if (Number.isNaN(target)) return;

  const diff = Math.max(0, target - Date.now());
  daysEl.textContent = String(Math.floor(diff / 86400000)).padStart(2, '0');
  const hoursEl = document.getElementById('cd-hours');
  const minsEl = document.getElementById('cd-mins');
  const secsEl = document.getElementById('cd-secs');
  if (hoursEl) hoursEl.textContent = String(Math.floor((diff / 3600000) % 24)).padStart(2, '0');
  if (minsEl) minsEl.textContent = String(Math.floor((diff / 60000) % 60)).padStart(2, '0');
  if (secsEl) secsEl.textContent = String(Math.floor((diff / 1000) % 60)).padStart(2, '0');
}

function renderMiniApp() {
  const viewport = document.getElementById('mainViewport');
  if (!viewport) return;

  appState.passes = getUserPasses(appState.profile.tgId);
  updatePassBadge();

  if (appState.activeEventId) {
    viewport.innerHTML = renderMiniAppEventDetailView(appState.activeEventId);
  } else if (appState.activeTab === 'events') {
    viewport.innerHTML = renderMiniAppEventsView();
  } else if (appState.activeTab === 'runs') {
    viewport.innerHTML = renderMiniAppRunsView();
  } else if (appState.activeTab === 'passes') {
    viewport.innerHTML = renderMiniAppPassesView();
  } else if (appState.activeTab === 'profile') {
    viewport.innerHTML = renderMiniAppProfileView();
  }

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
  if (appState.activeTab === 'passes' && !appState.activeEventId) {
    generateAllPassQRs();
  }
  enhanceAdminSelects(viewport);
  updateMiniAppCountdown();
}

function switchTab(tabName) {
  if (appState.activeTab !== tabName || appState.activeEventId) {
    hapticImpact('light');
  }
  appState.activeTab = tabName;
  appState.activeEventId = null;
  updateChromeButtons();
  renderMiniApp();
  const viewport = document.getElementById('mainViewport');
  if (viewport) viewport.scrollTop = 0;
}

function setActiveEventDetail(ev) {
  appState.activeEventId = ev.id;
  appState.eligibilityChecks = {};
  const { channels, rules } = getEventEligibilityRequirements(ev);
  appState.eligibilityUnlocked = channels.length === 0 && rules.length === 0;
  appState.selectedRole = appState.profile.role || 'Backend / Cloud';
  appState.squadMode = ev.type === 'run' ? 'Create Squad' : 'Solo';
  appState.generatedSquadCode = 'KURI-' + Math.floor(100 + Math.random() * 900);
}

function openEventDetail(eventId) {
  const ev = getEvents().find((e) => e.id === eventId);
  if (!ev) return;

  hapticImpact('light');
  setActiveEventDetail(ev);

  updateChromeButtons();
  renderMiniApp();
  const viewport = document.getElementById('mainViewport');
  if (viewport) viewport.scrollTop = 0;
}

function handleTopLeftAction() {
  hapticImpact('light');
  if (appState.activeEventId) {
    appState.activeEventId = null;
    updateChromeButtons();
    renderMiniApp();
  } else if (!closeMiniApp()) {
    showToast('Telegram Mini App minimized');
  }
}

function handleAppBack() {
  if (appState.activeEventId) {
    handleTopLeftAction();
    return;
  }

  hapticImpact('light');
  if (appState.isTelegramEnv && closeMiniApp()) return;
  if (window.history.length > 1) {
    window.history.back();
    return;
  }
  window.location.assign('index.html');
}

function setFilter(filter) {
  hapticImpact('light');
  appState.selectedFilter = filter;
  renderMiniApp();
}

function previewJoinSquad() {
  const val = document.getElementById('quickSquadInput')?.value.trim().toUpperCase();
  if (!val || val.length < 4) {
    hapticNotification('error');
    showToast('Enter a valid squad code');
    return;
  }
  const openRun = getOpenEvents().find((e) => e.type === 'run');
  if (!openRun) {
    hapticNotification('error');
    showToast('No open hackathon runs right now');
    return;
  }
  openEventDetail(openRun.id);
  appState.squadMode = 'Join Squad';
  setTimeout(() => {
    const joinInput = document.getElementById('squadCodeField');
    if (joinInput) joinInput.value = val;
  }, 50);
  showToast(`Squad ${val} ready — verify eligibility to join`);
}

function openCommunityLink(url) {
  hapticImpact('light');
  openTelegramLink(url);
}

async function checkCommunityMembership(ruleId) {
  hapticImpact('light');
  const ev = getEvents().find((e) => e.id === appState.activeEventId);
  const rule = ev
    ? getEventEligibilityRequirements(ev).channels.find((channel) => channel.id === String(ruleId))
    : null;
  if (!rule) return;

  const chatId = rule.channelHandle || rule.chatId || '@KuriCreatives';
  const initData = getInitData();

  if (!initData) {
    hapticNotification('error');
    showToast('Open inside Telegram to verify membership');
    return;
  }

  appState.verifyingChannels[ruleId] = true;
  renderMiniApp();

  try {
    const res = await fetch('/api/verify_membership', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
      body: JSON.stringify({ chat_id: chatId }),
    });

    const data = await res.json();
    if (res.ok && data.verified === true) {
      appState.verifiedChannels[ruleId] = true;
      saveUserVerified(appState.profile.tgId, appState.verifiedChannels);
      hapticNotification('success');
      showToast(`Verified ${chatId} membership`);
    } else {
      hapticNotification('error');
      showToast(data.error || `Please join ${chatId} first, then re-check`);
    }
  } catch (error) {
    hapticNotification('error');
    showToast(error.message || 'Verification server unreachable. Try again.');
  } finally {
    appState.verifyingChannels[ruleId] = false;
    renderMiniApp();
    const ev = getEvents().find((item) => item.id === appState.activeEventId);
    if (ev && syncEligibilityGateStatus(ev)) {
      document.getElementById('step2ApplicationFormWrapper')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

function syncEligibilityGateStatus(ev) {
  if (!ev) return false;
  const { channels, rules } = getEventEligibilityRequirements(ev);
  const allPassed = channels.every(isEligibilityChannelVerified)
    && rules.every((rule) => {
      const checkbox = document.getElementById(`eligibility-checkbox-${rule.id}`);
      const isChecked = checkbox ? checkbox.checked : Boolean(appState.eligibilityChecks[rule.id]);
      appState.eligibilityChecks[rule.id] = isChecked;
      return isChecked;
    });

  const card = document.getElementById('eligibilityGateCard');
  const badge = document.getElementById('eligibilityGateStatusBadge');
  const icon = document.getElementById('eligibilityGateIcon');
  if (card) {
    card.classList.toggle('border-emerald-500/60', allPassed);
    card.classList.toggle('dark:border-emerald-800/70', allPassed);
  }
  if (badge) {
    badge.textContent = allPassed ? 'ELIGIBLE' : 'REQUIRED';
    badge.className = `text-[10px] font-mono px-2 py-0.5 rounded-full ${
      allPassed
        ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60'
        : 'kuri-card kuri-text-secondary border'
    }`;
  }
  if (icon) {
    icon.classList.toggle('text-emerald-600', allPassed);
    icon.classList.toggle('dark:text-emerald-400', allPassed);
    icon.classList.toggle('text-[#D20000]', !allPassed);
  }
  return allPassed;
}

function toggleEligibilityRule(ruleId, explicitChecked) {
  hapticImpact('light');
  const checkbox = document.getElementById(`eligibility-checkbox-${ruleId}`);
  const isChecked = typeof explicitChecked === 'boolean'
    ? explicitChecked
    : (checkbox ? checkbox.checked : !appState.eligibilityChecks[ruleId]);
  appState.eligibilityChecks[ruleId] = isChecked;
  if (checkbox && checkbox.checked !== isChecked) {
    checkbox.checked = isChecked;
  }
  const ruleRow = document.getElementById(`eligibility-rule-${ruleId}`);
  if (isChecked && ruleRow) ruleRow.classList.remove('eligibility-missing');

  const ev = getEvents().find((item) => item.id === appState.activeEventId);
  const allPassed = syncEligibilityGateStatus(ev);
  const step2Wrapper = document.getElementById('step2ApplicationFormWrapper');
  if (allPassed) {
    appState.eligibilityUnlocked = true;
    if (step2Wrapper) {
      step2Wrapper.classList.remove('hidden');
      step2Wrapper.style.display = 'block';
      step2Wrapper.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      renderMiniApp();
    }
  } else if (step2Wrapper && !appState.eligibilityUnlocked) {
    step2Wrapper.classList.add('hidden');
  }
}

function unlockApplicationForm() {
  hapticImpact('medium');
  appState.eligibilityUnlocked = true;
  renderMiniApp();
}

function selectAppRole(role) {
  hapticImpact('light');
  appState.selectedRole = role;
  renderMiniApp();
}

function setSquadMode(mode) {
  hapticImpact('light');
  appState.squadMode = mode;
  renderMiniApp();
}

function updatePitchCounter() {
  const el = document.getElementById('appPitch');
  const counter = document.getElementById('pitchCounter');
  if (el && counter) {
    counter.textContent = `${el.value.length}/200`;
  }
}

const APPLICANT_DRAFT_STORAGE_KEY = 'kuri_applicant_form_drafts_v1';
let applicantDraftTimer = null;

function getApplicantDraftMap() {
  try {
    const raw = localStorage.getItem(APPLICANT_DRAFT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getApplicantDraftKey(eventId) {
  return `${appState.profile?.tgId || 'anon'}:${eventId}`;
}

function getSavedApplicantDraft(eventId) {
  if (!eventId) return null;
  return getApplicantDraftMap()[getApplicantDraftKey(eventId)] || null;
}

function clearSavedApplicantDraft(eventId) {
  if (!eventId) return;
  try {
    const map = getApplicantDraftMap();
    delete map[getApplicantDraftKey(eventId)];
    localStorage.setItem(APPLICANT_DRAFT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

function saveApplicantDraft(eventId) {
  const form = document.getElementById('applicantEventForm');
  const ev = getEvents().find((item) => item.id === eventId);
  if (!form || !ev) return;

  const formData = new FormData(form);
  const answers = {};
  for (const question of Array.isArray(ev.customQuestions) ? ev.customQuestions : []) {
    const name = `customAnswer_${question.id}`;
    if (question.type === 'multi_select') {
      answers[question.id] = formData.getAll(name);
    } else {
      answers[question.id] = String(formData.get(name) || '');
    }
  }

  const payload = {
    fullName: document.getElementById('appFullName')?.value || '',
    handle: document.getElementById('appHandle')?.value || '',
    phone: document.getElementById('appPhone')?.value || '',
    organization: document.getElementById('appOrg')?.value || '',
    github: document.getElementById('appGithub')?.value || '',
    pitch: document.getElementById('appPitch')?.value || '',
    squadCode: document.getElementById('squadCodeField')?.value || '',
    priorityCheckInput: document.getElementById('priorityCheckInput')?.value || '',
    priorityChecked: Boolean(appState.priorityCheckedEvents?.has(eventId)),
    selectedRole: appState.selectedRole,
    squadMode: appState.squadMode,
    answers,
    updatedAt: new Date().toISOString(),
  };

  try {
    const map = getApplicantDraftMap();
    map[getApplicantDraftKey(eventId)] = payload;
    localStorage.setItem(APPLICANT_DRAFT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function scheduleApplicantDraftAutoSave(eventId) {
  const targetEventId = eventId || appState.activeEventId;
  if (!targetEventId) return;
  clearTimeout(applicantDraftTimer);
  applicantDraftTimer = setTimeout(() => saveApplicantDraft(targetEventId), 250);
}

async function handleApplicantPriorityCheck(eventId) {
  const input = document.getElementById('priorityCheckInput');
  const resultEl = document.getElementById('priorityCheckResult');
  const btn = document.getElementById('priorityCheckBtn');
  const fallback = document.getElementById('appPhone')?.value.trim() || document.getElementById('appHandle')?.value.trim() || '';
  const identifier = (input?.value || '').trim() || fallback;
  if (!identifier) {
    if (resultEl) {
      resultEl.textContent = 'Enter your email, phone, or @handle to check.';
      resultEl.className = 'text-xs font-medium text-amber-600 dark:text-amber-400';
      resultEl.classList.remove('hidden');
    }
    input?.focus();
    return;
  }
  if (input && !input.value.trim()) input.value = identifier;
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Checking...';
  }
  try {
    const res = await checkEventPriorityMembership(eventId, identifier);
    if (!appState.priorityCheckedEvents) appState.priorityCheckedEvents = new Set();
    appState.priorityCheckedEvents.add(eventId);
    scheduleApplicantDraftAutoSave(eventId);
    const rawLabel = (res?.label || '').trim();
    const label = !rawLabel || rawLabel.toLowerCase() === 'priority member' ? 'membership' : `${rawLabel} membership`;
    if (resultEl) {
      if (res?.matched) {
        resultEl.textContent = `Your ${label} is approved.`;
        resultEl.className = 'text-xs font-semibold text-emerald-600 dark:text-emerald-400';
      } else {
        resultEl.textContent = `Sorry, your ${label} is not approved, but you can continue your application.`;
        resultEl.className = 'text-xs font-medium kuri-text-secondary';
      }
      resultEl.classList.remove('hidden');
    }
  } catch (err) {
    if (resultEl) {
      resultEl.textContent = err.message || 'Could not verify right now, but you can continue your application.';
      resultEl.className = 'text-xs font-medium kuri-text-secondary';
      resultEl.classList.remove('hidden');
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Check';
    }
  }
}

async function submitApplication(e, eventId) {
  e.preventDefault();
  const form = e.currentTarget;
  const ev = getEvents().find((item) => item.id === eventId);
  if (!ev) return;
  if (appState.submittingApplications.has(eventId)) return;

  const existingApplication = appState.passes.find(
    (application) =>
      String(application.tgId) === String(appState.profile.tgId)
      && String(application.eventId) === String(eventId)
  );
  if (existingApplication) {
    showToast('You already applied for this event. Check My Pass for updates.');
    switchTab('passes');
    return;
  }

  const regState = getEventRegistrationState(ev);
  if (!regState.isOpen) {
    showToast(regState.reason || 'Registration for this event has closed.');
    return;
  }

  const hasPriorityCheck = Boolean(ev.priorityConfig?.enabled || ev.priority_config?.enabled);
  const alreadyChecked = Boolean(
    appState.priorityCheckedEvents?.has(eventId)
    || getSavedApplicantDraft(eventId)?.priorityChecked
  );
  if (hasPriorityCheck && !alreadyChecked) {
    const card = document.getElementById('priorityCheckCard');
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('priorityCheckInput')?.focus();
    showToast('Please click Check to verify your membership before submitting.');
    return;
  }

  const { channels, rules } = getEventEligibilityRequirements(ev);
  const unverifiedChannel = channels.find((channel) => !isEligibilityChannelVerified(channel));
  const uncheckedRule = rules.find((rule) => {
    const checkbox = document.getElementById(`eligibility-checkbox-${rule.id}`);
    const isChecked = checkbox ? checkbox.checked : Boolean(appState.eligibilityChecks[rule.id]);
    appState.eligibilityChecks[rule.id] = isChecked;
    return !isChecked;
  });
  syncEligibilityGateStatus(ev);
  const missingRequirement = unverifiedChannel || uncheckedRule;
  if (missingRequirement) {
    const requirementType = unverifiedChannel ? 'channel' : 'rule';
    const requirementId = unverifiedChannel ? unverifiedChannel.id : uncheckedRule.id;
    const missingElement = document.getElementById(`eligibility-${requirementType}-${requirementId}`);
    if (missingElement) {
      missingElement.classList.add('eligibility-missing');
      missingElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    showToast('Complete all required eligibility checks before applying.');
    return;
  }

  const fullName = document.getElementById('appFullName').value.trim();
  const handle = document.getElementById('appHandle').value.trim();
  const phone = document.getElementById('appPhone').value.trim();
  const org = document.getElementById('appOrg').value.trim();
  const github = document.getElementById('appGithub').value.trim();
  const pitch = (document.getElementById('appPitch')?.value || '').trim();
  const formData = new FormData(form);
  const answers = {};
  for (const question of Array.isArray(ev.customQuestions) ? ev.customQuestions : []) {
    const name = `customAnswer_${question.id}`;
    let value;
    if (question.type === 'multi_select') {
      value = formData.getAll(name);
    } else if (question.type === 'number') {
      const rawValue = formData.get(name);
      value = rawValue === null || rawValue === '' ? null : Number(rawValue);
    } else {
      value = String(formData.get(name) || '').trim();
    }
    if (question.required && (value === '' || value === null || (Array.isArray(value) && value.length === 0))) {
      showToast(
        question.type === 'file_upload'
          ? `Please upload a file for: ${question.label}`
          : `Please answer: ${question.label}`
      );
      Array.from(form.elements).find((element) => element.name === name)?.focus();
      return;
    }
    answers[question.id] = value;
  }

  let squadCode = null;
  if (ev.type === 'run') {
    if (appState.squadMode === 'Create Squad') {
      squadCode = appState.generatedSquadCode;
    } else if (appState.squadMode === 'Join Squad') {
      squadCode = (document.getElementById('squadCodeField')?.value || 'KURI-101').trim().toUpperCase();
    }
  }

  appState.profile = {
    ...appState.profile,
    fullName,
    handle,
    phone,
    organization: org,
    role: appState.selectedRole,
    github,
  };
  const newPass = {
    passCode: null,
    tgId: appState.profile.tgId,
    organizerId: ev.organizerId || 'super_admin',
    organizerName: ev.organizerName || ev.organizer || 'Kuri Creatives & Events',
    eventId: ev.id,
    eventTitle: ev.title,
    campaignType: ev.campaignType || 'event',
    passMode: ev.passMode || 'qr_entry',
    ctaLabel: ev.ctaLabel || 'Apply Now',
    dateDisplay: ev.dateDisplay,
    venue: ev.venue,
    attendeeName: fullName,
    handle,
    phone,
    organization: org,
    github,
    pitch,
    role: appState.selectedRole,
    squadMode: appState.squadMode,
    squadCode,
    status: 'PENDING',
    checkedIn: false,
    checkedInAt: null,
    createdAt: new Date().toISOString(),
    eligibilityChecks: { ...appState.eligibilityChecks },
    answers,
  };

  const submitButton = e.currentTarget?.querySelector('button[type="submit"]');
  const submitLabel = submitButton?.querySelector('span');
  appState.submittingApplications.add(eventId);
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.setAttribute('aria-busy', 'true');
  }
  if (submitLabel) submitLabel.textContent = 'Submitting...';

  try {
    await saveUserProfile(appState.profile.tgId, appState.profile);
    const savedApplication = await saveApplication(newPass);
    clearSavedApplicantDraft(eventId);
    appState.passes = getUserPasses(appState.profile.tgId);
    syncMiniAppHeader();
    updatePassBadge();
    hapticNotification('success');
    showToast(`Application submitted for ${savedApplication.eventTitle}. Await organizer approval.`);
    switchTab('passes');
  } catch (error) {
    hapticNotification('error');
    showToast(error.message || 'Could not submit the application. Try again.');
  } finally {
    appState.submittingApplications.delete(eventId);
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.removeAttribute('aria-busy');
    }
    if (submitLabel) submitLabel.textContent = 'Submit Application';
  }
}

function copyPassCode(passCode) {
  hapticImpact('light');
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(passCode).catch(() => {});
  } else {
    const temp = document.createElement('textarea');
    temp.value = passCode;
    document.body.appendChild(temp);
    temp.select();
    document.execCommand('copy');
    document.body.removeChild(temp);
  }
  showToast(`Copied ${passCode} to clipboard`);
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

async function saveBuilderProfile(e) {
  e.preventDefault();
  appState.profile.fullName = document.getElementById('profName').value.trim();
  appState.profile.organization = document.getElementById('profOrg').value.trim();
  appState.profile.github = document.getElementById('profGithub').value.trim();
  try {
    await saveUserProfile(appState.profile.tgId, appState.profile);
    syncMiniAppHeader();
    hapticNotification('success');
    showToast('Builder profile saved');
    renderMiniApp();
  } catch (error) {
    hapticNotification('error');
    showToast(error.message || 'Could not save your profile.');
  }
}

/* ============================================================================
 * 3. ORGANIZER & ADMIN CONSOLE CONTROLLER (admin.html)
 * ========================================================================== */

const adminState = {
  auth: { authenticated: false, role: null, id: null, name: null, orgName: null },
  authMode: 'signin',
  authSuccessMsg: null,
  activeTab: 'events',
  editingEventId: null,
  restoredDraftKey: null,
  eventPosterFile: null,
  eventPosterPreviewUrl: null,
  customCommunities: [],
  customQuestions: [...DEFAULT_CUSTOM_QUESTIONS],
  customFormQuestions: [],
  customSections: [],
  previewPostOpen: false,
  previewDraft: null,
  filterOrganizerId: 'ALL',
  filterEventId: 'ALL',
  filterStatus: 'ALL',
  filterPriority: 'ALL',
  aiCriteria: '',
  aiScoring: false,
  sortByAiScore: false,
  aiBuilderPrompt: '',
  aiBuilderLoading: false,
  scannerEventId: 'ALL',
  lastScanResult: null,
  priorityStudio: {
    label: 'Partner Member',
    percent: 32,
    overflowMode: 'floor',
    released: false,
    emailQuestionId: '',
    customQuestionId: '',
    appendMode: false,
    pasteText: '',
    uploadedFileName: '',
    parsedWorkbook: null,
    parsedSheetNames: [],
    selectedSheet: '',
    parsedHeaders: [],
    parsedRows: [],
    colEmail: '',
    colPhone: '',
    colHandle: '',
    colCustom: '',
    colName: '',
    colFilter: '',
    pendingEntries: [],
    savedMembers: [],
    loadingMembers: false,
  },
};

function renderAdminSignInGate() {
  const isDark = document.documentElement.classList.contains('dark');
  const isApply = adminState.authMode === 'apply';

  return `
    <div class="min-h-screen flex items-center justify-center px-4 py-12 relative overflow-hidden">
      <div class="absolute -top-12 left-1/2 -translate-x-1/2 w-80 h-80 bg-[#D20000]/10 dark:bg-[#C80000]/15 rounded-full blur-2xl pointer-events-none"></div>

      <button id="themeToggleBtn" onclick="toggleTheme()" aria-label="Toggle theme" title="Switch Light / Dark Mode" class="fixed top-5 right-5 z-20 w-9 h-9 rounded-full kuri-surface border flex items-center justify-center kuri-text-secondary hover:text-[#D20000] transition active:scale-95">
        <i data-lucide="${isDark ? 'sun' : 'moon'}" id="themeToggleIcon" class="w-4 h-4"></i>
      </button>

      <div class="w-full max-w-md kuri-card border rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl relative z-10 fade-in">
        <div class="flex flex-col items-center text-center space-y-3">
          ${KURI_LOGO_IMG}
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D20000]/10 dark:bg-[#C80000]/20 border border-[#D20000]/30 text-[10px] font-mono font-bold uppercase tracking-wider text-[#D20000] dark:text-[#E10600]">
            <i data-lucide="shield-check" class="w-3.5 h-3.5"></i>
            <span>ORGANIZER ACCESS</span>
          </div>
          <div>
            <h1 class="text-xl font-extrabold tracking-tight kuri-text-primary">${isApply ? 'Apply as Event Organizer' : 'Organizer Sign In'}</h1>
            <p class="text-xs kuri-text-secondary mt-1">${isApply ? 'Request host access for your club, community, or university. Confirm your email, then wait for Super Admin approval before publishing events.' : 'Sign in as Super Admin or approved Event Organizer.'}</p>
          </div>
        </div>

        <!-- Auth Mode Switcher -->
        <div class="grid grid-cols-2 gap-1.5 p-1 kuri-surface border rounded-xl">
          <button type="button" onclick="setAdminAuthMode('signin')" class="py-2 rounded-lg text-xs font-bold transition ${!isApply ? 'bg-[#D20000] text-white' : 'kuri-text-secondary'}">Sign In</button>
          <button type="button" onclick="setAdminAuthMode('apply')" class="py-2 rounded-lg text-xs font-bold transition ${isApply ? 'bg-[#D20000] text-white' : 'kuri-text-secondary'}">Apply as Organizer</button>
        </div>

        ${
          adminState.authSuccessMsg
            ? `<div class="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl px-3.5 py-2.5">${escapeHtml(adminState.authSuccessMsg)}</div>`
            : ''
        }

        ${
          isApply
            ? `
          <form onsubmit="handleOrganizerApply(event)" class="space-y-3.5">
            <div>
              <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Full Name</label>
              <input id="applyOrgFullName" type="text" required placeholder="e.g. Tech Community Lead" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3.5 py-2.5 text-base sm:text-xs outline-none" />
            </div>
            <div>
              <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Club / Organization Name</label>
              <input id="applyOrgName" type="text" required placeholder="e.g. University Developer Club" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3.5 py-2.5 text-base sm:text-xs outline-none" />
            </div>
            <div>
              <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Email</label>
              <input id="applyOrgEmail" type="email" autocomplete="email" required placeholder="name@example.com" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3.5 py-2.5 text-base sm:text-xs outline-none" />
            </div>
            <div>
              <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Password</label>
              <input id="applyOrgPassword" type="password" autocomplete="new-password" minlength="8" required placeholder="At least 8 characters" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3.5 py-2.5 text-base sm:text-xs outline-none" />
            </div>
            <div>
              <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Telegram User ID (Numeric)</label>
              <input id="applyOrgTgId" type="text" inputmode="numeric" required placeholder="e.g. 123456789" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3.5 py-2.5 text-base sm:text-xs font-mono outline-none" />
            </div>
            <div id="adminAuthError" class="hidden text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-xl px-3 py-2"></div>
            <button type="submit" class="w-full py-3.5 min-h-[44px] rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-md shadow-red-950/30">
              <i data-lucide="user-plus" class="w-4 h-4"></i>
              <span>Submit Organizer Application</span>
            </button>
          </form>
        `
            : `
          <form onsubmit="handleAdminLogin(event)" class="space-y-4">
            <div>
              <label class="block text-[11px] font-semibold kuri-text-secondary mb-1.5">Email</label>
              <input id="adminEmail" type="email" autocomplete="username" required placeholder="name@example.com" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3.5 py-2.5 text-base sm:text-xs outline-none" />
            </div>

            <div>
              <label class="block text-[11px] font-semibold kuri-text-secondary mb-1.5">Password</label>
              <input id="adminPassword" type="password" autocomplete="current-password" required placeholder="Enter your password" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3.5 py-2.5 text-base sm:text-xs outline-none" />
            </div>

            <div id="adminAuthError" class="hidden text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-xl px-3 py-2"></div>

            <button type="submit" class="w-full py-3.5 min-h-[44px] rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-md shadow-red-950/30">
              <i data-lucide="log-in" class="w-4 h-4"></i>
              <span>Sign In to Console</span>
            </button>
          </form>
        `
        }

        <div class="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-[11px] kuri-text-secondary">
          <a href="index.html" class="hover:text-[#D20000] transition inline-flex items-center gap-1">
            <i data-lucide="arrow-left" class="w-3.5 h-3.5"></i>
            <span>Back to Landing</span>
          </a>
          <a href="app.html" class="hover:text-[#D20000] transition">Applicant App</a>
        </div>
      </div>
    </div>
  `;
}

function getAdminScopeData() {
  const isSuperAdmin = adminState.auth.role === 'SUPER_ADMIN';
  const isDoorStaff = adminState.auth.role === 'DOOR_STAFF';
  const allEvents = getEvents();
  const allApps = getApplications();

  const visibleEvents = isSuperAdmin
    ? allEvents
    : isDoorStaff
      ? allEvents.filter((e) => e.status === 'OPEN')
      : allEvents.filter((e) => e.organizerId === adminState.auth.id);

  const visibleApps = isSuperAdmin
    ? allApps
    : isDoorStaff
      ? allApps.filter((a) => ['APPROVED', 'CHECKED_IN'].includes(a.status))
      : allApps.filter((a) => a.organizerId === adminState.auth.id);

  return { isSuperAdmin, isDoorStaff, visibleEvents, visibleApps };
}

function getStudioModules(event) {
  return getEventEnabledModules(event);
}

function renderStudioModuleSwitch(key, label, enabled) {
  const id = `studioModule_${key}`;
  return `
    <label for="${id}" class="flex items-center justify-between gap-3 cursor-pointer">
      <span class="text-xs font-bold kuri-text-primary">${escapeHtml(label)}</span>
      <span class="relative inline-flex items-center">
        <input id="${id}" type="checkbox" aria-controls="module-panel-${key}" aria-expanded="${enabled}" ${enabled ? 'checked' : ''} onchange="toggleStudioModule('${key}', this.checked)" class="peer sr-only" />
        <span class="w-10 h-6 rounded-full bg-zinc-300 dark:bg-zinc-800 peer-checked:bg-[#D20000] transition"></span>
        <span class="absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-white shadow transition peer-checked:translate-x-4"></span>
      </span>
    </label>
  `;
}

function renderCustomInfoBlockBuilder() {
  if (!adminState.customSections.length) {
    return '<p class="text-xs kuri-text-secondary">No custom sections yet. Add only the information this post needs.</p>';
  }
  return adminState.customSections.map((section, index) => `
    <article class="kuri-surface border rounded-xl p-3 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[10px] font-mono uppercase tracking-wider kuri-text-secondary">Section ${index + 1}</span>
        <div class="flex gap-1">
          <button type="button" onclick="moveCustomInfoBlock(${index}, -1)" ${index === 0 ? 'disabled' : ''} class="px-2 py-1 rounded-lg border text-[10px] disabled:opacity-40">Move up</button>
          <button type="button" onclick="moveCustomInfoBlock(${index}, 1)" ${index === adminState.customSections.length - 1 ? 'disabled' : ''} class="px-2 py-1 rounded-lg border text-[10px] disabled:opacity-40">Move down</button>
          <button type="button" onclick="removeCustomInfoBlock(${index})" aria-label="Remove section" class="px-2 py-1 rounded-lg border border-red-300 text-red-600 text-[10px]">Remove</button>
        </div>
      </div>
      <input type="text" maxlength="80" value="${escapeHtml(section.title)}" oninput="updateCustomInfoBlock(${index}, 'title', this.value)" placeholder="Section title, e.g. Agenda" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
      ${renderKuriSelect(`customBlockFormat_${index}`, section.format || 'paragraph', [
        { value: 'paragraph', label: 'Paragraphs' },
        { value: 'bullets', label: 'Bullet points' },
      ], { label: 'Section display style', onchange: `updateCustomInfoBlock(${index}, 'format', this.value)` })}
      <textarea rows="4" maxlength="4000" oninput="updateCustomInfoBlock(${index}, 'content', this.value)" placeholder="${section.format === 'bullets' ? 'One bullet per line' : 'Write this section'}" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs resize-y">${escapeHtml(section.content)}</textarea>
    </article>
  `).join('');
}

function normalizePriorityPhoneClient(rawValue) {
  let digits = String(rawValue || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length >= 12 && digits.startsWith('251')) {
    digits = digits.slice(3);
  } else if (digits.length === 10 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
}

function resetPriorityStudio() {
  adminState.priorityStudio = {
    label: 'Partner Member',
    percent: 32,
    overflowMode: 'floor',
    released: false,
    emailQuestionId: '',
    customQuestionId: '',
    appendMode: false,
    pasteText: '',
    uploadedFileName: '',
    parsedWorkbook: null,
    parsedSheetNames: [],
    selectedSheet: '',
    parsedHeaders: [],
    parsedRows: [],
    colEmail: '',
    colPhone: '',
    colHandle: '',
    colCustom: '',
    colName: '',
    colFilter: '',
    pendingEntries: [],
    savedMembers: [],
    loadingMembers: false,
  };
}

function getEventPriorityStats(event, allApps) {
  const cfg = event?.priorityConfig || event?.priority_config || {};
  const modules = getEventEnabledModules(event);
  if (!modules.priorityQuota && !cfg.enabled) return null;
  const percent = Math.min(99, Math.max(1, Number(cfg.percent) || 32));
  const capacity = Number(event?.capacity);
  const hasCapacity = Number.isFinite(capacity) && capacity > 0;
  const reservedSeats = hasCapacity ? Math.ceil((capacity * percent) / 100) : null;
  const generalSeats = hasCapacity ? Math.max(0, capacity - reservedSeats) : null;
  const eventApps = (allApps || []).filter((app) => app.eventId === event.id);
  const isApproved = (app) => app.status === 'APPROVED' || app.status === 'CHECKED_IN';
  const priorityApps = eventApps.filter((app) => Boolean(app.priorityMatched));
  const generalApps = eventApps.filter((app) => !app.priorityMatched);
  return {
    label: cfg.label || 'Priority',
    percent,
    overflowMode: cfg.overflowMode || 'floor',
    released: Boolean(cfg.released),
    memberCount: Number(cfg.memberCount) || 0,
    hasCapacity,
    capacity: hasCapacity ? capacity : null,
    reservedSeats,
    generalSeats,
    approvedPriority: priorityApps.filter(isApproved).length,
    approvedGeneral: generalApps.filter(isApproved).length,
    pendingPriority: priorityApps.filter((app) => app.status === 'PENDING').length,
    pendingGeneral: generalApps.filter((app) => app.status === 'PENDING').length,
    totalPriority: priorityApps.length,
    totalGeneral: generalApps.length,
  };
}

function renderPriorityQuotaMeterCard(event, stats) {
  const priorityApprovedPct = stats.reservedSeats
    ? Math.min(100, Math.round((stats.approvedPriority / stats.reservedSeats) * 100))
    : 0;
  const priorityAppliedPct = stats.reservedSeats
    ? Math.min(100, Math.round((stats.totalPriority / stats.reservedSeats) * 100))
    : 0;
  const generalApprovedPct = stats.generalSeats
    ? Math.min(100, Math.round((stats.approvedGeneral / stats.generalSeats) * 100))
    : 0;
  const generalAppliedPct = stats.generalSeats
    ? Math.min(100, Math.round((stats.totalGeneral / stats.generalSeats) * 100))
    : 0;
  return `
    <div class="kuri-card border rounded-2xl p-4 space-y-3">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-xs font-extrabold uppercase tracking-wider kuri-text-primary">${escapeHtml(stats.label)} Quota (${stats.percent}%)</h3>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${stats.released ? 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60' : 'bg-[#D20000]/10 text-[#D20000] dark:text-[#E10600] border border-[#D20000]/30'}">
              ${stats.released ? 'QUOTA RELEASED' : stats.overflowMode === 'strict' ? 'STRICT SPLIT' : 'FLOOR + OVERFLOW'}
            </span>
          </div>
          <p class="text-[11px] kuri-text-secondary mt-0.5">
            ${stats.memberCount} member identifiers loaded · ${stats.totalPriority} matched (${stats.pendingPriority} pending) · ${stats.totalGeneral} general (${stats.pendingGeneral} pending)
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="handleReconcilePriority('${escapeHtml(event.id)}')" class="min-h-[38px] px-3 rounded-xl kuri-surface border text-xs font-semibold kuri-text-primary inline-flex items-center gap-1.5 hover:opacity-85 transition">
            <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
            <span>Re-scan List</span>
          </button>
          <button type="button" onclick="handleToggleReleasePriorityQuota('${escapeHtml(event.id)}')" class="min-h-[38px] px-3 rounded-xl kuri-surface border text-xs font-semibold kuri-text-primary inline-flex items-center gap-1.5 hover:opacity-85 transition">
            <i data-lucide="${stats.released ? 'lock' : 'unlock'}" class="w-3.5 h-3.5 text-[#D20000]"></i>
            <span>${stats.released ? 'Lock Quota' : 'Release Unused Quota'}</span>
          </button>
        </div>
      </div>
      ${stats.hasCapacity ? `
        <div class="grid sm:grid-cols-2 gap-3 pt-1">
          <div class="kuri-surface border rounded-xl p-3 space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <span class="font-bold kuri-text-primary">${escapeHtml(stats.label)} Reserved</span>
              <span class="font-mono font-bold text-[#D20000] dark:text-[#E10600]">${stats.approvedPriority} / ${stats.reservedSeats} approved</span>
            </div>
            <div class="relative w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div class="absolute inset-y-0 left-0 bg-[#D20000]/25 rounded-full transition-all" style="width:${priorityAppliedPct}%"></div>
              <div class="relative h-full bg-[#D20000] rounded-full transition-all" style="width:${priorityApprovedPct}%"></div>
            </div>
            <div class="text-[10px] font-mono kuri-text-secondary">${stats.totalPriority} applied · ${stats.pendingPriority} pending</div>
          </div>
          <div class="kuri-surface border rounded-xl p-3 space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <span class="font-bold kuri-text-primary">General Pool</span>
              <span class="font-mono font-bold kuri-text-primary">${stats.approvedGeneral} / ${stats.generalSeats} approved</span>
            </div>
            <div class="relative w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div class="absolute inset-y-0 left-0 bg-zinc-400/40 dark:bg-zinc-500/40 rounded-full transition-all" style="width:${generalAppliedPct}%"></div>
              <div class="relative h-full bg-zinc-700 dark:bg-zinc-300 rounded-full transition-all" style="width:${generalApprovedPct}%"></div>
            </div>
            <div class="text-[10px] font-mono kuri-text-secondary">${stats.totalGeneral} applied · ${stats.pendingGeneral} pending</div>
          </div>
        </div>
      ` : `
        <p class="text-[11px] text-amber-600 dark:text-amber-400">Set a Seats / capacity limit on this event to track exact reserved vs. general seat counts.</p>
      `}
    </div>
  `;
}

function renderPriorityQuotaBuilder(editingEvent, modules) {
  const enabled = modules.priorityQuota;
  const ps = adminState.priorityStudio;
  const customQuestionOptions = [
    { value: '', label: 'Auto-detect any email answer' },
    ...adminState.customFormQuestions.map((q) => ({ value: q.id, label: q.label || q.id })),
  ];
  const customIdOptions = [
    { value: '', label: 'None' },
    ...adminState.customFormQuestions.map((q) => ({ value: q.id, label: q.label || q.id })),
  ];
  const headerOptions = [
    { value: '', label: 'Not mapped' },
    ...ps.parsedHeaders.map((h) => ({ value: h, label: h })),
  ];
  const capVal = Number(document.getElementById('evCapacity')?.value || editingEvent?.capacity || 0);
  const previewSeats = capVal > 0 ? Math.ceil((capVal * (Number(ps.percent) || 32)) / 100) : null;

  return `
    <div id="module-panel-priorityQuota" class="studio-module-panel ${enabled ? 'is-open' : ''}" aria-hidden="${!enabled}" ${enabled ? '' : 'inert'}>
      <div class="studio-module-panel-inner">
        <div id="priorityQuotaBody" class="space-y-4">
          <p class="text-[11px] kuri-text-secondary">
          <p class="text-[11px] kuri-text-secondary">
            Reserve a percentage of seats for verified members (e.g. Club Members, Alumni, VIP). Upload an Excel (<span class="font-mono">.xlsx</span>), <span class="font-mono">.csv</span>, or paste a list — stored privately for server-side matching only.
          </p>

          ${!modules.capacity ? `
            <div class="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
              Enable <strong>Seats / capacity limit</strong> above so ${escapeHtml(ps.percent)}% maps to an exact seat quota.
            </div>
          ` : ''}

          <div class="grid sm:grid-cols-3 gap-2.5">
            <div class="sm:col-span-2">
              <label for="evPriorityLabel" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Priority group label</label>
              <input id="evPriorityLabel" type="text" maxlength="40" value="${escapeHtml(ps.label)}" oninput="adminState.priorityStudio.label = this.value" placeholder="e.g. Partner Member" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
            </div>
            <div>
              <label for="evPriorityPercent" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Reserved share (%)</label>
              <input id="evPriorityPercent" type="number" min="1" max="99" value="${escapeHtml(ps.percent)}" oninput="adminState.priorityStudio.percent = Number(this.value) || 32" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono" />
              ${previewSeats ? `<p class="text-[10px] font-mono kuri-text-secondary mt-1">${previewSeats} of ${capVal} seats</p>` : ''}
            </div>
          </div>

          <div class="grid sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Overflow rule (if more than ${escapeHtml(ps.percent)}% apply)</label>
              ${renderKuriSelect('evPriorityOverflowMode', ps.overflowMode, [
                { value: 'floor', label: 'Guaranteed floor + overflow to general pool' },
                { value: 'strict', label: 'Strict split cap (waitlist excess)' },
              ], { label: 'Overflow rule', onchange: 'adminState.priorityStudio.overflowMode = this.value' })}
            </div>
            <div>
              <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Email question on form (optional)</label>
              ${renderKuriSelect('evPriorityEmailQid', ps.emailQuestionId, customQuestionOptions, { label: 'Email question', onchange: 'adminState.priorityStudio.emailQuestionId = this.value' })}
            </div>
          </div>

          ${adminState.customFormQuestions.length ? `
            <div>
              <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Custom ID question on form (optional, e.g. Student ID)</label>
              ${renderKuriSelect('evPriorityCustomQid', ps.customQuestionId, customIdOptions, { label: 'Custom ID question', onchange: 'adminState.priorityStudio.customQuestionId = this.value' })}
            </div>
          ` : ''}

          <div class="kuri-surface border rounded-xl p-3 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-bold kuri-text-primary">Import Member List</span>
              ${ps.savedMembers.length ? `<span class="px-2 py-0.5 rounded-full kuri-card border text-[10px] font-mono font-bold kuri-text-primary">${ps.savedMembers.length} saved</span>` : ''}
            </div>

            <div>
              <label for="evPriorityFile" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Upload Excel (.xlsx / .xls) or CSV / TXT</label>
              <input id="evPriorityFile" type="file" accept=".xlsx,.xls,.csv,.txt" onchange="handlePriorityFileUpload(event)" class="w-full kuri-input border rounded-xl px-3 py-2 text-base sm:text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#D20000]/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#D20000]" />
              ${ps.uploadedFileName ? `
                <div class="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-mono">
                  <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5 shrink-0"></i>
                  <span>${escapeHtml(ps.uploadedFileName)} (${ps.parsedRows.length} rows)</span>
                </div>
              ` : ''}
            </div>

            ${ps.parsedHeaders.length ? `
              <div class="kuri-card border rounded-xl p-3 space-y-2.5">
                ${ps.parsedSheetNames.length > 1 ? `
                  <div>
                    <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Excel Sheet</label>
                    ${renderKuriSelect('evPrioritySheet', ps.selectedSheet, ps.parsedSheetNames.map((s) => ({ value: s, label: s })), { label: 'Sheet', onchange: 'handlePrioritySheetChange(this.value)' })}
                  </div>
                ` : ''}
                <div class="grid sm:grid-cols-2 gap-2">
                  <div>
                    <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Email column</label>
                    ${renderKuriSelect('evPriorityColEmail', ps.colEmail, headerOptions, { label: 'Email column', onchange: 'adminState.priorityStudio.colEmail = this.value; handlePriorityMappingChange()' })}
                  </div>
                  <div>
                    <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Phone column</label>
                    ${renderKuriSelect('evPriorityColPhone', ps.colPhone, headerOptions, { label: 'Phone column', onchange: 'adminState.priorityStudio.colPhone = this.value; handlePriorityMappingChange()' })}
                  </div>
                  <div>
                    <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Telegram handle column</label>
                    ${renderKuriSelect('evPriorityColHandle', ps.colHandle, headerOptions, { label: 'Handle column', onchange: 'adminState.priorityStudio.colHandle = this.value; handlePriorityMappingChange()' })}
                  </div>
                  <div>
                    <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Filter non-empty column (optional)</label>
                    ${renderKuriSelect('evPriorityColFilter', ps.colFilter, [{ value: '', label: 'Import all rows' }, ...ps.parsedHeaders.map((h) => ({ value: h, label: `Only if "${h}" is filled` }))], { label: 'Row filter', onchange: 'adminState.priorityStudio.colFilter = this.value; handlePriorityMappingChange()' })}
                  </div>
                </div>
              </div>
            ` : ''}

            <div>
              <label for="evPriorityPaste" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Or paste emails, phones, or @handles (one per line or comma-separated)</label>
              <textarea id="evPriorityPaste" rows="3" oninput="handlePriorityPasteInput(this.value)" placeholder="anaa@gmail.com&#10;0954336000&#10;@username" class="w-full kuri-input border rounded-xl px-3 py-2 text-base sm:text-xs font-mono resize-y">${escapeHtml(ps.pasteText)}</textarea>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span class="font-mono kuri-text-secondary">
                ${ps.pendingEntries.length ? `${ps.pendingEntries.length} identifiers queued to save` : 'No new entries queued'}
              </span>
              ${ps.savedMembers.length ? `
                <label class="inline-flex items-center gap-1.5 cursor-pointer kuri-text-secondary">
                  <input type="checkbox" ${ps.appendMode ? 'checked' : ''} onchange="adminState.priorityStudio.appendMode = this.checked" class="accent-[#D20000] w-3.5 h-3.5 rounded" />
                  <span>Append to existing list (unchecked = replace)</span>
                </label>
              ` : ''}
            </div>

            ${ps.savedMembers.length ? `
              <details class="kuri-card border rounded-xl p-2.5">
                <summary class="text-[11px] font-semibold kuri-text-primary cursor-pointer">View saved identifiers (${ps.savedMembers.length})</summary>
                <div class="mt-2 max-h-44 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800 text-[11px] font-mono">
                  ${ps.savedMembers.slice(0, 150).map((m) => `
                    <div class="py-1.5 flex items-center justify-between gap-2">
                      <span class="truncate kuri-text-primary"><span class="text-zinc-500">${escapeHtml(m.identifier_type)}:</span> ${escapeHtml(m.identifier_normalized)}${m.display_label ? ` (${escapeHtml(m.display_label)})` : ''}</span>
                      <button type="button" onclick="handleDeleteSavedPriorityMember('${escapeHtml(m.id)}')" class="text-red-500 hover:underline shrink-0">Remove</button>
                    </div>
                  `).join('')}
                </div>
              </details>
            ` : ''}
          </div>
        </div>
      </div>
    </div>
  `;
}

function refreshPriorityQuotaPanel() {
  const panel = document.getElementById('module-panel-priorityQuota');
  if (!panel) return;
  const editingEvent = adminState.editingEventId
    ? getEvents().find((item) => item.id === adminState.editingEventId)
    : null;
  const isPriorityOpen = Boolean(document.getElementById('studioModule_priorityQuota')?.checked ?? true);
  const modules = {
    ...getStudioModules(editingEvent),
    capacity: Boolean(document.getElementById('studioModule_capacity')?.checked),
    priorityQuota: isPriorityOpen,
  };
  const temp = document.createElement('div');
  temp.innerHTML = renderPriorityQuotaBuilder(editingEvent, modules);
  const nextBody = temp.querySelector('#priorityQuotaBody');
  const currentBody = panel.querySelector('#priorityQuotaBody');
  if (nextBody && currentBody) {
    currentBody.innerHTML = nextBody.innerHTML;
  }
  panel.classList.toggle('is-open', isPriorityOpen);
  panel.setAttribute('aria-hidden', String(!isPriorityOpen));
  panel.inert = !isPriorityOpen;
  window.lucide?.createIcons?.();
}

function parseSheetIntoPriorityStudio(sheetName) {
  const ps = adminState.priorityStudio;
  const wb = ps.parsedWorkbook;
  if (!wb || !window.XLSX) return;
  const sheet = wb.Sheets[sheetName];
  if (!sheet) return;
  const matrix = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  const nonEmptyRows = matrix.filter((row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''));
  if (!nonEmptyRows.length) {
    ps.parsedHeaders = [];
    ps.parsedRows = [];
    return;
  }
  const headers = nonEmptyRows[0].map((cell, idx) => String(cell ?? '').trim() || `Column ${idx + 1}`);
  const rows = nonEmptyRows.slice(1).map((row) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = String(row[idx] ?? '').trim();
    });
    return obj;
  });
  ps.selectedSheet = sheetName;
  ps.parsedHeaders = headers;
  ps.parsedRows = rows;

  const findHeader = (patterns) => headers.find((h) => patterns.some((p) => h.toLowerCase().includes(p))) || '';
  ps.colEmail = findHeader(['email', 'e-mail', 'mail']);
  ps.colPhone = findHeader(['phone', 'mobile', 'tel']);
  ps.colHandle = findHeader(['telegram', 'handle', 'username']);
  ps.colName = findHeader(['full name', 'name']);
  ps.colFilter = '';
  rebuildPriorityPendingEntries();
}

async function handlePriorityFileUpload(e) {
  const file = e.currentTarget?.files?.[0];
  if (!file) return;
  if (!window.XLSX) {
    showToast('Spreadsheet parser is still loading. Try again in a moment.', 'adminToast', 'adminToastText');
    return;
  }
  try {
    const buffer = await file.arrayBuffer();
    const wb = window.XLSX.read(buffer, { type: 'array' });
    const ps = adminState.priorityStudio;
    ps.uploadedFileName = file.name;
    ps.parsedWorkbook = wb;
    ps.parsedSheetNames = wb.SheetNames || [];
    if (ps.parsedSheetNames.length) {
      parseSheetIntoPriorityStudio(ps.parsedSheetNames[0]);
    }
    refreshPriorityQuotaPanel();
    scheduleStudioDraftAutoSave();
    showToast(`Loaded ${ps.parsedRows.length} rows (${ps.pendingEntries.length} identifiers).`, 'adminToast', 'adminToastText');
  } catch (err) {
    showToast(err.message || 'Could not read that spreadsheet.', 'adminToast', 'adminToastText');
  }
}

function handlePrioritySheetChange(sheetName) {
  parseSheetIntoPriorityStudio(sheetName);
  refreshPriorityQuotaPanel();
}

function handlePriorityMappingChange() {
  rebuildPriorityPendingEntries();
  refreshPriorityQuotaPanel();
}

function handlePriorityPasteInput(value) {
  adminState.priorityStudio.pasteText = value;
  rebuildPriorityPendingEntries();
  const countLabel = document.querySelector('#module-panel-priorityQuota .font-mono.kuri-text-secondary');
  if (countLabel) {
    const count = adminState.priorityStudio.pendingEntries.length;
    countLabel.textContent = count ? `${count} identifiers queued to save` : 'No new entries queued';
  }
}

function rebuildPriorityPendingEntries() {
  const ps = adminState.priorityStudio;
  const entries = [];
  const seen = new Set();
  const pushEntry = (identifierType, raw, displayLabel = '') => {
    let norm = String(raw || '').trim();
    if (!norm) return;
    if (identifierType === 'phone') norm = normalizePriorityPhoneClient(norm);
    else if (identifierType === 'handle') norm = norm.replace(/^@+/, '').toLowerCase();
    else norm = norm.toLowerCase();
    if (!norm) return;
    const key = `${identifierType}:${norm}`;
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ identifierType, identifier: norm, displayLabel: String(displayLabel || '').trim() });
  };

  for (const row of ps.parsedRows) {
    if (ps.colFilter && !String(row[ps.colFilter] || '').trim()) continue;
    const label = ps.colName ? row[ps.colName] : '';
    if (ps.colEmail) pushEntry('email', row[ps.colEmail], label);
    if (ps.colPhone) pushEntry('phone', row[ps.colPhone], label);
    if (ps.colHandle) pushEntry('handle', row[ps.colHandle], label);
    if (ps.colCustom) pushEntry('custom', row[ps.colCustom], label);
  }

  const tokens = String(ps.pasteText || '')
    .split(/[\r\n,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  for (const token of tokens) {
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(token)) {
      pushEntry('email', token);
    } else if (token.startsWith('@')) {
      pushEntry('handle', token);
    } else if (/^[+\d\s()-]{7,}$/.test(token)) {
      pushEntry('phone', token);
    } else if (ps.customQuestionId) {
      pushEntry('custom', token);
    } else {
      pushEntry('handle', token);
    }
  }

  ps.pendingEntries = entries;
}

async function handleDeleteSavedPriorityMember(memberId) {
  try {
    await removeEventPriorityMember(memberId);
    adminState.priorityStudio.savedMembers = adminState.priorityStudio.savedMembers.filter((m) => m.id !== memberId);
    if (adminState.editingEventId) {
      await reconcileEventPriorityMatches(adminState.editingEventId);
      await window.KuriNewData.initializeAdminData(adminState.auth);
    }
    refreshPriorityQuotaPanel();
    showToast('Member removed from priority list.', 'adminToast', 'adminToastText');
  } catch (err) {
    showToast(err.message || 'Could not remove member.', 'adminToast', 'adminToastText');
  }
}

function renderCommunityGateBuilder(editingEvent, selectedPresetCommunityIds) {
  const enabled = getStudioModules(editingEvent).communityGate;
  return `
    <div id="module-panel-communityGate" class="studio-module-panel ${enabled ? 'is-open' : ''}" aria-hidden="${!enabled}" ${enabled ? '' : 'inert'}>
      <div class="studio-module-panel-inner">
        <div class="space-y-4">
          <p class="text-[11px] kuri-text-secondary">Add channel membership checks or applicant-confirmed eligibility toggles. Turn this module off for an open public form.</p>
          <div class="grid sm:grid-cols-2 gap-2">
            ${PRESET_COMMUNITIES.map((community) => `
              <label class="flex items-center gap-2.5 kuri-surface border rounded-xl px-3 py-2.5 min-h-[44px] cursor-pointer">
                <input type="checkbox" name="presetCommunity" value="${escapeHtml(community.id)}" ${selectedPresetCommunityIds.has(community.id) ? 'checked' : ''} class="accent-[#D20000] w-4 h-4 rounded shrink-0" />
                <span class="text-xs kuri-text-primary truncate">${escapeHtml(community.handle)}</span>
              </label>
            `).join('')}
          </div>
          <div id="customCommunityList" class="space-y-2">${renderCustomCommunityList()}</div>
          <div class="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input id="customCommHandle" type="text" placeholder="@channel" class="sm:col-span-2 w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono" />
            <input id="customCommUrl" type="url" placeholder="https://t.me/channel" class="sm:col-span-2 w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono" />
            <button type="button" onclick="addCustomCommunity()" class="min-h-[44px] rounded-xl kuri-surface border text-xs font-bold">+ Add channel</button>
          </div>
          <div class="space-y-2">
            <div id="customEligibilityList" class="space-y-2">${renderCustomEligibilityList()}</div>
            <div class="flex flex-col sm:flex-row gap-2">
              <input id="newQuestionInput" type="text" placeholder="Eligibility rule, e.g. Available every Friday" class="w-full sm:flex-1 kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
              <button type="button" onclick="addCustomQuestion()" class="min-h-[44px] px-4 rounded-xl kuri-surface border text-xs font-bold">+ Add checkbox</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderCustomCommunityList() {
  if (!adminState.customCommunities.length) return '';
  return adminState.customCommunities.map((community, index) => `
    <div class="flex items-center justify-between gap-2 kuri-surface border rounded-xl px-3 py-2 text-xs">
      <span class="min-w-0 break-all kuri-text-primary">${escapeHtml(community.handle)} <span class="text-zinc-500">${escapeHtml(community.url)}</span></span>
      <button type="button" onclick="removeCustomCommunity(${index})" aria-label="Remove ${escapeHtml(community.handle)}" class="text-red-600 p-2 min-h-[36px] min-w-[36px] shrink-0">Remove</button>
    </div>
  `).join('');
}

function renderCustomEligibilityList() {
  if (!adminState.customQuestions.length) return '<p class="text-xs kuri-text-secondary">No eligibility checkboxes added.</p>';
  return adminState.customQuestions.map((question, index) => `
    <div class="flex items-center justify-between gap-2 kuri-surface border rounded-xl px-3 py-2 text-xs">
      <span class="min-w-0 break-words kuri-text-primary">${escapeHtml(question)}</span>
      <button type="button" onclick="removeCustomQuestion(${index})" aria-label="Remove eligibility checkbox" class="text-red-600 p-2 min-h-[36px] min-w-[36px] shrink-0">Remove</button>
    </div>
  `).join('');
}

function renderOrganizerStudioEditor(editingEvent, campaignType, selectedPresetCommunityIds, posterPreviewUrl, draftMeta = null) {
  const modules = getStudioModules(editingEvent);
  const legacyHasDeadline = Boolean(editingEvent?.applicationDeadline);
  const scheduleMode = editingEvent?.scheduleMode
    || (editingEvent?.scheduleText ? 'custom_text' : legacyHasDeadline ? 'application_deadline' : 'event_datetime');
  const locationMode = editingEvent?.locationMode
    || (editingEvent?.venue || editingEvent?.city ? 'physical' : editingEvent?.locationText ? 'custom' : 'physical');
  const badgeText = editingEvent?.badgeText || getDefaultBadgeText(campaignType);
  const hasCustomSchedule = scheduleMode === 'custom_text';
  const hasDeadline = legacyHasDeadline || scheduleMode === 'application_deadline' || scheduleMode === 'both';
  const postCampaignType = getCampaignTypeFromBadge(badgeText);
  return `
    <form id="organizerStudioForm" oninput="scheduleStudioDraftAutoSave()" onchange="scheduleStudioDraftAutoSave()" onsubmit="handlePublishEvent(event)" class="lg:col-span-7 min-w-0 w-full kuri-surface border rounded-2xl p-4 sm:p-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3.5">
        <div>
          <div class="flex items-center gap-2">
            <i data-lucide="${editingEvent?.id ? 'pencil' : 'blocks'}" class="w-4 h-4 text-[#D20000]"></i>
            <h2 class="text-sm font-extrabold uppercase tracking-wider kuri-text-primary">Organizer Studio</h2>
          </div>
          <p class="text-[11px] kuri-text-secondary mt-1">${editingEvent?.id ? 'Edit the blocks shown to applicants.' : 'Build a post from only the blocks you need. Auto-saves locally.'}</p>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" onclick="saveOrganizerStudioDraft(false)" class="min-h-[40px] px-3 rounded-xl kuri-card border text-xs font-bold kuri-text-primary inline-flex items-center gap-1.5 hover:opacity-85 transition">
            <i data-lucide="bookmark" class="w-3.5 h-3.5 text-[#D20000]"></i>
            <span>Save Draft</span>
          </button>
          <button type="button" onclick="previewOrganizerPost()" class="min-h-[40px] px-3 rounded-xl kuri-card border text-xs font-bold kuri-text-primary">Preview post</button>
        </div>
      </div>

      <div id="studioDraftBanner" class="${draftMeta?.savedAt ? '' : 'hidden'} rounded-xl kuri-card border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span id="studioDraftStatus" class="font-mono kuri-text-secondary">
          ${draftMeta?.savedAt ? `Draft saved (${escapeHtml(new Date(draftMeta.savedAt).toLocaleTimeString())})` : ''}
        </span>
        <button type="button" onclick="discardOrganizerStudioDraft()" class="text-[#D20000] hover:underline font-bold">Discard Draft</button>
      </div>

      <section class="kuri-card border border-[#D20000]/30 rounded-2xl p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <span class="w-1.5 h-1.5 rounded-full bg-[#D20000]"></span>
              <h3 class="text-xs font-bold uppercase tracking-wider kuri-text-primary">Kuri AI — Event &amp; Form Builder</h3>
            </div>
            <p class="text-[11px] kuri-text-secondary mt-1">Describe your event or click a smart preset to auto-fill title, info blocks, form questions, and AI scoring criteria.</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button type="button" onclick="setAiBuilderPreset('workshop')" class="px-2.5 py-1 rounded-full kuri-surface border text-[10px] font-semibold hover:border-[#D20000]/50 transition">Tech Workshop</button>
          <button type="button" onclick="setAiBuilderPreset('hackathon')" class="px-2.5 py-1 rounded-full kuri-surface border text-[10px] font-semibold hover:border-[#D20000]/50 transition">Hackathon</button>
          <button type="button" onclick="setAiBuilderPreset('core_team')" class="px-2.5 py-1 rounded-full kuri-surface border text-[10px] font-semibold hover:border-[#D20000]/50 transition">Core Team</button>
          <button type="button" onclick="setAiBuilderPreset('showcase')" class="px-2.5 py-1 rounded-full kuri-surface border text-[10px] font-semibold hover:border-[#D20000]/50 transition">Creative Showcase</button>
        </div>
        <textarea
          id="aiEventBuilderPrompt"
          rows="2"
          maxlength="1200"
          oninput="adminState.aiBuilderPrompt = this.value"
          placeholder="e.g. 2-day AI &amp; Cloud workshop in Jimma for 60 students. Ask for skill level, GitHub, tech stack, and CV PDF upload."
          class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs resize-y"
        >${escapeHtml(adminState.aiBuilderPrompt || '')}</textarea>
        <div class="flex items-center justify-end">
          <button
            id="aiEventBuilderBtn"
            type="button"
            onclick="handleGenerateEventWithAi()"
            ${adminState.aiBuilderLoading ? 'disabled' : ''}
            class="min-h-[40px] px-4 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition active:scale-[0.98]"
          >
            <i data-lucide="${adminState.aiBuilderLoading ? 'loader-2' : 'sliders-horizontal'}" class="w-3.5 h-3.5 ${adminState.aiBuilderLoading ? 'animate-spin' : ''}"></i>
            <span>${adminState.aiBuilderLoading ? 'Generating Draft...' : 'Generate Draft'}</span>
          </button>
        </div>
      </section>

      <section class="kuri-card border rounded-2xl p-4 space-y-4">
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wider kuri-text-primary">Core</h3>
          <p class="text-[11px] kuri-text-secondary mt-1">Only the title is required to publish.</p>
        </div>
        <div class="grid sm:grid-cols-2 gap-3">
          <div class="sm:col-span-2">
            <label for="evTitle" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Title <span class="text-[#D20000]">*</span></label>
            <input id="evTitle" type="text" required maxlength="160" value="${escapeHtml(editingEvent?.title || '')}" placeholder="Give this opportunity a clear title" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs" />
          </div>
          <div>
            <label for="evBadgeText" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Post Type / Badge</label>
            <input id="evBadgeText" type="text" maxlength="40" value="${escapeHtml(badgeText)}" placeholder="Event, Core Team, Opportunity..." class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
            <div class="flex flex-wrap gap-1.5 mt-2">${['Event', 'Core Team', 'Hackathon', 'Workshop', 'Custom'].map((preset) => `
              <button type="button" onclick="setStudioPreset('evBadgeText', '${preset}')" class="px-2.5 py-1 rounded-full kuri-surface border text-[10px] font-semibold">${preset}</button>
            `).join('')}</div>
          </div>
          <div>
            <label for="evCategory" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Category <span class="font-normal">(optional)</span></label>
            <input id="evCategory" type="text" maxlength="48" value="${escapeHtml(editingEvent?.category || '')}" placeholder="Leave blank to omit" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
            <div class="flex flex-wrap gap-1.5 mt-2">${['Tech & Cloud', 'Design', 'Community', 'Business'].map((preset) => `
              <button type="button" onclick="setStudioPreset('evCategory', '${preset}')" class="px-2.5 py-1 rounded-full kuri-surface border text-[10px] font-semibold">${preset}</button>
            `).join('')}</div>
          </div>
        </div>
      </section>

      <section class="kuri-card border rounded-2xl p-4 space-y-4">
        <h3 class="text-xs font-bold uppercase tracking-wider kuri-text-primary">Post Blocks</h3>
        <div class="rounded-xl border p-3">
          ${renderStudioModuleSwitch('schedule', 'Schedule & deadline', modules.schedule)}
          <div id="module-panel-schedule" class="studio-module-panel ${modules.schedule ? 'is-open' : ''}" aria-hidden="${!modules.schedule}" ${modules.schedule ? '' : 'inert'}>
            <div class="studio-module-panel-inner">
              <div class="space-y-3">
                <div id="scheduleEventDateField" class="${hasCustomSchedule ? 'hidden' : ''}">
                  <label for="evDateTime" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Event date & time</label>
                  <input id="evDateTime" type="datetime-local" value="${escapeHtml(formatDateTimeLocal(editingEvent?.eventDate || editingEvent?.dateISO))}" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono" />
                </div>
                <label id="scheduleDeadlineToggle" class="${hasCustomSchedule ? 'hidden' : 'flex'} items-center gap-2 text-xs kuri-text-primary cursor-pointer">
                  <input id="evIncludeDeadline" type="checkbox" ${hasDeadline ? 'checked' : ''} onchange="handleScheduleDeadlineToggle(this.checked)" class="accent-[#D20000] w-4 h-4 rounded" />
                  <span>Also show an application deadline</span>
                </label>
                <div id="scheduleDeadlineField" class="${hasDeadline && !hasCustomSchedule ? '' : 'hidden'}">
                  <label for="evDeadline" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Application deadline</label>
                  <input id="evDeadline" type="datetime-local" value="${escapeHtml(formatDateTimeLocal(editingEvent?.applicationDeadline))}" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono" />
                </div>
                <label class="flex items-center gap-2 text-xs kuri-text-primary cursor-pointer">
                  <input id="evCustomScheduleMode" type="checkbox" ${hasCustomSchedule ? 'checked' : ''} onchange="handleCustomScheduleModeChange(this.checked)" class="accent-[#D20000] w-4 h-4 rounded" />
                  <span>Use custom schedule text instead</span>
                </label>
                <div id="scheduleCustomTextField" class="${hasCustomSchedule ? '' : 'hidden'}">
                  <label for="evScheduleText" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Custom schedule text</label>
                  <input id="evScheduleText" type="text" maxlength="120" value="${escapeHtml(editingEvent?.scheduleText || '')}" placeholder="Rolling review, Every Friday 8:00 LT, Q1 2027" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="rounded-xl border p-3">
          ${renderStudioModuleSwitch('location', 'Location / format', modules.location)}
          <div id="module-panel-location" class="studio-module-panel ${modules.location ? 'is-open' : ''}" aria-hidden="${!modules.location}" ${modules.location ? '' : 'inert'}>
            <div class="studio-module-panel-inner">
              <div class="space-y-3">
                <label id="locationOnlineToggleRow" class="flex items-center justify-between gap-3 cursor-pointer rounded-xl kuri-surface border px-3 py-2.5">
                  <span class="text-xs font-semibold kuri-text-primary">Online / Remote</span>
                  <span class="relative inline-flex items-center">
                    <input id="evOnlineMode" type="checkbox" ${locationMode === 'online' ? 'checked' : ''} onchange="handleLocationModeChange(this.checked)" class="peer sr-only" />
                    <span class="w-10 h-6 rounded-full bg-zinc-300 dark:bg-zinc-800 peer-checked:bg-[#D20000] transition"></span>
                    <span class="absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-white shadow transition peer-checked:translate-x-4"></span>
                  </span>
                </label>
                <label class="flex items-center gap-2 text-xs kuri-text-primary cursor-pointer">
                  <input id="evCustomLocationMode" type="checkbox" ${locationMode === 'custom' ? 'checked' : ''} onchange="handleCustomLocationToggle(this.checked)" class="accent-[#D20000] w-4 h-4 rounded" />
                  <span>Use custom location text instead</span>
                </label>
                <div id="locationPhysicalFields" class="${locationMode === 'physical' ? '' : 'hidden'} grid sm:grid-cols-2 gap-2">
                  <input id="evVenue" type="text" value="${escapeHtml(editingEvent?.venue || '')}" placeholder="Venue" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
                  <input id="evCity" type="text" value="${escapeHtml(editingEvent?.city || '')}" placeholder="City" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
                </div>
                <div id="locationOnlineFields" class="${locationMode === 'online' ? '' : 'hidden'} grid sm:grid-cols-2 gap-2">
                  <input id="evPlatformLabel" type="text" value="${escapeHtml(editingEvent?.platformLabel || '')}" placeholder="Platform (e.g. Zoom)" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
                  <input id="evLocationLink" type="url" value="${escapeHtml(editingEvent?.locationLink || '')}" placeholder="Optional meeting link" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
                </div>
                <div id="locationCustomField" class="${locationMode === 'custom' ? '' : 'hidden'}">
                  <input id="evLocationText" type="text" value="${escapeHtml(editingEvent?.locationText || '')}" placeholder="Custom location / format" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="rounded-xl border p-3">
          ${renderStudioModuleSwitch('capacity', 'Seats / capacity limit', modules.capacity)}
          <div id="module-panel-capacity" class="studio-module-panel ${modules.capacity ? 'is-open' : ''}" aria-hidden="${!modules.capacity}" ${modules.capacity ? '' : 'inert'}>
            <div class="studio-module-panel-inner">
              <div>
                <label for="evCapacity" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Maximum applicants / seats</label>
                <input id="evCapacity" type="number" min="1" value="${escapeHtml(editingEvent?.capacity ?? '')}" placeholder="e.g. 150" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono" />
              </div>
            </div>
          </div>
        </div>

        <div class="rounded-xl border p-3">
          ${renderStudioModuleSwitch('priorityQuota', 'Priority quota & member list', modules.priorityQuota)}
          ${renderPriorityQuotaBuilder(editingEvent, modules)}
        </div>

        <div class="rounded-xl border p-3">
          ${renderStudioModuleSwitch('poster', 'Cover poster / banner', modules.poster)}
          <div id="module-panel-poster" class="studio-module-panel ${modules.poster ? 'is-open' : ''}" aria-hidden="${!modules.poster}" ${modules.poster ? '' : 'inert'}>
            <div class="studio-module-panel-inner">
              <div class="space-y-2">
                <input id="evPoster" type="file" accept="image/jpeg,image/png,image/webp" onchange="handleEventPosterSelection(event)" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#D20000]/10 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#D20000]" />
                <p class="text-[10px] kuri-text-secondary">JPG, PNG, or WebP, up to 5 MB.</p>
                <div id="eventPosterPreview" class="kuri-card border rounded-xl p-2.5 flex flex-col items-start gap-3 ${posterPreviewUrl ? '' : 'hidden'}">
                  <img id="evPosterPreview" src="${escapeHtml(posterPreviewUrl)}" alt="Cover preview" class="w-full max-w-sm h-auto rounded-lg object-contain" />
                  <span id="eventPosterFileName" class="text-xs kuri-text-secondary break-all">${adminState.eventPosterFile ? escapeHtml(adminState.eventPosterFile.name) : editingEvent?.posterUrl ? 'Current cover' : ''}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="rounded-xl border p-3">
          ${renderStudioModuleSwitch('communityGate', 'Telegram community gate', modules.communityGate)}
          ${renderCommunityGateBuilder(editingEvent, selectedPresetCommunityIds)}
        </div>
      </section>

      <section class="kuri-card border rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div><h3 class="text-xs font-bold uppercase tracking-wider kuri-text-primary">Custom Info Blocks</h3><p class="text-[11px] kuri-text-secondary mt-1">Add unlimited paragraphs or bullet sections.</p></div>
          <button type="button" onclick="addCustomInfoBlock()" class="min-h-[40px] px-3 rounded-xl bg-[#D20000] text-white text-xs font-bold">+ Add block</button>
        </div>
        <div id="customInfoBlocks" class="space-y-3">${renderCustomInfoBlockBuilder()}</div>
      </section>

      <section class="kuri-card border rounded-2xl p-4 space-y-4">
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wider kuri-text-primary">Application & Approval</h3>
          <p class="text-[11px] kuri-text-secondary mt-1">The application is always reviewed manually. Credentials are only issued after approval.</p>
        </div>
        <div class="grid sm:grid-cols-2 gap-3">
          <div>
            <label for="evCtaLabel" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Action button text</label>
            <input id="evCtaLabel" type="text" maxlength="40" value="${escapeHtml(editingEvent?.ctaLabel || 'Apply Now')}" placeholder="Register Now" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
            <div class="flex flex-wrap gap-1.5 mt-2">${['Register Now', 'Apply for Core Team', 'Submit Pitch', 'Join Waitlist'].map((preset) => `
              <button type="button" onclick="setStudioPreset('evCtaLabel', '${preset}')" class="px-2.5 py-1 rounded-full kuri-surface border text-[10px] font-semibold">${preset}</button>
            `).join('')}</div>
          </div>
          <div>
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Approval outcome</label>
            ${renderKuriSelect('evPassMode', editingEvent?.passMode || (postCampaignType === 'recruitment' ? 'digital_badge' : 'qr_entry'), [
              { value: 'qr_entry', label: 'Scannable QR entry pass' },
              { value: 'digital_badge', label: 'Digital acceptance badge' },
              { value: 'status_only', label: 'Approval notification only' },
            ], { label: 'Approval outcome' })}
          </div>
        </div>
        <div>
          <label for="evOverview" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Intro / summary <span class="font-normal">(optional)</span></label>
          <textarea id="evOverview" rows="3" maxlength="4000" placeholder="A short introduction, if needed" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs resize-y">${escapeHtml(editingEvent?.overview || '')}</textarea>
        </div>
        <div class="space-y-3">
          <div>
            <div><h4 class="text-xs font-bold kuri-text-primary">Custom Application Questions</h4><p class="text-[11px] kuri-text-secondary mt-1">Build the applicant form from scratch or start with a preset.</p></div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="applyFormPreset('core_team')" class="px-3 py-2 rounded-xl kuri-surface border text-[11px] font-semibold">Core Team preset</button>
            <button type="button" onclick="applyFormPreset('hackathon')" class="px-3 py-2 rounded-xl kuri-surface border text-[11px] font-semibold">Hackathon preset</button>
          </div>
          <div id="customFormQuestions" class="space-y-3">${renderCustomFormQuestions()}</div>
          <button type="button" onclick="addFormQuestion()" class="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition">+ Add question</button>
        </div>
      </section>

      <div id="organizerStudioError" role="alert" aria-live="polite" class="hidden rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2.5 text-xs text-red-800 dark:text-red-200"></div>
      <div class="flex flex-col sm:flex-row gap-2">
        ${editingEvent ? '<button type="button" onclick="cancelEventEdit()" class="w-full sm:w-auto px-5 py-3.5 min-h-[48px] rounded-xl kuri-card border text-xs font-bold kuri-text-secondary">Cancel</button>' : ''}
        <button id="organizerStudioSubmit" type="submit" class="w-full flex-1 py-3.5 min-h-[48px] rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] disabled:opacity-60 text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2">
          <i data-lucide="${editingEvent ? 'save' : 'send'}" class="w-4 h-4"></i><span>${editingEvent ? 'Save Changes' : 'Publish Post'}</span>
        </button>
      </div>
      <div id="eventPreviewRoot"></div>
    </form>
  `;
}

function renderAdminEventsTab(visibleEvents, isSuperAdmin) {
  const organizers = getOrganizers();
  const baseEditingEvent = adminState.editingEventId
    ? getEvents().find((event) => event.id === adminState.editingEventId)
    : null;
  const draftKey = adminState.editingEventId || 'new';
  const savedDraft = getSavedStudioDraft(draftKey);
  if (savedDraft && adminState.restoredDraftKey !== draftKey) {
    restoreStudioDraftIntoState(savedDraft, draftKey);
  }
  const editingEvent = savedDraft?.draft
    ? { ...(baseEditingEvent || {}), ...savedDraft.draft, id: baseEditingEvent?.id || null }
    : baseEditingEvent;
  const editingEligibility = editingEvent ? getEventEligibilityRequirements(editingEvent).channels : [];
  const campaignType = editingEvent?.campaignType || 'event';
  const selectedPresetCommunityIds = new Set(
    savedDraft?.presetCommunityIds || editingEligibility.map((channel) => channel.id)
  );
  const posterPreviewUrl = adminState.eventPosterPreviewUrl || editingEvent?.posterUrl || '';
  const events =
    isSuperAdmin && adminState.filterOrganizerId !== 'ALL'
      ? visibleEvents.filter((e) => (e.organizerId || 'super_admin') === adminState.filterOrganizerId)
      : visibleEvents;

  return `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
      ${renderOrganizerStudioEditor(editingEvent, campaignType, selectedPresetCommunityIds, posterPreviewUrl, savedDraft)}

      <div class="lg:col-span-5 min-w-0 w-full space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-extrabold uppercase tracking-wider kuri-text-primary">Published Events (${events.length})</h2>
          <a href="app.html" target="_blank" class="text-xs font-semibold kuri-text-secondary hover:text-[#D20000] inline-flex items-center gap-1 transition">
            <span>Preview App</span>
            <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
          </a>
        </div>

        ${
          isSuperAdmin
            ? `
          ${renderKuriSelect('adminOrganizerFilter', adminState.filterOrganizerId, [
            { value: 'ALL', label: 'All Organizers' },
            { value: 'super_admin', label: 'Kuri Platform HQ (Super Admin)' },
            ...organizers.map((organizer) => ({ value: organizer.id, label: `${organizer.orgName} (${organizer.name})` })),
          ], { label: 'Organizer filter', onchange: 'setOrganizerFilter(this.value)' })}
        `
            : ''
        }

        ${
          events.length === 0
            ? `
          <div class="kuri-surface border rounded-2xl p-8 text-center space-y-2">
            <i data-lucide="calendar-plus" class="w-7 h-7 text-zinc-500 mx-auto"></i>
            <div class="text-sm font-bold kuri-text-primary">No Events Published Yet</div>
            <p class="text-xs kuri-text-secondary">Use the form to publish your first event. It will immediately appear on the landing page and applicant Mini App.</p>
          </div>
        `
            : events
                .map((ev) => {
                  const count = getEventApplicantCount(ev.id);
                  const modules = getEventEnabledModules(ev);
                  const cap = modules.capacity && Number.isFinite(Number(ev.capacity)) && Number(ev.capacity) > 0
                    ? Number(ev.capacity)
                    : null;
                  const isOpen = ev.status === 'OPEN';
                  const isFeatured = Boolean(ev.featured);
                  return `
                  <div class="kuri-card border rounded-2xl p-4 space-y-3">
                    ${modules.poster && (ev.posterUrl || ev.bannerUrl) ? `<img src="${escapeHtml(ev.posterUrl || ev.bannerUrl)}" alt="${escapeHtml(ev.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800" />` : ''}
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-1.5 mb-1">
                          <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                            isOpen
                              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60'
                              : 'kuri-surface kuri-text-secondary border'
                          }">${escapeHtml(ev.status)}</span>
                          ${modules.badge && getEventBadgeText(ev) ? `<span class="text-[10px] font-mono kuri-text-secondary">${escapeHtml(getEventBadgeText(ev))}</span>` : ''}
                          ${modules.category && ev.category ? `<span class="text-[10px] font-mono kuri-text-secondary">${escapeHtml(ev.category)}</span>` : ''}
                          ${isFeatured ? `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#D20000]/15 text-[#D20000] dark:text-[#E10600] border border-[#D20000]/30">FEATURED</span>` : ''}
                        </div>
                        <h3 class="text-sm font-bold kuri-text-primary break-words">${escapeHtml(ev.title)}</h3>
                        ${renderEventMetadata(ev, 'text-[11px] kuri-text-secondary mt-1')}
                        ${isSuperAdmin ? `<div class="text-[10px] font-mono kuri-text-secondary mt-1">Hosted by: <span class="kuri-text-primary font-semibold">${escapeHtml(ev.organizerName || ev.organizer || 'Kuri Platform HQ')}</span></div>` : ''}
                      </div>
                      <div class="text-right shrink-0">
                        <div class="text-sm font-extrabold font-mono kuri-text-primary">${cap ? `${count}/${escapeHtml(cap)}` : count}</div>
                        <div class="text-[10px] text-zinc-500">Applicants</div>
                      </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                      <button type="button" onclick="editEvent('${escapeHtml(ev.id)}')" class="flex-1 py-2.5 px-3 min-h-[44px] rounded-xl kuri-surface border text-xs font-semibold kuri-text-primary hover:opacity-85 transition">
                        <i data-lucide="pencil" class="w-3.5 h-3.5 inline-block mr-1"></i>
                        Edit
                      </button>
                      <button type="button" onclick="handleToggleEventStatus('${escapeHtml(ev.id)}')" class="flex-1 py-2.5 px-3 min-h-[44px] rounded-xl kuri-surface border text-xs font-semibold kuri-text-primary hover:opacity-85 transition">
                        ${isOpen ? 'Close' : 'Reopen'}
                      </button>
                      ${
                        isSuperAdmin
                          ? `<button type="button" onclick="handleToggleEventFeatured('${escapeHtml(ev.id)}')" class="py-2.5 px-3 min-h-[44px] rounded-xl kuri-surface border text-xs font-semibold ${isFeatured ? 'text-[#D20000] border-[#D20000]/40' : 'kuri-text-secondary'} hover:opacity-85 transition" title="Feature Event"><i data-lucide="star" class="w-4 h-4"></i></button>`
                          : ''
                      }
                      <button type="button" onclick="handleDeleteEvent('${escapeHtml(ev.id)}')" class="py-2.5 px-3.5 min-h-[44px] rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-600 dark:text-red-400 transition" title="Delete Event">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                      </button>
                    </div>
                  </div>
                `;
                })
                .join('')
        }
      </div>
    </div>
  `;
}

function renderAdminApplicantsTab(visibleEvents, visibleApps, isSuperAdmin) {
  const organizers = getOrganizers();
  const events = visibleEvents;
  const allApps = visibleApps;

  const filtered = allApps
    .filter((app) => {
      const matchOrg = !isSuperAdmin || adminState.filterOrganizerId === 'ALL' || (app.organizerId || 'super_admin') === adminState.filterOrganizerId;
      const matchEvent = adminState.filterEventId === 'ALL' || app.eventId === adminState.filterEventId;
      const matchStatus = adminState.filterStatus === 'ALL' || app.status === adminState.filterStatus;
      const matchPriority = adminState.filterPriority === 'ALL'
        || (adminState.filterPriority === 'PRIORITY' && Boolean(app.priorityMatched))
        || (adminState.filterPriority === 'GENERAL' && !app.priorityMatched);
      return matchOrg && matchEvent && matchStatus && matchPriority;
    })
    .sort((a, b) => {
      if (!adminState.sortByAiScore) return 0;
      const scoreA = typeof a.aiScore === 'number' ? a.aiScore : -1;
      const scoreB = typeof b.aiScore === 'number' ? b.aiScore : -1;
      return scoreB - scoreA;
    });

  const pendingScoreCount = filtered.filter((a) => a.status === 'PENDING').length;
  const unscoredPendingCount = filtered.filter((a) => a.status === 'PENDING' && typeof a.aiScore !== 'number').length;

  const renderAiScoreBadge = (app) => {
    if (typeof app.aiScore !== 'number') return '';
    const fit = String(app.aiFit || (app.aiScore >= 80 ? 'STRONG' : app.aiScore >= 55 ? 'GOOD' : 'WEAK')).toUpperCase();
    const cls = fit === 'STRONG'
      ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
      : fit === 'GOOD'
        ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700';
    return `<span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${cls}">${app.aiScore} • ${escapeHtml(fit)}</span>`;
  };

  const selectedEvent = adminState.filterEventId !== 'ALL'
    ? events.find((event) => event.id === adminState.filterEventId)
    : null;
  const priorityStats = selectedEvent ? getEventPriorityStats(selectedEvent, allApps) : null;

  const statusBadgeClass = (status) =>
    status === 'APPROVED' || status === 'CHECKED_IN'
      ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70'
      : status === 'REJECTED'
        ? 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/70'
        : 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70';

  return `
    <div class="space-y-4 sm:space-y-5">
      <div class="kuri-surface border rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 w-full sm:w-auto">
          ${
            isSuperAdmin
              ? `
            ${renderKuriSelect('adminOrganizerFilter', adminState.filterOrganizerId, [
              { value: 'ALL', label: 'All Organizers' },
              { value: 'super_admin', label: 'Kuri Platform HQ' },
              ...organizers.map((organizer) => ({ value: organizer.id, label: organizer.orgName })),
            ], { label: 'Organizer filter', widthClass: 'w-full sm:w-auto', onchange: 'setOrganizerFilter(this.value)' })}
          `
              : ''
          }
          ${renderKuriSelect('adminEventFilter', adminState.filterEventId, [
            { value: 'ALL', label: 'All Events' },
            ...events.map((event) => ({ value: event.id, label: event.title })),
          ], { label: 'Event filter', widthClass: 'w-full sm:w-auto', onchange: 'setApplicantEventFilter(this.value)' })}

          ${renderKuriSelect('adminStatusFilter', adminState.filterStatus, [
            ...['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'CHECKED_IN'].map((status) => ({ value: status, label: status })),
          ], { label: 'Status filter', widthClass: 'w-full sm:w-auto', onchange: 'setApplicantStatusFilter(this.value)' })}

          ${renderKuriSelect('adminPriorityFilter', adminState.filterPriority, [
            { value: 'ALL', label: 'All Tiers' },
            { value: 'PRIORITY', label: 'Priority Matched' },
            { value: 'GENERAL', label: 'General Pool' },
          ], { label: 'Priority filter', widthClass: 'w-full sm:w-auto', onchange: 'setApplicantPriorityFilter(this.value)' })}

          <span class="text-xs font-mono kuri-text-secondary px-1">${filtered.length} Showing</span>
        </div>

        <button type="button" onclick="exportApplicantsCsv()" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl kuri-card border text-xs font-bold kuri-text-primary hover:opacity-85 transition shrink-0">
          <i data-lucide="download" class="w-3.5 h-3.5 text-[#D20000]"></i>
          <span>Export CSV</span>
        </button>
      </div>

      ${priorityStats ? renderPriorityQuotaMeterCard(selectedEvent, priorityStats) : ''}

      <div class="kuri-card border rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div class="flex-1 min-w-0">
          <input
            id="adminAiCriteria"
            type="text"
            value="${escapeHtml(adminState.aiCriteria || '')}"
            oninput="adminState.aiCriteria = this.value"
            placeholder="AI scoring criteria (optional, e.g. Active GitHub, clear project pitch, builder role)"
            class="w-full kuri-input border rounded-xl px-3.5 py-2.5 text-base sm:text-xs kuri-text-primary focus:outline-none focus:border-[#D20000]"
          />
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onclick="handleScorePendingApplicants()"
            ${adminState.aiScoring || pendingScoreCount === 0 ? 'disabled' : ''}
            class="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] disabled:opacity-50 text-white text-xs font-bold transition active:scale-[0.98]"
          >
            <i data-lucide="${adminState.aiScoring ? 'loader-2' : 'sliders-horizontal'}" class="w-3.5 h-3.5 ${adminState.aiScoring ? 'animate-spin' : ''}"></i>
            <span>${adminState.aiScoring ? 'Scoring...' : unscoredPendingCount > 0 ? `Score Unscored (${unscoredPendingCount})` : `Re-score Pending (${pendingScoreCount})`}</span>
          </button>
          <button
            type="button"
            onclick="toggleSortByAiScore()"
            class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border text-xs font-bold transition ${adminState.sortByAiScore ? 'bg-[#D20000]/10 border-[#D20000]/40 text-[#D20000] dark:text-[#E10600]' : 'kuri-surface kuri-text-secondary hover:opacity-85'}"
          >
            <i data-lucide="arrow-up-down" class="w-3.5 h-3.5"></i>
            <span>Sort by Score</span>
          </button>
        </div>
      </div>

      ${
        filtered.length === 0
          ? `
        <div class="kuri-surface border rounded-2xl p-10 text-center space-y-2">
          <i data-lucide="users" class="w-7 h-7 text-zinc-500 mx-auto"></i>
          <div class="text-sm font-bold kuri-text-primary">No Matching Applications</div>
          <p class="text-xs kuri-text-secondary">Applications submitted in the Mini App will appear here for review.</p>
        </div>
      `
          : `
        <!-- Mobile Stacked Cards (< md) -->
        <div class="md:hidden space-y-3">
          ${filtered
            .map(
              (app) => `
            <div class="kuri-card border rounded-2xl p-4 space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-sm font-extrabold kuri-text-primary truncate">${escapeHtml(app.attendeeName)}</div>
                  <div class="text-xs font-mono kuri-text-secondary truncate">${escapeHtml(app.handle)} • TG ${escapeHtml(app.tgId)}</div>
                </div>
                <div class="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                  ${renderAiScoreBadge(app)}
                  <span class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 ${statusBadgeClass(app.status)}">${escapeHtml(app.status)}</span>
                </div>
              </div>

              <div class="text-xs kuri-text-secondary space-y-1.5 kuri-surface border rounded-xl p-3">
                <div class="font-semibold kuri-text-primary">${escapeHtml(app.eventTitle)}</div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="px-2 py-0.5 rounded kuri-card border text-[10px] font-semibold kuri-text-primary">${escapeHtml(app.role)}</span>
                  ${app.priorityMatched ? `<span class="px-2 py-0.5 rounded-full bg-[#D20000]/10 border border-[#D20000]/30 text-[#D20000] dark:text-[#E10600] text-[10px] font-mono font-bold uppercase">${escapeHtml(app.priorityLabel || 'Priority')}</span>` : ''}
                  ${app.squadCode ? `<span class="font-mono text-[10px] font-bold text-[#D20000] dark:text-[#E10600]">Squad ${escapeHtml(app.squadCode)}</span>` : ''}
                </div>
                <div><span class="text-zinc-500">Submitted:</span> ${escapeHtml(app.createdAt || 'N/A')}</div>
                <div><span class="text-zinc-500">Org:</span> ${escapeHtml(app.organization || 'N/A')}</div>
                <div><span class="text-zinc-500">Phone:</span> <span class="font-mono">${escapeHtml(app.phone || 'N/A')}</span></div>
                ${app.github ? `<div><a href="${escapeHtml(app.github)}" target="_blank" rel="noopener noreferrer" class="text-[#D20000] dark:text-[#E10600] hover:underline font-mono break-all inline-flex items-center gap-1"><i data-lucide="external-link" class="w-3 h-3 shrink-0"></i><span>${escapeHtml(app.github)}</span></a></div>` : ''}
                ${app.pitch ? `<div class="pt-1 italic">"${escapeHtml(app.pitch)}"</div>` : ''}
                ${app.aiSummary ? `<div class="pt-1 text-[11px] font-medium kuri-text-primary border-t border-zinc-200 dark:border-zinc-800 mt-1.5">AI Note: ${escapeHtml(app.aiSummary)}</div>` : ''}
              </div>

              ${renderApplicantAnswers(app)}
              ${(app.status !== 'CHECKED_IN' || isSuperAdmin) ? `
                <div class="flex flex-wrap gap-2">
                  ${app.status === 'PENDING' ? `
                    <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'APPROVED')" class="flex-1 py-2.5 min-h-[44px] rounded-xl bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 border border-emerald-200 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition active:scale-95">Approve</button>
                    <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'REJECTED')" class="flex-1 py-2.5 min-h-[44px] rounded-xl kuri-surface hover:opacity-85 border kuri-text-secondary text-xs font-bold transition active:scale-95">Reject</button>
                  ` : app.status === 'APPROVED' ? `
                    <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'PENDING')" class="flex-1 py-2.5 min-h-[44px] rounded-xl kuri-surface hover:opacity-85 border kuri-text-primary text-xs font-bold transition active:scale-95">Move to Pending</button>
                    <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'REJECTED')" class="flex-1 py-2.5 min-h-[44px] rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950 border border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 text-xs font-bold transition active:scale-95">Revoke &amp; Reject</button>
                  ` : app.status === 'REJECTED' ? `
                    <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'APPROVED')" class="flex-1 py-2.5 min-h-[44px] rounded-xl bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 border border-emerald-200 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition active:scale-95">Re-Approve</button>
                    <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'PENDING')" class="flex-1 py-2.5 min-h-[44px] rounded-xl kuri-surface hover:opacity-85 border kuri-text-secondary text-xs font-bold transition active:scale-95">Move to Pending</button>
                  ` : ''}
                  ${isSuperAdmin ? `
                    <button type="button" onclick="confirmRemoveApplication('${escapeHtml(app.passId)}')" class="w-full py-2.5 px-3 min-h-[44px] rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-95">
                      <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                      <span>Remove / Allow Reapply</span>
                    </button>
                  ` : ''}
                </div>
              ` : ''}
            </div>
          `
            )
            .join('')}
        </div>

        <!-- Desktop Multi-Column Table (>= md) -->
        <div class="hidden md:block kuri-card border rounded-2xl overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase tracking-wider kuri-text-secondary">
                <th class="py-3 px-4">Applicant</th>
                <th class="py-3 px-4">Event</th>
                <th class="py-3 px-4">Role / Org / GitHub</th>
                <th class="py-3 px-4">Status</th>
                <th class="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
              ${filtered
                .map(
                  (app) => `
                <tr class="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition">
                  <td class="py-3.5 px-4 align-top">
                    <div class="font-bold kuri-text-primary flex flex-wrap items-center gap-1.5">
                      <span>${escapeHtml(app.attendeeName)}</span>
                      ${app.priorityMatched ? `<span class="px-2 py-0.5 rounded-full bg-[#D20000]/10 border border-[#D20000]/30 text-[#D20000] dark:text-[#E10600] text-[10px] font-mono font-bold uppercase">${escapeHtml(app.priorityLabel || 'Priority')}</span>` : ''}
                    </div>
                    <div class="font-mono text-[11px] kuri-text-secondary">${escapeHtml(app.handle)}</div>
                    <div class="font-mono text-[10px] text-zinc-500">TG ${escapeHtml(app.tgId)} • ${escapeHtml(app.phone || 'N/A')}</div>
                  </td>
                  <td class="py-3.5 px-4 align-top">
                    <div class="font-semibold kuri-text-primary">${escapeHtml(app.eventTitle)}</div>
                    <div class="font-mono text-[10px] text-zinc-500">Submitted ${escapeHtml(app.createdAt || 'N/A')}</div>
                    ${app.squadCode ? `<div class="font-mono text-[11px] text-[#D20000] dark:text-[#E10600]">Squad: ${escapeHtml(app.squadCode)}</div>` : ''}
                  </td>
                  <td class="py-3.5 px-4 align-top max-w-xs">
                    <div class="font-semibold kuri-text-primary">${escapeHtml(app.role)}</div>
                    <div class="kuri-text-secondary">${escapeHtml(app.organization || 'N/A')}</div>
                    ${app.github ? `<a href="${escapeHtml(app.github)}" target="_blank" rel="noopener noreferrer" class="text-[#D20000] dark:text-[#E10600] hover:underline font-mono text-[11px] break-all">${escapeHtml(app.github)}</a>` : ''}
                  </td>
                  <td class="py-3.5 px-4 align-top">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold inline-block ${statusBadgeClass(app.status)}">${escapeHtml(app.status)}</span>
                      ${renderAiScoreBadge(app)}
                    </div>
                    ${app.aiSummary ? `<div class="text-[11px] kuri-text-secondary mt-1.5 max-w-[220px] leading-snug">${escapeHtml(app.aiSummary)}</div>` : ''}
                  </td>
                  <td class="py-3.5 px-4 align-top text-right whitespace-nowrap">
                    ${renderApplicantAnswers(app)}
                    <div class="inline-flex flex-wrap items-center justify-end gap-1.5">
                      ${app.status === 'PENDING' ? `
                        <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'APPROVED')" class="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 border border-emerald-200 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold transition">Approve</button>
                        <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'REJECTED')" class="px-3 py-1.5 rounded-lg kuri-surface hover:opacity-85 border kuri-text-secondary text-[11px] font-bold transition">Reject</button>
                      ` : app.status === 'APPROVED' ? `
                        <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'PENDING')" class="px-3 py-1.5 rounded-lg kuri-surface hover:opacity-85 border kuri-text-primary text-[11px] font-bold transition">Move to Pending</button>
                        <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'REJECTED')" class="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950 border border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 text-[11px] font-bold transition">Revoke &amp; Reject</button>
                      ` : app.status === 'REJECTED' ? `
                        <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'APPROVED')" class="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 border border-emerald-200 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold transition">Re-Approve</button>
                        <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'PENDING')" class="px-3 py-1.5 rounded-lg kuri-surface hover:opacity-85 border kuri-text-secondary text-[11px] font-bold transition">Move to Pending</button>
                      ` : ''}
                      ${isSuperAdmin ? `
                        <button type="button" onclick="confirmRemoveApplication('${escapeHtml(app.passId)}')" class="px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-[11px] font-bold inline-flex items-center gap-1 transition">
                          <i data-lucide="trash-2" class="w-3 h-3"></i>
                          <span>Remove / Allow Reapply</span>
                        </button>
                      ` : ''}
                    </div>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;
}

function renderAdminScannerTab(visibleEvents, visibleApps) {
  const events = visibleEvents;
  const allApps = visibleApps;
  const isSelectedEvent = (application) =>
    adminState.scannerEventId === 'ALL' || application.eventId === adminState.scannerEventId;
  const approved = allApps.filter((application) =>
    isSelectedEvent(application)
    && application.status === 'APPROVED'
    && typeof application.passCode === 'string'
    && application.passCode.trim().length > 0
  );
  const checkedIn = allApps.filter((application) =>
    isSelectedEvent(application) && application.status === 'CHECKED_IN'
  );
  const passCount = approved.length + checkedIn.length;

  return `
    <div class="max-w-xl mx-auto space-y-5">
      <div class="kuri-card border rounded-2xl p-4 sm:p-5 space-y-4">
        <div class="flex items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-extrabold kuri-text-primary">Door Check-In Scanner</h2>
            <p class="text-xs kuri-text-secondary">Scan an approved entry QR or enter its pass code.</p>
          </div>
          <div class="text-right shrink-0">
            <div class="text-lg font-extrabold font-mono text-emerald-600 dark:text-emerald-400">${checkedIn.length} / ${passCount}</div>
            <div class="text-[10px] text-zinc-500 uppercase">Checked In</div>
          </div>
        </div>

        <button type="button" onclick="handleScanQr()" class="w-full py-4 min-h-[56px] rounded-2xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-2.5 transition active:scale-[0.98] shadow-lg shadow-red-950/30">
          <i data-lucide="qr-code" class="w-5 h-5"></i>
          <span>Scan Attendee QR</span>
        </button>

        <div>
          <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Active Event Filter</label>
          ${renderKuriSelect('scannerEventFilter', adminState.scannerEventId, [
            { value: 'ALL', label: 'All Approved Events' },
            ...events.map((event) => ({ value: event.id, label: event.title })),
          ], { label: 'Active event filter', onchange: 'setScannerEvent(this.value)' })}
        </div>

        <div class="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <label class="block text-[11px] font-semibold kuri-text-secondary">Manual Pass Code / QR</label>
          <div class="flex flex-col sm:flex-row gap-2">
            <input id="adminScanInput" type="text" placeholder="KURI-ABCD-EFGH" class="w-full sm:flex-1 kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono uppercase outline-none" />
            <button type="button" onclick="handleManualCheckIn()" class="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-xl kuri-surface border kuri-text-primary hover:opacity-85 text-xs font-bold transition shrink-0">Verify Pass</button>
          </div>
        </div>

        ${
          adminState.lastScanResult
            ? `
          <section aria-live="polite" class="overflow-hidden rounded-2xl border ${
            adminState.lastScanResult.ok
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40'
              : 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40'
          }">
            <div class="h-1 ${adminState.lastScanResult.ok ? 'bg-emerald-500' : 'bg-red-600'}"></div>
            <div class="p-4 space-y-3">
              <div class="flex items-start gap-3">
                <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  adminState.lastScanResult.ok
                    ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300'
                }">
                  <i data-lucide="${adminState.lastScanResult.ok ? 'circle-check' : 'circle-x'}" class="w-5 h-5"></i>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="text-[10px] font-mono font-bold uppercase tracking-wider ${
                    adminState.lastScanResult.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'
                  }">${adminState.lastScanResult.ok ? 'CHECK-IN APPROVED' : 'CHECK-IN NOT APPROVED'}</div>
                  <h3 class="text-sm font-extrabold kuri-text-primary mt-0.5">${escapeHtml(adminState.lastScanResult.title || 'Pass Verification')}</h3>
                  <p class="text-xs kuri-text-secondary mt-1">${escapeHtml(adminState.lastScanResult.message)}</p>
                </div>
              </div>
              ${adminState.lastScanResult.ok ? `
                <div class="grid grid-cols-2 gap-3 rounded-xl kuri-card border p-3 text-xs">
                  <div class="min-w-0">
                    <div class="text-[10px] font-mono uppercase kuri-text-secondary">Attendee</div>
                    <div class="font-semibold kuri-text-primary truncate">${escapeHtml(adminState.lastScanResult.attendeeName)}</div>
                  </div>
                  <div class="min-w-0">
                    <div class="text-[10px] font-mono uppercase kuri-text-secondary">Event</div>
                    <div class="font-semibold kuri-text-primary truncate">${escapeHtml(adminState.lastScanResult.eventTitle)}</div>
                  </div>
                  <div class="min-w-0">
                    <div class="text-[10px] font-mono uppercase kuri-text-secondary">Pass Code</div>
                    <div class="font-mono font-bold kuri-text-primary truncate">${escapeHtml(adminState.lastScanResult.passCode)}</div>
                  </div>
                  <div class="min-w-0">
                    <div class="text-[10px] font-mono uppercase kuri-text-secondary">Checked In</div>
                    <div class="font-semibold kuri-text-primary truncate">${escapeHtml(adminState.lastScanResult.checkedInAt || 'Just now')}</div>
                  </div>
                </div>
              ` : ''}
            </div>
          </section>
        `
            : ''
        }
      </div>
    </div>
  `;
}

function renderAdminGalleryTab() {
  const items = getSocialProofGallery();
  const staged = Array.isArray(adminState.galleryPendingFiles) ? adminState.galleryPendingFiles : [];
  return `
    <div class="space-y-5">
      <div class="kuri-card border rounded-2xl p-4 sm:p-5 space-y-4">
        <div>
          <h2 class="text-sm font-extrabold uppercase tracking-wider kuri-text-primary">Social Proof Gallery</h2>
          <p class="text-xs kuri-text-secondary mt-1">Upload real event &amp; QR check-in photos. Only Super Admins can add or remove gallery photos shown on the landing page.</p>
        </div>

        <div class="grid sm:grid-cols-2 gap-3">
          <div>
            <label for="galleryEventLabel" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Event label <span class="font-normal">(optional)</span></label>
            <input id="galleryEventLabel" type="text" maxlength="80" placeholder="e.g. Tech Summit • Campus Hall" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
          </div>
          <div>
            <label for="galleryCaption" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Caption <span class="font-normal">(optional)</span></label>
            <input id="galleryCaption" type="text" maxlength="140" placeholder="e.g. Verified. Scanned. In." class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs" />
          </div>
        </div>

        <div class="space-y-3">
          <label for="galleryFilesInput" class="block text-[11px] font-semibold kuri-text-secondary">Add photos to upload queue (JPG, PNG, WebP, max 5 MB each — pick multiple or add more in batches)</label>
          <div class="flex flex-col sm:flex-row gap-2.5">
            <input id="galleryFilesInput" type="file" accept="image/jpeg,image/png,image/webp" multiple onchange="handleGalleryFilesSelected(event)" class="w-full sm:flex-1 kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#D20000]/10 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#D20000]" />
            <button id="galleryUploadBtn" type="button" onclick="handleGalleryBatchUpload()" ${staged.length ? '' : 'disabled'} class="min-h-[44px] px-5 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition shrink-0">
              <i data-lucide="upload" class="w-4 h-4"></i>
              <span>${staged.length ? `Upload ${staged.length} Photo${staged.length === 1 ? '' : 's'}` : 'Upload to Gallery'}</span>
            </button>
          </div>

          ${staged.length ? `
            <div class="kuri-surface border rounded-xl p-3 space-y-2">
              <div class="flex items-center justify-between text-[11px]">
                <span class="font-mono font-bold kuri-text-primary">${staged.length} photo${staged.length === 1 ? '' : 's'} queued</span>
                <button type="button" onclick="clearGalleryQueue()" class="text-zinc-500 hover:text-[#D20000] font-semibold">Clear queue</button>
              </div>
              <div class="flex flex-wrap gap-2">
                ${staged.map((entry, idx) => `
                  <div class="relative w-16 h-20 rounded-lg overflow-hidden border border-zinc-300 dark:border-zinc-700 bg-zinc-950">
                    <img src="${escapeHtml(entry.previewUrl)}" alt="${escapeHtml(entry.file.name)}" class="w-full h-full object-cover" />
                    <button type="button" onclick="removeQueuedGalleryFile(${idx})" aria-label="Remove queued photo" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center hover:bg-[#D20000] transition">
                      <i data-lucide="x" class="w-3 h-3"></i>
                    </button>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
          <p id="galleryUploadError" class="hidden text-xs text-red-600 dark:text-red-400"></p>
        </div>
      </div>

      ${
        items.length === 0
          ? `
        <div class="kuri-surface border rounded-2xl p-10 text-center space-y-2">
          <i data-lucide="images" class="w-7 h-7 text-zinc-500 mx-auto"></i>
          <div class="text-sm font-bold kuri-text-primary">No Social Proof Photos Yet</div>
          <p class="text-xs kuri-text-secondary">Upload check-in or event photos above to display the gallery on the landing page.</p>
        </div>
      `
          : `
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          ${items
            .map(
              (item) => `
            <div class="kuri-card border rounded-2xl overflow-hidden flex flex-col">
              <div class="aspect-[3/4] bg-zinc-950 overflow-hidden">
                <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.caption || item.event_label || 'Gallery photo')}" loading="lazy" class="w-full h-full object-cover" />
              </div>
              <div class="p-3 space-y-2 flex-1 flex flex-col justify-between">
                <div class="space-y-1.5 min-w-0">
                  <input id="galleryItemLabel_${escapeHtml(item.id)}" type="text" maxlength="80" value="${escapeHtml(item.event_label || '')}" placeholder="Event name" class="w-full kuri-input border rounded-lg px-2.5 py-1.5 text-xs" />
                  ${item.caption ? `<div class="text-[11px] kuri-text-secondary line-clamp-2">${escapeHtml(item.caption)}</div>` : ''}
                </div>
                <div class="flex gap-1.5">
                  <button type="button" onclick="handleSaveGalleryItemLabel('${escapeHtml(item.id)}')" class="flex-1 min-h-[36px] rounded-xl kuri-surface border kuri-text-primary text-xs font-bold hover:opacity-85 transition">Save Name</button>
                  <button type="button" onclick="handleDeleteGalleryItem('${escapeHtml(item.id)}')" class="min-h-[36px] px-3 rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs font-bold inline-flex items-center justify-center transition" title="Remove">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                  </button>
                </div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `
      }
    </div>
  `;
}

function handleGalleryFilesSelected(e) {
  const files = Array.from(e.currentTarget?.files || []);
  if (!files.length) return;
  if (!Array.isArray(adminState.galleryPendingFiles)) {
    adminState.galleryPendingFiles = [];
  }
  for (const file of files) {
    adminState.galleryPendingFiles.push({
      file,
      previewUrl: URL.createObjectURL(file),
    });
  }
  e.currentTarget.value = '';
  renderAdminApp();
}

function removeQueuedGalleryFile(index) {
  const list = adminState.galleryPendingFiles || [];
  const [removed] = list.splice(index, 1);
  if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
  renderAdminApp();
}

function clearGalleryQueue() {
  for (const entry of adminState.galleryPendingFiles || []) {
    if (entry?.previewUrl) URL.revokeObjectURL(entry.previewUrl);
  }
  adminState.galleryPendingFiles = [];
  renderAdminApp();
}

async function handleGalleryBatchUpload() {
  const staged = Array.isArray(adminState.galleryPendingFiles) ? adminState.galleryPendingFiles : [];
  const errEl = document.getElementById('galleryUploadError');
  const btn = document.getElementById('galleryUploadBtn');
  if (!staged.length) {
    if (errEl) {
      errEl.textContent = 'Select at least one photo first.';
      errEl.classList.remove('hidden');
    }
    return;
  }
  errEl?.classList.add('hidden');
  const eventLabel = document.getElementById('galleryEventLabel')?.value || '';
  const caption = document.getElementById('galleryCaption')?.value || '';
  if (btn) btn.disabled = true;
  let uploaded = 0;
  let lastError = null;
  const remaining = [];
  for (let i = 0; i < staged.length; i += 1) {
    if (btn) btn.innerHTML = `<i data-lucide="loader-circle" class="w-4 h-4 animate-spin"></i><span>Uploading ${i + 1}/${staged.length}...</span>`;
    window.lucide?.createIcons?.();
    try {
      await addSocialProofItem({
        file: staged[i].file,
        caption,
        eventLabel,
        userId: adminState.auth.id,
      });
      if (staged[i].previewUrl) URL.revokeObjectURL(staged[i].previewUrl);
      uploaded += 1;
    } catch (err) {
      lastError = err;
      remaining.push(staged[i]);
    }
  }
  adminState.galleryPendingFiles = remaining;
  if (uploaded > 0) {
    showToast(`Uploaded ${uploaded} photo${uploaded === 1 ? '' : 's'} to Social Proof Gallery.`, 'adminToast', 'adminToastText');
  } else if (lastError) {
    showToast(lastError.message || 'Could not upload gallery photo.', 'adminToast', 'adminToastText');
  }
  renderAdminApp();
  if (lastError) {
    const nextErr = document.getElementById('galleryUploadError');
    if (nextErr) {
      nextErr.textContent = lastError.message || 'Some photos could not be uploaded.';
      nextErr.classList.remove('hidden');
    }
  }
}

async function handleSaveGalleryItemLabel(itemId) {
  const item = getSocialProofGallery().find((entry) => entry.id === itemId);
  const input = document.getElementById(`galleryItemLabel_${itemId}`);
  if (!item || !input) return;
  try {
    await updateSocialProofItem(itemId, {
      eventLabel: input.value,
      caption: item.caption || '',
    });
    showToast('Event name updated.', 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (err) {
    showToast(err.message || 'Could not update event name.', 'adminToast', 'adminToastText');
  }
}

async function handleDeleteGalleryItem(itemId) {
  const item = getSocialProofGallery().find((entry) => entry.id === itemId);
  if (!item) return;
  try {
    await deleteSocialProofItem(item);
    showToast('Photo removed from Social Proof Gallery.', 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (err) {
    showToast(err.message || 'Could not remove photo.', 'adminToast', 'adminToastText');
  }
}

function renderAdminOrganizersTab() {
  const organizers = getOrganizers();
  const allEvents = getEvents();

  const orgBadgeClass = (st) =>
    st === 'APPROVED'
      ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70'
      : st === 'SUSPENDED'
        ? 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/70'
        : 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70';

  return `
    <div class="space-y-5">
      <div class="kuri-surface border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-extrabold uppercase tracking-wider kuri-text-primary">Staff &amp; Permissions (${organizers.length})</h2>
          <p class="text-xs kuri-text-secondary">Create instant staff accounts (no email confirmation) or manage pending organizers.</p>
        </div>
        <span class="text-[10px] font-mono uppercase tracking-wider text-[#D20000] dark:text-[#E10600]">Super Admin Only</span>
      </div>

      <form onsubmit="handleCreateStaffAccount(event)" class="kuri-card border rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div class="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
          <div class="flex items-center gap-2">
            <i data-lucide="user-plus" class="w-4 h-4 text-[#D20000]"></i>
            <h3 class="text-xs font-extrabold uppercase tracking-wider kuri-text-primary">Create Staff Account (Instant Access)</h3>
          </div>
          <span class="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">No Email Confirm</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label for="newStaffRole" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Access Role</label>
            <select id="newStaffRole" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none">
              <option value="DOOR_STAFF">Door Check-In Staff (Scanner Only)</option>
              <option value="ORGANIZER">Event Organizer (Full Organizer)</option>
            </select>
          </div>
          <div>
            <label for="newStaffName" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Full Name</label>
            <input id="newStaffName" type="text" required placeholder="e.g. Gate Team 1" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none" />
          </div>
          <div>
            <label for="newStaffOrg" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Team / Organization</label>
            <input id="newStaffOrg" type="text" placeholder="e.g. Kuri Door Team" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none" />
          </div>
          <div>
            <label for="newStaffEmail" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Login Email</label>
            <input id="newStaffEmail" type="email" required placeholder="e.g. gate1@kuri.app" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none" />
          </div>
          <div>
            <label for="newStaffTgId" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Telegram ID <span class="font-normal">(optional)</span></label>
            <input id="newStaffTgId" type="text" inputmode="numeric" placeholder="e.g. 7474694472" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono outline-none" />
          </div>
          <div>
            <label for="newStaffPassword" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Password (min 8 chars)</label>
            <div class="flex gap-1.5">
              <input id="newStaffPassword" type="text" required minlength="8" placeholder="Min 8 characters" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono outline-none" />
              <button type="button" onclick="generateStaffPassword()" class="px-3 rounded-xl kuri-surface border text-[11px] font-bold kuri-text-primary hover:opacity-85 shrink-0">Gen</button>
            </div>
          </div>
        </div>

        <div class="flex justify-end">
          <button id="createStaffSubmitBtn" type="submit" class="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition">
            <i data-lucide="plus" class="w-4 h-4"></i>
            <span>Create &amp; Activate Account</span>
          </button>
        </div>
      </form>

      ${
        organizers.length === 0
          ? `
        <div class="kuri-surface border rounded-2xl p-10 text-center space-y-2">
          <i data-lucide="user-check" class="w-7 h-7 text-zinc-500 mx-auto"></i>
          <div class="text-sm font-bold kuri-text-primary">No Staff or Organizer Accounts Yet</div>
          <p class="text-xs kuri-text-secondary">Use the instant form above to create Door Check-In Staff or Event Organizers.</p>
        </div>
      `
          : `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${organizers
            .map((org) => {
              const evCount = allEvents.filter((e) => e.organizerId === org.id).length;
              const isDoor = org.role === 'DOOR_STAFF';
              return `
              <div class="kuri-card border rounded-2xl p-4 space-y-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5 mb-1">
                      <span class="px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${isDoor ? 'bg-[#D20000]/10 text-[#D20000] border border-[#D20000]/30' : 'kuri-surface border kuri-text-secondary'}">${isDoor ? 'DOOR CHECK-IN' : 'ORGANIZER'}</span>
                    </div>
                    <div class="text-sm font-extrabold kuri-text-primary truncate">${escapeHtml(org.orgName)}</div>
                    <div class="text-xs kuri-text-secondary truncate">${escapeHtml(org.name)}${org.email ? ` • ${escapeHtml(org.email)}` : ''}${org.tgId ? ` • <span class="font-mono">TG ${escapeHtml(org.tgId)}</span>` : ''}</div>
                  </div>
                  <span class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 ${orgBadgeClass(org.status)}">${escapeHtml(org.status)}</span>
                </div>

                <div class="flex items-center justify-between text-xs kuri-surface border rounded-xl px-3 py-2">
                  <span class="kuri-text-secondary">${isDoor ? 'Access Scope' : 'Published Events'}</span>
                  <span class="font-mono font-bold kuri-text-primary">${isDoor ? 'Scanner Only (Open Events)' : evCount}</span>
                </div>

                <div class="grid grid-cols-3 gap-2">
                  <button type="button" onclick="handleUpdateOrganizerStatus('${escapeHtml(org.id)}', 'APPROVED')" class="py-2 min-h-[44px] rounded-xl bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 border border-emerald-200 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition">Approve</button>
                  <button type="button" onclick="handleUpdateOrganizerStatus('${escapeHtml(org.id)}', 'SUSPENDED')" class="py-2 min-h-[44px] rounded-xl kuri-surface border kuri-text-secondary hover:opacity-85 text-xs font-bold transition">Suspend</button>
                  <button type="button" onclick="handleDeleteOrganizer('${escapeHtml(org.id)}')" class="py-2 min-h-[44px] rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs font-bold transition">Delete</button>
                </div>
              </div>
            `;
            })
            .join('')}
        </div>
      `
      }
    </div>
  `;
}

function setAdminSelectOpen(wrapper, isOpen) {
  const trigger = wrapper.querySelector('.kuri-select-trigger');
  const menu = wrapper.querySelector('.kuri-select-menu');
  const select = wrapper.querySelector('select');
  if (!trigger || !menu || !select) return;

  wrapper.classList.toggle('is-open', isOpen);
  trigger.setAttribute('aria-expanded', String(isOpen));
  menu.hidden = !isOpen;

  if (isOpen) {
    setAdminSelectActiveOption(wrapper, select.selectedIndex);
  } else {
    trigger.removeAttribute('aria-activedescendant');
  }
}

function setAdminSelectActiveOption(wrapper, index) {
  const trigger = wrapper.querySelector('.kuri-select-trigger');
  const options = Array.from(wrapper.querySelectorAll('[data-kuri-select-option]'));
  if (!trigger || options.length === 0) return;

  const enabledOptions = options.filter((option) => option.getAttribute('aria-disabled') !== 'true');
  if (enabledOptions.length === 0) return;

  let activeOption = options[index];
  if (!activeOption || activeOption.disabled) activeOption = enabledOptions[0];
  options.forEach((option) => option.classList.toggle('is-active', option === activeOption));
  wrapper.dataset.activeIndex = activeOption.dataset.optionIndex;
  trigger.setAttribute('aria-activedescendant', activeOption.id);
  activeOption.scrollIntoView({ block: 'nearest' });
}

function closeAdminSelectMenus(root, exceptWrapper) {
  root.querySelectorAll('.kuri-select-root.is-open').forEach((wrapper) => {
    if (wrapper !== exceptWrapper) setAdminSelectOpen(wrapper, false);
  });
}

function enhanceAdminSelects(root) {
  const selects = root.querySelectorAll('select:not([data-kuri-enhanced])');
  selects.forEach((select) => {
    const computedStyle = window.getComputedStyle(select);
    const widthClasses = Array.from(select.classList).filter((className) =>
      /^(?:(?:sm|md|lg|xl|2xl):)?(?:w-|min-w-|max-w-)/.test(className)
    );
    const wrapper = document.createElement('div');
    wrapper.className = `kuri-select-root ${widthClasses.join(' ')}`.trim();

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'kuri-select-trigger';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', select.getAttribute('aria-label') || 'Choose an option');
    trigger.disabled = select.disabled;
    trigger.style.fontSize = computedStyle.fontSize;
    trigger.style.fontFamily = computedStyle.fontFamily;
    trigger.style.fontWeight = computedStyle.fontWeight;
    trigger.style.lineHeight = computedStyle.lineHeight;
    trigger.style.letterSpacing = computedStyle.letterSpacing;

    const value = document.createElement('span');
    value.className = 'kuri-select-value';
    trigger.appendChild(value);

    const chevron = document.createElement('i');
    chevron.dataset.lucide = 'chevron-down';
    chevron.className = 'kuri-select-chevron';
    trigger.appendChild(chevron);

    const menu = document.createElement('div');
    menu.id = `kuri-select-menu-${++enhanceAdminSelects.menuId}`;
    menu.className = 'kuri-select-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    trigger.setAttribute('aria-controls', menu.id);

    Array.from(select.options).forEach((nativeOption, index) => {
      const option = document.createElement('div');
      option.id = `${menu.id}-option-${index}`;
      option.className = 'kuri-select-option';
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(index === select.selectedIndex));
      option.setAttribute('aria-disabled', String(nativeOption.disabled));
      option.dataset.kuriSelectOption = 'true';
      option.dataset.optionIndex = String(index);
      const label = document.createElement('span');
      label.textContent = nativeOption.label || nativeOption.textContent.trim();
      option.appendChild(label);

      const check = document.createElement('i');
      check.dataset.lucide = 'check';
      check.className = 'kuri-select-check';
      option.appendChild(check);
      menu.appendChild(option);
    });

    select.dataset.kuriEnhanced = 'true';
    select.classList.add('kuri-native-select');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    select.parentNode.insertBefore(wrapper, select);
    wrapper.append(select, trigger, menu);

    const updateValue = () => {
      const selectedOption = select.options[select.selectedIndex];
      value.textContent = selectedOption ? selectedOption.label || selectedOption.textContent.trim() : 'Choose an option';
      Array.from(menu.children).forEach((option, index) => {
        option.setAttribute('aria-selected', String(index === select.selectedIndex));
      });
    };
    updateValue();
    select.addEventListener('change', updateValue);
  });

  if (root.dataset.kuriSelectEventsBound === 'true') return;
  root.dataset.kuriSelectEventsBound = 'true';

  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const option = target.closest('[data-kuri-select-option]');
    if (option) {
      const wrapper = option.closest('.kuri-select-root');
      const select = wrapper && wrapper.querySelector('select');
      const nextIndex = Number(option.dataset.optionIndex);
      if (!wrapper || !select || option.getAttribute('aria-disabled') === 'true' || select.disabled) return;

      const changed = select.selectedIndex !== nextIndex;
      select.selectedIndex = nextIndex;
      const selectedValue = select.options[nextIndex];
      const value = wrapper.querySelector('.kuri-select-value');
      if (value && selectedValue) value.textContent = selectedValue.label || selectedValue.textContent.trim();
      wrapper.querySelectorAll('[data-kuri-select-option]').forEach((item, index) => {
        item.setAttribute('aria-selected', String(index === nextIndex));
      });
      closeAdminSelectMenus(root);
      wrapper.querySelector('.kuri-select-trigger')?.focus();
      if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    const trigger = target.closest('.kuri-select-trigger');
    if (trigger) {
      const wrapper = trigger.closest('.kuri-select-root');
      const isOpening = trigger.getAttribute('aria-expanded') !== 'true';
      closeAdminSelectMenus(root, wrapper);
      if (wrapper) setAdminSelectOpen(wrapper, isOpening);
      return;
    }

    closeAdminSelectMenus(root);
  });

  root.addEventListener('keydown', (event) => {
    const trigger = event.target instanceof Element ? event.target.closest('.kuri-select-trigger') : null;
    if (!trigger) return;

    const wrapper = trigger.closest('.kuri-select-root');
    const select = wrapper && wrapper.querySelector('select');
    if (!wrapper || !select) return;

    const isOpen = trigger.getAttribute('aria-expanded') === 'true';
    const activeIndex = Number(wrapper.dataset.activeIndex ?? select.selectedIndex);
    const enabledOptions = Array.from(select.options)
      .map((option, index) => ({ option, index }))
      .filter(({ option }) => !option.disabled);

    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        setAdminSelectOpen(wrapper, false);
      }
    } else if (event.key === 'Tab') {
      setAdminSelectOpen(wrapper, false);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        closeAdminSelectMenus(root, wrapper);
        setAdminSelectOpen(wrapper, true);
      } else {
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        const currentPosition = enabledOptions.findIndex(({ index }) => index === activeIndex);
        const nextPosition = Math.max(0, Math.min(enabledOptions.length - 1, currentPosition + direction));
        if (enabledOptions[nextPosition]) setAdminSelectActiveOption(wrapper, enabledOptions[nextPosition].index);
      }
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      if (!isOpen) setAdminSelectOpen(wrapper, true);
      const target = event.key === 'Home' ? enabledOptions[0] : enabledOptions[enabledOptions.length - 1];
      if (target) setAdminSelectActiveOption(wrapper, target.index);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!isOpen) {
        setAdminSelectOpen(wrapper, true);
      } else {
        const nextIndex = Number(wrapper.dataset.activeIndex);
        const option = select.options[nextIndex];
        if (option && !option.disabled) {
          select.selectedIndex = nextIndex;
          const value = wrapper.querySelector('.kuri-select-value');
          if (value) value.textContent = option.label || option.textContent.trim();
          wrapper.querySelectorAll('[data-kuri-select-option]').forEach((item, index) => {
            item.setAttribute('aria-selected', String(index === nextIndex));
          });
          closeAdminSelectMenus(root);
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }
  });

  document.addEventListener('click', (event) => {
    if (event.target instanceof Node && !root.contains(event.target)) closeAdminSelectMenus(root);
  });
}

enhanceAdminSelects.menuId = 0;

function renderAdminApp() {
  const root = document.getElementById('adminRoot');
  if (!root) return;

  if (!adminState.auth.authenticated) {
    root.innerHTML = renderAdminSignInGate();
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const { isSuperAdmin, isDoorStaff, visibleEvents, visibleApps } = getAdminScopeData();

  const tabs = isDoorStaff
    ? [{ id: 'scanner', label: 'Door Check-In', icon: 'scan-line' }]
    : [
        { id: 'events', label: 'Publish & Manage', icon: 'calendar-plus' },
        { id: 'applicants', label: 'Applicant Queue', icon: 'users' },
        { id: 'scanner', label: 'Door Check-In', icon: 'scan-line' },
        ...(isSuperAdmin ? [
          { id: 'gallery', label: 'Social Proof Gallery', icon: 'images' },
          { id: 'organizers', label: 'Organizers & Permissions', icon: 'shield' },
        ] : []),
      ];

  if (isDoorStaff) {
    adminState.activeTab = 'scanner';
  } else if (!isSuperAdmin && (adminState.activeTab === 'organizers' || adminState.activeTab === 'gallery')) {
    adminState.activeTab = 'events';
  }

  const readyCheckInCount = visibleApps.filter((a) => a.status === 'APPROVED').length;
  const pendingCount = visibleApps.filter((a) => a.status === 'PENDING').length;
  const checkedInCount = visibleApps.filter((a) => a.checkedIn).length;
  const orgInitials = String(adminState.auth.name || adminState.auth.orgName || 'KO').slice(0, 2).toUpperCase();
  const isDark = document.documentElement.classList.contains('dark');
  const roleBadgeText = isSuperAdmin
    ? 'SUPER ADMIN • GLOBAL ACCESS'
    : isDoorStaff
      ? 'DOOR CHECK-IN • SCANNER ONLY'
      : 'ORGANIZER • SCOPED ACCESS';

  root.innerHTML = `
    <div class="min-h-screen w-full max-w-full overflow-x-hidden flex flex-col">
      <header class="sticky top-0 z-30 kuri-header border-b transition-colors">
        <div class="max-w-6xl mx-auto px-3 py-2.5 sm:px-6 sm:h-16 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <a href="index.html" class="flex items-center shrink-0">${KURI_LOGO_IMG}</a>
            <span class="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
              isSuperAdmin
                ? 'bg-[#D20000]/10 dark:bg-[#C80000]/20 border border-[#D20000]/30 text-[#D20000] dark:text-[#E10600]'
                : 'kuri-surface border kuri-text-secondary'
            }">${roleBadgeText}</span>
          </div>

          <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button id="themeToggleBtn" onclick="toggleTheme()" aria-label="Toggle theme" title="Switch Light / Dark Mode" class="w-9 h-9 rounded-full kuri-surface border flex items-center justify-center kuri-text-secondary hover:text-[#D20000] transition active:scale-95">
              <i data-lucide="${isDark ? 'sun' : 'moon'}" id="themeToggleIcon" class="w-4 h-4"></i>
            </button>
            <div class="hidden sm:flex items-center gap-2 kuri-surface border pl-1.5 pr-3 py-1 rounded-full">
              <div class="w-6 h-6 rounded-full bg-gradient-to-br from-[#D20000] to-zinc-800 flex items-center justify-center text-[10px] font-bold text-white border border-red-500/30">${escapeHtml(orgInitials)}</div>
              <span class="text-[11px] font-mono kuri-text-primary">${escapeHtml(adminState.auth.orgName || adminState.auth.name)}</span>
            </div>
            <button type="button" onclick="handleAdminSignOut()" class="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full kuri-surface border text-xs font-semibold kuri-text-primary hover:opacity-85 transition active:scale-95">
              <i data-lucide="log-out" class="w-3.5 h-3.5"></i>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <!-- Mobile Role Badge + Sticky Horizontal Scrollable Pill Tabs -->
      <div class="md:hidden sticky top-[57px] z-20 kuri-header border-b px-3 py-2 space-y-2">
        <div class="flex items-center justify-between">
          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider ${
            isSuperAdmin
              ? 'bg-[#D20000]/10 dark:bg-[#C80000]/20 border border-[#D20000]/30 text-[#D20000] dark:text-[#E10600]'
              : 'kuri-surface border kuri-text-secondary'
          }">${roleBadgeText}</span>
          <span class="text-[10px] font-mono kuri-text-secondary truncate ml-2">${escapeHtml(adminState.auth.orgName || adminState.auth.name)}</span>
        </div>
        <div class="overflow-x-auto no-scrollbar flex gap-2">
          ${tabs
            .map(
              (t) => `
            <button type="button" onclick="switchAdminTab('${t.id}')" class="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition active:scale-95 ${
              adminState.activeTab === t.id
                ? 'bg-[#D20000] text-white shadow-md shadow-red-950/30'
                : 'kuri-surface border kuri-text-secondary'
            }">
              <i data-lucide="${t.icon}" class="w-4 h-4"></i>
              <span>${t.label}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6 flex-1">
        ${
          isDoorStaff
            ? `
          <div class="grid grid-cols-3 gap-2.5 sm:gap-4">
            <div class="kuri-card border rounded-xl p-3 sm:p-3.5">
              <div class="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Open Events</div>
              <div class="text-xl font-extrabold font-mono kuri-text-primary mt-0.5">${visibleEvents.length}</div>
            </div>
            <div class="kuri-card border rounded-xl p-3 sm:p-3.5">
              <div class="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Ready to Scan</div>
              <div class="text-xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">${readyCheckInCount}</div>
            </div>
            <div class="kuri-card border rounded-xl p-3 sm:p-3.5">
              <div class="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Checked In</div>
              <div class="text-xl font-extrabold font-mono text-[#D20000] dark:text-[#E10600] mt-0.5">${checkedInCount}</div>
            </div>
          </div>
        `
            : `
          <!-- Responsive KPI Metrics Grid (2x2 mobile, 4-col desktop) -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
            <div class="kuri-card border rounded-xl p-3 sm:p-3.5">
              <div class="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Total Events</div>
              <div class="text-xl font-extrabold font-mono kuri-text-primary mt-0.5">${visibleEvents.length}</div>
            </div>
            <div class="kuri-card border rounded-xl p-3 sm:p-3.5">
              <div class="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Total Applicants</div>
              <div class="text-xl font-extrabold font-mono kuri-text-primary mt-0.5">${visibleApps.length}</div>
            </div>
            <div class="kuri-card border rounded-xl p-3 sm:p-3.5">
              <div class="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Pending Review</div>
              <div class="text-xl font-extrabold font-mono text-amber-600 dark:text-amber-400 mt-0.5">${pendingCount}</div>
            </div>
            <div class="kuri-card border rounded-xl p-3 sm:p-3.5">
              <div class="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Checked In</div>
              <div class="text-xl font-extrabold font-mono text-[#D20000] dark:text-[#E10600] mt-0.5">${checkedInCount}</div>
            </div>
          </div>
        `
        }

        <!-- Desktop Tabs -->
        <div class="hidden md:flex flex-wrap gap-2 border-b border-zinc-200 dark:border-zinc-900 pb-4">
          ${tabs
            .map(
              (t) => `
            <button type="button" onclick="switchAdminTab('${t.id}')" class="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-full text-xs font-bold transition active:scale-95 ${
              adminState.activeTab === t.id
                ? 'bg-[#D20000] text-white shadow-md shadow-red-950/30'
                : 'kuri-surface border kuri-text-secondary hover:opacity-85'
            }">
              <i data-lucide="${t.icon}" class="w-4 h-4"></i>
              <span>${t.label}</span>
            </button>
          `
            )
            .join('')}
        </div>

        ${
          isDoorStaff
            ? renderAdminScannerTab(visibleEvents, visibleApps)
            : adminState.activeTab === 'events'
              ? renderAdminEventsTab(visibleEvents, isSuperAdmin)
              : adminState.activeTab === 'applicants'
                ? renderAdminApplicantsTab(visibleEvents, visibleApps, isSuperAdmin)
                : adminState.activeTab === 'gallery' && isSuperAdmin
                  ? renderAdminGalleryTab()
                  : adminState.activeTab === 'organizers' && isSuperAdmin
                    ? renderAdminOrganizersTab()
                    : renderAdminScannerTab(visibleEvents, visibleApps)
        }
      </div>
      ${adminState.removingApplication && isSuperAdmin ? renderRemoveApplicationModal(adminState.removingApplication) : ''}
    </div>
  `;

  enhanceAdminSelects(root);
  if (window.lucide) window.lucide.createIcons();
}

function setAdminAuthMode(mode) {
  adminState.authMode = mode;
  adminState.authSuccessMsg = null;
  renderAdminApp();
}

async function handleOrganizerApply(e) {
  e.preventDefault();
  const submitButton = e.currentTarget.querySelector('button[type="submit"]');
  const originalButtonHtml = submitButton?.innerHTML;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = 'Submitting...';
  }
  const name = document.getElementById('applyOrgFullName')?.value;
  const orgName = document.getElementById('applyOrgName')?.value;
  const tgId = document.getElementById('applyOrgTgId')?.value;
  const email = document.getElementById('applyOrgEmail')?.value;
  const password = document.getElementById('applyOrgPassword')?.value;
  const errEl = document.getElementById('adminAuthError');

  try {
    const res = await window.KuriAdminAuth.applyAsOrganizer({ name, orgName, tgId, email, password });
    if (!res.ok) throw new Error(res.error);

    hapticNotification('success');
    adminState.authMode = 'signin';
    adminState.authSuccessMsg = `Application submitted for ${res.organizer.orgName}. A Super Admin must approve your account before sign-in.`;
    renderAdminApp();
  } catch (error) {
    hapticNotification('error');
    if (errEl) {
      errEl.textContent = error.message || 'Could not submit the organizer application.';
      errEl.classList.remove('hidden');
    }
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      if (originalButtonHtml !== undefined) submitButton.innerHTML = originalButtonHtml;
    }
  }
}

async function handleAdminLogin(e) {
  e.preventDefault();
  const email = document.getElementById('adminEmail')?.value;
  const password = document.getElementById('adminPassword')?.value;
  const errEl = document.getElementById('adminAuthError');
  let signedInUser = null;

  try {
    const res = await window.KuriAdminAuth.signInOrganizer(email, password);
    if (!res.ok) throw new Error(res.error);
    signedInUser = res.user;
    await window.KuriNewData.initializeAdminData(res.user);

    hapticNotification('success');
    adminState.auth = res.user;
    adminState.authSuccessMsg = null;
    adminState.filterOrganizerId = 'ALL';
    adminState.filterEventId = 'ALL';
    adminState.scannerEventId = 'ALL';
    renderAdminApp();
    showToast(`Signed in as ${res.user.orgName || res.user.name}`, 'adminToast', 'adminToastText');
  } catch (error) {
    if (signedInUser) {
      try {
        await window.KuriAdminAuth.signOutOrganizer();
      } catch (signOutError) {
        console.error('[Kuri] Could not close an incomplete admin session:', signOutError);
      }
    }
    hapticNotification('error');
    if (errEl) {
      errEl.textContent = error.message || 'Could not sign in.';
      errEl.classList.remove('hidden');
    }
  }
}

async function handleAdminSignOut() {
  try {
    await window.KuriAdminAuth.signOutOrganizer();
  } catch (error) {
    showToast(error.message || 'Could not sign out.', 'adminToast', 'adminToastText');
    return;
  }
  resetEventEditor();
  adminState.auth = { authenticated: false, role: null, id: null, name: null, orgName: null };
  adminState.activeTab = 'events';
  try {
    window.KuriNewData.clearAdminCache();
  } catch (error) {
    console.error('[Kuri] Could not clear the local admin cache:', error);
    showToast(error.message || 'Could not clear private cached data.', 'adminToast', 'adminToastText');
  }
  renderAdminApp();
}

function switchAdminTab(tabId) {
  hapticImpact('light');
  adminState.activeTab = tabId;
  renderAdminApp();
}

function toggleStudioModule(key, enabled) {
  const panel = document.getElementById(`module-panel-${key}`);
  const toggle = document.getElementById(`studioModule_${key}`);
  if (!panel) return;
  panel.classList.toggle('is-open', Boolean(enabled));
  panel.setAttribute('aria-hidden', String(!enabled));
  panel.inert = !enabled;
  toggle?.setAttribute('aria-expanded', String(Boolean(enabled)));
}

function setStudioPreset(id, value) {
  const field = document.getElementById(id);
  if (field) field.value = value;
  if (id === 'evBadgeText' && !adminState.editingEventId) {
    const campaignType = getCampaignTypeFromBadge(value);
    const cta = document.getElementById('evCtaLabel');
    if (cta && ['Apply Now', 'Apply for Core Team', 'Submit Application'].includes(cta.value)) {
      cta.value = campaignType === 'recruitment' ? 'Apply for Core Team' : 'Apply Now';
    }
    setKuriSelectValue('evPassMode', campaignType === 'recruitment' ? 'digital_badge' : 'qr_entry');
  }
}

function setAiBuilderPreset(presetKey) {
  const presets = {
    workshop: 'Hands-on Tech & Cloud Workshop for 60 university students. Ask for current skill level, primary tech stack, laptop availability, and what they want to build.',
    hackathon: '48-hour AI & Software Hackathon for 100 builders. Ask for track choice, team status, GitHub/project link, main stack, and optional project deck PDF upload.',
    core_team: 'Core Team recruitment for student tech community leadership. Ask for preferred department, past leadership/event experience, weekly availability, and CV/portfolio PDF upload.',
    showcase: 'Creative Showcase & Demo Night for 80 designers, founders, and makers. Ask for showcase category, demo link or portfolio, short description, and optional media/deck upload.',
  };
  const text = presets[presetKey] || '';
  adminState.aiBuilderPrompt = text;
  const input = document.getElementById('aiEventBuilderPrompt');
  if (input) {
    input.value = text;
    input.focus();
  }
}

async function handleGenerateEventWithAi() {
  if (adminState.aiBuilderLoading) return;
  const promptEl = document.getElementById('aiEventBuilderPrompt');
  const prompt = String(promptEl?.value ?? adminState.aiBuilderPrompt ?? '').trim();
  if (!prompt) {
    showToast('Describe the event or click a smart preset first.', 'adminToast', 'adminToastText');
    promptEl?.focus();
    return;
  }
  adminState.aiBuilderPrompt = prompt;
  adminState.aiBuilderLoading = true;
  const btn = document.getElementById('aiEventBuilderBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i><span>Generating Draft...</span>';
    if (window.lucide?.createIcons) window.lucide.createIcons();
  }

  try {
    const existingTitle = document.getElementById('evTitle')?.value?.trim() || '';
    const existingDraft = existingTitle || adminState.customFormQuestions.length || adminState.customSections.length
      ? {
          title: existingTitle,
          overview: document.getElementById('evOverview')?.value?.trim() || '',
          customSections: adminState.customSections,
          customFormQuestions: adminState.customFormQuestions,
        }
      : null;

    const draft = await generateEventFormWithAi({ prompt, existingDraft });

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el && val !== undefined && val !== null) el.value = String(val);
    };
    setVal('evTitle', draft.title);
    setVal('evBadgeText', draft.badgeText);
    setVal('evCategory', draft.category);
    setVal('evOverview', draft.overview);
    setVal('evCtaLabel', draft.ctaLabel);
    if (draft.passMode) setKuriSelectValue('evPassMode', draft.passMode);

    if (draft.capacity && draft.capacity > 0) {
      const capToggle = document.getElementById('studioModule_capacity');
      if (capToggle) {
        capToggle.checked = true;
        toggleStudioModule('capacity', true);
      }
      setVal('evCapacity', draft.capacity);
    }

    if (draft.eventDate || draft.applicationDeadline) {
      const schedToggle = document.getElementById('studioModule_schedule');
      if (schedToggle) {
        schedToggle.checked = true;
        toggleStudioModule('schedule', true);
      }
      const customSched = document.getElementById('evCustomScheduleMode');
      if (customSched) {
        customSched.checked = false;
        handleCustomScheduleModeChange(false);
      }
      if (draft.eventDate) setVal('evDateTime', draft.eventDate);
      if (draft.applicationDeadline) {
        const dlToggle = document.getElementById('evIncludeDeadline');
        if (dlToggle) {
          dlToggle.checked = true;
          handleScheduleDeadlineToggle(true);
        }
        setVal('evDeadline', draft.applicationDeadline);
      }
    }

    if (Array.isArray(draft.customSections)) {
      adminState.customSections = draft.customSections;
      refreshCustomInfoBlocks();
    }
    if (Array.isArray(draft.customFormQuestions)) {
      adminState.customFormQuestions = draft.customFormQuestions;
      refreshCustomFormQuestions();
    }
    if (draft.aiScoringCriteria) {
      adminState.aiCriteria = draft.aiScoringCriteria;
    }

    saveOrganizerStudioDraft(true);
    hapticNotification('success');
    showToast('Kuri AI drafted your event, info sections, form questions, and AI scoring criteria.', 'adminToast', 'adminToastText');
  } catch (error) {
    hapticNotification('error');
    showToast(error.message || 'Could not generate event draft.', 'adminToast', 'adminToastText');
  } finally {
    adminState.aiBuilderLoading = false;
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i data-lucide="sliders-horizontal" class="w-3.5 h-3.5"></i><span>Generate Draft</span>';
      if (window.lucide?.createIcons) window.lucide.createIcons();
    }
  }
}

function handleScheduleDeadlineToggle(enabled) {
  document.getElementById('scheduleDeadlineField')?.classList.toggle('hidden', !enabled);
}

function handleCustomScheduleModeChange(enabled) {
  document.getElementById('scheduleEventDateField')?.classList.toggle('hidden', enabled);
  document.getElementById('scheduleDeadlineToggle')?.classList.toggle('hidden', enabled);
  document.getElementById('scheduleDeadlineField')?.classList.toggle(
    'hidden',
    enabled || !document.getElementById('evIncludeDeadline')?.checked
  );
  document.getElementById('scheduleCustomTextField')?.classList.toggle('hidden', !enabled);
}

function handleLocationModeChange(online) {
  const customToggle = document.getElementById('evCustomLocationMode');
  if (online && customToggle) customToggle.checked = false;
  updateLocationModeFields();
}

function handleCustomLocationToggle(custom) {
  const onlineToggle = document.getElementById('evOnlineMode');
  if (custom && onlineToggle) onlineToggle.checked = false;
  updateLocationModeFields();
}

function updateLocationModeFields() {
  const online = Boolean(document.getElementById('evOnlineMode')?.checked);
  const custom = Boolean(document.getElementById('evCustomLocationMode')?.checked);
  document.getElementById('locationOnlineToggleRow')?.classList.toggle('hidden', custom);
  document.getElementById('locationPhysicalFields')?.classList.toggle('hidden', online || custom);
  document.getElementById('locationOnlineFields')?.classList.toggle('hidden', !online || custom);
  document.getElementById('locationCustomField')?.classList.toggle('hidden', !custom);
}

function addCustomInfoBlock() {
  adminState.customSections.push({
    id: `section_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: '',
    format: 'paragraph',
    content: '',
  });
  refreshCustomInfoBlocks();
}

function refreshCustomInfoBlocks() {
  const container = document.getElementById('customInfoBlocks');
  if (container) container.innerHTML = renderCustomInfoBlockBuilder();
}

function updateCustomInfoBlock(index, property, value) {
  const section = adminState.customSections[index];
  if (!section) return;
  section[property] = property === 'title' ? value.slice(0, 80) : value;
  if (property === 'format') refreshCustomInfoBlocks();
}

function removeCustomInfoBlock(index) {
  adminState.customSections.splice(index, 1);
  refreshCustomInfoBlocks();
}

function moveCustomInfoBlock(index, offset) {
  const target = index + offset;
  if (target < 0 || target >= adminState.customSections.length) return;
  const [section] = adminState.customSections.splice(index, 1);
  adminState.customSections.splice(target, 0, section);
  refreshCustomInfoBlocks();
}

function refreshEligibilityBuilder() {
  const channelList = document.getElementById('customCommunityList');
  const ruleList = document.getElementById('customEligibilityList');
  if (channelList) channelList.innerHTML = renderCustomCommunityList();
  if (ruleList) ruleList.innerHTML = renderCustomEligibilityList();
}

function addCustomCommunity() {
  const handle = document.getElementById('customCommHandle')?.value.trim();
  const url = document.getElementById('customCommUrl')?.value.trim();
  if (!handle || !url) {
    showToast('Enter both @handle and https://t.me/... URL', 'adminToast', 'adminToastText');
    return;
  }
  const normalizedHandle = handle.startsWith('@') ? handle : `@${handle}`;
  adminState.customCommunities.push({
    id: `custom_${Date.now().toString(36)}`,
    handle: normalizedHandle,
    url,
  });
  document.getElementById('customCommHandle').value = '';
  document.getElementById('customCommUrl').value = '';
  refreshEligibilityBuilder();
}

function removeCustomCommunity(idx) {
  adminState.customCommunities.splice(idx, 1);
  refreshEligibilityBuilder();
}

function addCustomQuestion() {
  const input = document.getElementById('newQuestionInput');
  const val = input?.value.trim();
  if (!val) return;
  adminState.customQuestions.push(val);
  input.value = '';
  refreshEligibilityBuilder();
}

function removeCustomQuestion(idx) {
  adminState.customQuestions.splice(idx, 1);
  refreshEligibilityBuilder();
}

function renderCustomFormQuestions() {
  if (!adminState.customFormQuestions.length) {
    return '<p class="text-xs kuri-text-secondary">No custom questions yet. Use a preset or add a question.</p>';
  }
  return adminState.customFormQuestions.map((question, index) => `
    <article class="kuri-surface border rounded-xl p-3 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[10px] font-mono uppercase tracking-wider kuri-text-secondary">Question ${index + 1}</span>
        <div class="flex gap-1">
          <button type="button" onclick="moveFormQuestion(${index}, -1)" ${index === 0 ? 'disabled' : ''} aria-label="Move question up" class="px-2 py-1 rounded border text-[10px] disabled:opacity-40">Move Up</button>
          <button type="button" onclick="moveFormQuestion(${index}, 1)" ${index === adminState.customFormQuestions.length - 1 ? 'disabled' : ''} aria-label="Move question down" class="px-2 py-1 rounded border text-[10px] disabled:opacity-40">Move Down</button>
          <button type="button" onclick="removeFormQuestion(${index})" aria-label="Delete question" class="px-2 py-1 rounded border border-red-300 text-red-600 text-[10px]">Delete</button>
        </div>
      </div>
      <label class="block text-[11px] font-semibold kuri-text-secondary">
        Question Label
        <input type="text" maxlength="160" value="${escapeHtml(question.label)}" oninput="updateFormQuestion(${index}, 'label', this.value)" class="mt-1 w-full kuri-input border rounded-lg px-3 py-2 text-base sm:text-xs" placeholder="What would you like to ask?" />
      </label>
      <div class="grid sm:grid-cols-2 gap-2">
        <label class="block text-[11px] font-semibold kuri-text-secondary">Helper text
          <input type="text" maxlength="180" value="${escapeHtml(question.helperText || '')}" oninput="updateFormQuestion(${index}, 'helperText', this.value)" class="mt-1 w-full kuri-input border rounded-lg px-3 py-2 text-base sm:text-xs" placeholder="Optional instructions" />
        </label>
        <label class="block text-[11px] font-semibold kuri-text-secondary">Placeholder
          <input type="text" maxlength="120" value="${escapeHtml(question.placeholder || '')}" oninput="updateFormQuestion(${index}, 'placeholder', this.value)" class="mt-1 w-full kuri-input border rounded-lg px-3 py-2 text-base sm:text-xs" placeholder="Optional example" />
        </label>
      </div>
      <div class="grid sm:grid-cols-2 gap-2">
        <label class="block text-[11px] font-semibold kuri-text-secondary">
          Field Type
          ${renderKuriSelect(`questionType_${index}`, question.type, [
            { value: 'short_text', label: 'Short Text' },
            { value: 'long_text', label: 'Paragraph' },
            { value: 'select', label: 'Single Select Dropdown' },
            { value: 'multi_select', label: 'Multi-Select Checkboxes' },
            { value: 'number', label: 'Number' },
            { value: 'url', label: 'URL / Link' },
            { value: 'file_link', label: 'File / Portfolio Link' },
            { value: 'file_upload', label: 'File Upload (PDF, Image, Doc)' },
          ], { label: 'Question type', onchange: `updateFormQuestion(${index}, 'type', this.value)` })}
        </label>
        <label class="flex items-center gap-2 text-xs kuri-text-primary mt-4">
          <input type="checkbox" ${question.required ? 'checked' : ''} onchange="updateFormQuestion(${index}, 'required', this.checked)" class="accent-[#D20000] w-4 h-4" />
          Required
        </label>
      </div>
      ${['select', 'multi_select'].includes(question.type) ? `
        <div class="space-y-2 min-w-0">
          <label for="questionOptionInput_${index}" class="block text-[11px] font-semibold kuri-text-secondary">
            Options <span class="font-normal">(custom pills)</span>
          </label>
          <div class="flex flex-wrap gap-1.5">${(question.options || []).map((option, optionIndex) => `
            <span class="inline-flex items-center gap-1 rounded-full bg-[#D20000]/10 dark:bg-[#D20000]/20 border border-[#D20000]/30 px-2.5 py-1 text-[10px] kuri-text-primary">
              ${escapeHtml(option)}
              <button type="button" onclick="removeQuestionOption(${index}, ${optionIndex})" aria-label="Remove ${escapeHtml(option)}" class="text-[#D20000]">&times;</button>
            </span>
          `).join('')}</div>
          <div class="flex gap-2 min-w-0">
            <input id="questionOptionInput_${index}" type="text" maxlength="80" class="min-w-0 w-full flex-1 kuri-input border rounded-lg px-3 py-2 text-base sm:text-xs" placeholder="Add an option" />
            <button type="button" onclick="addQuestionOption(${index})" class="shrink-0 min-h-[40px] px-3.5 rounded-lg kuri-surface border text-xs font-semibold">Add</button>
          </div>
        </div>
      ` : ''}
    </article>
  `).join('');
}

function refreshCustomFormQuestions() {
  const container = document.getElementById('customFormQuestions');
  if (!container) return;
  container.innerHTML = renderCustomFormQuestions();
}

function updateFormQuestion(index, property, value) {
  const question = adminState.customFormQuestions[index];
  if (!question) return;
  if (property === 'type' && ['short_text', 'long_text', 'select', 'multi_select', 'number', 'url', 'file_link', 'file_upload'].includes(value)) {
    question.type = value;
    refreshCustomFormQuestions();
  } else if (property === 'required') {
    question.required = Boolean(value);
  } else if (property === 'label') {
    question.label = value.slice(0, 160);
  } else if (property === 'helperText') {
    question.helperText = value.slice(0, 180);
  } else if (property === 'placeholder') {
    question.placeholder = value.slice(0, 120);
  }
}

function addQuestionOption(index) {
  const question = adminState.customFormQuestions[index];
  const input = document.getElementById(`questionOptionInput_${index}`);
  const option = input?.value.trim();
  if (!question || !option || question.options.includes(option) || question.options.length >= 30) return;
  question.options.push(option.slice(0, 80));
  refreshCustomFormQuestions();
  scheduleStudioDraftAutoSave();
}

function removeQuestionOption(index, optionIndex) {
  const question = adminState.customFormQuestions[index];
  if (!question) return;
  question.options.splice(optionIndex, 1);
  refreshCustomFormQuestions();
  scheduleStudioDraftAutoSave();
}

function handleApplicantFileUpload(input, questionId, eventId) {
  const file = input?.files?.[0];
  if (!file) return;
  const maxBytes = 3 * 1024 * 1024;
  const statusEl = document.getElementById(`fileUploadStatus_${questionId}`);
  const hiddenInput = document.querySelector(`input[data-file-upload-value="${CSS.escape(String(questionId))}"]`);

  if (file.size > maxBytes) {
    input.value = '';
    if (statusEl) statusEl.textContent = 'File is too large (max 3 MB).';
    showToast('File must be smaller than 3 MB.');
    return;
  }

  if (statusEl) statusEl.textContent = `Uploading ${file.name}...`;
  input.disabled = true;

  const reader = new FileReader();
  reader.onerror = () => {
    input.disabled = false;
    if (statusEl) statusEl.textContent = 'Could not read file.';
    showToast('Could not read the selected file.');
  };
  reader.onload = async () => {
    try {
      const response = await fetch('/api/upload-applicant-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId,
          questionId,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data: String(reader.result || ''),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result?.ok || !result?.url) {
        throw new Error(result?.error || 'Could not upload file.');
      }
      if (hiddenInput) hiddenInput.value = result.url;
      if (statusEl) {
        statusEl.innerHTML = `<a href="${escapeHtml(result.url)}" target="_blank" rel="noopener noreferrer" class="text-[#D20000] dark:text-[#E10600] underline font-medium">Uploaded: ${escapeHtml(file.name)}</a>`;
      }
      scheduleApplicantDraftAutoSave(eventId);
      showToast('File uploaded.');
    } catch (error) {
      input.value = '';
      if (statusEl) statusEl.textContent = error.message || 'Upload failed.';
      showToast(error.message || 'Could not upload file.');
    } finally {
      input.disabled = false;
    }
  };
  reader.readAsDataURL(file);
}

function addFormQuestion() {
  adminState.customFormQuestions.push({
    id: `question_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    label: '',
    type: 'short_text',
    options: [],
    helperText: '',
    placeholder: '',
    required: false,
  });
  refreshCustomFormQuestions();
}

function removeFormQuestion(index) {
  adminState.customFormQuestions.splice(index, 1);
  refreshCustomFormQuestions();
}

function moveFormQuestion(index, offset) {
  const target = index + offset;
  if (target < 0 || target >= adminState.customFormQuestions.length) return;
  const [question] = adminState.customFormQuestions.splice(index, 1);
  adminState.customFormQuestions.splice(target, 0, question);
  refreshCustomFormQuestions();
}

function applyFormPreset(preset) {
  const question = (label, type, options = [], required = true) => ({
    id: `question_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    label,
    type,
    options,
    required,
  });
  if (preset === 'core_team') {
    adminState.customFormQuestions = [
      question('Department & Year', 'short_text'),
      question('Preferred Track', 'select', ['Cloud & Technical', 'Events & Operations', 'Design & Media', 'Community & Partnerships']),
      question('GitHub / Portfolio Link', 'short_text', [], false),
      question('Why do you want to join?', 'long_text'),
    ];
    setStudioPreset('evBadgeText', 'Core Team');
  } else if (preset === 'hackathon') {
    adminState.customFormQuestions = [
      question('Team Name', 'short_text'),
      question('Team Size', 'number'),
      question('Primary Tech Stack', 'multi_select', ['Web', 'Mobile', 'AI / ML', 'Cloud', 'IoT', 'Other']),
      question('Project Idea Summary', 'long_text'),
    ];
    setStudioPreset('evBadgeText', 'Hackathon');
  }
  refreshCustomFormQuestions();
}

function releaseEventPosterPreview() {
  if (adminState.eventPosterPreviewUrl?.startsWith('blob:')) {
    URL.revokeObjectURL(adminState.eventPosterPreviewUrl);
  }
  adminState.eventPosterPreviewUrl = null;
  adminState.eventPosterFile = null;
}

const STUDIO_DRAFT_STORAGE_KEY = 'kuri_organizer_studio_drafts_v1';
let studioDraftTimer = null;

function getStudioDraftMap() {
  try {
    const raw = localStorage.getItem(STUDIO_DRAFT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getSavedStudioDraft(draftKey) {
  return getStudioDraftMap()[draftKey] || null;
}

function clearSavedStudioDraft(draftKey) {
  try {
    const map = getStudioDraftMap();
    delete map[draftKey];
    localStorage.setItem(STUDIO_DRAFT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function restoreStudioDraftIntoState(savedDraft, draftKey) {
  adminState.restoredDraftKey = draftKey;
  if (Array.isArray(savedDraft.customCommunities)) {
    adminState.customCommunities = savedDraft.customCommunities.map((c) => ({ ...c }));
  }
  if (Array.isArray(savedDraft.customQuestions)) {
    adminState.customQuestions = [...savedDraft.customQuestions];
  }
  if (Array.isArray(savedDraft.customFormQuestions)) {
    adminState.customFormQuestions = savedDraft.customFormQuestions.map((q) => ({ ...q }));
  }
  if (Array.isArray(savedDraft.customSections)) {
    adminState.customSections = savedDraft.customSections.map((s) => ({ ...s }));
  }
  if (savedDraft.priorityStudio && typeof savedDraft.priorityStudio === 'object') {
    adminState.priorityStudio = {
      ...adminState.priorityStudio,
      ...savedDraft.priorityStudio,
      parsedWorkbook: null,
    };
  }
}

function saveOrganizerStudioDraft(silent = false) {
  const form = document.getElementById('organizerStudioForm');
  if (!form) return;
  const draftKey = adminState.editingEventId || 'new';
  const editingEvent = adminState.editingEventId
    ? getEvents().find((item) => item.id === adminState.editingEventId)
    : null;
  const draft = buildOrganizerEventDraft(editingEvent);
  const presetCommunityIds = Array.from(document.querySelectorAll('input[name="presetCommunity"]:checked'))
    .map((cb) => cb.value);
  const ps = adminState.priorityStudio;
  const savedAt = new Date().toISOString();
  const payload = {
    savedAt,
    draft,
    presetCommunityIds,
    customCommunities: adminState.customCommunities,
    customQuestions: adminState.customQuestions,
    customFormQuestions: adminState.customFormQuestions,
    customSections: adminState.customSections,
    priorityStudio: {
      label: ps.label,
      percent: ps.percent,
      overflowMode: ps.overflowMode,
      released: ps.released,
      emailQuestionId: ps.emailQuestionId,
      customQuestionId: ps.customQuestionId,
      appendMode: ps.appendMode,
      pasteText: ps.pasteText,
      uploadedFileName: ps.uploadedFileName,
      pendingEntries: ps.pendingEntries,
      parsedHeaders: ps.parsedHeaders,
      parsedRows: (ps.parsedRows || []).slice(0, 500),
      colEmail: ps.colEmail,
      colPhone: ps.colPhone,
      colHandle: ps.colHandle,
      colCustom: ps.colCustom,
      colName: ps.colName,
      colFilter: ps.colFilter,
    },
  };
  try {
    const map = getStudioDraftMap();
    map[draftKey] = payload;
    localStorage.setItem(STUDIO_DRAFT_STORAGE_KEY, JSON.stringify(map));
    adminState.restoredDraftKey = draftKey;
    const banner = document.getElementById('studioDraftBanner');
    const statusEl = document.getElementById('studioDraftStatus');
    banner?.classList.remove('hidden');
    if (statusEl) {
      statusEl.textContent = `Draft saved (${new Date(savedAt).toLocaleTimeString()})`;
    }
    if (!silent) {
      showToast('Draft saved locally.', 'adminToast', 'adminToastText');
    }
  } catch (err) {
    if (!silent) {
      showToast(err.message || 'Could not save draft locally.', 'adminToast', 'adminToastText');
    }
  }
}

function scheduleStudioDraftAutoSave() {
  clearTimeout(studioDraftTimer);
  studioDraftTimer = setTimeout(() => saveOrganizerStudioDraft(true), 350);
}

function discardOrganizerStudioDraft() {
  const draftKey = adminState.editingEventId || 'new';
  clearSavedStudioDraft(draftKey);
  resetEventEditor();
  showToast('Draft discarded.', 'adminToast', 'adminToastText');
  renderAdminApp();
}

function resetEventEditor() {
  releaseEventPosterPreview();
  adminState.editingEventId = null;
  adminState.restoredDraftKey = null;
  adminState.customCommunities = [];
  adminState.customQuestions = [...DEFAULT_CUSTOM_QUESTIONS];
  adminState.customFormQuestions = [];
  adminState.customSections = [];
  adminState.previewDraft = null;
  adminState.previewPostOpen = false;
  resetPriorityStudio();
}

function editEvent(eventId) {
  const event = getEvents().find((item) => item.id === eventId);
  if (!event) {
    showToast('This event could not be found. Refresh the console and try again.', 'adminToast', 'adminToastText');
    return;
  }
  if (adminState.auth.role !== 'SUPER_ADMIN' && event.organizerId !== adminState.auth.id) {
    showToast('You can only edit events published by your account.', 'adminToast', 'adminToastText');
    return;
  }

  releaseEventPosterPreview();
  resetPriorityStudio();
  adminState.editingEventId = event.id;
  const pCfg = event.priorityConfig || event.priority_config || {};
  adminState.priorityStudio.label = pCfg.label || 'Partner Member';
  adminState.priorityStudio.percent = Number(pCfg.percent) || 32;
  adminState.priorityStudio.overflowMode = pCfg.overflowMode || 'floor';
  adminState.priorityStudio.released = Boolean(pCfg.released);
  adminState.priorityStudio.emailQuestionId = pCfg.emailQuestionId || '';
  adminState.priorityStudio.customQuestionId = pCfg.customQuestionId || '';
  getEventPriorityMembers(event.id)
    .then((members) => {
      if (adminState.editingEventId === event.id) {
        adminState.priorityStudio.savedMembers = members;
        refreshPriorityQuotaPanel();
      }
    })
    .catch((err) => {
      showToast(err.message || 'Could not load saved priority members.', 'adminToast', 'adminToastText');
    });
  const { channels, rules } = getEventEligibilityRequirements(event);
  const presetIds = new Set(PRESET_COMMUNITIES.map((community) => community.id));
  adminState.customCommunities = channels
    .filter((channel) => !presetIds.has(channel.id))
    .map((channel) => ({
      id: channel.id,
      handle: channel.channelHandle || channel.label || '',
      url: channel.url || '',
    }));
  adminState.customQuestions = rules.map((rule) => rule.label).filter(Boolean);
  adminState.customFormQuestions = Array.isArray(event.customQuestions)
    ? event.customQuestions.map((question) => ({
      id: question.id,
      label: question.label || '',
      type: question.type || 'short_text',
      options: Array.isArray(question.options) ? question.options : [],
      helperText: question.helperText || '',
      placeholder: question.placeholder || '',
      required: Boolean(question.required),
    }))
    : [];
  adminState.customSections = Array.isArray(event.customSections)
    ? event.customSections.map((section) => ({ ...section }))
    : [];
  if (event.prizeOrPerk && !adminState.customSections.some((section) => section.title === 'Perks & Benefits')) {
    adminState.customSections.push({
      title: 'Perks & Benefits',
      content: event.prizeOrPerk,
      format: 'paragraph',
    });
  }
  renderAdminApp();
  document.getElementById('evTitle')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function cancelEventEdit() {
  resetEventEditor();
  renderAdminApp();
}

function handleEventPosterSelection(e) {
  const input = e.currentTarget;
  const file = input.files?.[0];
  if (!file) return;

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
    input.value = '';
    releaseEventPosterPreview();
    showToast(
      file.size > 5 * 1024 * 1024
        ? 'Poster images must be 5 MB or smaller.'
        : 'Choose a JPG, PNG, or WebP image for the poster.',
      'adminToast',
      'adminToastText'
    );
    const currentEvent = adminState.editingEventId
      ? getEvents().find((event) => event.id === adminState.editingEventId)
      : null;
    const preview = document.getElementById('eventPosterPreview');
    const image = document.getElementById('evPosterPreview');
    const label = document.getElementById('eventPosterFileName');
    if (currentEvent?.posterUrl && preview && image && label) {
      image.src = currentEvent.posterUrl;
      label.textContent = 'Current event poster';
      preview.classList.remove('hidden');
    } else {
      preview?.classList.add('hidden');
    }
    return;
  }

  releaseEventPosterPreview();
  adminState.eventPosterFile = file;
  adminState.eventPosterPreviewUrl = URL.createObjectURL(file);
  const preview = document.getElementById('eventPosterPreview');
  const image = document.getElementById('evPosterPreview');
  const label = document.getElementById('eventPosterFileName');
  if (preview && image && label) {
    image.src = adminState.eventPosterPreviewUrl;
    label.textContent = file.name;
    preview.classList.remove('hidden');
  }
}

function buildOrganizerEventDraft(editingEvent) {
  const modules = Object.fromEntries(
    Object.keys(DEFAULT_ENABLED_MODULES).map((key) => [
      key,
      Boolean(document.getElementById(`studioModule_${key}`)?.checked),
    ])
  );
  const fieldValue = (id) => document.getElementById(id)?.value.trim() || '';
  const badgeText = fieldValue('evBadgeText') || null;
  const category = fieldValue('evCategory') || null;
  modules.badge = Boolean(badgeText);
  modules.category = Boolean(category);
  const campaignType = getCampaignTypeFromBadge(badgeText);
  const customSchedule = modules.schedule && Boolean(document.getElementById('evCustomScheduleMode')?.checked);
  const includeDeadline = modules.schedule
    && !customSchedule
    && Boolean(document.getElementById('evIncludeDeadline')?.checked);
  const scheduleMode = !modules.schedule
    ? null
    : customSchedule
      ? 'custom_text'
      : includeDeadline
        ? fieldValue('evDateTime') ? 'both' : 'application_deadline'
        : 'event_datetime';
  const eventDateInput = modules.schedule && !customSchedule ? fieldValue('evDateTime') : '';
  const deadlineInput = includeDeadline ? fieldValue('evDeadline') : '';
  const customScheduleText = customSchedule ? fieldValue('evScheduleText') : '';
  const eventDate = eventDateInput ? new Date(eventDateInput).toISOString() : null;
  const applicationDeadline = deadlineInput ? new Date(deadlineInput).toISOString() : null;
  const customLocation = modules.location && Boolean(document.getElementById('evCustomLocationMode')?.checked);
  const onlineLocation = modules.location && !customLocation && Boolean(document.getElementById('evOnlineMode')?.checked);
  const locationMode = !modules.location ? null : customLocation ? 'custom' : onlineLocation ? 'online' : 'physical';
  const venue = modules.location && locationMode === 'physical' ? fieldValue('evVenue') : '';
  const city = modules.location && locationMode === 'physical' ? fieldValue('evCity') : '';
  const platformLabel = modules.location && locationMode === 'online' ? fieldValue('evPlatformLabel') : '';
  const locationLink = modules.location && locationMode === 'online' ? fieldValue('evLocationLink') : '';
  const locationText = modules.location && locationMode === 'custom' ? fieldValue('evLocationText') : '';
  const location = locationMode === 'online'
    ? platformLabel || 'Online / Remote'
    : locationMode === 'custom'
      ? locationText
      : [venue, city].filter(Boolean).join(', ');
  const capacityInput = modules.capacity ? fieldValue('evCapacity') : '';
  const capacity = capacityInput ? Number(capacityInput) : null;
  const selectedPresets = modules.communityGate
    ? Array.from(document.querySelectorAll('input[name="presetCommunity"]:checked'))
      .map((checkbox) => PRESET_COMMUNITIES.find((community) => community.id === checkbox.value))
      .filter(Boolean)
    : [];
  const channels = modules.communityGate ? [
    ...selectedPresets.map((community) => ({
      id: community.id,
      type: 'channel',
      label: community.label,
      channelHandle: community.handle,
      url: community.url,
      required: true,
    })),
    ...adminState.customCommunities.map((community) => ({
      id: community.id,
      type: 'channel',
      label: `Join ${community.handle} on Telegram`,
      channelHandle: community.handle,
      url: community.url,
      required: true,
    })),
  ] : [];
  const rules = modules.communityGate
    ? adminState.customQuestions.map((label, index) => ({
      id: `eligibility_${index}_${slugifyId(label).slice(0, 20)}`,
      type: 'toggle',
      label,
      required: true,
    }))
    : [];
  const customQuestions = adminState.customFormQuestions.map((question) => ({
    ...question,
    label: question.label.trim(),
    helperText: (question.helperText || '').trim(),
    placeholder: (question.placeholder || '').trim(),
    options: ['select', 'multi_select'].includes(question.type)
      ? question.options.map((option) => option.trim()).filter(Boolean)
      : [],
  }));
  const hasEventDate = Boolean(eventDate);
  const dateDisplay = scheduleMode === 'custom_text'
    ? customScheduleText
    : hasEventDate
      ? formatDateDisplay(eventDate)
      : '';
  const posterEnabled = modules.poster;

  return {
    ...(editingEvent || {}),
    id: editingEvent?.id || slugifyId(fieldValue('evTitle')),
    title: fieldValue('evTitle'),
    campaignType,
    type: campaignType === 'hackathon' ? 'run' : 'event',
    badgeText,
    category,
    enabledModules: modules,
    scheduleMode,
    scheduleText: customScheduleText || null,
    dateISO: eventDateInput || null,
    eventDate,
    applicationDeadline,
    dateDisplay: dateDisplay || null,
    locationMode,
    location: location || null,
    locationText: locationText || null,
    locationLabel: platformLabel || null,
    locationLink: locationLink || null,
    platformLabel: platformLabel || null,
    venue: venue || null,
    city: city || null,
    capacity: Number.isFinite(capacity) && capacity > 0 ? capacity : null,
    priorityConfig: modules.priorityQuota
      ? {
          enabled: true,
          label: (fieldValue('evPriorityLabel') || adminState.priorityStudio.label || 'Partner Member').trim(),
          percent: Math.min(99, Math.max(1, Number(fieldValue('evPriorityPercent') || adminState.priorityStudio.percent) || 32)),
          overflowMode: adminState.priorityStudio.overflowMode || 'floor',
          released: Boolean(adminState.priorityStudio.released),
          emailQuestionId: adminState.priorityStudio.emailQuestionId || '',
          customQuestionId: adminState.priorityStudio.customQuestionId || '',
          memberCount: adminState.priorityStudio.savedMembers.length,
        }
      : { enabled: false },
    passMode: document.getElementById('evPassMode')?.value || 'qr_entry',
    ctaLabel: fieldValue('evCtaLabel') || null,
    overview: fieldValue('evOverview') || null,
    customSections: adminState.customSections.map((section) => ({ ...section })),
    customQuestions,
    required_channels: channels,
    eligibility_rules: rules,
    eligibility: [...channels, ...rules],
    prizeOrPerk: null,
    posterUrl: posterEnabled ? (adminState.eventPosterPreviewUrl || editingEvent?.posterUrl || null) : null,
    posterPath: posterEnabled ? (editingEvent?.posterPath || null) : null,
    bannerUrl: posterEnabled ? (adminState.eventPosterPreviewUrl || editingEvent?.bannerUrl || editingEvent?.posterUrl || null) : null,
    organizer: editingEvent?.organizer || adminState.auth.orgName || adminState.auth.name || 'Kuri Creatives & Events',
    organizerId: editingEvent?.organizerId || adminState.auth.id,
    organizerName: editingEvent?.organizerName || adminState.auth.orgName || adminState.auth.name || 'Kuri Platform HQ',
    featured: Boolean(editingEvent?.featured),
    applicantCount: editingEvent?.applicantCount ?? (editingEvent ? getEventApplicantCount(editingEvent.id) : 0),
    status: editingEvent?.status || 'OPEN',
  };
}

function renderOrganizerPostPreview(event) {
  const modules = getEventEnabledModules(event);
  const badgeText = modules.badge ? event.badgeText : '';
  const category = modules.category ? event.category : '';
  const posterUrl = modules.poster ? event.posterUrl || event.bannerUrl : '';
  const metadata = renderEventMetadata(event, 'text-xs kuri-text-secondary');
  const sections = `${renderEventOverview(event.overview)}${renderEventCustomSections(event)}`;
  const channelAndRuleLabels = (Array.isArray(event.eligibility) ? event.eligibility : [])
    .map((rule) => rule.label)
    .filter(Boolean);
  const applicationFields = `
    <div><label class="block text-[11px] font-semibold kuri-text-secondary">Full Name *</label><input disabled placeholder="Applicant name" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-xs" /></div>
    <div class="grid grid-cols-2 gap-2">
      <div><label class="block text-[11px] font-semibold kuri-text-secondary">Telegram Handle *</label><input disabled placeholder="@username" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-xs" /></div>
      <div><label class="block text-[11px] font-semibold kuri-text-secondary">Phone *</label><input disabled placeholder="+251 ..." class="w-full kuri-input border rounded-xl px-3 py-2.5 text-xs" /></div>
    </div>
    <div><label class="block text-[11px] font-semibold kuri-text-secondary">University / Organization *</label><input disabled placeholder="University, company, or independent" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-xs" /></div>
    <div><label class="block text-[11px] font-semibold kuri-text-secondary">Primary Builder Role</label><div class="flex flex-wrap gap-1.5 mt-1">${['Frontend', 'Backend / Cloud', 'AI / ML', 'UI/UX', 'Product'].map((role) => `<span class="px-2.5 py-1 rounded-lg kuri-surface border text-[10px] kuri-text-secondary">${role}</span>`).join('')}</div></div>
    <div><label class="block text-[11px] font-semibold kuri-text-secondary">GitHub or Portfolio URL *</label><input disabled placeholder="https://github.com/username" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-xs" /></div>
    ${renderApplicationCustomFields(event)}
    ${event.type === 'run' ? '<div class="kuri-surface border rounded-xl p-3 text-xs kuri-text-secondary">Squad participation · Solo / Create Squad / Join Squad</div>' : ''}
    <div><label class="block text-[11px] font-semibold kuri-text-secondary">What do you want to build or learn?</label><textarea disabled rows="2" placeholder="Share what you are building or hoping to learn..." class="w-full kuri-input border rounded-xl px-3 py-2.5 text-xs"></textarea></div>
  `;
  return `
    <div class="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Post preview">
      <div class="max-w-3xl mx-auto my-2 sm:my-6 rounded-2xl bg-[#FAFAFA] dark:bg-[#09090B] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div class="sticky top-0 z-10 flex items-center justify-between gap-3 bg-[#FAFAFA]/95 dark:bg-[#09090B]/95 backdrop-blur border-b border-zinc-200 dark:border-zinc-800 px-4 py-3">
          <div><p class="text-[10px] font-mono uppercase tracking-wider text-[#D20000]">Applicant preview</p><h2 class="text-sm font-bold kuri-text-primary">Post card &amp; application drawer</h2></div>
          <button type="button" onclick="closeOrganizerPreview()" class="min-h-[40px] px-3 rounded-xl kuri-card border text-xs font-semibold kuri-text-primary">Close preview</button>
        </div>
        <div class="grid md:grid-cols-2 gap-4 p-4 sm:p-5">
          <article class="kuri-card border rounded-2xl overflow-hidden">
            ${posterUrl ? `<img src="${escapeHtml(posterUrl)}" alt="${escapeHtml(event.title)} cover" class="w-full max-h-56 object-cover" />` : ''}
            <div class="p-4 space-y-3">
              <div class="flex flex-wrap gap-1.5">${badgeText ? `<span class="px-2.5 py-1 rounded-full bg-[#D20000]/10 border border-[#D20000]/30 text-[#D20000] text-[10px] font-mono font-bold uppercase">${escapeHtml(badgeText)}</span>` : ''}${category ? `<span class="px-2.5 py-1 rounded-full kuri-surface border text-[10px] font-mono font-bold uppercase kuri-text-secondary">${escapeHtml(category)}</span>` : ''}</div>
              <h3 class="text-lg font-bold kuri-text-primary">${escapeHtml(event.title || 'Your post title')}</h3>
              ${metadata}
              ${modules.capacity && event.capacity ? `<span class="inline-flex px-2.5 py-1 rounded-full kuri-surface border text-[10px] font-mono kuri-text-secondary">Up to ${escapeHtml(event.capacity)} applicants</span>` : ''}
              <div class="space-y-3 text-xs kuri-text-secondary">${sections}</div>
              ${modules.communityGate && channelAndRuleLabels.length ? `<div class="rounded-xl kuri-surface border p-3"><p class="text-[10px] uppercase tracking-wide font-bold kuri-text-primary mb-2">Eligibility checks</p><ul class="space-y-1">${channelAndRuleLabels.map((label) => `<li>• ${escapeHtml(label)}</li>`).join('')}</ul></div>` : ''}
              ${event.ctaLabel ? `<button type="button" class="w-full min-h-[44px] rounded-xl bg-[#D20000] text-white text-xs font-bold">${escapeHtml(event.ctaLabel)}</button>` : ''}
            </div>
          </article>
          <section class="kuri-card border rounded-2xl p-4 space-y-4">
            <div><p class="text-[10px] font-mono uppercase tracking-wider text-[#D20000]">Application drawer</p><h3 class="text-sm font-bold kuri-text-primary mt-1">${escapeHtml(event.title || 'Your post title')}</h3><p class="text-[10px] kuri-text-secondary mt-1">${escapeHtml(getCampaignLabel(event.campaignType))} application</p></div>
            ${modules.communityGate && channelAndRuleLabels.length ? `<div class="rounded-xl kuri-surface border p-3 text-xs kuri-text-secondary">Eligibility gate enabled · ${channelAndRuleLabels.length} check${channelAndRuleLabels.length === 1 ? '' : 's'}</div>` : ''}
            <div class="grid gap-3">${applicationFields}</div>
            <button type="button" class="w-full min-h-[44px] rounded-xl bg-[#D20000] text-white text-xs font-bold">${escapeHtml(event.ctaLabel || 'Apply Now')}</button>
          </section>
        </div>
      </div>
    </div>
  `;
}

function previewOrganizerPost() {
  const event = buildOrganizerEventDraft(adminState.editingEventId
    ? getEvents().find((item) => item.id === adminState.editingEventId)
    : null);
  if (!event.title) {
    document.getElementById('evTitle')?.focus();
    showToast('Add a title to preview this post.', 'adminToast', 'adminToastText');
    return;
  }
  const previewRoot = document.getElementById('eventPreviewRoot');
  if (!previewRoot) return;
  previewRoot.innerHTML = renderOrganizerPostPreview(event);
  window.lucide?.createIcons?.();
}

function closeOrganizerPreview() {
  const previewRoot = document.getElementById('eventPreviewRoot');
  if (previewRoot) previewRoot.innerHTML = '';
}

async function handlePublishEvent(e) {
  e.preventDefault();
  if (!adminState.auth.authenticated || (adminState.auth.role !== 'SUPER_ADMIN' && adminState.auth.status !== 'APPROVED')) {
    hapticNotification('error');
    showToast('Your organizer account is not approved to publish events', 'adminToast', 'adminToastText');
    return;
  }

  const form = e.currentTarget;
  const errorBanner = form.querySelector('#organizerStudioError');
  const submitButton = form.querySelector('#organizerStudioSubmit');
  const originalButtonHtml = submitButton?.innerHTML;
  const setError = (message) => {
    if (!errorBanner) return;
    errorBanner.textContent = message;
    errorBanner.classList.remove('hidden');
    errorBanner.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  errorBanner?.classList.add('hidden');

  const editingEvent = adminState.editingEventId
    ? getEvents().find((event) => event.id === adminState.editingEventId)
    : null;
  if (adminState.editingEventId && !editingEvent) {
    setError('This event could not be found. Refresh the console and try again.');
    return;
  }
  if (editingEvent && adminState.auth.role !== 'SUPER_ADMIN' && editingEvent.organizerId !== adminState.auth.id) {
    setError('You can only edit events published by your account.');
    return;
  }

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.innerHTML = `<i data-lucide="loader-circle" class="w-4 h-4 animate-spin"></i><span>${adminState.editingEventId ? 'Saving changes...' : 'Publishing...'}</span>`;
    window.lucide?.createIcons?.();
  }

  let uploadedPoster = null;
  let posterCleanupPath = null;
  let draft;
  try {
    draft = buildOrganizerEventDraft(editingEvent);
    if (!draft.title) {
      document.getElementById('evTitle')?.focus();
      throw new Error('Add a title before publishing.');
    }
    draft.customQuestions = draft.customQuestions.filter((question) =>
      question.label && (!['select', 'multi_select'].includes(question.type) || question.options.length)
    );
    draft.customSections = draft.customSections.filter((section) => section.title.trim() && section.content.trim());
    if (draft.enabledModules.poster && adminState.eventPosterFile) {
      uploadedPoster = await uploadEventPoster(adminState.eventPosterFile, adminState.auth.id);
    }
    posterCleanupPath = editingEvent?.posterPath
      && (uploadedPoster || !draft.enabledModules.poster)
      ? editingEvent.posterPath
      : null;
    draft.posterUrl = draft.enabledModules.poster
      ? uploadedPoster?.url || editingEvent?.posterUrl || editingEvent?.bannerUrl || null
      : null;
    draft.bannerUrl = draft.posterUrl;
    draft.posterPath = draft.enabledModules.poster
      ? uploadedPoster?.path || editingEvent?.posterPath || null
      : null;
    await saveEvent(draft);
    let savedMemberCount = null;
    if (draft.priorityConfig?.enabled) {
      if (adminState.priorityStudio.pendingEntries.length > 0) {
        const memberRes = await saveEventPriorityMembers(
          draft.id,
          adminState.priorityStudio.pendingEntries,
          adminState.priorityStudio.appendMode
        );
        savedMemberCount = Number(memberRes?.member_count ?? adminState.priorityStudio.pendingEntries.length);
      } else if (editingEvent) {
        await reconcileEventPriorityMatches(draft.id);
      }
      await window.KuriNewData.initializeAdminData(adminState.auth);
    }
    adminState.lastSavedMemberCount = savedMemberCount;
  } catch (error) {
    hapticNotification('error');
    let message = error.message || (editingEvent ? 'Could not update the event.' : 'Could not publish the event.');
    if (uploadedPoster?.path) {
      try {
        await deleteEventPoster(uploadedPoster.path);
      } catch (cleanupError) {
        console.error('[Kuri] Could not clean up an unused event poster:', cleanupError);
        message += ` Poster cleanup also failed: ${cleanupError.message || 'unknown error'}.`;
      }
    }
    setError(message);
    return;
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      if (originalButtonHtml !== undefined) submitButton.innerHTML = originalButtonHtml;
    }
  }

  let cleanupWarning = '';
  if (posterCleanupPath) {
    try {
      await deleteEventPoster(posterCleanupPath);
    } catch (error) {
      console.error('[Kuri] Event was saved, but the previous poster could not be removed:', error);
      cleanupWarning = ' Event saved, but the previous poster could not be removed.';
    }
  }

  const action = editingEvent ? 'Updated' : 'Published';
  const memberNote = Number.isFinite(adminState.lastSavedMemberCount)
    ? ` (${adminState.lastSavedMemberCount} members saved)`
    : '';
  adminState.lastSavedMemberCount = null;
  clearSavedStudioDraft(editingEvent?.id || 'new');
  resetEventEditor();
  hapticNotification('success');
  renderAdminApp();
  showToast(`${action} "${draft.title}"${memberNote}.${cleanupWarning}`, 'adminToast', 'adminToastText', 'success');
}

async function handleToggleEventStatus(eventId) {
  try {
    const updated = await toggleEventStatus(eventId);
    if (!updated) return;
    showToast(`Event marked ${updated.status}`, 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (error) {
    showToast(error.message || 'Could not update the event.', 'adminToast', 'adminToastText');
  }
}

async function handleToggleEventFeatured(eventId) {
  if (adminState.auth.role !== 'SUPER_ADMIN') return;
  try {
    const updated = await toggleEventFeatured(eventId);
    if (!updated) return;
    showToast(updated.featured ? 'Event featured' : 'Event unfeatured', 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (error) {
    showToast(error.message || 'Could not update featured status.', 'adminToast', 'adminToastText');
  }
}

async function handleDeleteEvent(eventId) {
  const event = getEvents().find((item) => item.id === eventId);
  try {
    await deleteEvent(eventId);
    let message = 'Event deleted';
    if (event?.posterPath) {
      try {
        await deleteEventPoster(event.posterPath);
      } catch (error) {
        console.error('[Kuri] Event was deleted, but its poster could not be removed:', error);
        message = `Event deleted, but the poster could not be removed: ${error.message || 'unknown error'}`;
      }
    }
    if (adminState.editingEventId === eventId) resetEventEditor();
    showToast(message, 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (error) {
    showToast(error.message || 'Could not delete the event.', 'adminToast', 'adminToastText');
  }
}

function setOrganizerFilter(val) {
  adminState.filterOrganizerId = val;
  renderAdminApp();
}

async function handleUpdateOrganizerStatus(orgId, status) {
  if (adminState.auth.role !== 'SUPER_ADMIN') return;
  try {
    const updated = await updateOrganizerStatus(orgId, status);
    if (!updated) return;
    hapticNotification(status === 'APPROVED' ? 'success' : 'warning');
    showToast(`${updated.orgName} marked ${status}`, 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (error) {
    showToast(error.message || 'Could not update organizer access.', 'adminToast', 'adminToastText');
  }
}

async function handleDeleteOrganizer(orgId) {
  if (adminState.auth.role !== 'SUPER_ADMIN') return;
  try {
    await deleteOrganizer(orgId);
    showToast('Staff account removed', 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (error) {
    showToast(error.message || 'Could not remove the staff account.', 'adminToast', 'adminToastText');
  }
}

function generateStaffPassword() {
  const input = document.getElementById('newStaffPassword');
  if (!input) return;
  const random = Math.random().toString(36).slice(2, 6).toUpperCase()
    + Math.floor(1000 + Math.random() * 9000);
  input.value = `Kuri@${random}`;
}

async function handleCreateStaffAccount(e) {
  e.preventDefault();
  if (adminState.auth.role !== 'SUPER_ADMIN') return;
  const submitBtn = document.getElementById('createStaffSubmitBtn');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating...';
  }
  try {
    const role = document.getElementById('newStaffRole')?.value || 'DOOR_STAFF';
    const name = document.getElementById('newStaffName')?.value.trim() || '';
    const orgName = document.getElementById('newStaffOrg')?.value.trim() || (role === 'DOOR_STAFF' ? 'Kuri Door Team' : 'Partner Organizer');
    const email = document.getElementById('newStaffEmail')?.value.trim() || '';
    const tgId = document.getElementById('newStaffTgId')?.value.trim() || '';
    const password = document.getElementById('newStaffPassword')?.value || '';

    const created = await createStaffAccount({ name, orgName, tgId, email, password, role });
    hapticNotification('success');
    showToast(`${created.role === 'DOOR_STAFF' ? 'Door Check-In' : 'Organizer'} account "${created.name}" is active immediately.`, 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (error) {
    hapticNotification('error');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create & Activate Account';
    }
    showToast(error.message || 'Could not create the staff account.', 'adminToast', 'adminToastText');
  }
}

function setApplicantEventFilter(val) {
  adminState.filterEventId = val;
  renderAdminApp();
}

function setApplicantStatusFilter(val) {
  adminState.filterStatus = val;
  renderAdminApp();
}

function setApplicantPriorityFilter(val) {
  adminState.filterPriority = val;
  renderAdminApp();
}

async function handleReconcilePriority(eventId) {
  try {
    const res = await reconcileEventPriorityMatches(eventId);
    await window.KuriNewData.initializeAdminData(adminState.auth);
    showToast(`Re-scanned ${res.total_count ?? 0} applicants (${res.matched_count ?? 0} matched).`, 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (err) {
    showToast(err.message || 'Could not re-scan applicants.', 'adminToast', 'adminToastText');
  }
}

async function handleToggleReleasePriorityQuota(eventId) {
  const ev = getEvents().find((item) => item.id === eventId);
  if (!ev) return;
  const currentCfg = ev.priorityConfig || ev.priority_config || {};
  const nextReleased = !currentCfg.released;
  try {
    await saveEvent({
      ...ev,
      priorityConfig: {
        ...currentCfg,
        enabled: true,
        released: nextReleased,
      },
    });
    showToast(nextReleased ? 'Unused priority quota released to general pool.' : 'Priority quota locked.', 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (err) {
    showToast(err.message || 'Could not update quota lock.', 'adminToast', 'adminToastText');
  }
}

async function handleUpdateAppStatus(passId, status) {
  if (status === 'APPROVED') {
    const targetApp = getApplications().find((a) => a.passId === passId);
    const targetEv = targetApp ? getEvents().find((e) => e.id === targetApp.eventId) : null;
    if (targetApp && targetEv && !targetApp.priorityMatched) {
      const stats = getEventPriorityStats(targetEv, getApplications());
      if (stats && stats.hasCapacity && !stats.released && stats.approvedGeneral >= stats.generalSeats && stats.approvedPriority < stats.reservedSeats) {
        const proceed = window.confirm(
          `General pool is full (${stats.approvedGeneral}/${stats.generalSeats}). ${stats.reservedSeats - stats.approvedPriority} seats are still reserved for ${stats.label}. Approve anyway?`
        );
        if (!proceed) return;
      }
    }
  }
  try {
    await updateApplicationStatus(passId, status);
    hapticNotification(status === 'APPROVED' ? 'success' : 'warning');
    showToast(
      status === 'APPROVED'
        ? 'Application approved and entry pass unlocked.'
        : status === 'PENDING'
          ? 'Application moved back to Pending Review.'
          : 'Application rejected.',
      'adminToast',
      'adminToastText'
    );
    renderAdminApp();
  } catch (error) {
    showToast(error.message || 'Could not update the application status.', 'adminToast', 'adminToastText');
    renderAdminApp();
  }
}

function toggleSortByAiScore() {
  adminState.sortByAiScore = !adminState.sortByAiScore;
  renderAdminApp();
}

async function handleScorePendingApplicants() {
  if (adminState.aiScoring) return;
  const { visibleApps } = getAdminScopeData();
  const matchingPending = visibleApps.filter((app) => {
    const matchEvent = adminState.filterEventId === 'ALL' || app.eventId === adminState.filterEventId;
    const matchPriority = adminState.filterPriority === 'ALL'
      || (adminState.filterPriority === 'PRIORITY' && Boolean(app.priorityMatched))
      || (adminState.filterPriority === 'GENERAL' && !app.priorityMatched);
    return app.status === 'PENDING' && matchEvent && matchPriority;
  });
  const unscoredPending = matchingPending.filter((app) => typeof app.aiScore !== 'number');
  const pendingIds = (unscoredPending.length > 0 ? unscoredPending : matchingPending)
    .slice(0, 25)
    .map((app) => app.passId);

  if (pendingIds.length === 0) {
    showToast('No pending applications in this view to score.', 'adminToast', 'adminToastText');
    return;
  }

  adminState.aiScoring = true;
  renderAdminApp();
  try {
    const result = await scoreApplicants({
      eventId: adminState.filterEventId || 'ALL',
      passIds: pendingIds,
      criteria: adminState.aiCriteria || '',
    });
    adminState.sortByAiScore = true;
    hapticNotification('success');
    showToast(`Scored ${result.scoredCount || 0} pending application(s).`, 'adminToast', 'adminToastText');
  } catch (error) {
    hapticNotification('error');
    showToast(error.message || 'Could not score applicants.', 'adminToast', 'adminToastText');
  } finally {
    adminState.aiScoring = false;
    renderAdminApp();
  }
}

function renderRemoveApplicationModal(app) {
  const applicantName = app.attendeeName || 'this applicant';
  return `
    <div id="removeApplicationModal" class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="removeAppModalTitle">
      <div class="kuri-card border rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl">
        <div class="flex items-start gap-3">
          <div class="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 flex items-center justify-center text-red-600 dark:text-red-400 shrink-0">
            <i data-lucide="trash-2" class="w-5 h-5"></i>
          </div>
          <div class="space-y-1 min-w-0">
            <h3 id="removeAppModalTitle" class="text-sm font-extrabold kuri-text-primary">Remove Application</h3>
            <p class="text-xs kuri-text-secondary leading-relaxed">
              Remove ${escapeHtml(applicantName)}&apos;s application? This removes their current submission and pass so they can submit a fresh application.
            </p>
          </div>
        </div>
        <div class="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <button type="button" onclick="closeRemoveApplicationModal()" class="px-4 py-2.5 min-h-[42px] rounded-xl kuri-surface border text-xs font-bold kuri-text-secondary hover:opacity-85 transition">
            Cancel
          </button>
          <button id="confirmRemoveAppBtn" type="button" onclick="executeRemoveApplication()" class="px-4 py-2.5 min-h-[42px] rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            <span>Remove / Allow Reapply</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

function confirmRemoveApplication(passId) {
  if (adminState.auth?.role !== 'SUPER_ADMIN') {
    showToast('Only Super Admins can remove applications.', 'adminToast', 'adminToastText');
    return;
  }
  const target = getApplications().find((app) => String(app.passId) === String(passId));
  if (!target) {
    showToast('Application not found.', 'adminToast', 'adminToastText');
    return;
  }
  adminState.removingApplication = target;
  renderAdminApp();
}

function closeRemoveApplicationModal() {
  adminState.removingApplication = null;
  renderAdminApp();
}

async function executeRemoveApplication() {
  const target = adminState.removingApplication;
  if (!target) return;
  const confirmBtn = document.getElementById('confirmRemoveAppBtn');
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Removing...';
  }
  try {
    await removeApplication(target.passId, target.eventId);
    adminState.removingApplication = null;
    hapticNotification('success');
    showToast('Application removed — applicant can now reapply.', 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (error) {
    hapticNotification('error');
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Remove / Allow Reapply';
    }
    showToast(error.message || 'Could not remove the application.', 'adminToast', 'adminToastText');
  }
}

function exportApplicantsCsv() {
  const { visibleApps } = getAdminScopeData();
  const apps = visibleApps;
  if (apps.length === 0) {
    showToast('No applications to export', 'adminToast', 'adminToastText');
    return;
  }

  const headers = ['PassCode', 'TG_ID', 'Organizer', 'Event', 'Name', 'Handle', 'Phone', 'Organization', 'Role', 'SquadCode', 'Status', 'CheckedIn', 'AI_Score', 'AI_Summary'];
  const rows = apps.map((a) =>
    [
      ['APPROVED', 'CHECKED_IN'].includes(a.status) ? a.passCode || '' : '',
      a.tgId,
      a.organizerName || '',
      a.eventTitle,
      a.attendeeName,
      a.handle,
      a.phone,
      a.organization,
      a.role,
      a.squadCode || '',
      a.status,
      a.checkedIn ? 'YES' : 'NO',
      typeof a.aiScore === 'number' ? a.aiScore : '',
      a.aiSummary || '',
    ]
      .map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`)
      .join(',')
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `kuri-applicants-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast(`Exported ${apps.length} applications`, 'adminToast', 'adminToastText');
}

function setScannerEvent(val) {
  adminState.scannerEventId = val;
  renderAdminApp();
}

async function processAdminCheckIn(rawInput) {
  const input = String(rawInput || '').trim();
  let targetCode = input.toUpperCase();

  if (input.startsWith('{')) {
    try {
      const parsed = JSON.parse(input);
      targetCode = typeof parsed.passCode === 'string' ? parsed.passCode.trim().toUpperCase() : '';
    } catch {
      adminState.lastScanResult = {
        ok: false,
        title: 'Invalid QR Code',
        message: 'This QR code does not contain a valid Kuri pass code.',
      };
      renderAdminApp();
      return;
    }
  }

  const { visibleApps } = getAdminScopeData();
  const app = visibleApps.find(
    (application) => typeof application.passCode === 'string'
      && application.passCode.toUpperCase() === targetCode
  );
  if (!app) {
    hapticNotification('error');
    adminState.lastScanResult = {
      ok: false,
      title: 'Pass Not Found',
      message: `No approved pass matches "${targetCode || input}" in your organizer scope.`,
    };
    renderAdminApp();
    return;
  }

  if (adminState.scannerEventId !== 'ALL' && app.eventId !== adminState.scannerEventId) {
    hapticNotification('error');
    adminState.lastScanResult = {
      ok: false,
      title: 'Event Does Not Match',
      message: `This pass is for "${app.eventTitle}", not the selected event.`,
    };
    renderAdminApp();
    return;
  }

  if ((app.passMode || 'qr_entry') !== 'qr_entry') {
    hapticNotification('error');
    adminState.lastScanResult = {
      ok: false,
      title: 'Not an Entry Pass',
      message: 'This campaign uses an acceptance credential or status confirmation, not a QR entry pass.',
    };
    renderAdminApp();
    return;
  }

  if (!app.passCode || app.status !== 'APPROVED') {
    hapticNotification('error');
    const alreadyCheckedIn = app.status === 'CHECKED_IN';
    adminState.lastScanResult = {
      ok: false,
      title: alreadyCheckedIn
        ? 'Already Checked In'
        : app.status === 'REJECTED'
          ? 'Application Not Approved'
          : 'Application Under Review',
      message: alreadyCheckedIn
        ? 'This entry pass has already been used.'
        : 'Only an approved application with a valid pass code can check in.',
    };
    renderAdminApp();
    return;
  }

  try {
    const checkedIn = await markApplicationCheckedIn(app.passCode);
    hapticNotification('success');
    adminState.lastScanResult = {
      ok: true,
      title: 'Entry Pass Approved',
      message: 'Pass verified and check-in completed.',
      attendeeName: checkedIn.attendeeName,
      eventTitle: checkedIn.eventTitle,
      passCode: checkedIn.passCode,
      checkedInAt: checkedIn.checkedInAt
        ? new Date(checkedIn.checkedInAt).toLocaleString()
        : 'Just now',
    };
    renderAdminApp();
  } catch (error) {
    hapticNotification('error');
    adminState.lastScanResult = {
      ok: false,
      title: 'Check-In Failed',
      message: error.message || 'Could not check in this pass.',
    };
    renderAdminApp();
  }
}

function handleScanQr() {
  const opened = showScanQrPopup((qrText) => processAdminCheckIn(qrText));
  if (!opened) {
    showToast('Telegram camera unavailable in desktop browser — enter the pass code below', 'adminToast', 'adminToastText');
  }
}

function handleManualCheckIn() {
  const val = document.getElementById('adminScanInput')?.value || '';
  processAdminCheckIn(val);
}

/* ============================================================================
 * 4. UNIFIED BOOTSTRAP
 * ========================================================================== */

async function bootstrap() {
  applyTheme(resolveInitialTheme());

  const tg = window.Telegram?.WebApp;
  if (tg && typeof tg.onEvent === 'function') {
    try {
      tg.onEvent('themeChanged', () => {
        try {
          if (!localStorage.getItem(THEME_STORAGE_KEY)) {
            applyTheme(getTelegramColorScheme() || 'dark');
          }
        } catch {
          applyTheme(getTelegramColorScheme() || 'dark');
        }
      });
    } catch {
      // Ignore on unsupported clients
    }
  }

  if (document.getElementById('landingEventsRoot')) {
    if (window.lucide) window.lucide.createIcons();
    let landingDataError = null;
    try {
      await window.KuriNewData.initializePublicData();
    } catch (error) {
      landingDataError = error;
      console.error('[Kuri] Could not load public events from Supabase:', error);
    }
    renderLandingEvents();
    if (landingDataError) {
      const notice = document.createElement('div');
      notice.setAttribute('role', 'alert');
      notice.className = 'mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200';
      notice.textContent = `Live event data could not be refreshed: ${landingDataError.message}`;
      document.getElementById('landingEventsRoot')?.prepend(notice);
    }
    initLandingScrollEffects();
  }

  if (document.getElementById('mainViewport')) {
    const { user, isTelegramEnv } = initTelegram();
    let appDataError = null;
    try {
      await window.KuriNewData.initializeMiniAppData(user);
    } catch (error) {
      appDataError = error;
      console.error('[Kuri] Could not sync Mini App data:', error);
    }
    appState.tgUser = user;
    appState.isTelegramEnv = isTelegramEnv;
    appState.profile = loadUserProfile(user);
    appState.passes = getUserPasses(user.id);
    appState.verifiedChannels = getUserVerified(user.id);
    appState.selectedRole = appState.profile.role || 'Backend / Cloud';

    const params = new URLSearchParams(window.location.search);
    const tgStartParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param;
    const startParam = tgStartParam || params.get('startapp');
    if (startParam === 'mypass') {
      appState.activeTab = 'passes';
      appState.activeEventId = null;
    } else if (startParam === 'apply') {
      appState.activeTab = 'events';
      appState.activeEventId = null;
    } else {
      const deepEventId = startParam?.startsWith('event_')
        ? startParam.slice('event_'.length)
        : params.get('event');
      const deepEvent = getEvents().find((e) => e.id === deepEventId && ['OPEN', 'CLOSED'].includes(e.status));
      if (deepEvent) setActiveEventDetail(deepEvent);
    }

    syncMiniAppHeader();
    updatePassBadge();
    updateChromeButtons();
    renderMiniApp();
    updateMiniAppCountdown();
    setInterval(updateMiniAppCountdown, 1000);
    if (appDataError) {
      showToast(`Account data could not be synced: ${appDataError.message}`);
    }
  }

  if (document.getElementById('adminRoot') && window.KuriAdminAuth) {
    initTelegram();
    let adminDataError = null;
    try {
      adminState.auth = await window.KuriAdminAuth.checkAdminAuth();
      if (adminState.auth.authenticated) {
        await window.KuriNewData.initializeAdminData(adminState.auth);
      }
    } catch (error) {
      adminDataError = error;
      adminState.auth = { authenticated: false, role: null, id: null, name: null, orgName: null };
      console.error('[Kuri] Could not initialize the organizer console:', error);
    }
    renderAdminApp();
    if (adminDataError) {
      showToast(`Organizer data could not be loaded: ${adminDataError.message}`, 'adminToast', 'adminToastText');
    }
  }
}

Object.assign(window, {
  toggleTheme,
  switchTab,
  openEventDetail,
  handleTopLeftAction,
  handleAppBack,
  setFilter,
  previewJoinSquad,
  openCommunityLink,
  checkCommunityMembership,
  toggleEligibilityRule,
  unlockApplicationForm,
  selectAppRole,
  setSquadMode,
  updatePitchCounter,
  scheduleApplicantDraftAutoSave,
  handleApplicantPriorityCheck,
  submitApplication,
  copyPassCode,
  sharePassInvite,
  saveBuilderProfile,
  showToast,
  toggleKuriSelect,
  selectKuriOption,
  setAdminAuthMode,
  handleOrganizerApply,
  handleAdminLogin,
  handleAdminSignOut,
  editEvent,
  cancelEventEdit,
  handleEventPosterSelection,
  switchAdminTab,
  toggleStudioModule,
  setStudioPreset,
  setAiBuilderPreset,
  handleGenerateEventWithAi,
  handleScheduleDeadlineToggle,
  handleCustomScheduleModeChange,
  handleLocationModeChange,
  handleCustomLocationToggle,
  addCustomInfoBlock,
  updateCustomInfoBlock,
  moveCustomInfoBlock,
  removeCustomInfoBlock,
  previewOrganizerPost,
  closeOrganizerPreview,
  saveOrganizerStudioDraft,
  scheduleStudioDraftAutoSave,
  discardOrganizerStudioDraft,
  addCustomCommunity,
  removeCustomCommunity,
  addCustomQuestion,
  removeCustomQuestion,
  addFormQuestion,
  handleApplicantFileUpload,
  applyFormPreset,
  updateFormQuestion,
  moveFormQuestion,
  removeFormQuestion,
  addQuestionOption,
  removeQuestionOption,
  handlePublishEvent,
  handleToggleEventStatus,
  handleToggleEventFeatured,
  handleDeleteEvent,
  setOrganizerFilter,
  handleUpdateOrganizerStatus,
  handleDeleteOrganizer,
  generateStaffPassword,
  handleCreateStaffAccount,
  setApplicantEventFilter,
  setApplicantStatusFilter,
  setApplicantPriorityFilter,
  handleReconcilePriority,
  handleToggleReleasePriorityQuota,
  handlePriorityFileUpload,
  handlePrioritySheetChange,
  handlePriorityMappingChange,
  handlePriorityPasteInput,
  handleDeleteSavedPriorityMember,
  handleUpdateAppStatus,
  toggleSortByAiScore,
  handleScorePendingApplicants,
  confirmRemoveApplication,
  closeRemoveApplicationModal,
  executeRemoveApplication,
  exportApplicantsCsv,
  setScannerEvent,
  openGalleryLightbox,
  stepGalleryLightbox,
  closeGalleryLightbox,
  scrollGalleryStrip,
  handleGalleryFilesSelected,
  removeQueuedGalleryFile,
  clearGalleryQueue,
  handleGalleryBatchUpload,
  handleSaveGalleryItemLabel,
  handleDeleteGalleryItem,
  handleScanQr,
  handleManualCheckIn,
});

window.addEventListener('storage', (event) => {
  if (event.key !== window.KuriNewData?.STORAGE_KEYS?.EVENTS) return;
  if (document.getElementById('landingEventsRoot')) renderLandingEvents();
  if (document.getElementById('mainViewport') && appState.profile?.tgId) renderMiniApp();
  if (document.getElementById('adminRoot') && adminState.auth.authenticated) renderAdminApp();
});

window.addEventListener('DOMContentLoaded', bootstrap);
})();
