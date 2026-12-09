(() => {
const {
  getEvents,
  saveEvent,
  deleteEvent,
  toggleEventStatus,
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
  hapticImpact,
  hapticNotification,
  showBackButton,
  hideBackButton,
  openTelegramLink,
  showScanQrPopup,
  closeMiniApp,
} = window.KuriNewTelegram;

const KURI_SVG_LOGO = `
  <svg width="132" height="32" viewBox="0 0 264 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Kuri Creatives and Events">
    <path d="M8 14C8 10.6863 10.6863 8 14 8C16.4 8 18.55 9.42 19.48 11.63L26.5 28.2L44.2 10.2C45.7 8.7 47.7 7.8 49.8 7.8H56C59.3137 7.8 62 10.4863 62 13.8V24.5C62 27.8137 59.3137 30.5 56 30.5H36.8L58.9 43.2C60.8 44.3 62 46.3 62 48.5V52C62 55.3137 59.3137 58 56 58H48.5C46.3 58 44.2 56.9 43 55.1L27 32.5V52C27 55.3137 24.3137 58 21 58H14C10.6863 58 8 55.3137 8 52V14Z" fill="#D20000"/>
    <text x="74" y="42" fill="#FFFFFF" font-family="'Plus Jakarta Sans', sans-serif" font-weight="800" font-size="37" letter-spacing="-1.5">kuri</text>
    <text x="76" y="55" fill="#A1A1AA" font-family="'Plus Jakarta Sans', sans-serif" font-weight="600" font-size="8.2" letter-spacing="1.8">CREATIVES AND EVENTS</text>
  </svg>
`;

const PRESET_COMMUNITIES = [
  {
    id: 'tg_channel',
    handle: '@KuriCreatives',
    label: 'Join Kuri Creatives & Events — @KuriCreatives',
    url: 'https://t.me/KuriCreatives',
    defaultChecked: true,
  },
  {
    id: 'aws_jimma_channel',
    handle: '@aws_jimma',
    label: 'Join AWS Student Builder Group Jimma — @aws_jimma',
    url: 'https://t.me/aws_jimma',
    defaultChecked: true,
  },
  {
    id: 'aws_jimma_group',
    handle: '@aws_jimma_group',
    label: 'Join AWS Jimma Community Group — @aws_jimma_group',
    url: 'https://t.me/aws_jimma_group',
    defaultChecked: true,
  },
];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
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

function slugifyId(title) {
  const base = String(title || 'kuri-event')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${base || 'kuri-event'}-${Date.now().toString(36).slice(-4)}`;
}

function getOpenEvents() {
  return getEvents()
    .filter((e) => e.status === 'OPEN')
    .sort((a, b) => new Date(a.dateISO || 0) - new Date(b.dateISO || 0));
}

/* ============================================================================
 * 1. PUBLIC LANDING PAGE CONTROLLER (index.html)
 * ========================================================================== */

function renderLandingEvents() {
  const root = document.getElementById('landingEventsRoot');
  if (!root) return;

  const openEvents = getOpenEvents();

  if (openEvents.length === 0) {
    root.innerHTML = `
      <div class="bg-[#18181B] border border-[#27272A] rounded-3xl p-8 sm:p-12 text-center space-y-5">
        <div class="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mx-auto text-[#E10600]">
          <i data-lucide="calendar-clock" class="w-6 h-6"></i>
        </div>
        <div class="max-w-md mx-auto space-y-2">
          <h3 class="text-lg font-extrabold tracking-tight text-white">No Active Calls for Applications Right Now</h3>
          <p class="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            Follow <span class="text-white font-semibold">@KuriCreatives</span> on Telegram for upcoming announcements.
          </p>
        </div>
        <div>
          <a href="https://t.me/KuriCreatives" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white text-xs font-bold transition shadow-md shadow-red-950/50">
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
    <div class="relative rounded-2xl bg-[#111113] border border-[#C80000]/40 p-6 sm:p-8 overflow-hidden shadow-lg">
      <div class="absolute -right-8 -top-8 w-36 h-36 bg-[#C80000]/15 rounded-full blur-2xl pointer-events-none"></div>
      <div class="grid md:grid-cols-2 gap-6 items-center relative z-10">
        <div class="space-y-3">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#C80000] text-white text-[10px] font-mono font-bold uppercase tracking-wider">
            <i data-lucide="zap" class="w-3 h-3"></i> Next Upcoming Event
          </span>
          <h3 class="text-xl sm:text-2xl font-extrabold tracking-tight text-white">${escapeHtml(nearest.title)}</h3>
          <p class="text-xs sm:text-sm text-zinc-400 leading-relaxed">${escapeHtml(nearest.overview)}</p>
          <div class="flex flex-wrap gap-4 text-xs text-zinc-300 pt-1">
            <span class="inline-flex items-center gap-1.5"><i data-lucide="calendar" class="w-3.5 h-3.5 text-[#C80000]"></i> ${escapeHtml(nearest.dateDisplay)}</span>
            <span class="inline-flex items-center gap-1.5"><i data-lucide="map-pin" class="w-3.5 h-3.5 text-zinc-500"></i> ${escapeHtml(nearest.venue)}</span>
          </div>
        </div>

        <div class="bg-black/70 border border-zinc-800/90 rounded-xl p-4 space-y-4">
          <div class="flex items-center justify-between text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
            <span>Starts In</span>
            <span class="text-[#E10600]">EAT (UTC+3)</span>
          </div>
          <div class="grid grid-cols-4 gap-2 text-center font-mono">
            <div class="bg-zinc-900/90 border border-zinc-800 rounded-lg py-2">
              <div id="land-cd-days" class="text-lg font-bold text-white">00</div>
              <div class="text-[9px] text-zinc-500">DAYS</div>
            </div>
            <div class="bg-zinc-900/90 border border-zinc-800 rounded-lg py-2">
              <div id="land-cd-hours" class="text-lg font-bold text-white">00</div>
              <div class="text-[9px] text-zinc-500">HRS</div>
            </div>
            <div class="bg-zinc-900/90 border border-zinc-800 rounded-lg py-2">
              <div id="land-cd-mins" class="text-lg font-bold text-white">00</div>
              <div class="text-[9px] text-zinc-500">MIN</div>
            </div>
            <div class="bg-zinc-900/90 border border-zinc-800 rounded-lg py-2">
              <div id="land-cd-secs" class="text-lg font-bold text-[#E10600]">00</div>
              <div class="text-[9px] text-zinc-500">SEC</div>
            </div>
          </div>
          <a href="app.html?event=${encodeURIComponent(nearest.id)}" class="w-full py-3 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-md shadow-red-950/50">
            <span>Apply in Mini App</span>
            <i data-lucide="arrow-right" class="w-4 h-4"></i>
          </a>
        </div>
      </div>
    </div>

    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      ${openEvents
        .map((ev) => {
          const count = getEventApplicantCount(ev.id);
          const cap = Number(ev.capacity) || 100;
          const pct = Math.min(100, Math.round((count / cap) * 100));
          return `
            <div class="bg-[#18181B] hover:bg-zinc-800/80 border border-[#27272A] rounded-2xl p-5 flex flex-col justify-between space-y-4 transition">
              <div class="space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-[#C80000]/20 text-[#E10600] border border-[#C80000]/40">
                    ${escapeHtml(ev.category)}
                  </span>
                  <span class="text-[11px] font-mono text-zinc-400">${escapeHtml(ev.city || '')}</span>
                </div>
                <h3 class="text-base font-extrabold tracking-tight text-white leading-snug">${escapeHtml(ev.title)}</h3>
                <div class="space-y-1.5 text-xs text-zinc-400">
                  <div class="flex items-center gap-2"><i data-lucide="calendar-days" class="w-3.5 h-3.5 text-[#C80000] shrink-0"></i><span>${escapeHtml(ev.dateDisplay)}</span></div>
                  <div class="flex items-center gap-2"><i data-lucide="map-pin" class="w-3.5 h-3.5 text-zinc-500 shrink-0"></i><span class="truncate">${escapeHtml(ev.venue)}</span></div>
                </div>
              </div>

              <div class="space-y-3 pt-3 border-t border-zinc-800/80">
                <div>
                  <div class="flex items-center justify-between text-[11px] mb-1.5">
                    <span class="text-zinc-400 truncate">${escapeHtml(ev.prizeOrPerk || 'Verified Pass')}</span>
                    <span class="font-mono text-zinc-300">${count}/${cap}</span>
                  </div>
                  <div class="w-full h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                    <div class="h-full bg-[#C80000] rounded-full" style="width: ${pct}%"></div>
                  </div>
                </div>
                <a href="app.html?event=${encodeURIComponent(ev.id)}" class="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-[#C80000] border border-zinc-800 hover:border-[#C80000] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
                  <span>Apply in Mini App</span>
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
    <div class="bg-[#111113] border border-[#27272A] rounded-3xl p-7 text-center space-y-4 fade-in mt-3">
      <div class="w-12 h-12 rounded-2xl bg-[#18181B] border border-[#27272A] flex items-center justify-center mx-auto text-[#E10600]">
        <i data-lucide="calendar-clock" class="w-6 h-6"></i>
      </div>
      <div class="space-y-1.5">
        <h2 class="text-base font-extrabold text-white">${escapeHtml(title)}</h2>
        <p class="text-xs text-zinc-400 leading-relaxed">${escapeHtml(subtitle)}</p>
      </div>
      <button type="button" onclick="openCommunityLink('https://t.me/KuriCreatives')" class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white text-xs font-bold transition active:scale-95 shadow-md shadow-red-950/50">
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
      <div class="relative rounded-2xl bg-gradient-to-b from-[#1a0505] via-[#121214] to-[#111113] border border-[#C80000]/40 p-4 overflow-hidden shadow-lg">
        <div class="absolute -right-8 -top-8 w-36 h-36 bg-[#C80000]/15 rounded-full blur-2xl pointer-events-none"></div>
        <div class="flex items-center justify-between gap-2 mb-3">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#C80000] text-white text-[10px] font-bold uppercase tracking-wider">
            <i data-lucide="zap" class="w-3 h-3"></i> Featured Event
          </span>
          <span class="text-[11px] font-mono text-zinc-400">${escapeHtml(featured.city || 'Ethiopia')}</span>
        </div>

        <h1 class="text-lg font-extrabold text-white tracking-tight leading-snug mb-1.5">${escapeHtml(featured.title)}</h1>
        <p class="text-xs text-zinc-400 leading-relaxed mb-3.5 line-clamp-2">${escapeHtml(featured.overview)}</p>

        <div class="bg-black/70 border border-zinc-800/90 rounded-xl p-2.5 mb-3.5">
          <div class="flex items-center justify-between text-[10px] text-zinc-400 uppercase tracking-wider font-semibold mb-1.5 px-1">
            <span>Starts In</span>
            <span class="font-mono text-[#E10600]">EAT (UTC+3)</span>
          </div>
          <div class="grid grid-cols-4 gap-2 text-center font-mono" id="heroCountdown" data-target-iso="${escapeHtml(featured.dateISO || '')}">
            <div class="bg-zinc-900/90 rounded-lg py-1.5 border border-zinc-800">
              <div class="text-base font-bold text-white" id="cd-days">00</div>
              <div class="text-[9px] text-zinc-500">DAYS</div>
            </div>
            <div class="bg-zinc-900/90 rounded-lg py-1.5 border border-zinc-800">
              <div class="text-base font-bold text-white" id="cd-hours">00</div>
              <div class="text-[9px] text-zinc-500">HRS</div>
            </div>
            <div class="bg-zinc-900/90 rounded-lg py-1.5 border border-zinc-800">
              <div class="text-base font-bold text-white" id="cd-mins">00</div>
              <div class="text-[9px] text-zinc-500">MIN</div>
            </div>
            <div class="bg-zinc-900/90 rounded-lg py-1.5 border border-zinc-800">
              <div class="text-base font-bold text-[#E10600]" id="cd-secs">00</div>
              <div class="text-[9px] text-zinc-500">SEC</div>
            </div>
          </div>
        </div>

        <button onclick="openEventDetail('${escapeHtml(featured.id)}')" class="w-full py-3 px-4 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-md shadow-red-950/50">
          <span>Check Eligibility &amp; Apply</span>
          <i data-lucide="arrow-right" class="w-4 h-4"></i>
        </button>
      </div>

      <div>
        <div class="flex items-center justify-between mb-2.5">
          <h2 class="text-xs font-bold uppercase tracking-wider text-zinc-400">Open Schedule</h2>
          <span class="text-[11px] font-mono text-zinc-500">${filteredEvents.length} Active</span>
        </div>
        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          ${categories
            .map((f) => {
              const active = appState.selectedFilter === f;
              return `
                <button onclick="setFilter('${escapeHtml(f)}')" class="px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition active:scale-95 ${
                  active
                    ? 'bg-white text-black'
                    : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-white'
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
              <div onclick="openEventDetail('${escapeHtml(ev.id)}')" class="bg-[#18181B] hover:bg-zinc-800/80 border border-[#27272A] rounded-2xl p-4 cursor-pointer transition active:scale-[0.99]">
                <div class="flex items-center justify-between gap-2 mb-2">
                  <span class="px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                    ev.type === 'run'
                      ? 'bg-[#C80000]/20 text-[#E10600] border border-[#C80000]/40'
                      : 'bg-zinc-800 text-zinc-200 border border-zinc-700'
                  }">${escapeHtml(ev.category)}</span>
                  ${
                    alreadyApplied
                      ? `<span class="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded-full"><i data-lucide="check-circle-2" class="w-3 h-3"></i> APPLIED</span>`
                      : `<span class="text-[11px] font-mono text-zinc-400">${escapeHtml(ev.city || '')}</span>`
                  }
                </div>
                <h3 class="text-[15px] font-bold text-white leading-snug mb-2">${escapeHtml(ev.title)}</h3>
                <div class="space-y-1.5 text-xs text-zinc-400 mb-3">
                  <div class="flex items-center gap-2"><i data-lucide="calendar-days" class="w-3.5 h-3.5 text-[#C80000] shrink-0"></i><span>${escapeHtml(ev.dateDisplay)}</span></div>
                  <div class="flex items-center gap-2"><i data-lucide="map-pin" class="w-3.5 h-3.5 text-zinc-500 shrink-0"></i><span class="truncate">${escapeHtml(ev.venue)}</span></div>
                </div>
                <div class="pt-2.5 border-t border-zinc-800/80">
                  <div class="flex items-center justify-between text-[11px] mb-1.5">
                    <span class="text-zinc-400 font-medium">${escapeHtml(ev.prizeOrPerk || 'Verified Pass')}</span>
                    <span class="font-mono text-zinc-300">${count}/${cap}</span>
                  </div>
                  <div class="w-full h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                    <div class="h-full bg-[#C80000] rounded-full" style="width: ${pct}%"></div>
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
      <div class="bg-[#111113] border border-zinc-800 rounded-2xl p-4">
        <div class="flex items-center gap-2 text-[#E10600] text-xs font-bold uppercase tracking-wider mb-1">
          <i data-lucide="terminal" class="w-4 h-4"></i>
          <span>Kuri Build Runs</span>
        </div>
        <h1 class="text-lg font-extrabold text-white mb-1">Active Hackathons &amp; Sprints</h1>
        <p class="text-xs text-zinc-400 leading-relaxed">Form an engineering squad, verify eligibility, and ship real software.</p>
      </div>

      ${runs
        .map(
          (run) => `
        <div class="bg-[#18181B] border border-[#27272A] rounded-2xl p-4 space-y-4">
          <div>
            <span class="inline-block px-2 py-0.5 rounded bg-[#C80000]/20 border border-[#C80000]/40 text-[#E10600] font-mono text-[10px] font-bold uppercase mb-1.5">HACKATHON / RUN • OPEN</span>
            <h2 class="text-base font-extrabold text-white">${escapeHtml(run.title)}</h2>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div class="bg-black/60 border border-zinc-800 rounded-xl p-3">
              <div class="text-[10px] text-zinc-500 uppercase font-semibold mb-0.5">Perks / Prize</div>
              <div class="text-xs font-bold text-white font-mono">${escapeHtml(run.prizeOrPerk || 'Builder Perks')}</div>
            </div>
            <div class="bg-black/60 border border-zinc-800 rounded-xl p-3">
              <div class="text-[10px] text-zinc-500 uppercase font-semibold mb-0.5">Date</div>
              <div class="text-xs font-bold text-white font-mono">${escapeHtml(run.dateDisplay)}</div>
            </div>
          </div>
          <button onclick="openEventDetail('${escapeHtml(run.id)}')" class="w-full py-3 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white font-bold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98]">
            <i data-lucide="users" class="w-4 h-4"></i>
            <span>Form Squad &amp; Check Eligibility</span>
          </button>
        </div>
      `
        )
        .join('')}

      <div class="bg-[#111113] border border-zinc-800 rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-bold uppercase tracking-wider text-zinc-300">Have a Squad Invite Code?</h3>
          <span class="text-[10px] font-mono text-zinc-500">Format: KURI-XXX</span>
        </div>
        <div class="flex gap-2">
          <input id="quickSquadInput" type="text" placeholder="e.g. KURI-409" class="flex-1 bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-white uppercase outline-none" />
          <button onclick="previewJoinSquad()" class="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold transition active:scale-95">Join</button>
        </div>
      </div>
    </div>
  `;
}

function renderMiniAppEventDetailView(eventId) {
  const ev = getEvents().find((e) => e.id === eventId);
  if (!ev) {
    return renderEmptyMiniAppState('Event Not Found', 'This event may have been closed or removed by the organizer.');
  }

  const existingPass = appState.passes.find((p) => p.eventId === eventId);
  const eligibilityList = Array.isArray(ev.eligibility) ? ev.eligibility : [];
  const allPassed = eligibilityList.every((rule) => {
    if (rule.type === 'channel') return Boolean(appState.verifiedChannels[rule.id]);
    return Boolean(appState.eligibilityChecks[rule.id]);
  });

  const count = getEventApplicantCount(ev.id);
  const cap = Number(ev.capacity) || 100;
  const roles = ['Frontend', 'Backend / Cloud', 'AI / ML', 'UI/UX', 'Product'];

  return `
    <div class="space-y-4 fade-in">
      <button onclick="handleTopLeftAction()" class="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition">
        <i data-lucide="arrow-left" class="w-4 h-4"></i>
        <span>Back to Feed</span>
      </button>

      <div class="bg-[#18181B] border border-[#27272A] rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <span class="px-2.5 py-0.5 rounded-md bg-[#C80000]/20 border border-[#C80000]/40 text-[#E10600] text-[10px] font-bold uppercase tracking-wider">${escapeHtml(ev.category)}</span>
          <span class="text-[11px] font-mono text-zinc-400">${count}/${cap} Registered</span>
        </div>
        <h1 class="text-lg font-extrabold text-white leading-snug">${escapeHtml(ev.title)}</h1>
        <p class="text-xs text-zinc-400 leading-relaxed">${escapeHtml(ev.overview)}</p>
        <div class="pt-2 border-t border-zinc-800 space-y-2 text-xs">
          <div class="flex items-center gap-2.5 text-zinc-300"><i data-lucide="calendar" class="w-4 h-4 text-[#C80000] shrink-0"></i><span>${escapeHtml(ev.dateDisplay)}</span></div>
          <div class="flex items-center gap-2.5 text-zinc-300"><i data-lucide="map-pin" class="w-4 h-4 text-[#C80000] shrink-0"></i><span>${escapeHtml(ev.venue)}</span></div>
          <div class="flex items-center gap-2.5 text-zinc-300"><i data-lucide="award" class="w-4 h-4 text-[#C80000] shrink-0"></i><span>${escapeHtml(ev.prizeOrPerk || 'Verified Pass')}</span></div>
        </div>
      </div>

      ${
        existingPass
          ? `
        <div class="bg-emerald-950/40 border border-emerald-800/60 rounded-2xl p-4 space-y-3">
          <div class="flex items-center gap-2.5">
            <i data-lucide="badge-check" class="w-5 h-5 text-emerald-400 shrink-0"></i>
            <div>
              <div class="text-sm font-bold text-white">You are already registered</div>
              <div class="text-xs text-emerald-300/80 font-mono">Pass ID: ${escapeHtml(existingPass.passId)}</div>
            </div>
          </div>
          <button onclick="switchTab('passes')" class="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs transition">View QR Pass in My Pass</button>
        </div>
      `
          : `
        <div class="bg-[#111113] border ${allPassed ? 'border-emerald-800/70' : 'border-zinc-800'} rounded-2xl p-4 space-y-3.5 transition">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="shield-check" class="w-4 h-4 ${allPassed ? 'text-emerald-400' : 'text-[#C80000]'}"></i>
              <h2 class="text-xs font-extrabold uppercase tracking-wider text-white">Step 1 • Eligibility Gate</h2>
            </div>
            <span class="text-[10px] font-mono px-2 py-0.5 rounded-full ${
              allPassed
                ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/60'
                : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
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
                        <div class="${isVerified ? 'bg-emerald-950/25 border-emerald-800/70' : 'bg-zinc-900/90 border-zinc-800'} border rounded-xl p-3 space-y-2.5 transition">
                          <div class="flex items-start justify-between gap-2">
                            <span class="text-xs text-zinc-200 leading-snug">${escapeHtml(rule.label)}</span>
                            ${
                              isVerified
                                ? `<i data-lucide="check-circle-2" class="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"></i>`
                                : `<i data-lucide="lock" class="w-4 h-4 text-zinc-500 shrink-0 mt-0.5"></i>`
                            }
                          </div>
                          ${
                            isVerified
                              ? `
                            <div class="text-[11px] font-mono text-emerald-400 flex items-center gap-1.5">
                              <i data-lucide="check" class="w-3.5 h-3.5 shrink-0"></i>
                              <span>Verified ${escapeHtml(handle)} via Telegram API</span>
                            </div>
                          `
                              : `
                            <div class="grid grid-cols-2 gap-2">
                              <button type="button" onclick="openCommunityLink('${escapeHtml(url)}')" class="py-2 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition active:scale-[0.98]">
                                <i data-lucide="external-link" class="w-3.5 h-3.5 text-[#E10600]"></i>
                                <span>Open Channel / Group</span>
                              </button>
                              <button type="button" onclick="checkCommunityMembership('${escapeHtml(rule.id)}')" ${isVerifying ? 'disabled' : ''} class="py-2 px-2.5 rounded-lg bg-[#C80000] hover:bg-[#E10600] disabled:opacity-60 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition active:scale-[0.98]">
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
                        <div onclick="toggleEligibilityRule('${escapeHtml(rule.id)}')" class="bg-zinc-900/90 border ${checked ? 'border-zinc-700' : 'border-zinc-800'} rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer select-none">
                          <span class="text-xs text-zinc-200 leading-snug">${escapeHtml(rule.label)}</span>
                          <div class="w-10 h-6 rounded-full p-0.5 shrink-0 toggle-track ${checked ? 'bg-[#C80000]' : 'bg-zinc-800'}">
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
                ? 'bg-[#C80000] hover:bg-[#E10600] text-white cursor-pointer active:scale-[0.98]'
                : 'bg-zinc-900 text-zinc-600 border border-zinc-800 cursor-not-allowed'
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
          <form onsubmit="submitApplication(event, '${escapeHtml(ev.id)}')" class="bg-[#18181B] border border-[#27272A] rounded-2xl p-4 space-y-4 fade-in">
            <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div class="flex items-center gap-2">
                <i data-lucide="file-text" class="w-4 h-4 text-[#C80000]"></i>
                <h2 class="text-xs font-extrabold uppercase tracking-wider text-white">Step 2 • Builder Application</h2>
              </div>
              <span class="text-[10px] font-mono text-zinc-400">TG ID ${escapeHtml(appState.profile.tgId)}</span>
            </div>

            <div class="grid grid-cols-1 gap-3">
              <div>
                <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Full Name</label>
                <input type="text" id="appFullName" required value="${escapeHtml(appState.profile.fullName)}" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none" />
              </div>
              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Telegram Handle</label>
                  <input type="text" id="appHandle" required value="${escapeHtml(appState.profile.handle)}" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-white outline-none" />
                </div>
                <div>
                  <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Phone (+251)</label>
                  <input type="tel" id="appPhone" required value="${escapeHtml(appState.profile.phone)}" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-white outline-none" />
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-zinc-400 mb-1">University / Organization</label>
                <input type="text" id="appOrg" required value="${escapeHtml(appState.profile.organization)}" placeholder="e.g. Jimma University - JiT" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-zinc-400 mb-1.5">Primary Builder Role</label>
                <div class="flex flex-wrap gap-1.5">
                  ${roles
                    .map((r) => {
                      const isSel = appState.selectedRole === r;
                      return `<button type="button" onclick="selectAppRole('${r}')" class="px-3 py-1.5 rounded-lg text-xs font-semibold transition ${isSel ? 'bg-[#C80000] text-white' : 'bg-black border border-zinc-800 text-zinc-400 hover:text-white'}">${r}</button>`;
                    })
                    .join('')}
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-zinc-400 mb-1">GitHub or Portfolio URL</label>
                <input type="url" id="appGithub" required value="${escapeHtml(appState.profile.github)}" placeholder="https://github.com/username" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-white outline-none" />
              </div>
              ${
                ev.type === 'run'
                  ? `
                <div class="bg-black/70 border border-zinc-800 rounded-xl p-3 space-y-2.5">
                  <label class="block text-[11px] font-bold uppercase tracking-wider text-zinc-300">Squad Participation</label>
                  <div class="grid grid-cols-3 gap-1.5">
                    ${['Solo', 'Create Squad', 'Join Squad']
                      .map(
                        (mode) => `<button type="button" onclick="setSquadMode('${mode}')" class="py-2 px-2 rounded-lg text-[11px] font-semibold transition ${appState.squadMode === mode ? 'bg-white text-black' : 'bg-zinc-900 text-zinc-400 border border-zinc-800'}">${mode}</button>`
                      )
                      .join('')}
                  </div>
                  ${
                    appState.squadMode === 'Create Squad'
                      ? `<div class="flex items-center justify-between bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2"><span class="text-[11px] text-zinc-400">Your Invite Code:</span><span class="font-mono text-xs font-bold text-[#E10600]">${escapeHtml(appState.generatedSquadCode)}</span></div>`
                      : ''
                  }
                  ${
                    appState.squadMode === 'Join Squad'
                      ? `<input type="text" id="squadCodeField" required placeholder="Enter Squad Code (e.g. KURI-409)" class="w-full bg-zinc-900 border border-zinc-800 focus:border-[#C80000] rounded-lg px-3 py-2 text-xs font-mono text-white uppercase outline-none" />`
                      : ''
                  }
                </div>
              `
                  : ''
              }
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-[11px] font-semibold text-zinc-400">What do you want to build or learn?</label>
                  <span id="pitchCounter" class="text-[10px] font-mono text-zinc-500">0/200</span>
                </div>
                <textarea id="appPitch" maxlength="200" rows="2" oninput="updatePitchCounter()" placeholder="Briefly share your goal or project idea..." class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2 text-xs text-white outline-none resize-none"></textarea>
              </div>
            </div>

            <button type="submit" class="w-full py-3.5 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white font-extrabold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-lg shadow-red-950/50">
              <i data-lucide="check-circle" class="w-4 h-4"></i>
              <span>Submit Application &amp; Generate Pass</span>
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
      <div class="bg-[#18181B] border border-zinc-800 rounded-2xl p-8 text-center space-y-4 fade-in mt-6">
        <div class="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mx-auto text-zinc-400">
          <i data-lucide="ticket" class="w-6 h-6"></i>
        </div>
        <div>
          <h2 class="text-base font-bold text-white mb-1">No Active Event Passes</h2>
          <p class="text-xs text-zinc-400">Apply to an open Kuri Creatives event or hackathon to generate your check-in QR badge.</p>
        </div>
        <button onclick="switchTab('events')" class="px-5 py-2.5 rounded-xl bg-[#C80000] text-white text-xs font-bold">Browse Events</button>
      </div>
    `;
  }

  return `
    <div class="space-y-5 fade-in">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-base font-extrabold text-white">Digital Builder Passes</h1>
          <p class="text-xs text-zinc-400">Present QR code at venue check-in</p>
        </div>
        <span class="px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 font-mono text-[11px] text-zinc-300">${appState.passes.length} Total</span>
      </div>

      ${appState.passes
        .map(
          (pass, idx) => `
        <div class="bg-[#18181B] border border-[#27272A] rounded-3xl overflow-hidden shadow-xl">
          <div class="h-2 bg-gradient-to-r from-[#C80000] via-[#E10600] to-[#8a0000]"></div>
          <div class="p-5 space-y-4">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-[10px] font-mono text-zinc-400 uppercase tracking-wider mb-1">KURI CREATIVES &amp; EVENTS</div>
                <h2 class="text-base font-extrabold text-white leading-snug">${escapeHtml(pass.eventTitle)}</h2>
              </div>
              <span class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 ${
                pass.checkedIn
                  ? 'bg-blue-950 text-blue-300 border border-blue-800'
                  : pass.status === 'CONFIRMED'
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/70'
                    : pass.status === 'REJECTED'
                      ? 'bg-red-950 text-red-400 border border-red-800/70'
                      : 'bg-amber-950 text-amber-300 border border-amber-800/70'
              }">${pass.checkedIn ? 'CHECKED IN' : escapeHtml(pass.status)}</span>
            </div>

            <div class="grid grid-cols-2 gap-3 text-xs pt-1">
              <div>
                <div class="text-[10px] text-zinc-500 uppercase">Attendee</div>
                <div class="font-bold text-white truncate">${escapeHtml(pass.attendeeName)}</div>
                <div class="text-[11px] font-mono text-zinc-400">${escapeHtml(pass.handle)}</div>
              </div>
              <div>
                <div class="text-[10px] text-zinc-500 uppercase">Track / Role</div>
                <div class="font-bold text-white">${escapeHtml(pass.role)}</div>
                ${
                  pass.squadCode
                    ? `<div class="text-[11px] font-mono text-[#E10600]">Squad: ${escapeHtml(pass.squadCode)}</div>`
                    : `<div class="text-[11px] font-mono text-zinc-400">Individual Pass</div>`
                }
              </div>
            </div>

            <div class="space-y-1 text-xs text-zinc-400 bg-black/50 rounded-xl p-3 border border-zinc-800/80">
              <div class="flex items-center gap-2"><i data-lucide="calendar" class="w-3.5 h-3.5 text-[#C80000]"></i><span>${escapeHtml(pass.dateDisplay)}</span></div>
              <div class="flex items-center gap-2"><i data-lucide="map-pin" class="w-3.5 h-3.5 text-zinc-500"></i><span class="truncate">${escapeHtml(pass.venue)}</span></div>
            </div>

            <div class="ticket-divider my-2"></div>

            <div class="pt-2 flex flex-col items-center text-center">
              <div class="bg-white p-3 rounded-2xl shadow-inner mb-2.5">
                <div id="qr-container-${idx}" class="qr-wrapper w-[132px] h-[132px]"></div>
              </div>
              <div class="font-mono text-xs font-bold text-white tracking-wider">${escapeHtml(pass.passId)}</div>
              <div class="text-[10px] text-zinc-500 mt-0.5">TG ID: ${escapeHtml(appState.profile.tgId)}</div>
            </div>

            <div class="grid grid-cols-2 gap-2 pt-1">
              <button onclick="copyPassId('${escapeHtml(pass.passId)}')" class="py-2.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition active:scale-95">
                <i data-lucide="copy" class="w-3.5 h-3.5"></i>
                <span>Copy Pass ID</span>
              </button>
              <button onclick="sharePassInvite('${escapeHtml(pass.eventTitle)}')" class="py-2.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition active:scale-95">
                <i data-lucide="share-2" class="w-3.5 h-3.5"></i>
                <span>Share in TG</span>
              </button>
            </div>
          </div>
        </div>
      `
        )
        .join('')}
    </div>
  `;
}

function renderMiniAppProfileView() {
  const initials =
    appState.profile.fullName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'KB';

  return `
    <div class="space-y-5 fade-in">
      <div class="bg-[#18181B] border border-[#27272A] rounded-2xl p-4 flex items-center gap-3.5">
        <div class="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#C80000] to-zinc-900 border border-red-500/30 flex items-center justify-center text-lg font-extrabold text-white shrink-0 overflow-hidden">
          ${
            appState.profile.photoUrl
              ? `<img src="${escapeHtml(appState.profile.photoUrl)}" alt="${escapeHtml(appState.profile.fullName)}" class="w-full h-full object-cover" />`
              : initials
          }
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <h1 class="text-base font-extrabold text-white truncate">${escapeHtml(appState.profile.fullName)}</h1>
            <i data-lucide="badge-check" class="w-4 h-4 text-[#E10600] shrink-0"></i>
          </div>
          <div class="text-xs font-mono text-zinc-400">${escapeHtml(appState.profile.handle)} • ID ${escapeHtml(appState.profile.tgId)}</div>
          <div class="text-[11px] text-zinc-500 mt-0.5 truncate">${escapeHtml(appState.profile.organization || 'Set your organization below')}</div>
        </div>
      </div>

      <form onsubmit="saveBuilderProfile(event)" class="bg-[#111113] border border-zinc-800 rounded-2xl p-4 space-y-3.5">
        <div class="flex items-center justify-between">
          <h2 class="text-xs font-extrabold uppercase tracking-wider text-zinc-300">Saved Builder Profile</h2>
          <span class="text-[10px] font-mono text-zinc-500">1-Tap Autofill</span>
        </div>

        <div class="space-y-3">
          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Full Name</label>
            <input type="text" id="profName" value="${escapeHtml(appState.profile.fullName)}" required class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2 text-xs text-white outline-none" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">University / Company</label>
            <input type="text" id="profOrg" value="${escapeHtml(appState.profile.organization)}" placeholder="e.g. Jimma University - JiT" required class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2 text-xs text-white outline-none" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">GitHub / Portfolio URL</label>
            <input type="url" id="profGithub" value="${escapeHtml(appState.profile.github)}" placeholder="https://github.com/username" required class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2 text-xs font-mono text-white outline-none" />
          </div>
        </div>

        <button type="submit" class="w-full py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold transition active:scale-95">Save Profile Defaults</button>
      </form>
    </div>
  `;
}

function syncMiniAppHeader() {
  const firstName = appState.profile.fullName.trim().split(' ')[0] || 'Builder';
  const initials =
    appState.profile.fullName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'KB';

  const nameEl = document.getElementById('headerUserName');
  const handleEl = document.getElementById('headerUserHandle');
  const avatarEl = document.getElementById('headerAvatar');

  if (nameEl) nameEl.textContent = firstName;
  if (handleEl) handleEl.textContent = appState.profile.handle;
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
  if (appState.activeEventId) {
    showBackButton(handleTopLeftAction);
  } else {
    hideBackButton();
  }

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const isCurrent = !appState.activeEventId && btn.dataset.tab === appState.activeTab;
    btn.classList.toggle('text-[#C80000]', isCurrent);
    btn.classList.toggle('text-zinc-500', !isCurrent);
  });
}

function generateAllPassQRs() {
  appState.passes.forEach((pass, idx) => {
    const container = document.getElementById(`qr-container-${idx}`);
    if (container && window.QRCode) {
      container.innerHTML = '';
      const payload = JSON.stringify({
        passId: pass.passId,
        tgId: appState.profile.tgId,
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

function openEventDetail(eventId) {
  const ev = getEvents().find((e) => e.id === eventId);
  if (!ev) return;

  hapticImpact('light');
  appState.activeEventId = eventId;
  appState.eligibilityChecks = { ...appState.verifiedChannels };
  appState.eligibilityUnlocked = false;
  appState.selectedRole = appState.profile.role || 'Backend / Cloud';
  appState.squadMode = ev.type === 'run' ? 'Create Squad' : 'Solo';
  appState.generatedSquadCode = 'KURI-' + Math.floor(100 + Math.random() * 900);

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

    const data = await res.json().catch(() => ({}));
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
  } catch {
    hapticNotification('error');
    showToast('Verification server unreachable. Try again.');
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

function submitApplication(e, eventId) {
  e.preventDefault();
  const ev = getEvents().find((item) => item.id === eventId);
  if (!ev) return;

  const fullName = document.getElementById('appFullName').value.trim();
  const handle = document.getElementById('appHandle').value.trim();
  const phone = document.getElementById('appPhone').value.trim();
  const org = document.getElementById('appOrg').value.trim();
  const github = document.getElementById('appGithub').value.trim();
  const pitch = (document.getElementById('appPitch')?.value || '').trim();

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
  saveUserProfile(appState.profile.tgId, appState.profile);

  const passId = 'KCE-2026-' + Math.floor(1000 + Math.random() * 9000);
  const newPass = {
    passId,
    tgId: appState.profile.tgId,
    eventId: ev.id,
    eventTitle: ev.title,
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
    status: ev.approvalMode === 'manual' ? 'UNDER REVIEW' : 'CONFIRMED',
    checkedIn: false,
    checkedInAt: null,
    createdAt: new Date().toISOString(),
  };

  saveApplication(newPass);
  appState.passes = getUserPasses(appState.profile.tgId);
  syncMiniAppHeader();
  updatePassBadge();
  hapticNotification('success');
  showToast(`Pass ${passId} generated!`);
  switchTab('passes');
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
  appState.profile.fullName = document.getElementById('profName').value.trim();
  appState.profile.organization = document.getElementById('profOrg').value.trim();
  appState.profile.github = document.getElementById('profGithub').value.trim();
  saveUserProfile(appState.profile.tgId, appState.profile);
  syncMiniAppHeader();
  hapticNotification('success');
  showToast('Builder profile saved');
  renderMiniApp();
}

/* ============================================================================
 * 3. ORGANIZER & ADMIN CONSOLE CONTROLLER (admin.html)
 * ========================================================================== */

const adminState = {
  auth: { authenticated: false, method: null, organizer: null },
  activeTab: 'events',
  customCommunities: [],
  customQuestions: [
    'I am an active university student or tech builder in Ethiopia',
    'I will bring a laptop or mobile device for the live session',
  ],
  filterEventId: 'ALL',
  filterStatus: 'ALL',
  scannerEventId: 'ALL',
  lastScanResult: null,
};

function renderAdminSignInGate() {
  return `
    <div class="min-h-screen flex items-center justify-center px-4 py-12 bg-black relative overflow-hidden">
      <div class="absolute -top-12 left-1/2 -translate-x-1/2 w-80 h-80 bg-[#C80000]/15 rounded-full blur-2xl pointer-events-none"></div>

      <div class="w-full max-w-md bg-[#18181B] border border-[#27272A] rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl relative z-10 fade-in">
        <div class="flex flex-col items-center text-center space-y-3">
          ${KURI_SVG_LOGO}
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C80000]/20 border border-[#C80000]/40 text-[10px] font-mono font-bold uppercase tracking-wider text-[#E10600]">
            <i data-lucide="shield-check" class="w-3.5 h-3.5"></i>
            <span>ORGANIZER ACCESS</span>
          </div>
          <div>
            <h1 class="text-xl font-extrabold tracking-tight text-white">Organizer Sign In</h1>
            <p class="text-xs text-zinc-400 mt-1">Authenticate to publish events, review applicants, and run door check-in.</p>
          </div>
        </div>

        <form onsubmit="handleAdminLogin(event)" class="space-y-4">
          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1.5">Email or Username</label>
            <input id="adminIdentifier" type="text" required placeholder="organizer@kuri.events" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3.5 py-2.5 text-xs text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1.5">Organizer Passcode</label>
            <input id="adminPasscode" type="password" required placeholder="Enter passcode" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3.5 py-2.5 text-xs font-mono text-white outline-none" />
          </div>

          <div id="adminAuthError" class="hidden text-xs text-red-400 bg-red-950/50 border border-red-900/60 rounded-xl px-3 py-2"></div>

          <button type="submit" class="w-full py-3 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-md shadow-red-950/50">
            <i data-lucide="log-in" class="w-4 h-4"></i>
            <span>Sign In to Console</span>
          </button>
        </form>

        <div class="pt-4 border-t border-zinc-800 flex items-center justify-between text-[11px] text-zinc-500">
          <a href="index.html" class="hover:text-white transition inline-flex items-center gap-1">
            <i data-lucide="arrow-left" class="w-3.5 h-3.5"></i>
            <span>Back to Landing</span>
          </a>
          <a href="app.html" class="hover:text-white transition">Applicant App</a>
        </div>
      </div>
    </div>
  `;
}

function renderAdminEventsTab() {
  const events = getEvents();

  return `
    <div class="grid lg:grid-cols-12 gap-6 items-start">
      <form onsubmit="handlePublishEvent(event)" class="lg:col-span-7 bg-[#111113] border border-[#27272A] rounded-2xl p-5 sm:p-6 space-y-5">
        <div class="flex items-center justify-between border-b border-zinc-800 pb-3.5">
          <div class="flex items-center gap-2">
            <i data-lucide="plus-circle" class="w-4 h-4 text-[#E10600]"></i>
            <h2 class="text-sm font-extrabold uppercase tracking-wider text-white">Create &amp; Publish New Event</h2>
          </div>
          <span class="text-[10px] font-mono text-zinc-500">Publishes immediately</span>
        </div>

        <div class="grid sm:grid-cols-2 gap-3.5">
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Event Title</label>
            <input id="evTitle" type="text" required placeholder="e.g. AWS Student Builder Group: Jimma Kickoff" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Category</label>
            <select id="evCategory" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none">
              <option value="Workshop">Workshop</option>
              <option value="Hackathon / Run">Hackathon / Run</option>
              <option value="Creative Lab">Creative Lab</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Event Type</label>
            <select id="evType" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none">
              <option value="event">Workshop / Individual Event</option>
              <option value="run">Hackathon / Run (Squads)</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Date &amp; Time</label>
            <input id="evDateTime" type="datetime-local" required class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Max Capacity</label>
            <input id="evCapacity" type="number" min="1" value="150" required class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Venue</label>
            <input id="evVenue" type="text" required placeholder="e.g. JiT Main Auditorium" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">City</label>
            <input id="evCity" type="text" required placeholder="e.g. Jimma" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Perks / Prize Pool</label>
            <input id="evPerks" type="text" required placeholder="e.g. AWS Cloud Credits + Swag" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Approval Mode</label>
            <select id="evApprovalMode" class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none">
              <option value="auto">Auto-Confirm Pass</option>
              <option value="manual">Manual Organizer Review</option>
            </select>
          </div>

          <div class="sm:col-span-2">
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Overview</label>
            <textarea id="evOverview" rows="3" required placeholder="Describe the session, agenda, and who should apply..." class="w-full bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none resize-none"></textarea>
          </div>
        </div>

        <div class="bg-black/60 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold uppercase tracking-wider text-zinc-200">Required Telegram Communities</h3>
            <span class="text-[10px] font-mono text-zinc-500">Verified via API</span>
          </div>

          <div class="space-y-2">
            ${PRESET_COMMUNITIES.map(
              (c) => `
              <label class="flex items-center justify-between gap-3 bg-[#111113] border border-[#27272A] rounded-xl px-3 py-2.5 cursor-pointer">
                <div class="flex items-center gap-2.5 min-w-0">
                  <input type="checkbox" name="presetCommunity" value="${escapeHtml(c.id)}" ${c.defaultChecked ? 'checked' : ''} class="accent-[#C80000] w-4 h-4 rounded" />
                  <div class="min-w-0">
                    <div class="text-xs font-semibold text-white truncate">${escapeHtml(c.handle)}</div>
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
                <div class="flex items-center justify-between gap-2 bg-[#18181B] border border-[#27272A] rounded-xl px-3 py-2 text-xs">
                  <div class="min-w-0"><span class="font-semibold text-white">${escapeHtml(cc.handle)}</span><span class="text-[10px] font-mono text-zinc-400 ml-2">${escapeHtml(cc.url)}</span></div>
                  <button type="button" onclick="removeCustomCommunity(${idx})" class="text-zinc-500 hover:text-red-400 p-1"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                </div>`
                  )
                  .join('')}</div>`
              : ''
          }

          <div class="grid sm:grid-cols-5 gap-2 pt-1">
            <input id="customCommHandle" type="text" placeholder="@custom_channel" class="sm:col-span-2 bg-[#111113] border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2 text-xs font-mono text-white outline-none" />
            <input id="customCommUrl" type="url" placeholder="https://t.me/custom_channel" class="sm:col-span-2 bg-[#111113] border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2 text-xs font-mono text-white outline-none" />
            <button type="button" onclick="addCustomCommunity()" class="px-3 py-2 rounded-xl bg-[#18181B] hover:bg-zinc-800 border border-[#27272A] text-xs font-bold text-white transition">+ Add</button>
          </div>
        </div>

        <div class="bg-black/60 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold uppercase tracking-wider text-zinc-200">Custom Eligibility Toggles</h3>
            <span class="text-[10px] font-mono text-zinc-500">Toggle Rules</span>
          </div>

          <div class="space-y-1.5">
            ${
              adminState.customQuestions.length === 0
                ? `<div class="text-xs text-zinc-500">No toggle questions added.</div>`
                : adminState.customQuestions
                    .map(
                      (q, idx) => `
                  <div class="flex items-center justify-between gap-2 bg-[#111113] border border-[#27272A] rounded-xl px-3 py-2 text-xs text-zinc-200">
                    <span class="truncate">${escapeHtml(q)}</span>
                    <button type="button" onclick="removeCustomQuestion(${idx})" class="text-zinc-500 hover:text-red-400 p-1 shrink-0"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
                  </div>`
                    )
                    .join('')
            }
          </div>

          <div class="flex gap-2">
            <input id="newQuestionInput" type="text" placeholder="e.g. Active university student in Ethiopia" class="flex-1 bg-[#111113] border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2 text-xs text-white outline-none" />
            <button type="button" onclick="addCustomQuestion()" class="px-3.5 py-2 rounded-xl bg-[#18181B] hover:bg-zinc-800 border border-[#27272A] text-xs font-bold text-white transition">+ Add Rule</button>
          </div>
        </div>

        <button type="submit" class="w-full py-3.5 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-lg shadow-red-950/50">
          <i data-lucide="send" class="w-4 h-4"></i>
          <span>Publish Event Now</span>
        </button>
      </form>

      <div class="lg:col-span-5 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-extrabold uppercase tracking-wider text-white">Published Events (${events.length})</h2>
          <a href="app.html" target="_blank" class="text-xs font-semibold text-zinc-400 hover:text-white inline-flex items-center gap-1 transition">
            <span>Preview App</span>
            <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
          </a>
        </div>

        ${
          events.length === 0
            ? `
          <div class="bg-[#111113] border border-[#27272A] rounded-2xl p-8 text-center space-y-2">
            <i data-lucide="calendar-plus" class="w-7 h-7 text-zinc-500 mx-auto"></i>
            <div class="text-sm font-bold text-white">No Events Published Yet</div>
            <p class="text-xs text-zinc-400">Use the form to publish your first event. It will immediately appear on the landing page and applicant Mini App.</p>
          </div>
        `
            : events
                .map((ev) => {
                  const count = getEventApplicantCount(ev.id);
                  const isOpen = ev.status === 'OPEN';
                  return `
                  <div class="bg-[#18181B] border border-[#27272A] rounded-2xl p-4 space-y-3">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <div class="flex items-center gap-2 mb-1">
                          <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                            isOpen
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/60'
                              : 'bg-zinc-900 text-zinc-400 border border-zinc-700'
                          }">${escapeHtml(ev.status)}</span>
                          <span class="text-[10px] font-mono text-zinc-400">${escapeHtml(ev.category)}</span>
                        </div>
                        <h3 class="text-sm font-bold text-white truncate">${escapeHtml(ev.title)}</h3>
                        <div class="text-[11px] text-zinc-400 mt-0.5">${escapeHtml(ev.dateDisplay)} • ${escapeHtml(ev.city || '')}</div>
                      </div>
                      <div class="text-right shrink-0">
                        <div class="text-sm font-extrabold font-mono text-white">${count}/${escapeHtml(ev.capacity)}</div>
                        <div class="text-[10px] text-zinc-500">Applicants</div>
                      </div>
                    </div>

                    <div class="flex items-center gap-2 pt-2 border-t border-[#27272A]">
                      <button type="button" onclick="handleToggleEventStatus('${escapeHtml(ev.id)}')" class="flex-1 py-2 px-3 rounded-xl bg-[#111113] hover:bg-zinc-800 border border-[#27272A] text-xs font-semibold text-white transition">
                        ${isOpen ? 'Close Applications' : 'Reopen Applications'}
                      </button>
                      <button type="button" onclick="handleDeleteEvent('${escapeHtml(ev.id)}')" class="py-2 px-3 rounded-xl bg-red-950/40 hover:bg-red-950 border border-red-900/60 text-xs font-semibold text-red-400 transition" title="Delete Event">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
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

function renderAdminApplicantsTab() {
  const events = getEvents();
  const allApps = getApplications();

  const filtered = allApps.filter((app) => {
    const matchEvent = adminState.filterEventId === 'ALL' || app.eventId === adminState.filterEventId;
    const matchStatus = adminState.filterStatus === 'ALL' || app.status === adminState.filterStatus;
    return matchEvent && matchStatus;
  });

  return `
    <div class="space-y-5">
      <div class="bg-[#111113] border border-[#27272A] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2.5">
          <select onchange="setApplicantEventFilter(this.value)" class="bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none">
            <option value="ALL" ${adminState.filterEventId === 'ALL' ? 'selected' : ''}>All Events</option>
            ${events.map((e) => `<option value="${escapeHtml(e.id)}" ${adminState.filterEventId === e.id ? 'selected' : ''}>${escapeHtml(e.title)}</option>`).join('')}
          </select>

          <select onchange="setApplicantStatusFilter(this.value)" class="bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none">
            ${['ALL', 'UNDER REVIEW', 'CONFIRMED', 'REJECTED'].map((st) => `<option value="${st}" ${adminState.filterStatus === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>

          <span class="text-xs font-mono text-zinc-400 px-2">${filtered.length} Showing</span>
        </div>

        <button type="button" onclick="exportApplicantsCsv()" class="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#18181B] hover:bg-zinc-800 border border-[#27272A] text-xs font-bold text-white transition">
          <i data-lucide="download" class="w-3.5 h-3.5 text-[#E10600]"></i>
          <span>Export CSV</span>
        </button>
      </div>

      ${
        filtered.length === 0
          ? `
        <div class="bg-[#111113] border border-[#27272A] rounded-2xl p-10 text-center space-y-2">
          <i data-lucide="users" class="w-7 h-7 text-zinc-500 mx-auto"></i>
          <div class="text-sm font-bold text-white">No Matching Applications</div>
          <p class="text-xs text-zinc-400">Applications submitted in the Mini App will appear here for review.</p>
        </div>
      `
          : `
        <div class="grid md:grid-cols-2 gap-4">
          ${filtered
            .map(
              (app) => `
            <div class="bg-[#18181B] border border-[#27272A] rounded-2xl p-4 space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="text-sm font-extrabold text-white">${escapeHtml(app.attendeeName)}</div>
                  <div class="text-xs font-mono text-zinc-400">${escapeHtml(app.handle)} • TG ${escapeHtml(app.tgId)} • ${escapeHtml(app.phone || 'N/A')}</div>
                </div>
                <span class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 ${
                  app.status === 'CONFIRMED'
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/70'
                    : app.status === 'REJECTED'
                      ? 'bg-red-950 text-red-400 border border-red-800/70'
                      : 'bg-amber-950 text-amber-300 border border-amber-800/70'
                }">${escapeHtml(app.status)}</span>
              </div>

              <div class="text-xs text-zinc-300 space-y-1 bg-black/50 border border-zinc-800 rounded-xl p-3">
                <div><span class="text-zinc-500">Event:</span> ${escapeHtml(app.eventTitle)}</div>
                <div><span class="text-zinc-500">Pass ID:</span> <span class="font-mono">${escapeHtml(app.passId)}</span></div>
                <div><span class="text-zinc-500">Org:</span> ${escapeHtml(app.organization || 'N/A')}</div>
                <div><span class="text-zinc-500">Role:</span> ${escapeHtml(app.role)} ${app.squadCode ? `• <span class="font-mono text-[#E10600]">Squad ${escapeHtml(app.squadCode)}</span>` : ''}</div>
                ${app.github ? `<div><span class="text-zinc-500">GitHub:</span> <a href="${escapeHtml(app.github)}" target="_blank" rel="noopener noreferrer" class="text-[#E10600] hover:underline font-mono break-all">${escapeHtml(app.github)}</a></div>` : ''}
                ${app.pitch ? `<div class="pt-1 text-zinc-400 italic">"${escapeHtml(app.pitch)}"</div>` : ''}
              </div>

              <div class="flex items-center gap-2">
                <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'CONFIRMED')" class="flex-1 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-700/50 text-emerald-300 text-xs font-bold transition">Approve</button>
                <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'REJECTED')" class="flex-1 py-2 rounded-xl bg-red-950/50 hover:bg-red-950 border border-red-900/60 text-red-300 text-xs font-bold transition">Reject</button>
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

function renderAdminScannerTab() {
  const events = getEvents();
  const allApps = getApplications();
  const confirmed = allApps.filter((a) => {
    const matchEv = adminState.scannerEventId === 'ALL' || a.eventId === adminState.scannerEventId;
    return matchEv && a.status === 'CONFIRMED';
  });
  const checkedIn = confirmed.filter((a) => a.checkedIn).length;

  return `
    <div class="max-w-xl mx-auto space-y-5">
      <div class="bg-[#18181B] border border-[#27272A] rounded-2xl p-5 space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-base font-extrabold text-white">Door Check-In Scanner</h2>
            <p class="text-xs text-zinc-400">Scan attendee QR codes or verify Pass IDs manually</p>
          </div>
          <div class="text-right">
            <div class="text-lg font-extrabold font-mono text-emerald-400">${checkedIn} / ${confirmed.length}</div>
            <div class="text-[10px] text-zinc-500 uppercase">Checked In</div>
          </div>
        </div>

        <div>
          <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Active Event Filter</label>
          <select onchange="setScannerEvent(this.value)" class="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white outline-none">
            <option value="ALL" ${adminState.scannerEventId === 'ALL' ? 'selected' : ''}>All Confirmed Events</option>
            ${events.map((e) => `<option value="${escapeHtml(e.id)}" ${adminState.scannerEventId === e.id ? 'selected' : ''}>${escapeHtml(e.title)}</option>`).join('')}
          </select>
        </div>

        <button type="button" onclick="handleScanQr()" class="w-full py-3.5 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-lg shadow-red-950/50">
          <i data-lucide="qr-code" class="w-4 h-4"></i>
          <span>Open Telegram QR Scanner</span>
        </button>

        <div class="space-y-2 pt-2 border-t border-zinc-800">
          <label class="block text-[11px] font-semibold text-zinc-400">Manual Pass ID / QR JSON</label>
          <div class="flex gap-2">
            <input id="adminScanInput" type="text" placeholder="KCE-2026-XXXX" class="flex-1 bg-black border border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-white uppercase outline-none" />
            <button type="button" onclick="handleManualCheckIn()" class="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold transition">Verify</button>
          </div>
        </div>

        ${
          adminState.lastScanResult
            ? `<div class="rounded-xl p-3 border text-xs ${adminState.lastScanResult.ok ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300' : 'bg-red-950/40 border-red-900/60 text-red-300'}">${escapeHtml(adminState.lastScanResult.message)}</div>`
            : ''
        }
      </div>
    </div>
  `;
}

function renderAdminApp() {
  const root = document.getElementById('adminRoot');
  if (!root) return;

  if (!adminState.auth.authenticated) {
    root.innerHTML = renderAdminSignInGate();
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const tabs = [
    { id: 'events', label: 'Publish & Manage Events', icon: 'calendar-plus' },
    { id: 'applicants', label: 'Applicant Queue', icon: 'users' },
    { id: 'scanner', label: 'Door Check-In', icon: 'scan-line' },
  ];

  const allEvents = getEvents();
  const openCount = allEvents.filter((e) => e.status === 'OPEN').length;
  const allApps = getApplications();
  const confirmedCount = allApps.filter((a) => a.status === 'CONFIRMED').length;
  const checkedInCount = allApps.filter((a) => a.checkedIn).length;
  const orgInitials = String(adminState.auth.organizer || 'KO').slice(0, 2).toUpperCase();

  root.innerHTML = `
    <div class="min-h-screen bg-black text-white flex flex-col">
      <header class="sticky top-0 z-30 bg-black/95 backdrop-blur-md border-b border-zinc-900">
        <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <a href="index.html" class="flex items-center">${KURI_SVG_LOGO}</a>
            <span class="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#C80000]/20 border border-[#C80000]/40 text-[10px] font-mono font-bold uppercase tracking-wider text-[#E10600]">ORGANIZER CONSOLE</span>
          </div>

          <div class="flex items-center gap-2">
            <div class="hidden sm:flex items-center gap-2 bg-zinc-900/90 border border-zinc-800 pl-1.5 pr-3 py-1 rounded-full">
              <div class="w-6 h-6 rounded-full bg-gradient-to-br from-[#C80000] to-zinc-800 flex items-center justify-center text-[10px] font-bold text-white border border-red-500/30">${escapeHtml(orgInitials)}</div>
              <span class="text-[11px] font-mono text-zinc-300">${escapeHtml(adminState.auth.organizer)}</span>
            </div>
            <button type="button" onclick="handleAdminSignOut()" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-300 transition active:scale-95">
              <i data-lucide="log-out" class="w-3.5 h-3.5"></i>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div class="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 flex-1">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="bg-black/70 border border-zinc-800 rounded-xl p-3.5">
            <div class="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Open Events</div>
            <div class="text-xl font-extrabold font-mono text-white mt-0.5">${openCount}</div>
          </div>
          <div class="bg-black/70 border border-zinc-800 rounded-xl p-3.5">
            <div class="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Total Applicants</div>
            <div class="text-xl font-extrabold font-mono text-white mt-0.5">${allApps.length}</div>
          </div>
          <div class="bg-black/70 border border-zinc-800 rounded-xl p-3.5">
            <div class="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Confirmed</div>
            <div class="text-xl font-extrabold font-mono text-emerald-400 mt-0.5">${confirmedCount}</div>
          </div>
          <div class="bg-black/70 border border-zinc-800 rounded-xl p-3.5">
            <div class="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Checked In</div>
            <div class="text-xl font-extrabold font-mono text-[#E10600] mt-0.5">${checkedInCount}</div>
          </div>
        </div>

        <div class="flex flex-wrap gap-2 border-b border-zinc-900 pb-4">
          ${tabs
            .map(
              (t) => `
            <button type="button" onclick="switchAdminTab('${t.id}')" class="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition active:scale-95 ${
              adminState.activeTab === t.id
                ? 'bg-[#C80000] text-white shadow-md shadow-red-950/50'
                : 'bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white'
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
            ? renderAdminEventsTab()
            : adminState.activeTab === 'applicants'
              ? renderAdminApplicantsTab()
              : renderAdminScannerTab()
        }
      </div>
    </div>
  `;

  if (window.lucide) window.lucide.createIcons();
}

function handleAdminLogin(e) {
  e.preventDefault();
  const id = document.getElementById('adminIdentifier')?.value;
  const code = document.getElementById('adminPasscode')?.value;
  const res = window.KuriAdminAuth.signInOrganizer(id, code);
  const errEl = document.getElementById('adminAuthError');

  if (!res.ok) {
    hapticNotification('error');
    if (errEl) {
      errEl.textContent = res.error;
      errEl.classList.remove('hidden');
    }
    return;
  }

  hapticNotification('success');
  adminState.auth = { authenticated: true, method: 'passcode', organizer: res.organizer };
  renderAdminApp();
  showToast(`Signed in as ${res.organizer}`, 'adminToast', 'adminToastText');
}

function handleAdminSignOut() {
  window.KuriAdminAuth.signOutOrganizer();
  adminState.auth = { authenticated: false, method: null, organizer: null };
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

function handlePublishEvent(e) {
  e.preventDefault();
  const title = document.getElementById('evTitle').value.trim();
  const category = document.getElementById('evCategory').value;
  const type = document.getElementById('evType').value;
  const dateISO = document.getElementById('evDateTime').value;
  const capacity = Number(document.getElementById('evCapacity').value) || 100;
  const venue = document.getElementById('evVenue').value.trim();
  const city = document.getElementById('evCity').value.trim();
  const prizeOrPerk = document.getElementById('evPerks').value.trim();
  const approvalMode = document.getElementById('evApprovalMode').value;
  const overview = document.getElementById('evOverview').value.trim();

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

  saveEvent({
    id: slugifyId(title),
    title,
    category,
    type,
    dateISO,
    dateDisplay: formatDateDisplay(dateISO),
    venue,
    city,
    organizer: 'Kuri Creatives & Events',
    capacity,
    prizeOrPerk,
    approvalMode,
    overview,
    eligibility,
    status: 'OPEN',
  });

  hapticNotification('success');
  showToast(`Published "${title}"`, 'adminToast', 'adminToastText');
  renderAdminApp();
}

function handleToggleEventStatus(eventId) {
  const updated = toggleEventStatus(eventId);
  if (updated) {
    showToast(`Event marked ${updated.status}`, 'adminToast', 'adminToastText');
    renderAdminApp();
  }
}

function handleDeleteEvent(eventId) {
  deleteEvent(eventId);
  showToast('Event deleted', 'adminToast', 'adminToastText');
  renderAdminApp();
}

function setApplicantEventFilter(val) {
  adminState.filterEventId = val;
  renderAdminApp();
}

function setApplicantStatusFilter(val) {
  adminState.filterStatus = val;
  renderAdminApp();
}

function handleUpdateAppStatus(passId, status) {
  updateApplicationStatus(passId, status);
  hapticNotification(status === 'CONFIRMED' ? 'success' : 'warning');
  showToast(`Pass ${passId} marked ${status}`, 'adminToast', 'adminToastText');
  renderAdminApp();
}

function exportApplicantsCsv() {
  const apps = getApplications();
  if (apps.length === 0) {
    showToast('No applications to export', 'adminToast', 'adminToastText');
    return;
  }

  const headers = ['PassID', 'TG_ID', 'Event', 'Name', 'Handle', 'Phone', 'Organization', 'Role', 'SquadCode', 'Status', 'CheckedIn'];
  const rows = apps.map((a) =>
    [a.passId, a.tgId, a.eventTitle, a.attendeeName, a.handle, a.phone, a.organization, a.role, a.squadCode || '', a.status, a.checkedIn ? 'YES' : 'NO']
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

function processAdminCheckIn(rawInput) {
  const input = String(rawInput || '').trim();
  let targetId = input.toUpperCase();

  if (input.startsWith('{')) {
    try {
      const parsed = JSON.parse(input);
      if (parsed.passId) targetId = String(parsed.passId).trim().toUpperCase();
    } catch {
      adminState.lastScanResult = { ok: false, message: 'Invalid QR JSON payload' };
      renderAdminApp();
      return;
    }
  }

  const app = getApplications().find((a) => a.passId.toUpperCase() === targetId);
  if (!app) {
    hapticNotification('error');
    adminState.lastScanResult = { ok: false, message: `Pass "${targetId}" not found.` };
    renderAdminApp();
    return;
  }

  if (adminState.scannerEventId !== 'ALL' && app.eventId !== adminState.scannerEventId) {
    hapticNotification('error');
    adminState.lastScanResult = { ok: false, message: `Pass ${app.passId} is for "${app.eventTitle}", not the selected event.` };
    renderAdminApp();
    return;
  }

  if (app.status !== 'CONFIRMED') {
    hapticNotification('error');
    adminState.lastScanResult = { ok: false, message: `Pass ${app.passId} is ${app.status} and cannot check in.` };
    renderAdminApp();
    return;
  }

  markApplicationCheckedIn(app.passId);
  hapticNotification('success');
  adminState.lastScanResult = { ok: true, message: `Checked in ${app.attendeeName} (${app.passId}) for ${app.eventTitle}.` };
  renderAdminApp();
}

function handleScanQr() {
  const opened = showScanQrPopup((qrText) => processAdminCheckIn(qrText));
  if (!opened) {
    showToast('Telegram camera unavailable in desktop browser — use manual Pass ID below', 'adminToast', 'adminToastText');
  }
}

function handleManualCheckIn() {
  const val = document.getElementById('adminScanInput')?.value || '';
  processAdminCheckIn(val);
}

/* ============================================================================
 * 4. UNIFIED BOOTSTRAP
 * ========================================================================== */

function bootstrap() {
  if (document.getElementById('landingEventsRoot')) {
    if (window.lucide) window.lucide.createIcons();
    renderLandingEvents();
  }

  if (document.getElementById('mainViewport')) {
    const { user, isTelegramEnv } = initTelegram();
    appState.tgUser = user;
    appState.isTelegramEnv = isTelegramEnv;
    appState.profile = loadUserProfile(user);
    appState.passes = getUserPasses(user.id);
    appState.verifiedChannels = getUserVerified(user.id);
    appState.selectedRole = appState.profile.role || 'Backend / Cloud';

    const params = new URLSearchParams(window.location.search);
    const deepEventId = params.get('event');
    if (deepEventId && getEvents().some((e) => e.id === deepEventId && e.status === 'OPEN')) {
      appState.activeEventId = deepEventId;
      appState.eligibilityChecks = { ...appState.verifiedChannels };
    }

    syncMiniAppHeader();
    updatePassBadge();
    updateChromeButtons();
    renderMiniApp();
    updateMiniAppCountdown();
    setInterval(updateMiniAppCountdown, 1000);
  }

  if (document.getElementById('adminRoot') && window.KuriAdminAuth) {
    const { user, isTelegramEnv } = initTelegram();
    adminState.auth = window.KuriAdminAuth.checkAdminAuth(user, isTelegramEnv);
    renderAdminApp();
  }
}

Object.assign(window, {
  switchTab,
  openEventDetail,
  handleTopLeftAction,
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
  copyPassId,
  sharePassInvite,
  saveBuilderProfile,
  showToast,
  handleAdminLogin,
  handleAdminSignOut,
  switchAdminTab,
  addCustomCommunity,
  removeCustomCommunity,
  addCustomQuestion,
  removeCustomQuestion,
  handlePublishEvent,
  handleToggleEventStatus,
  handleDeleteEvent,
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
