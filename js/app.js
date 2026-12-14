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

function showToast(message, bannerId = 'toastBanner', textId = 'toastText') {
  const banner = document.getElementById(bannerId) || document.getElementById('adminToast');
  const text = document.getElementById(textId) || document.getElementById('adminToastText');
  if (!banner || !text) return;

  text.textContent = message;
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

function getOpenEvents() {
  return getEvents()
    .filter((event) => {
      if (event.status !== 'OPEN' || !event.applicationDeadline) return event.status === 'OPEN';
      const deadline = new Date(event.applicationDeadline).getTime();
      return Number.isNaN(deadline) || deadline > Date.now();
    })
    .sort((a, b) => {
      const featDiff = (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
      if (featDiff !== 0) return featDiff;
      return new Date(a.dateISO || 0) - new Date(b.dateISO || 0);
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

function renderLandingEvents() {
  const root = document.getElementById('landingEventsRoot');
  if (!root) return;

  const openEvents = getOpenEvents();
  const totalPasses = getApplications().length;

  const statEventsEl = document.getElementById('heroStatEvents');
  const statPassesEl = document.getElementById('heroStatPasses');
  const bentoCountEl = document.getElementById('heroBentoCount');
  const bentoLabelEl = document.getElementById('heroBentoLabel');
  if (statEventsEl) statEventsEl.textContent = String(openEvents.length);
  if (statPassesEl) statPassesEl.textContent = String(totalPasses);
  if (bentoCountEl) bentoCountEl.textContent = openEvents.length > 0 ? `${openEvents.length} Open` : 'Standby';
  if (bentoLabelEl) {
    bentoLabelEl.textContent =
      openEvents.length > 0
        ? `Next: ${openEvents[0].title}`
        : 'Follow @KuriCreatives for the next cohort announcement';
  }

  if (openEvents.length === 0) {
    root.innerHTML = `
      <div class="kuri-card border rounded-3xl p-8 sm:p-12 text-center space-y-5">
        <div class="w-12 h-12 rounded-2xl kuri-surface border flex items-center justify-center mx-auto text-[#D20000] dark:text-[#E10600]">
          <i data-lucide="calendar-clock" class="w-6 h-6"></i>
        </div>
        <div class="max-w-md mx-auto space-y-2">
          <h3 class="text-lg font-extrabold tracking-tight kuri-text-primary">No Active Calls for Applications Right Now</h3>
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

  const nearest = openEvents[0];
  root.innerHTML = `
    <div class="relative rounded-2xl kuri-surface border border-[#D20000]/40 p-6 sm:p-8 overflow-hidden shadow-lg">
      <div class="absolute -right-8 -top-8 w-36 h-36 bg-[#D20000]/10 dark:bg-[#C80000]/15 rounded-full blur-2xl pointer-events-none"></div>
      <div class="grid md:grid-cols-2 gap-6 items-center relative z-10">
        <div class="space-y-3">
          <div class="flex flex-wrap gap-2">
            <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-[#D20000] text-white text-[10px] font-mono font-bold uppercase tracking-wider">Next Opportunity</span>
            <span class="inline-flex items-center px-2.5 py-1 rounded-full kuri-card border text-[10px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${getCampaignLabel(nearest.campaignType)}</span>
          </div>
          ${nearest.posterUrl ? `<img src="${escapeHtml(nearest.posterUrl)}" alt="${escapeHtml(nearest.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800" />` : ''}
          <h3 class="text-xl sm:text-2xl font-extrabold tracking-tight kuri-text-primary">${escapeHtml(nearest.title)}</h3>
          <div class="text-xs sm:text-sm kuri-text-secondary leading-relaxed min-w-0">${renderEventOverview(nearest.overview)}</div>
          <div class="flex flex-wrap gap-4 text-xs kuri-text-secondary pt-1">
            ${nearest.dateDisplay && nearest.dateDisplay !== 'TBA' ? `<span class="inline-flex items-center gap-1.5"><i data-lucide="calendar" class="w-3.5 h-3.5 text-[#D20000]"></i> ${escapeHtml(nearest.dateDisplay)}</span>` : ''}
            ${nearest.applicationDeadline ? `<span class="inline-flex items-center gap-1.5"><i data-lucide="clock" class="w-3.5 h-3.5 text-[#D20000]"></i> Apply by ${escapeHtml(new Date(nearest.applicationDeadline).toLocaleDateString())}</span>` : ''}
            ${nearest.venue ? `<span class="inline-flex items-center gap-1.5"><i data-lucide="map-pin" class="w-3.5 h-3.5 text-zinc-500"></i> ${escapeHtml(nearest.venue)}</span>` : ''}
          </div>
        </div>

        <div class="kuri-card border rounded-xl p-4 space-y-4">
          <div class="flex items-center justify-between text-[10px] font-mono kuri-text-secondary uppercase tracking-wider">
            <span>Starts In</span>
            <span class="text-[#D20000] dark:text-[#E10600]">EAT (UTC+3)</span>
          </div>
          <div class="grid grid-cols-4 gap-2 text-center font-mono">
            <div class="kuri-surface border rounded-lg py-2">
              <div id="land-cd-days" class="text-lg font-bold kuri-text-primary">00</div>
              <div class="text-[9px] text-zinc-500">DAYS</div>
            </div>
            <div class="kuri-surface border rounded-lg py-2">
              <div id="land-cd-hours" class="text-lg font-bold kuri-text-primary">00</div>
              <div class="text-[9px] text-zinc-500">HRS</div>
            </div>
            <div class="kuri-surface border rounded-lg py-2">
              <div id="land-cd-mins" class="text-lg font-bold kuri-text-primary">00</div>
              <div class="text-[9px] text-zinc-500">MIN</div>
            </div>
            <div class="kuri-surface border rounded-lg py-2">
              <div id="land-cd-secs" class="text-lg font-bold text-[#D20000] dark:text-[#E10600]">00</div>
              <div class="text-[9px] text-zinc-500">SEC</div>
            </div>
          </div>
          <a href="app.html?startapp=event_${encodeURIComponent(nearest.id)}" class="w-full py-3 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-md shadow-red-950/30">
            <span>${escapeHtml(nearest.ctaLabel || 'Apply Now')}</span>
            <i data-lucide="arrow-right" class="w-4 h-4"></i>
          </a>
        </div>
      </div>
    </div>

    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 min-w-0">
      ${openEvents
        .map((ev) => {
          const count = getEventApplicantCount(ev.id);
          const cap = Number(ev.capacity) || 100;
          const pct = Math.min(100, Math.round((count / cap) * 100));
          return `
            <div class="glass-card rounded-2xl p-5 flex min-w-0 w-full flex-col justify-between space-y-4 overflow-hidden">
              <div class="space-y-3 min-w-0">
                <div class="flex min-w-0 flex-wrap items-start justify-between gap-2">
                  <span class="max-w-full shrink-0 px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-[#D20000]/10 dark:bg-[#C80000]/20 text-[#D20000] dark:text-[#E10600] border border-[#D20000]/30">
                    ${escapeHtml(ev.category)}
                  </span>
                  <span class="px-2 py-0.5 rounded-md kuri-surface border text-[9px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${getCampaignLabel(ev.campaignType)}</span>
                  <span class="min-w-0 flex-1 break-words text-right text-[11px] font-mono kuri-text-secondary">${escapeHtml(ev.city || '')}</span>
                </div>
                <h3 class="min-w-0 break-words text-base font-extrabold tracking-tight kuri-text-primary leading-snug">${escapeHtml(ev.title)}</h3>
                <div class="space-y-1.5 min-w-0 text-xs kuri-text-secondary">
                  ${ev.dateDisplay && ev.dateDisplay !== 'TBA' ? `<div class="flex min-w-0 items-start gap-2"><i data-lucide="calendar-days" class="w-3.5 h-3.5 text-[#D20000] shrink-0 mt-0.5"></i><span class="min-w-0 break-words">${escapeHtml(ev.dateDisplay)}</span></div>` : ''}
                  ${ev.applicationDeadline ? `<div class="flex min-w-0 items-start gap-2"><i data-lucide="clock" class="w-3.5 h-3.5 text-[#D20000] shrink-0 mt-0.5"></i><span class="min-w-0 break-words">Deadline ${escapeHtml(new Date(ev.applicationDeadline).toLocaleDateString())}</span></div>` : ''}
                  ${ev.venue ? `<div class="flex min-w-0 items-start gap-2"><i data-lucide="map-pin" class="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5"></i><span class="min-w-0 break-words">${escapeHtml(ev.venue)}</span></div>` : ''}
                </div>
              </div>

              <div class="min-w-0 space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
                <div>
                  <div class="flex min-w-0 items-start justify-between gap-2 text-[11px] mb-1.5">
                    <span class="min-w-0 flex-1 break-words kuri-text-secondary">${escapeHtml(ev.prizeOrPerk || 'Verified Pass')}</span>
                    <span class="shrink-0 font-mono kuri-text-primary">${count}/${cap}</span>
                  </div>
                  <div class="w-full h-1.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden">
                    <div class="h-full bg-[#D20000] rounded-full" style="width: ${pct}%"></div>
                  </div>
                </div>
                <a href="app.html?startapp=event_${encodeURIComponent(ev.id)}" class="w-full min-w-0 py-2.5 rounded-xl kuri-surface hover:bg-[#D20000] hover:text-white border kuri-text-primary text-xs font-bold flex items-center justify-center gap-1.5 transition">
                  <span class="min-w-0 break-words text-center">${escapeHtml(ev.ctaLabel || 'Apply Now')}</span>
                  <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
                </a>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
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
  if (openEvents.length === 0) {
    return `<div class="space-y-4 fade-in">${renderEmptyMiniAppState('No Open Events Yet', "You'll be notified via @KuriCreatives as soon as applications open.")}</div>`;
  }

  const featured = openEvents[0];
  const categories = ['All', ...new Set(openEvents.map((e) => e.category).filter(Boolean))];
  const filteredEvents =
    appState.selectedFilter === 'All' || !categories.includes(appState.selectedFilter)
      ? openEvents
      : openEvents.filter((e) => e.category === appState.selectedFilter);

  return `
    <div class="space-y-5 fade-in">
      <div class="relative min-w-0 rounded-2xl kuri-surface border border-[#D20000]/40 p-4 overflow-hidden shadow-md">
        <div class="absolute -right-8 -top-8 w-36 h-36 bg-[#D20000]/10 dark:bg-[#C80000]/15 rounded-full blur-2xl pointer-events-none"></div>
        <div class="flex items-center justify-between gap-2 mb-3">
          <div class="flex flex-wrap gap-1.5">
            <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-[#D20000] text-white text-[10px] font-bold uppercase tracking-wider">Featured</span>
            <span class="inline-flex items-center px-2.5 py-1 rounded-full kuri-card border text-[10px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${getCampaignLabel(featured.campaignType)}</span>
          </div>
          <span class="text-[11px] font-mono kuri-text-secondary">${escapeHtml(featured.city || 'Ethiopia')}</span>
        </div>

        ${featured.posterUrl ? `<img src="${escapeHtml(featured.posterUrl)}" alt="${escapeHtml(featured.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800 mb-3" />` : ''}
        <h1 class="min-w-0 break-words text-lg font-extrabold kuri-text-primary tracking-tight leading-snug mb-1.5">${escapeHtml(featured.title)}</h1>
        <div class="min-w-0 mb-3.5">${renderEventOverview(featured.overview)}</div>

        ${featured.dateDisplay && featured.dateDisplay !== 'TBA' ? `<div class="kuri-card border rounded-xl p-2.5 mb-3.5">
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

        <button onclick="openEventDetail('${escapeHtml(featured.id)}')" class="w-full py-3 px-4 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-md shadow-red-950/30">
          <span>${escapeHtml(featured.ctaLabel || 'Apply Now')}</span>
          <i data-lucide="arrow-right" class="w-4 h-4"></i>
        </button>
      </div>

      <div>
        <div class="flex items-center justify-between mb-2.5">
          <h2 class="text-xs font-bold uppercase tracking-wider kuri-text-secondary">Open Schedule</h2>
          <span class="text-[11px] font-mono text-zinc-500">${filteredEvents.length} Active</span>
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
            const cap = Number(ev.capacity) || 100;
            const pct = Math.min(100, Math.round((count / cap) * 100));
            const alreadyApplied = appState.passes.some((p) => p.eventId === ev.id);
            return `
              <div onclick="openEventDetail('${escapeHtml(ev.id)}')" class="kuri-card min-w-0 w-full overflow-hidden border rounded-2xl p-4 cursor-pointer transition active:scale-[0.99] hover:border-[#D20000]/40">
                ${ev.posterUrl ? `<img src="${escapeHtml(ev.posterUrl)}" alt="${escapeHtml(ev.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800 mb-3" />` : ''}
                <div class="flex min-w-0 flex-wrap items-start justify-between gap-2 mb-2">
                  <span class="px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                    ev.type === 'run'
                      ? 'bg-[#D20000]/10 dark:bg-[#C80000]/20 text-[#D20000] dark:text-[#E10600] border border-[#D20000]/30'
                      : 'kuri-surface border kuri-text-secondary'
                  }">${escapeHtml(ev.category)}</span>
                  <span class="px-2 py-0.5 rounded-md kuri-surface border text-[9px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${getCampaignLabel(ev.campaignType)}</span>
                  ${
                    alreadyApplied
                      ? `<span class="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-2 py-0.5 rounded-full"><i data-lucide="check-circle-2" class="w-3 h-3"></i> APPLIED</span>`
                      : `<span class="min-w-0 flex-1 break-words text-right text-[11px] font-mono kuri-text-secondary">${escapeHtml(ev.city || '')}</span>`
                  }
                </div>
                <h3 class="min-w-0 break-words text-[15px] font-bold kuri-text-primary leading-snug mb-2">${escapeHtml(ev.title)}</h3>
                <div class="space-y-1.5 min-w-0 text-xs kuri-text-secondary mb-3">
                  ${ev.dateDisplay && ev.dateDisplay !== 'TBA' ? `<div class="flex min-w-0 items-start gap-2"><i data-lucide="calendar-days" class="w-3.5 h-3.5 text-[#D20000] shrink-0 mt-0.5"></i><span class="min-w-0 break-words">${escapeHtml(ev.dateDisplay)}</span></div>` : ''}
                  ${ev.applicationDeadline ? `<div class="flex min-w-0 items-start gap-2"><i data-lucide="clock" class="w-3.5 h-3.5 text-[#D20000] shrink-0 mt-0.5"></i><span class="min-w-0 break-words">Deadline ${escapeHtml(new Date(ev.applicationDeadline).toLocaleDateString())}</span></div>` : ''}
                  ${ev.venue ? `<div class="flex min-w-0 items-start gap-2"><i data-lucide="map-pin" class="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5"></i><span class="min-w-0 break-words">${escapeHtml(ev.venue)}</span></div>` : ''}
                </div>
                <div class="min-w-0 pt-2.5 border-t border-zinc-200 dark:border-zinc-800/80">
                  <div class="flex min-w-0 items-start justify-between gap-2 text-[11px] mb-1.5">
                    <span class="min-w-0 flex-1 break-words kuri-text-secondary font-medium">${escapeHtml(ev.prizeOrPerk || 'Verified Pass')}</span>
                    <span class="shrink-0 font-mono kuri-text-primary">${count}/${cap}</span>
                  </div>
                  <div class="w-full h-1.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden">
                    <div class="h-full bg-[#D20000] rounded-full" style="width: ${pct}%"></div>
                  </div>
                </div>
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
          (run) => `
        <div class="kuri-card border rounded-2xl p-4 space-y-4">
          ${run.posterUrl ? `<img src="${escapeHtml(run.posterUrl)}" alt="${escapeHtml(run.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800" />` : ''}
          <div>
            <span class="inline-block px-2 py-0.5 rounded bg-[#D20000]/10 dark:bg-[#C80000]/20 border border-[#D20000]/30 text-[#D20000] dark:text-[#E10600] font-mono text-[10px] font-bold uppercase mb-1.5">HACKATHON / RUN • OPEN</span>
            <h2 class="text-base font-extrabold kuri-text-primary">${escapeHtml(run.title)}</h2>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div class="kuri-surface border rounded-xl p-3">
              <div class="text-[10px] text-zinc-500 uppercase font-semibold mb-0.5">Perks / Prize</div>
              <div class="text-xs font-bold kuri-text-primary font-mono">${escapeHtml(run.prizeOrPerk || 'Builder Perks')}</div>
            </div>
            <div class="kuri-surface border rounded-xl p-3">
              <div class="text-[10px] text-zinc-500 uppercase font-semibold mb-0.5">Date</div>
              <div class="text-xs font-bold kuri-text-primary font-mono">${escapeHtml(run.dateDisplay)}</div>
            </div>
          </div>
          <button onclick="openEventDetail('${escapeHtml(run.id)}')" class="w-full py-3 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white font-bold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98]">
            <i data-lucide="users" class="w-4 h-4"></i>
            <span>Form Squad &amp; Check Eligibility</span>
          </button>
        </div>
      `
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

function renderApplicationCustomFields(event) {
  const questions = Array.isArray(event.customQuestions) ? event.customQuestions : [];
  return questions.map((question) => {
    const id = escapeHtml(question.id);
    const label = escapeHtml(question.label || 'Application question');
    const name = `customAnswer_${id}`;
    const requiredLabel = question.required ? '<span class="text-[#D20000]">*</span>' : '';
    const inputClass = 'mt-1 w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none';
    let control = '';
    if (question.type === 'long_text') {
      control = `<textarea name="${name}" maxlength="5000" rows="4" ${question.required ? 'required' : ''} class="${inputClass} resize-y"></textarea>`;
    } else if (question.type === 'number') {
      control = `<input name="${name}" type="number" step="1" ${question.required ? 'required' : ''} class="${inputClass}" />`;
    } else if (question.type === 'select') {
      control = `<select name="${name}" ${question.required ? 'required' : ''} class="${inputClass}"><option value="">Choose an option</option>${(question.options || []).map((option) => `<option value="${escapeHtml(option)}">${escapeHtml(option)}</option>`).join('')}</select>`;
    } else if (question.type === 'multi_select') {
      control = `<div class="mt-2 flex flex-wrap gap-2">${(question.options || []).map((option, index) => `
        <label class="inline-flex items-center gap-2 rounded-full kuri-card border px-3 py-2 text-xs kuri-text-primary cursor-pointer">
          <input type="checkbox" name="${name}" value="${escapeHtml(option)}" class="accent-[#D20000]" />
          <span>${escapeHtml(option)}</span>
        </label>
      `).join('')}</div>`;
    } else {
      control = `<input name="${name}" type="text" maxlength="500" ${question.required ? 'required' : ''} class="${inputClass}" />`;
    }
    return `<div><label class="block text-[11px] font-semibold kuri-text-secondary">${label} ${requiredLabel}</label>${control}</div>`;
  }).join('');
}

function renderMiniAppEventDetailView(eventId) {
  const ev = getEvents().find((e) => e.id === eventId);
  if (!ev) {
    return renderEmptyMiniAppState('Event Not Found', 'This event may have been closed or removed by the organizer.');
  }

  const existingPass = appState.passes.find((p) => p.eventId === eventId);
  const existingPassUnlocked = existingPass
    && ['APPROVED', 'CHECKED_IN'].includes(existingPass.status)
    && typeof existingPass.passCode === 'string'
    && existingPass.passCode.trim().length > 0;
  const eligibilityList = Array.isArray(ev.eligibility) ? ev.eligibility : [];
  const allPassed = eligibilityList.every((rule) => {
    if (rule.type === 'channel') return Boolean(appState.verifiedChannels[rule.id]);
    return Boolean(appState.eligibilityChecks[rule.id]);
  });

  const count = getEventApplicantCount(ev.id);
  const cap = Number(ev.capacity) || 100;
  const roles = ['Frontend', 'Backend / Cloud', 'AI / ML', 'UI/UX', 'Product'];
  const campaignLabel = {
    event: 'EVENT',
    recruitment: 'CORE TEAM RECRUITMENT',
    hackathon: 'HACKATHON',
    workshop: 'WORKSHOP',
    custom: 'CUSTOM APPLICATION',
  }[ev.campaignType || 'event'] || 'EVENT';

  return `
    <div class="space-y-4 fade-in">
      <button onclick="handleTopLeftAction()" class="inline-flex items-center gap-1.5 text-xs font-semibold kuri-text-secondary hover:text-[#D20000] transition">
        <i data-lucide="arrow-left" class="w-4 h-4"></i>
        <span>Back to Feed</span>
      </button>

      <div class="kuri-card min-w-0 overflow-hidden border rounded-2xl p-4 space-y-3">
        <div class="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <span class="px-2.5 py-0.5 rounded-md bg-[#D20000]/10 dark:bg-[#C80000]/20 border border-[#D20000]/30 text-[#D20000] dark:text-[#E10600] text-[10px] font-bold uppercase tracking-wider">${escapeHtml(ev.category)}</span>
          <span class="px-2.5 py-0.5 rounded-md kuri-surface border text-[10px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${campaignLabel}</span>
          <span class="text-[11px] font-mono kuri-text-secondary">${count}/${cap} Registered</span>
        </div>
        ${ev.posterUrl ? `<img src="${escapeHtml(ev.posterUrl)}" alt="${escapeHtml(ev.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800" />` : ''}
        <h1 class="min-w-0 break-words text-lg font-extrabold kuri-text-primary leading-snug">${escapeHtml(ev.title)}</h1>
        <div class="min-w-0 text-xs kuri-text-secondary leading-relaxed">${renderEventOverview(ev.overview)}</div>
        <div class="min-w-0 pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
          ${ev.dateDisplay && ev.dateDisplay !== 'TBA' ? `<div class="flex min-w-0 items-start gap-2.5 kuri-text-secondary"><i data-lucide="calendar" class="w-4 h-4 text-[#D20000] shrink-0 mt-0.5"></i><span class="min-w-0 break-words">${escapeHtml(ev.dateDisplay)}</span></div>` : ''}
          ${ev.applicationDeadline ? `<div class="flex min-w-0 items-start gap-2.5 kuri-text-secondary"><i data-lucide="clock" class="w-4 h-4 text-[#D20000] shrink-0 mt-0.5"></i><span class="min-w-0 break-words">Apply by ${escapeHtml(new Date(ev.applicationDeadline).toLocaleString())}</span></div>` : ''}
          ${ev.venue ? `<div class="flex min-w-0 items-start gap-2.5 kuri-text-secondary"><i data-lucide="map-pin" class="w-4 h-4 text-[#D20000] shrink-0 mt-0.5"></i><span class="min-w-0 break-words">${escapeHtml(ev.venue)}</span></div>` : ''}
          <div class="flex min-w-0 items-start gap-2.5 kuri-text-secondary"><i data-lucide="award" class="w-4 h-4 text-[#D20000] shrink-0 mt-0.5"></i><span class="min-w-0 break-words">${escapeHtml(ev.prizeOrPerk || 'Verified Pass')}</span></div>
        </div>
      </div>

      ${
        existingPass
          ? `
        <div class="kuri-surface border rounded-2xl p-4 space-y-3">
          <div class="flex items-center gap-2.5">
            <i data-lucide="${existingPass.status === 'REJECTED' ? 'circle-x' : 'clock-3'}" class="w-5 h-5 ${existingPass.status === 'REJECTED' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'} shrink-0"></i>
            <div>
              <div class="text-sm font-bold kuri-text-primary">${existingPass.status === 'REJECTED' ? 'Application Not Approved' : existingPassUnlocked ? 'Application Approved' : 'Application Under Review'}</div>
              <div class="text-xs kuri-text-secondary">${existingPass.status === 'REJECTED' ? 'This application was not approved by the organizer.' : existingPassUnlocked ? 'Your entry pass is available in My Pass.' : 'Your QR entry pass will unlock once the organizer approves your application.'}</div>
            </div>
          </div>
          <button onclick="switchTab('passes')" class="w-full py-2.5 rounded-xl kuri-card border kuri-text-primary font-bold text-xs transition hover:opacity-85">View Application in My Pass</button>
        </div>
      `
          : `
        <div class="kuri-surface border ${allPassed ? 'border-emerald-500/60 dark:border-emerald-800/70' : ''} rounded-2xl p-4 space-y-3.5 transition">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="shield-check" class="w-4 h-4 ${allPassed ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#D20000]'}"></i>
              <h2 class="text-xs font-extrabold uppercase tracking-wider kuri-text-primary">Step 1 • Eligibility Gate</h2>
            </div>
            <span class="text-[10px] font-mono px-2 py-0.5 rounded-full ${
              allPassed
                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60'
                : 'kuri-card kuri-text-secondary border'
            }">${allPassed ? 'ELIGIBLE' : 'REQUIRED'}</span>
          </div>

          <div class="space-y-2.5">
            ${
              eligibilityList.length === 0
                ? `<div class="text-xs text-zinc-500 py-1">No extra prerequisites required for this event.</div>`
                : eligibilityList
                    .map((rule) => {
                      if (rule.type === 'channel') {
                        const isVerified = Boolean(appState.verifiedChannels[rule.id]);
                        const isVerifying = Boolean(appState.verifyingChannels[rule.id]);
                        const handle = rule.channelHandle || '@KuriCreatives';
                        const url = rule.url || `https://t.me/${handle.replace(/^@/, '')}`;

                        return `
                        <div class="${isVerified ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800/70' : 'kuri-card'} border rounded-xl p-3 space-y-2.5 transition">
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
                      return `
                        <div onclick="toggleEligibilityRule('${escapeHtml(rule.id)}')" class="kuri-card border rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer select-none">
                          <span class="text-xs kuri-text-primary leading-snug">${escapeHtml(rule.label)}</span>
                          <div class="w-10 h-6 rounded-full p-0.5 shrink-0 toggle-track ${checked ? 'bg-[#D20000]' : 'bg-zinc-300 dark:bg-zinc-800'}">
                            <div class="w-5 h-5 rounded-full bg-white shadow toggle-thumb ${checked ? 'translate-x-4' : 'translate-x-0'}"></div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')
            }
          </div>

          ${
            !appState.eligibilityUnlocked
              ? `
            <button onclick="unlockApplicationForm()" ${!allPassed ? 'disabled' : ''} class="w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition ${
              allPassed
                ? 'bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] text-white cursor-pointer active:scale-[0.98]'
                : 'kuri-card border text-zinc-400 dark:text-zinc-600 cursor-not-allowed'
            }">
              <i data-lucide="${allPassed ? 'unlock' : 'lock'}" class="w-4 h-4"></i>
              <span>${allPassed ? 'Proceed to Application Form' : 'Verify All Communities & Checks Above'}</span>
            </button>
          `
              : ''
          }
        </div>

        ${
          appState.eligibilityUnlocked
            ? `
          <form onsubmit="submitApplication(event, '${escapeHtml(ev.id)}')" class="kuri-card border rounded-2xl p-4 space-y-4 fade-in">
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
                <input type="text" id="appFullName" required value="${escapeHtml(appState.profile.fullName)}" placeholder="e.g. Abebe Kebede" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-xs outline-none" />
              </div>
              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Telegram Handle</label>
                  <input type="text" id="appHandle" required value="${escapeHtml(appState.profile.handle)}" placeholder="e.g. @username" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-xs font-mono outline-none" />
                </div>
                <div>
                  <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Phone (+251)</label>
                  <input type="tel" id="appPhone" required value="${escapeHtml(appState.profile.phone)}" placeholder="e.g. +251 9XX XXX XXX" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-xs font-mono outline-none" />
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">University / Organization</label>
                <input type="text" id="appOrg" required value="${escapeHtml(appState.profile.organization)}" placeholder="e.g. University, Company, or Independent" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-xs outline-none" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold kuri-text-secondary mb-1.5">Primary Builder Role</label>
                <div class="flex flex-wrap gap-1.5">
                  ${roles
                    .map((r) => {
                      const isSel = appState.selectedRole === r;
                      return `<button type="button" onclick="selectAppRole('${r}')" class="px-3 py-1.5 rounded-lg text-xs font-semibold transition ${isSel ? 'bg-[#D20000] text-white' : 'kuri-surface border kuri-text-secondary hover:opacity-85'}">${r}</button>`;
                    })
                    .join('')}
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">GitHub or Portfolio URL</label>
                <input type="url" id="appGithub" required value="${escapeHtml(appState.profile.github)}" placeholder="e.g. https://github.com/username" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-xs font-mono outline-none" />
              </div>
              ${renderApplicationCustomFields(ev)}
              ${
                ev.type === 'run'
                  ? `
                <div class="kuri-surface border rounded-xl p-3 space-y-2.5">
                  <label class="block text-[11px] font-bold uppercase tracking-wider kuri-text-primary">Squad Participation</label>
                  <div class="grid grid-cols-3 gap-1.5">
                    ${['Solo', 'Create Squad', 'Join Squad']
                      .map(
                        (mode) => `<button type="button" onclick="setSquadMode('${mode}')" class="py-2 px-2 rounded-lg text-[11px] font-semibold transition ${appState.squadMode === mode ? 'bg-zinc-900 text-white dark:bg-white dark:text-black' : 'kuri-card border kuri-text-secondary'}">${mode}</button>`
                      )
                      .join('')}
                  </div>
                  ${
                    appState.squadMode === 'Create Squad'
                      ? `<div class="flex items-center justify-between kuri-card border rounded-lg px-3 py-2"><span class="text-[11px] kuri-text-secondary">Your Invite Code:</span><span class="font-mono text-xs font-bold text-[#D20000] dark:text-[#E10600]">${escapeHtml(appState.generatedSquadCode)}</span></div>`
                      : ''
                  }
                  ${
                    appState.squadMode === 'Join Squad'
                      ? `<input type="text" id="squadCodeField" required placeholder="Enter Squad Code (e.g. KURI-409)" class="w-full kuri-input border focus:border-[#D20000] rounded-lg px-3 py-2 text-xs font-mono uppercase outline-none" />`
                      : ''
                  }
                </div>
              `
                  : ''
              }
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-[11px] font-semibold kuri-text-secondary">What do you want to build or learn?</label>
                  <span id="pitchCounter" class="text-[10px] font-mono text-zinc-500">0/200</span>
                </div>
                <textarea id="appPitch" maxlength="200" rows="2" oninput="updatePitchCounter()" placeholder="Share what you are building or hoping to learn..." class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2 text-xs outline-none resize-none"></textarea>
              </div>
            </div>

            <button type="submit" class="w-full py-3.5 rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] disabled:opacity-60 disabled:cursor-not-allowed text-white font-extrabold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-lg shadow-red-950/30">
              <i data-lucide="check-circle" class="w-4 h-4"></i>
              <span>${escapeHtml(ev.ctaLabel || 'Apply Now')}</span>
            </button>
          </form>
        `
            : ''
        }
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
          const passUnlocked =
            ['APPROVED', 'CHECKED_IN'].includes(pass.status)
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
      const passCampaign = getEvents().find((event) => event.id === pass.eventId);
      const passMode = pass.passMode || passCampaign?.passMode || 'qr_entry';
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
  appState.eligibilityChecks = { ...appState.verifiedChannels };
  appState.eligibilityUnlocked = false;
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
  const rule = ev?.eligibility?.find((r) => r.id === ruleId);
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
      appState.eligibilityChecks[ruleId] = true;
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
  }
}

function toggleEligibilityRule(ruleId) {
  hapticImpact('light');
  appState.eligibilityChecks[ruleId] = !appState.eligibilityChecks[ruleId];
  renderMiniApp();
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
      showToast(`Please answer: ${question.label}`);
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
  eventPosterFile: null,
  eventPosterPreviewUrl: null,
  customCommunities: [],
  customQuestions: [...DEFAULT_CUSTOM_QUESTIONS],
  customFormQuestions: [],
  filterOrganizerId: 'ALL',
  filterEventId: 'ALL',
  filterStatus: 'ALL',
  scannerEventId: 'ALL',
  lastScanResult: null,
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
  const allEvents = getEvents();
  const allApps = getApplications();

  const visibleEvents = isSuperAdmin
    ? allEvents
    : allEvents.filter((e) => e.organizerId === adminState.auth.id);

  const visibleApps = isSuperAdmin
    ? allApps
    : allApps.filter((a) => a.organizerId === adminState.auth.id);

  return { isSuperAdmin, visibleEvents, visibleApps };
}

function renderAdminEventsTab(visibleEvents, isSuperAdmin) {
  const organizers = getOrganizers();
  const editingEvent = adminState.editingEventId
    ? getEvents().find((event) => event.id === adminState.editingEventId)
    : null;
  const editingEligibility = Array.isArray(editingEvent?.eligibility) ? editingEvent.eligibility : [];
  const campaignType = editingEvent?.campaignType || 'event';
  const selectedPresetCommunityIds = new Set(
    editingEligibility.filter((rule) => rule.type === 'channel').map((rule) => rule.id)
  );
  const posterPreviewUrl = adminState.eventPosterPreviewUrl || editingEvent?.posterUrl || '';
  const events =
    isSuperAdmin && adminState.filterOrganizerId !== 'ALL'
      ? visibleEvents.filter((e) => (e.organizerId || 'super_admin') === adminState.filterOrganizerId)
      : visibleEvents;

  return `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
      <form onsubmit="handlePublishEvent(event)" class="lg:col-span-7 min-w-0 w-full kuri-surface border rounded-2xl p-4 sm:p-6 space-y-5">
        <div class="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3.5">
          <div class="flex items-center gap-2">
            <i data-lucide="${editingEvent ? 'pencil' : 'plus-circle'}" class="w-4 h-4 text-[#D20000]"></i>
            <h2 class="text-sm font-extrabold uppercase tracking-wider kuri-text-primary">${editingEvent ? 'Edit Event' : 'Create &amp; Publish Event'}</h2>
          </div>
          <span class="text-[10px] font-mono text-zinc-500">${editingEvent ? 'Editing' : 'Live'}</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div class="sm:col-span-2">
            <label for="evCampaignType" class="block text-[11px] font-semibold kuri-text-secondary mb-1">Campaign Type</label>
            <select id="evCampaignType" onchange="handleCampaignTypeChange(this.value)" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none">
              <option value="event" ${campaignType === 'event' ? 'selected' : ''}>Event</option>
              <option value="recruitment" ${campaignType === 'recruitment' ? 'selected' : ''}>Core Team / Recruitment</option>
              <option value="hackathon" ${campaignType === 'hackathon' ? 'selected' : ''}>Hackathon / Cohort</option>
              <option value="workshop" ${campaignType === 'workshop' ? 'selected' : ''}>Workshop</option>
              <option value="custom" ${campaignType === 'custom' ? 'selected' : ''}>Custom Application</option>
            </select>
          </div>

          <div class="sm:col-span-2">
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Event Title</label>
            <input id="evTitle" type="text" required value="${escapeHtml(editingEvent?.title || '')}" placeholder="e.g. Cloud &amp; AI Builders Workshop" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Category</label>
            <select id="evCategory" aria-label="Category" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none">
              <option value="Workshop" ${editingEvent?.category === 'Workshop' ? 'selected' : ''}>Workshop</option>
              <option value="Hackathon / Run" ${editingEvent?.category === 'Hackathon / Run' ? 'selected' : ''}>Hackathon / Run</option>
              <option value="Creative Lab" ${editingEvent?.category === 'Creative Lab' ? 'selected' : ''}>Creative Lab</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Event Type</label>
            <select id="evType" aria-label="Event Type" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none">
              <option value="event" ${!editingEvent || editingEvent.type !== 'run' ? 'selected' : ''}>Workshop / Individual Event</option>
              <option value="run" ${editingEvent?.type === 'run' ? 'selected' : ''}>Hackathon / Run (Squads)</option>
            </select>
          </div>

          <div id="eventDateField">
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Date &amp; Time</label>
            <input id="evDateTime" type="datetime-local" value="${escapeHtml(formatDateTimeLocal(editingEvent?.eventDate || editingEvent?.dateISO))}" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono outline-none" />
          </div>

          <div id="applicationDeadlineField">
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Application Deadline</label>
            <input id="evDeadline" type="datetime-local" value="${escapeHtml(formatDateTimeLocal(editingEvent?.applicationDeadline))}" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Max Capacity</label>
            <input id="evCapacity" type="number" min="1" value="${escapeHtml(editingEvent?.capacity ?? 150)}" required class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono outline-none" />
          </div>

          <div id="venueField">
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Venue <span class="font-normal">(optional)</span></label>
            <input id="evVenue" type="text" value="${escapeHtml(editingEvent?.venue || '')}" placeholder="e.g. Main Auditorium, Addis Ababa" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none" />
          </div>

          <div id="cityField">
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">City</label>
            <input id="evCity" type="text" value="${escapeHtml(editingEvent?.city || '')}" placeholder="e.g. Addis Ababa" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none" />
          </div>

          <div id="perksField">
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Perks / Prize Pool</label>
            <input id="evPerks" type="text" value="${escapeHtml(editingEvent?.prizeOrPerk || '')}" placeholder="e.g. Cloud Credits + Certificates" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Approval Mode</label>
            <select id="evApprovalMode" aria-label="Approval Mode" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none">
              <option value="manual" selected>Manual Organizer Review (required)</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Approved Pass / Credential</label>
            <select id="evPassMode" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none">
              <option value="qr_entry" ${(editingEvent?.passMode || (campaignType === 'recruitment' ? 'digital_badge' : 'qr_entry')) === 'qr_entry' ? 'selected' : ''}>QR Entry Pass</option>
              <option value="digital_badge" ${(editingEvent?.passMode || (campaignType === 'recruitment' ? 'digital_badge' : 'qr_entry')) === 'digital_badge' ? 'selected' : ''}>Digital Acceptance Badge</option>
              <option value="status_only" ${(editingEvent?.passMode || (campaignType === 'recruitment' ? 'digital_badge' : 'qr_entry')) === 'status_only' ? 'selected' : ''}>Status Confirmation Only</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Application Button Label</label>
            <input id="evCtaLabel" type="text" maxlength="40" value="${escapeHtml(editingEvent?.ctaLabel || (campaignType === 'recruitment' ? 'Apply for Core Team' : 'Apply Now'))}" placeholder="Apply Now" class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none" />
          </div>

          <div class="sm:col-span-2">
            <label class="block text-[11px] font-semibold kuri-text-secondary mb-1">Overview</label>
            <textarea id="evOverview" rows="3" placeholder="Describe the opportunity and who should apply..." class="w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none resize-none">${escapeHtml(editingEvent?.overview || '')}</textarea>
          </div>

          <div class="sm:col-span-2 kuri-card border rounded-2xl p-4 space-y-3">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 class="text-xs font-bold uppercase tracking-wider kuri-text-primary">Application Form Builder</h3>
                <p class="text-[11px] kuri-text-secondary mt-1">Add custom questions to collect structured applicant responses.</p>
              </div>
              <button type="button" onclick="addFormQuestion()" class="min-h-[40px] px-3 rounded-xl bg-[#D20000] text-white text-xs font-bold">+ Add Question</button>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" onclick="applyFormPreset('core_team')" class="px-3 py-2 rounded-lg kuri-surface border text-[11px] font-semibold kuri-text-primary">AWS / Tech Club Core Team Preset</button>
              <button type="button" onclick="applyFormPreset('hackathon')" class="px-3 py-2 rounded-lg kuri-surface border text-[11px] font-semibold kuri-text-primary">Hackathon Squad Preset</button>
            </div>
            <div id="customFormQuestions" class="space-y-3">${renderCustomFormQuestions()}</div>
          </div>

          <div class="sm:col-span-2 space-y-2">
            <label for="evPoster" class="block text-[11px] font-semibold kuri-text-secondary">Event Poster <span class="font-normal">(optional)</span></label>
            <input id="evPoster" type="file" accept="image/jpeg,image/png,image/webp" onchange="handleEventPosterSelection(event)" class="w-full kuri-input border focus:border-[#D20000] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D20000]/30 rounded-xl px-3 py-2.5 text-base sm:text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#D20000]/10 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#D20000]" />
            <p class="text-[10px] kuri-text-secondary">JPG, PNG, or WebP. Maximum 5 MB. Choosing a new poster replaces the current one.</p>
            <div id="eventPosterPreview" class="kuri-card border rounded-xl p-2.5 flex flex-col items-start gap-3 ${posterPreviewUrl ? '' : 'hidden'}">
              <img id="evPosterPreview" src="${escapeHtml(posterPreviewUrl)}" alt="Event poster preview" class="w-full max-w-sm h-auto rounded-lg object-contain border border-zinc-200 dark:border-zinc-800" />
              <span id="eventPosterFileName" class="text-xs kuri-text-secondary break-all">${adminState.eventPosterFile ? escapeHtml(adminState.eventPosterFile.name) : editingEvent?.posterUrl ? 'Current event poster' : ''}</span>
            </div>
          </div>
        </div>

        <div class="kuri-card border rounded-2xl p-3.5 sm:p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold uppercase tracking-wider kuri-text-primary">Required Telegram Communities</h3>
            <span class="text-[10px] font-mono text-zinc-500">API Verified</span>
          </div>

          <div class="space-y-2">
            ${PRESET_COMMUNITIES.map(
              (c) => `
              <label class="flex items-center justify-between gap-3 kuri-surface border rounded-xl px-3 py-2.5 min-h-[44px] cursor-pointer">
                <div class="flex items-center gap-2.5 min-w-0">
                  <input type="checkbox" name="presetCommunity" value="${escapeHtml(c.id)}" ${editingEvent ? (selectedPresetCommunityIds.has(c.id) ? 'checked' : '') : (c.defaultChecked ? 'checked' : '')} class="accent-[#D20000] w-4 h-4 rounded shrink-0" />
                  <div class="min-w-0">
                    <div class="text-xs font-semibold kuri-text-primary truncate">${escapeHtml(c.handle)}</div>
                    <div class="text-[10px] font-mono text-zinc-500 truncate">${escapeHtml(c.url)}</div>
                  </div>
                </div>
              </label>
            `
            ).join('')}
          </div>

          ${
            adminState.customCommunities.length > 0
              ? `<div class="space-y-1.5 pt-1">${adminState.customCommunities
                  .map(
                    (cc, idx) => `
                <div class="flex items-center justify-between gap-2 kuri-surface border rounded-xl px-3 py-2 text-xs">
                  <div class="min-w-0"><span class="font-semibold kuri-text-primary">${escapeHtml(cc.handle)}</span><span class="text-[10px] font-mono kuri-text-secondary ml-2 break-all">${escapeHtml(cc.url)}</span></div>
                  <button type="button" onclick="removeCustomCommunity(${idx})" class="text-zinc-500 hover:text-red-500 p-2 min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                </div>`
                  )
                  .join('')}</div>`
              : ''
          }

          <div class="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-1">
            <input id="customCommHandle" type="text" placeholder="@custom_channel" class="sm:col-span-2 w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono outline-none" />
            <input id="customCommUrl" type="url" placeholder="https://t.me/custom_channel" class="sm:col-span-2 w-full kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs font-mono outline-none" />
            <button type="button" onclick="addCustomCommunity()" class="w-full px-3 py-2.5 min-h-[44px] rounded-xl kuri-surface border kuri-text-primary hover:opacity-85 text-xs font-bold transition">+ Add</button>
          </div>
        </div>

        <div class="kuri-card border rounded-2xl p-3.5 sm:p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold uppercase tracking-wider kuri-text-primary">Custom Eligibility Toggles</h3>
            <span class="text-[10px] font-mono text-zinc-500">Toggle Rules</span>
          </div>

          <div class="space-y-1.5">
            ${
              adminState.customQuestions.length === 0
                ? `<div class="text-xs text-zinc-500">No toggle questions added.</div>`
                : adminState.customQuestions
                    .map(
                      (q, idx) => `
                  <div class="flex items-center justify-between gap-2 kuri-surface border rounded-xl px-3 py-2 text-xs kuri-text-primary">
                    <span class="min-w-0 break-words">${escapeHtml(q)}</span>
                    <button type="button" onclick="removeCustomQuestion(${idx})" class="text-zinc-500 hover:text-red-500 p-2 min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
                  </div>`
                    )
                    .join('')
            }
          </div>

          <div class="flex flex-col sm:flex-row gap-2">
            <input id="newQuestionInput" type="text" placeholder="e.g. Active university student in Ethiopia" class="w-full sm:flex-1 kuri-input border focus:border-[#D20000] rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none" />
            <button type="button" onclick="addCustomQuestion()" class="w-full sm:w-auto px-4 py-2.5 min-h-[44px] rounded-xl kuri-surface border kuri-text-primary hover:opacity-85 text-xs font-bold transition shrink-0">+ Add Rule</button>
          </div>
        </div>

        <div class="flex flex-col sm:flex-row gap-2">
          ${editingEvent ? `<button type="button" onclick="cancelEventEdit()" class="w-full sm:w-auto px-5 py-3.5 min-h-[48px] rounded-xl kuri-surface border text-xs font-bold kuri-text-secondary hover:opacity-85">Cancel</button>` : ''}
          <button type="submit" class="w-full flex-1 py-3.5 min-h-[48px] rounded-xl bg-[#D20000] hover:bg-[#B91C1C] dark:hover:bg-[#E10600] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-lg shadow-red-950/30">
            <i data-lucide="${editingEvent ? 'save' : 'send'}" class="w-4 h-4"></i>
            <span>${editingEvent ? 'Save Changes' : 'Publish Event'}</span>
          </button>
        </div>
      </form>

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
          <select aria-label="Organizer Filter" onchange="setOrganizerFilter(this.value)" class="w-full kuri-input border rounded-xl px-3 py-2 text-base sm:text-xs outline-none">
            <option value="ALL" ${adminState.filterOrganizerId === 'ALL' ? 'selected' : ''}>All Organizers</option>
            <option value="super_admin" ${adminState.filterOrganizerId === 'super_admin' ? 'selected' : ''}>Kuri Platform HQ (Super Admin)</option>
            ${organizers
              .map(
                (o) => `<option value="${escapeHtml(o.id)}" ${adminState.filterOrganizerId === o.id ? 'selected' : ''}>${escapeHtml(o.orgName)} (${escapeHtml(o.name)})</option>`
              )
              .join('')}
          </select>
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
                  const isOpen = ev.status === 'OPEN';
                  const isFeatured = Boolean(ev.featured);
                  return `
                  <div class="kuri-card border rounded-2xl p-4 space-y-3">
                    ${ev.posterUrl ? `<img src="${escapeHtml(ev.posterUrl)}" alt="${escapeHtml(ev.title)} poster" loading="lazy" class="w-full h-auto rounded-xl object-contain border border-zinc-200 dark:border-zinc-800" />` : ''}
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-1.5 mb-1">
                          <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                            isOpen
                              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60'
                              : 'kuri-surface kuri-text-secondary border'
                          }">${escapeHtml(ev.status)}</span>
                          <span class="text-[10px] font-mono kuri-text-secondary">${escapeHtml(ev.category)}</span>
                          <span class="px-2 py-0.5 rounded-md kuri-surface border text-[9px] font-mono font-bold uppercase tracking-wider kuri-text-secondary">${getCampaignLabel(ev.campaignType)}</span>
                          ${isFeatured ? `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#D20000]/15 text-[#D20000] dark:text-[#E10600] border border-[#D20000]/30">FEATURED</span>` : ''}
                        </div>
                        <h3 class="text-sm font-bold kuri-text-primary break-words">${escapeHtml(ev.title)}</h3>
                        <div class="text-[11px] kuri-text-secondary mt-0.5">${escapeHtml(ev.dateDisplay || 'TBA')}${ev.city ? ` • ${escapeHtml(ev.city)}` : ''}</div>
                        ${isSuperAdmin ? `<div class="text-[10px] font-mono kuri-text-secondary mt-1">Hosted by: <span class="kuri-text-primary font-semibold">${escapeHtml(ev.organizerName || ev.organizer || 'Kuri Platform HQ')}</span></div>` : ''}
                      </div>
                      <div class="text-right shrink-0">
                        <div class="text-sm font-extrabold font-mono kuri-text-primary">${count}/${escapeHtml(ev.capacity)}</div>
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

  const filtered = allApps.filter((app) => {
    const matchOrg = !isSuperAdmin || adminState.filterOrganizerId === 'ALL' || (app.organizerId || 'super_admin') === adminState.filterOrganizerId;
    const matchEvent = adminState.filterEventId === 'ALL' || app.eventId === adminState.filterEventId;
    const matchStatus = adminState.filterStatus === 'ALL' || app.status === adminState.filterStatus;
    return matchOrg && matchEvent && matchStatus;
  });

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
            <select aria-label="Organizer Filter" onchange="setOrganizerFilter(this.value)" class="w-full sm:w-auto kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none">
              <option value="ALL" ${adminState.filterOrganizerId === 'ALL' ? 'selected' : ''}>All Organizers</option>
              <option value="super_admin" ${adminState.filterOrganizerId === 'super_admin' ? 'selected' : ''}>Kuri Platform HQ</option>
              ${organizers.map((o) => `<option value="${escapeHtml(o.id)}" ${adminState.filterOrganizerId === o.id ? 'selected' : ''}>${escapeHtml(o.orgName)}</option>`).join('')}
            </select>
          `
              : ''
          }
          <select aria-label="Event Filter" onchange="setApplicantEventFilter(this.value)" class="w-full sm:w-auto kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none">
            <option value="ALL" ${adminState.filterEventId === 'ALL' ? 'selected' : ''}>All Events</option>
            ${events.map((e) => `<option value="${escapeHtml(e.id)}" ${adminState.filterEventId === e.id ? 'selected' : ''}>${escapeHtml(e.title)}</option>`).join('')}
          </select>

          <select aria-label="Status Filter" onchange="setApplicantStatusFilter(this.value)" class="w-full sm:w-auto kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none">
            ${['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'CHECKED_IN'].map((st) => `<option value="${st}" ${adminState.filterStatus === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>

          <span class="text-xs font-mono kuri-text-secondary px-1">${filtered.length} Showing</span>
        </div>

        <button type="button" onclick="exportApplicantsCsv()" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl kuri-card border text-xs font-bold kuri-text-primary hover:opacity-85 transition shrink-0">
          <i data-lucide="download" class="w-3.5 h-3.5 text-[#D20000]"></i>
          <span>Export CSV</span>
        </button>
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
                <span class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 ${statusBadgeClass(app.status)}">${escapeHtml(app.status)}</span>
              </div>

              <div class="text-xs kuri-text-secondary space-y-1.5 kuri-surface border rounded-xl p-3">
                <div class="font-semibold kuri-text-primary">${escapeHtml(app.eventTitle)}</div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="px-2 py-0.5 rounded kuri-card border text-[10px] font-semibold kuri-text-primary">${escapeHtml(app.role)}</span>
                  ${app.squadCode ? `<span class="font-mono text-[10px] font-bold text-[#D20000] dark:text-[#E10600]">Squad ${escapeHtml(app.squadCode)}</span>` : ''}
                </div>
                <div><span class="text-zinc-500">Submitted:</span> ${escapeHtml(app.createdAt || 'N/A')}</div>
                <div><span class="text-zinc-500">Org:</span> ${escapeHtml(app.organization || 'N/A')}</div>
                <div><span class="text-zinc-500">Phone:</span> <span class="font-mono">${escapeHtml(app.phone || 'N/A')}</span></div>
                ${app.github ? `<div><a href="${escapeHtml(app.github)}" target="_blank" rel="noopener noreferrer" class="text-[#D20000] dark:text-[#E10600] hover:underline font-mono break-all inline-flex items-center gap-1"><i data-lucide="external-link" class="w-3 h-3 shrink-0"></i><span>${escapeHtml(app.github)}</span></a></div>` : ''}
                ${app.pitch ? `<div class="pt-1 italic">"${escapeHtml(app.pitch)}"</div>` : ''}
              </div>

              ${renderApplicantAnswers(app)}
              ${app.status === 'PENDING' ? `
                <div class="grid grid-cols-2 gap-2">
                  <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'APPROVED')" class="py-2.5 min-h-[44px] rounded-xl bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 border border-emerald-200 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition active:scale-95">Approve</button>
                  <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'REJECTED')" class="py-2.5 min-h-[44px] rounded-xl kuri-surface hover:opacity-85 border kuri-text-secondary text-xs font-bold transition active:scale-95">Reject</button>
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
                    <div class="font-bold kuri-text-primary">${escapeHtml(app.attendeeName)}</div>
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
                    <span class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold inline-block ${statusBadgeClass(app.status)}">${escapeHtml(app.status)}</span>
                  </td>
                  <td class="py-3.5 px-4 align-top text-right whitespace-nowrap">
                    ${renderApplicantAnswers(app)}
                    <div class="inline-flex items-center gap-1.5">
                      ${app.status === 'PENDING' ? `
                        <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'APPROVED')" class="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 border border-emerald-200 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold transition">Approve</button>
                        <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'REJECTED')" class="px-3 py-1.5 rounded-lg kuri-surface hover:opacity-85 border kuri-text-secondary text-[11px] font-bold transition">Reject</button>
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
          <select aria-label="Active Event Filter" onchange="setScannerEvent(this.value)" class="w-full kuri-input border rounded-xl px-3 py-2.5 text-base sm:text-xs outline-none">
            <option value="ALL" ${adminState.scannerEventId === 'ALL' ? 'selected' : ''}>All Approved Events</option>
            ${events.map((e) => `<option value="${escapeHtml(e.id)}" ${adminState.scannerEventId === e.id ? 'selected' : ''}>${escapeHtml(e.title)}</option>`).join('')}
          </select>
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
    <div class="space-y-4">
      <div class="kuri-surface border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-extrabold uppercase tracking-wider kuri-text-primary">Organizers &amp; Permissions (${organizers.length})</h2>
          <p class="text-xs kuri-text-secondary">Approve, suspend, or remove partner hosts across the platform.</p>
        </div>
        <span class="text-[10px] font-mono uppercase tracking-wider text-[#D20000] dark:text-[#E10600]">Super Admin Only</span>
      </div>

      ${
        organizers.length === 0
          ? `
        <div class="kuri-surface border rounded-2xl p-10 text-center space-y-2">
          <i data-lucide="user-check" class="w-7 h-7 text-zinc-500 mx-auto"></i>
          <div class="text-sm font-bold kuri-text-primary">No Organizer Applications Yet</div>
          <p class="text-xs kuri-text-secondary">Partner hosts can request access via "Apply as Organizer" on the Sign-In screen.</p>
        </div>
      `
          : `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${organizers
            .map((org) => {
              const evCount = allEvents.filter((e) => e.organizerId === org.id).length;
              return `
              <div class="kuri-card border rounded-2xl p-4 space-y-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="text-sm font-extrabold kuri-text-primary truncate">${escapeHtml(org.orgName)}</div>
                    <div class="text-xs kuri-text-secondary truncate">${escapeHtml(org.name)} • <span class="font-mono">TG ${escapeHtml(org.tgId)}</span></div>
                  </div>
                  <span class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 ${orgBadgeClass(org.status)}">${escapeHtml(org.status)}</span>
                </div>

                <div class="flex items-center justify-between text-xs kuri-surface border rounded-xl px-3 py-2">
                  <span class="kuri-text-secondary">Published Events</span>
                  <span class="font-mono font-bold kuri-text-primary">${evCount}</span>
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

  const { isSuperAdmin, visibleEvents, visibleApps } = getAdminScopeData();

  const tabs = [
    { id: 'events', label: 'Publish & Manage', icon: 'calendar-plus' },
    { id: 'applicants', label: 'Applicant Queue', icon: 'users' },
    { id: 'scanner', label: 'Door Check-In', icon: 'scan-line' },
    ...(isSuperAdmin ? [{ id: 'organizers', label: 'Organizers & Permissions', icon: 'shield' }] : []),
  ];

  if (!isSuperAdmin && adminState.activeTab === 'organizers') {
    adminState.activeTab = 'events';
  }

  const pendingCount = visibleApps.filter((a) => a.status === 'PENDING').length;
  const checkedInCount = visibleApps.filter((a) => a.checkedIn).length;
  const orgInitials = String(adminState.auth.name || adminState.auth.orgName || 'KO').slice(0, 2).toUpperCase();
  const isDark = document.documentElement.classList.contains('dark');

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
            }">${isSuperAdmin ? 'SUPER ADMIN • GLOBAL ACCESS' : 'ORGANIZER • SCOPED ACCESS'}</span>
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
          }">${isSuperAdmin ? 'SUPER ADMIN • GLOBAL ACCESS' : 'ORGANIZER • SCOPED ACCESS'}</span>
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
          adminState.activeTab === 'events'
            ? renderAdminEventsTab(visibleEvents, isSuperAdmin)
            : adminState.activeTab === 'applicants'
              ? renderAdminApplicantsTab(visibleEvents, visibleApps, isSuperAdmin)
              : adminState.activeTab === 'organizers' && isSuperAdmin
                ? renderAdminOrganizersTab()
                : renderAdminScannerTab(visibleEvents, visibleApps)
        }
      </div>
    </div>
  `;

  enhanceAdminSelects(root);
  if (window.lucide) window.lucide.createIcons();
  if (adminState.activeTab === 'events') {
    handleCampaignTypeChange(document.getElementById('evCampaignType')?.value || 'event');
  }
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
    adminState.authSuccessMsg = res.confirmationRequired
      ? `Application submitted for ${res.organizer.orgName}. Check your email to confirm the account; a Super Admin must approve it before sign-in.`
      : `Application submitted for ${res.organizer.orgName}. A Super Admin must approve your account before sign-in.`;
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
  renderAdminApp();
}

function removeCustomCommunity(idx) {
  adminState.customCommunities.splice(idx, 1);
  renderAdminApp();
}

function addCustomQuestion() {
  const input = document.getElementById('newQuestionInput');
  const val = input?.value.trim();
  if (!val) return;
  adminState.customQuestions.push(val);
  renderAdminApp();
}

function removeCustomQuestion(idx) {
  adminState.customQuestions.splice(idx, 1);
  renderAdminApp();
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
        <label class="block text-[11px] font-semibold kuri-text-secondary">
          Field Type
          <select onchange="updateFormQuestion(${index}, 'type', this.value)" class="mt-1 w-full kuri-input border rounded-lg px-3 py-2 text-base sm:text-xs">
            ${[
              ['short_text', 'Short Text'],
              ['long_text', 'Paragraph'],
              ['select', 'Single Select Dropdown'],
              ['multi_select', 'Multi-Select Checkboxes'],
              ['number', 'Number'],
            ].map(([value, label]) => `<option value="${value}" ${question.type === value ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
        </label>
        <label class="flex items-center gap-2 text-xs kuri-text-primary mt-4">
          <input type="checkbox" ${question.required ? 'checked' : ''} onchange="updateFormQuestion(${index}, 'required', this.checked)" class="accent-[#D20000] w-4 h-4" />
          Required
        </label>
      </div>
      ${['select', 'multi_select'].includes(question.type) ? `
        <label class="block text-[11px] font-semibold kuri-text-secondary">
          Options <span class="font-normal">(comma-separated)</span>
          <input type="text" value="${escapeHtml((question.options || []).join(', '))}" oninput="updateFormQuestion(${index}, 'options', this.value)" class="mt-1 w-full kuri-input border rounded-lg px-3 py-2 text-base sm:text-xs" placeholder="Option one, Option two" />
        </label>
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
  if (property === 'options') {
    question.options = value.split(',').map((option) => option.trim()).filter(Boolean).slice(0, 30);
  } else if (property === 'type' && ['short_text', 'long_text', 'select', 'multi_select', 'number'].includes(value)) {
    question.type = value;
    refreshCustomFormQuestions();
  } else if (property === 'required') {
    question.required = Boolean(value);
  } else if (property === 'label') {
    question.label = value.slice(0, 160);
  }
}

function addFormQuestion() {
  adminState.customFormQuestions.push({
    id: `question_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    label: '',
    type: 'short_text',
    options: [],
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
    const campaignType = document.getElementById('evCampaignType');
    if (campaignType) campaignType.value = 'recruitment';
    handleCampaignTypeChange('recruitment');
  } else if (preset === 'hackathon') {
    adminState.customFormQuestions = [
      question('Team Name', 'short_text'),
      question('Team Size', 'number'),
      question('Primary Tech Stack', 'multi_select', ['Web', 'Mobile', 'AI / ML', 'Cloud', 'IoT', 'Other']),
      question('Project Idea Summary', 'long_text'),
    ];
    const campaignType = document.getElementById('evCampaignType');
    if (campaignType) campaignType.value = 'hackathon';
    handleCampaignTypeChange('hackathon');
  }
  refreshCustomFormQuestions();
}

function handleCampaignTypeChange(campaignType) {
  const hasEventDate = ['event', 'hackathon', 'workshop'].includes(campaignType);
  const hasDeadline = ['recruitment', 'hackathon', 'custom'].includes(campaignType);
  document.getElementById('eventDateField')?.classList.toggle('hidden', !hasEventDate);
  document.getElementById('applicationDeadlineField')?.classList.toggle('hidden', !hasDeadline);
  document.getElementById('cityField')?.classList.toggle('hidden', !hasEventDate);
  document.getElementById('perksField')?.classList.toggle('hidden', !hasEventDate);
  const eventDate = document.getElementById('evDateTime');
  const deadline = document.getElementById('evDeadline');
  const venue = document.getElementById('evVenue');
  if (eventDate) eventDate.required = hasEventDate;
  if (deadline) deadline.required = ['recruitment', 'hackathon'].includes(campaignType);
  if (venue) venue.required = campaignType === 'event';
  const eventType = document.getElementById('evType');
  if (eventType) eventType.value = campaignType === 'hackathon' ? 'run' : 'event';
  const passMode = document.getElementById('evPassMode');
  if (passMode && !adminState.editingEventId) {
    passMode.value = campaignType === 'recruitment' ? 'digital_badge' : 'qr_entry';
  }
  const cta = document.getElementById('evCtaLabel');
  if (cta && !adminState.editingEventId) {
    cta.value = campaignType === 'recruitment'
      ? 'Apply for Core Team'
      : campaignType === 'custom'
        ? 'Submit Application'
        : 'Apply Now';
  }
}

function releaseEventPosterPreview() {
  if (adminState.eventPosterPreviewUrl?.startsWith('blob:')) {
    URL.revokeObjectURL(adminState.eventPosterPreviewUrl);
  }
  adminState.eventPosterPreviewUrl = null;
  adminState.eventPosterFile = null;
}

function resetEventEditor() {
  releaseEventPosterPreview();
  adminState.editingEventId = null;
  adminState.customCommunities = [];
  adminState.customQuestions = [...DEFAULT_CUSTOM_QUESTIONS];
  adminState.customFormQuestions = [];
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
  adminState.editingEventId = event.id;
  const eligibility = Array.isArray(event.eligibility) ? event.eligibility : [];
  const presetIds = new Set(PRESET_COMMUNITIES.map((community) => community.id));
  adminState.customCommunities = eligibility
    .filter((rule) => rule.type === 'channel' && !presetIds.has(rule.id))
    .map((rule) => ({
      id: rule.id,
      handle: rule.channelHandle || rule.label || '',
      url: rule.url || '',
    }));
  adminState.customQuestions = eligibility
    .filter((rule) => rule.type === 'toggle' && rule.label)
    .map((rule) => rule.label);
  adminState.customFormQuestions = Array.isArray(event.customQuestions)
    ? event.customQuestions.map((question) => ({
      id: question.id,
      label: question.label || '',
      type: question.type || 'short_text',
      options: Array.isArray(question.options) ? question.options : [],
      required: Boolean(question.required),
    }))
    : [];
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

async function handlePublishEvent(e) {
  e.preventDefault();
  if (!adminState.auth.authenticated || (adminState.auth.role !== 'SUPER_ADMIN' && adminState.auth.status !== 'APPROVED')) {
    hapticNotification('error');
    showToast('Your organizer account is not approved to publish events', 'adminToast', 'adminToastText');
    return;
  }

  const submitButton = e.currentTarget.querySelector('button[type="submit"]');
  const originalButtonHtml = submitButton?.innerHTML;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = adminState.editingEventId ? 'Saving changes...' : 'Publishing...';
  }

  const editingEvent = adminState.editingEventId
    ? getEvents().find((event) => event.id === adminState.editingEventId)
    : null;
  if (adminState.editingEventId && !editingEvent) {
    if (submitButton) {
      submitButton.disabled = false;
      if (originalButtonHtml !== undefined) submitButton.innerHTML = originalButtonHtml;
    }
    showToast('This event could not be found. Refresh the console and try again.', 'adminToast', 'adminToastText');
    return;
  }
  if (editingEvent && adminState.auth.role !== 'SUPER_ADMIN' && editingEvent.organizerId !== adminState.auth.id) {
    if (submitButton) {
      submitButton.disabled = false;
      if (originalButtonHtml !== undefined) submitButton.innerHTML = originalButtonHtml;
    }
    showToast('You can only edit events published by your account.', 'adminToast', 'adminToastText');
    return;
  }

  const title = document.getElementById('evTitle').value.trim();
  const category = document.getElementById('evCategory').value;
  const type = document.getElementById('evType').value;
  const campaignType = document.getElementById('evCampaignType').value;
  const dateISO = document.getElementById('evDateTime').value;
  const applicationDeadline = document.getElementById('evDeadline').value;
  const capacity = Number(document.getElementById('evCapacity').value) || 100;
  const venue = document.getElementById('evVenue').value.trim();
  const city = document.getElementById('evCity').value.trim();
  const prizeOrPerk = document.getElementById('evPerks').value.trim();
  const approvalMode = document.getElementById('evApprovalMode').value;
  const overview = document.getElementById('evOverview').value.trim();
  const passMode = document.getElementById('evPassMode').value;
  const ctaLabel = document.getElementById('evCtaLabel').value.trim() || 'Apply Now';
  const customQuestions = adminState.customFormQuestions.map((question) => ({
    ...question,
    label: question.label.trim(),
    options: ['select', 'multi_select'].includes(question.type)
      ? question.options.map((option) => option.trim()).filter(Boolean)
      : [],
  }));
  if (customQuestions.some((question) => !question.label)) {
    showToast('Add a label to every custom question before publishing.', 'adminToast', 'adminToastText');
    if (submitButton) {
      submitButton.disabled = false;
      if (originalButtonHtml !== undefined) submitButton.innerHTML = originalButtonHtml;
    }
    return;
  }
  if (customQuestions.some((question) => ['select', 'multi_select'].includes(question.type) && !question.options.length)) {
    showToast('Add at least one option to every select question.', 'adminToast', 'adminToastText');
    if (submitButton) {
      submitButton.disabled = false;
      if (originalButtonHtml !== undefined) submitButton.innerHTML = originalButtonHtml;
    }
    return;
  }

  const selectedPresets = Array.from(document.querySelectorAll('input[name="presetCommunity"]:checked'))
    .map((cb) => PRESET_COMMUNITIES.find((p) => p.id === cb.value))
    .filter(Boolean);

  const eligibility = [
    ...selectedPresets.map((p) => ({
      id: p.id,
      type: 'channel',
      label: p.label,
      channelHandle: p.handle,
      url: p.url,
      required: true,
    })),
    ...adminState.customCommunities.map((cc) => ({
      id: cc.id,
      type: 'channel',
      label: `Join ${cc.handle} on Telegram`,
      channelHandle: cc.handle,
      url: cc.url,
      required: true,
    })),
    ...adminState.customQuestions.map((q, idx) => ({
      id: `q_${idx}_${Date.now().toString(36).slice(-3)}`,
      type: 'toggle',
      label: q,
      required: true,
    })),
  ];

  let uploadedPoster = null;
  try {
    if (adminState.eventPosterFile) {
      uploadedPoster = await uploadEventPoster(adminState.eventPosterFile, adminState.auth.id);
    }
    await saveEvent({
      id: editingEvent?.id || slugifyId(title),
      title,
      category,
      type,
      dateISO,
      eventDate: dateISO ? new Date(dateISO).toISOString() : null,
      applicationDeadline: applicationDeadline ? new Date(applicationDeadline).toISOString() : null,
      campaignType,
      passMode,
      ctaLabel: ctaLabel.slice(0, 40),
      customQuestions,
      dateDisplay: dateISO ? formatDateDisplay(dateISO) : 'TBA',
      venue,
      city,
      organizer: editingEvent?.organizer || adminState.auth.orgName || adminState.auth.name || 'Kuri Creatives & Events',
      organizerId: editingEvent?.organizerId || adminState.auth.id,
      organizerName: editingEvent?.organizerName || adminState.auth.orgName || adminState.auth.name || 'Kuri Platform HQ',
      featured: Boolean(editingEvent?.featured),
      capacity,
      applicantCount: editingEvent?.applicantCount ?? (editingEvent ? getEventApplicantCount(editingEvent.id) : 0),
      prizeOrPerk,
      approvalMode,
      overview,
      eligibility,
      posterUrl: uploadedPoster?.url || editingEvent?.posterUrl || null,
      posterPath: uploadedPoster?.path || editingEvent?.posterPath || null,
      status: editingEvent?.status || 'OPEN',
    });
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
    showToast(message, 'adminToast', 'adminToastText');
    if (submitButton) {
      submitButton.disabled = false;
      if (originalButtonHtml !== undefined) submitButton.innerHTML = originalButtonHtml;
    }
    return;
  }

  let cleanupWarning = '';
  if (uploadedPoster?.path && editingEvent?.posterPath) {
    try {
      await deleteEventPoster(editingEvent.posterPath);
    } catch (error) {
      console.error('[Kuri] Event was saved, but the previous poster could not be removed:', error);
      cleanupWarning = ' Event saved, but the previous poster could not be removed.';
    }
  }

  const action = editingEvent ? 'Updated' : 'Published';
  resetEventEditor();
  hapticNotification('success');
  showToast(`${action} "${title}".${cleanupWarning}`, 'adminToast', 'adminToastText');
  renderAdminApp();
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
    showToast('Organizer removed', 'adminToast', 'adminToastText');
    renderAdminApp();
  } catch (error) {
    showToast(error.message || 'Could not remove organizer.', 'adminToast', 'adminToastText');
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

async function handleUpdateAppStatus(passId, status) {
  try {
    await updateApplicationStatus(passId, status);
    hapticNotification(status === 'APPROVED' ? 'success' : 'warning');
    showToast(
      status === 'APPROVED' ? 'Application approved and entry pass unlocked.' : 'Application rejected.',
      'adminToast',
      'adminToastText'
    );
    renderAdminApp();
  } catch (error) {
    showToast(error.message || 'Could not update the application status.', 'adminToast', 'adminToastText');
    renderAdminApp();
  }
}

function exportApplicantsCsv() {
  const { visibleApps } = getAdminScopeData();
  const apps = visibleApps;
  if (apps.length === 0) {
    showToast('No applications to export', 'adminToast', 'adminToastText');
    return;
  }

  const headers = ['PassCode', 'TG_ID', 'Organizer', 'Event', 'Name', 'Handle', 'Phone', 'Organization', 'Role', 'SquadCode', 'Status', 'CheckedIn'];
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
      const deepEvent = getEvents().find((e) => e.id === deepEventId && e.status === 'OPEN');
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
  submitApplication,
  copyPassCode,
  sharePassInvite,
  saveBuilderProfile,
  showToast,
  setAdminAuthMode,
  handleOrganizerApply,
  handleAdminLogin,
  handleAdminSignOut,
  editEvent,
  cancelEventEdit,
  handleEventPosterSelection,
  switchAdminTab,
  addCustomCommunity,
  removeCustomCommunity,
  addCustomQuestion,
  removeCustomQuestion,
  handleCampaignTypeChange,
  addFormQuestion,
  applyFormPreset,
  updateFormQuestion,
  moveFormQuestion,
  removeFormQuestion,
  handlePublishEvent,
  handleToggleEventStatus,
  handleToggleEventFeatured,
  handleDeleteEvent,
  setOrganizerFilter,
  handleUpdateOrganizerStatus,
  handleDeleteOrganizer,
  setApplicantEventFilter,
  setApplicantStatusFilter,
  handleUpdateAppStatus,
  exportApplicantsCsv,
  setScannerEvent,
  handleScanQr,
  handleManualCheckIn,
});

window.addEventListener('DOMContentLoaded', bootstrap);
})();
