(() => {
const {
  getEvents,
  saveEvent,
  deleteEvent,
  toggleEventStatus,
  getApplications,
  updateApplicationStatus,
  markApplicationCheckedIn,
  getEventApplicantCount,
} = window.KuriNewData;

const {
  initTelegram,
  hapticImpact,
  hapticNotification,
  showScanQrPopup,
} = window.KuriNewTelegram;

const {
  checkAdminAuth,
  signInOrganizer,
  signOutOrganizer,
} = window.KuriAdminAuth;

const PRESET_COMMUNITIES = [
  {
    id: 'tg_channel',
    handle: '@KuriCreatives',
    label: 'Active member of @KuriCreatives Telegram channel',
    buttonLabel: 'Verify @KuriCreatives',
    checkingLabel: 'Checking @KuriCreatives...',
    url: 'https://t.me/KuriCreatives',
    defaultChecked: true,
  },
  {
    id: 'aws_jimma_channel',
    handle: '@aws_jimma',
    label: 'Join AWS Student Builder Group Jimma — @aws_jimma',
    buttonLabel: 'Join & Verify @aws_jimma',
    checkingLabel: 'Verifying @aws_jimma...',
    url: 'https://t.me/aws_jimma',
    defaultChecked: false,
  },
  {
    id: 'aws_jimma_group',
    handle: '@aws_jimma_group',
    label: 'Join AWS Jimma Community Group — @aws_jimma_group',
    buttonLabel: 'Join & Verify Discussion Group',
    checkingLabel: 'Verifying @aws_jimma_group...',
    url: 'https://t.me/aws_jimma_group',
    defaultChecked: false,
  },
];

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

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showAdminToast(message) {
  const banner = document.getElementById('adminToast');
  const text = document.getElementById('adminToastText');
  if (!banner || !text) return;

  text.textContent = message;
  banner.classList.remove('opacity-0', '-translate-y-2');
  banner.classList.add('opacity-100', 'translate-y-0');

  clearTimeout(window._adminToastTimer);
  window._adminToastTimer = setTimeout(() => {
    banner.classList.remove('opacity-100', 'translate-y-0');
    banner.classList.add('opacity-0', '-translate-y-2');
  }, 2800);
}

function formatDateDisplay(datetimeLocal) {
  if (!datetimeLocal) return 'TBA';
  const dt = new Date(datetimeLocal);
  if (Number.isNaN(dt.getTime())) return datetimeLocal;
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }) + ' EAT';
}

function slugifyId(title) {
  const base = String(title || 'kuri-event')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${base || 'kuri-event'}-${Date.now().toString(36).slice(-4)}`;
}

const KURI_SVG_LOGO = `
  <svg width="132" height="32" viewBox="0 0 264 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Kuri Creatives and Events">
    <path d="M8 14C8 10.6863 10.6863 8 14 8C16.4 8 18.55 9.42 19.48 11.63L26.5 28.2L44.2 10.2C45.7 8.7 47.7 7.8 49.8 7.8H56C59.3137 7.8 62 10.4863 62 13.8V24.5C62 27.8137 59.3137 30.5 56 30.5H36.8L58.9 43.2C60.8 44.3 62 46.3 62 48.5V52C62 55.3137 59.3137 58 56 58H48.5C46.3 58 44.2 56.9 43 55.1L27 32.5V52C27 55.3137 24.3137 58 21 58H14C10.6863 58 8 55.3137 8 52V14Z" fill="#D20000"/>
    <text x="74" y="42" fill="#FFFFFF" font-family="'Plus Jakarta Sans', sans-serif" font-weight="800" font-size="37" letter-spacing="-1.5">kuri</text>
    <text x="76" y="55" fill="#A1A1AA" font-family="'Plus Jakarta Sans', sans-serif" font-weight="600" font-size="8.2" letter-spacing="1.8">CREATIVES AND EVENTS</text>
  </svg>
`;

function renderSignInGate() {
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

function renderEventsTab() {
  const events = getEvents();

  return `
    <div class="grid lg:grid-cols-12 gap-6 items-start">
      <!-- Create & Publish New Event Form -->
      <form onsubmit="handlePublishEvent(event)" class="lg:col-span-7 bg-[#111113] border border-[#27272A] rounded-2xl p-5 sm:p-6 space-y-5">
        <div class="flex items-center justify-between border-b border-[#27272A] pb-3.5">
          <div class="flex items-center gap-2">
            <i data-lucide="plus-circle" class="w-4 h-4 text-[#E10600]"></i>
            <h2 class="text-sm font-extrabold uppercase tracking-wider text-white">Create &amp; Publish New Event</h2>
          </div>
          <span class="text-[10px] font-mono text-zinc-500">Publishes immediately</span>
        </div>

        <div class="grid sm:grid-cols-2 gap-3.5">
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Event Title</label>
            <input id="evTitle" type="text" required placeholder="e.g. AWS Student Builder Group: Jimma Kickoff" class="w-full bg-black border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Category</label>
            <select id="evCategory" class="w-full bg-black border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none">
              <option value="Workshop">Workshop</option>
              <option value="Hackathon / Run">Hackathon / Run</option>
              <option value="Creative Lab">Creative Lab</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Event Type</label>
            <select id="evType" class="w-full bg-black border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none">
              <option value="event">Individual Event</option>
              <option value="run">Team Hackathon / Run</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Date &amp; Time</label>
            <input id="evDateTime" type="datetime-local" required class="w-full bg-black border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Max Capacity</label>
            <input id="evCapacity" type="number" min="1" value="150" required class="w-full bg-black border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Venue</label>
            <input id="evVenue" type="text" required placeholder="e.g. JiT Main Auditorium" class="w-full bg-black border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">City</label>
            <input id="evCity" type="text" required placeholder="e.g. Jimma" class="w-full bg-black border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Perks / Prize Pool</label>
            <input id="evPerks" type="text" required placeholder="e.g. AWS Cloud Credits + Swag" class="w-full bg-black border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none" />
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Approval Mode</label>
            <select id="evApprovalMode" class="w-full bg-black border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none">
              <option value="auto">Auto-Confirm Pass</option>
              <option value="manual">Manual Organizer Review</option>
            </select>
          </div>

          <div class="sm:col-span-2">
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Overview</label>
            <textarea id="evOverview" rows="3" required placeholder="Describe the session, agenda, and who should apply..." class="w-full bg-black border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-white outline-none resize-none"></textarea>
          </div>
        </div>

        <!-- Required Telegram Communities Builder -->
        <div class="bg-black/60 border border-[#27272A] rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold uppercase tracking-wider text-zinc-200">Required Telegram Communities</h3>
            <span class="text-[10px] font-mono text-zinc-500">Eligibility Gate</span>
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
              ? `
            <div class="space-y-1.5 pt-1">
              ${adminState.customCommunities
                .map(
                  (cc, idx) => `
                <div class="flex items-center justify-between gap-2 bg-[#18181B] border border-[#27272A] rounded-xl px-3 py-2 text-xs">
                  <div class="min-w-0">
                    <span class="font-semibold text-white">${escapeHtml(cc.handle)}</span>
                    <span class="text-[10px] font-mono text-zinc-400 ml-2">${escapeHtml(cc.url)}</span>
                  </div>
                  <button type="button" onclick="removeCustomCommunity(${idx})" class="text-zinc-500 hover:text-red-400 p-1">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                  </button>
                </div>
              `
                )
                .join('')}
            </div>
          `
              : ''
          }

          <div class="grid sm:grid-cols-5 gap-2 pt-1">
            <input id="customCommHandle" type="text" placeholder="@custom_channel" class="sm:col-span-2 bg-[#111113] border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2 text-xs font-mono text-white outline-none" />
            <input id="customCommUrl" type="url" placeholder="https://t.me/custom_channel" class="sm:col-span-2 bg-[#111113] border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2 text-xs font-mono text-white outline-none" />
            <button type="button" onclick="addCustomCommunity()" class="px-3 py-2 rounded-xl bg-[#18181B] hover:bg-zinc-800 border border-[#27272A] text-xs font-bold text-white transition">
              + Add
            </button>
          </div>
        </div>

        <!-- Custom Eligibility Questions -->
        <div class="bg-black/60 border border-[#27272A] rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold uppercase tracking-wider text-zinc-200">Custom Eligibility Questions</h3>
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
                    <button type="button" onclick="removeCustomQuestion(${idx})" class="text-zinc-500 hover:text-red-400 p-1 shrink-0">
                      <i data-lucide="x" class="w-3.5 h-3.5"></i>
                    </button>
                  </div>
                `
                    )
                    .join('')
            }
          </div>

          <div class="flex gap-2">
            <input id="newQuestionInput" type="text" placeholder="e.g. Active university student in Ethiopia" class="flex-1 bg-[#111113] border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2 text-xs text-white outline-none" />
            <button type="button" onclick="addCustomQuestion()" class="px-3.5 py-2 rounded-xl bg-[#18181B] hover:bg-zinc-800 border border-[#27272A] text-xs font-bold text-white transition">
              + Add Rule
            </button>
          </div>
        </div>

        <button type="submit" class="w-full py-3.5 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-lg shadow-red-950/50">
          <i data-lucide="send" class="w-4 h-4"></i>
          <span>Publish Event Now</span>
        </button>
      </form>

      <!-- Published Events List -->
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

function renderApplicantsTab() {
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
          <select onchange="setApplicantEventFilter(this.value)" class="bg-black border border-[#27272A] rounded-xl px-3 py-2 text-xs text-white outline-none">
            <option value="ALL" ${adminState.filterEventId === 'ALL' ? 'selected' : ''}>All Events</option>
            ${events
              .map(
                (e) => `<option value="${escapeHtml(e.id)}" ${adminState.filterEventId === e.id ? 'selected' : ''}>${escapeHtml(e.title)}</option>`
              )
              .join('')}
          </select>

          <select onchange="setApplicantStatusFilter(this.value)" class="bg-black border border-[#27272A] rounded-xl px-3 py-2 text-xs text-white outline-none">
            ${['ALL', 'UNDER REVIEW', 'CONFIRMED', 'REJECTED']
              .map(
                (st) => `<option value="${st}" ${adminState.filterStatus === st ? 'selected' : ''}>${st}</option>`
              )
              .join('')}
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
                  <div class="text-xs font-mono text-zinc-400">${escapeHtml(app.handle)} • ${escapeHtml(app.phone || 'N/A')}</div>
                </div>
                <span class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 ${
                  app.status === 'CONFIRMED'
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/70'
                    : app.status === 'REJECTED'
                      ? 'bg-red-950 text-red-400 border border-red-800/70'
                      : 'bg-amber-950 text-amber-300 border border-amber-800/70'
                }">${escapeHtml(app.status)}</span>
              </div>

              <div class="text-xs text-zinc-300 space-y-1 bg-black/50 border border-[#27272A] rounded-xl p-3">
                <div><span class="text-zinc-500">Event:</span> ${escapeHtml(app.eventTitle)}</div>
                <div><span class="text-zinc-500">Pass ID:</span> <span class="font-mono">${escapeHtml(app.passId)}</span></div>
                <div><span class="text-zinc-500">Org:</span> ${escapeHtml(app.organization || 'N/A')}</div>
                <div><span class="text-zinc-500">Role:</span> ${escapeHtml(app.role)} ${app.squadCode ? `• <span class="font-mono text-[#E10600]">Squad ${escapeHtml(app.squadCode)}</span>` : ''}</div>
                ${app.github ? `<div><span class="text-zinc-500">GitHub:</span> <a href="${escapeHtml(app.github)}" target="_blank" rel="noopener noreferrer" class="text-[#E10600] hover:underline font-mono break-all">${escapeHtml(app.github)}</a></div>` : ''}
                ${app.pitch ? `<div class="pt-1 text-zinc-400 italic">"${escapeHtml(app.pitch)}"</div>` : ''}
              </div>

              <div class="flex items-center gap-2">
                <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'CONFIRMED')" class="flex-1 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-700/50 text-emerald-300 text-xs font-bold transition">
                  Approve
                </button>
                <button type="button" onclick="handleUpdateAppStatus('${escapeHtml(app.passId)}', 'REJECTED')" class="flex-1 py-2 rounded-xl bg-red-950/50 hover:bg-red-950 border border-red-900/60 text-red-300 text-xs font-bold transition">
                  Reject
                </button>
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

function renderScannerTab() {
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
          <select onchange="setScannerEvent(this.value)" class="w-full bg-black border border-[#27272A] rounded-xl px-3 py-2.5 text-xs text-white outline-none">
            <option value="ALL" ${adminState.scannerEventId === 'ALL' ? 'selected' : ''}>All Confirmed Events</option>
            ${events
              .map(
                (e) => `<option value="${escapeHtml(e.id)}" ${adminState.scannerEventId === e.id ? 'selected' : ''}>${escapeHtml(e.title)}</option>`
              )
              .join('')}
          </select>
        </div>

        <button type="button" onclick="handleScanQr()" class="w-full py-3.5 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-lg shadow-red-950/50">
          <i data-lucide="qr-code" class="w-4 h-4"></i>
          <span>Open Telegram QR Scanner</span>
        </button>

        <div class="space-y-2 pt-2 border-t border-[#27272A]">
          <label class="block text-[11px] font-semibold text-zinc-400">Manual Pass ID / QR JSON</label>
          <div class="flex gap-2">
            <input id="adminScanInput" type="text" placeholder="KCE-2026-XXXX" class="flex-1 bg-black border border-[#27272A] focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-white uppercase outline-none" />
            <button type="button" onclick="handleManualCheckIn()" class="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold transition">
              Verify
            </button>
          </div>
        </div>

        ${
          adminState.lastScanResult
            ? `
          <div class="rounded-xl p-3 border text-xs ${
            adminState.lastScanResult.ok
              ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
              : 'bg-red-950/40 border-red-900/60 text-red-300'
          }">
            ${escapeHtml(adminState.lastScanResult.message)}
          </div>
        `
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
    root.innerHTML = renderSignInGate();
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
            <a href="index.html" class="flex items-center">
              ${KURI_SVG_LOGO}
            </a>
            <span class="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#C80000]/20 border border-[#C80000]/40 text-[10px] font-mono font-bold uppercase tracking-wider text-[#E10600]">
              ORGANIZER CONSOLE
            </span>
          </div>

          <div class="flex items-center gap-2">
            <div class="hidden sm:flex items-center gap-2 bg-zinc-900/90 border border-zinc-800 pl-1.5 pr-3 py-1 rounded-full">
              <div class="w-6 h-6 rounded-full bg-gradient-to-br from-[#C80000] to-zinc-800 flex items-center justify-center text-[10px] font-bold text-white border border-red-500/30">
                ${escapeHtml(orgInitials)}
              </div>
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
        <!-- KPI Stat Boxes -->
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

        <!-- Workspace Tabs -->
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
            ? renderEventsTab()
            : adminState.activeTab === 'applicants'
              ? renderApplicantsTab()
              : renderScannerTab()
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
  const res = signInOrganizer(id, code);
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
  showAdminToast(`Signed in as ${res.organizer}`);
}

function handleAdminSignOut() {
  signOutOrganizer();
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
    showAdminToast('Enter both @handle and https://t.me/... URL');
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

  const selectedPresets = Array.from(document.querySelectorAll('input[name="presetCommunity"]:checked')).map(
    (cb) => PRESET_COMMUNITIES.find((p) => p.id === cb.value)
  ).filter(Boolean);

  const eligibility = [
    ...selectedPresets.map((p) => ({
      id: p.id,
      type: 'channel',
      label: p.label,
      buttonLabel: p.buttonLabel,
      checkingLabel: p.checkingLabel,
      channelHandle: p.handle,
      url: p.url,
      required: true,
    })),
    ...adminState.customCommunities.map((cc) => ({
      id: cc.id,
      type: 'channel',
      label: `Join ${cc.handle} on Telegram`,
      buttonLabel: `Join & Verify ${cc.handle}`,
      checkingLabel: `Verifying ${cc.handle}...`,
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

  const newEvent = {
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
  };

  saveEvent(newEvent);
  hapticNotification('success');
  showAdminToast(`Published "${title}"`);
  renderAdminApp();
}

function handleToggleEventStatus(eventId) {
  const updated = toggleEventStatus(eventId);
  if (updated) {
    showAdminToast(`Event marked ${updated.status}`);
    renderAdminApp();
  }
}

function handleDeleteEvent(eventId) {
  deleteEvent(eventId);
  showAdminToast('Event deleted');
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
  showAdminToast(`Pass ${passId} marked ${status}`);
  renderAdminApp();
}

function exportApplicantsCsv() {
  const apps = getApplications();
  if (apps.length === 0) {
    showAdminToast('No applications to export');
    return;
  }

  const headers = ['PassID', 'Event', 'Name', 'Handle', 'Phone', 'Organization', 'Role', 'SquadCode', 'Status', 'CheckedIn'];
  const rows = apps.map((a) =>
    [a.passId, a.eventTitle, a.attendeeName, a.handle, a.phone, a.organization, a.role, a.squadCode || '', a.status, a.checkedIn ? 'YES' : 'NO']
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
  showAdminToast(`Exported ${apps.length} applications`);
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
    showAdminToast('Telegram camera unavailable in desktop browser — use manual Pass ID below');
  }
}

function handleManualCheckIn() {
  const val = document.getElementById('adminScanInput')?.value || '';
  processAdminCheckIn(val);
}

function initAdmin() {
  const { user, isTelegramEnv } = initTelegram();
  adminState.auth = checkAdminAuth(user, isTelegramEnv);
  renderAdminApp();
}

Object.assign(window, {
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

window.addEventListener('DOMContentLoaded', initAdmin);
})();
