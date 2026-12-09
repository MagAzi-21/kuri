(() => {
const { EVENTS_DATA } = window.KuriNewData;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderEventsFeedView(state) {
  const featured = EVENTS_DATA.find((e) => e.featured);
  const filters = ['All', 'Workshops', 'Hackathons', 'Creative'];
  const filteredEvents = state.selectedFilter === 'All'
    ? EVENTS_DATA
    : EVENTS_DATA.filter((e) => e.category === state.selectedFilter);

  return `
    <div class="space-y-5 fade-in">
      <!-- Hero Featured Event Card -->
      <div class="relative rounded-2xl bg-gradient-to-b from-red-50 via-white to-zinc-50 dark:from-[#1a0505] dark:via-[#121214] dark:to-[#111113] border border-[#C80000]/30 dark:border-[#C80000]/40 p-4 overflow-hidden shadow-sm dark:shadow-lg">
        <div class="absolute -right-8 -top-8 w-36 h-36 bg-[#C80000]/10 dark:bg-[#C80000]/15 rounded-full blur-2xl pointer-events-none"></div>

        <div class="flex items-center justify-between gap-2 mb-3">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#C80000] text-white text-[10px] font-bold uppercase tracking-wider">
            <i data-lucide="zap" class="w-3 h-3"></i> Featured Kickoff
          </span>
          <span class="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">JiT • Dec 18</span>
        </div>

        <h1 class="text-lg font-extrabold text-zinc-900 dark:text-white tracking-tight leading-snug mb-1.5">
          ${escapeHtml(featured.title)}
        </h1>
        <p class="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed mb-3.5">
          Co-hosted by <span class="text-zinc-900 dark:text-zinc-200 font-semibold">${escapeHtml(featured.organizer)}</span>. Live AWS cloud sandbox, architecture deep-dive &amp; campus builder onboarding.
        </p>

        <!-- Live Countdown Grid -->
        <div class="bg-white/90 dark:bg-black/70 border border-zinc-200 dark:border-zinc-800/90 rounded-xl p-2.5 mb-3.5">
          <div class="flex items-center justify-between text-[10px] text-zinc-500 dark:text-zinc-400 uppercase tracking-wider font-semibold mb-1.5 px-1">
            <span>Starts In</span>
            <span class="font-mono text-[#C80000] dark:text-[#E10600]">EAT (UTC+3)</span>
          </div>
          <div class="grid grid-cols-4 gap-2 text-center font-mono" id="heroCountdown">
            <div class="bg-zinc-100 dark:bg-zinc-900/90 rounded-lg py-1.5 border border-zinc-200 dark:border-zinc-800">
              <div class="text-base font-bold text-zinc-900 dark:text-white" id="cd-days">09</div>
              <div class="text-[9px] text-zinc-500">DAYS</div>
            </div>
            <div class="bg-zinc-100 dark:bg-zinc-900/90 rounded-lg py-1.5 border border-zinc-200 dark:border-zinc-800">
              <div class="text-base font-bold text-zinc-900 dark:text-white" id="cd-hours">00</div>
              <div class="text-[9px] text-zinc-500">HRS</div>
            </div>
            <div class="bg-zinc-100 dark:bg-zinc-900/90 rounded-lg py-1.5 border border-zinc-200 dark:border-zinc-800">
              <div class="text-base font-bold text-zinc-900 dark:text-white" id="cd-mins">42</div>
              <div class="text-[9px] text-zinc-500">MIN</div>
            </div>
            <div class="bg-zinc-100 dark:bg-zinc-900/90 rounded-lg py-1.5 border border-zinc-200 dark:border-zinc-800">
              <div class="text-base font-bold text-[#C80000] dark:text-[#E10600]" id="cd-secs">18</div>
              <div class="text-[9px] text-zinc-500">SEC</div>
            </div>
          </div>
        </div>

        <button onclick="openEventDetail('${escapeHtml(featured.id)}')" class="w-full py-3 px-4 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-md shadow-red-900/20 dark:shadow-red-950/50">
          <span>Check Eligibility &amp; Apply</span>
          <i data-lucide="arrow-right" class="w-4 h-4"></i>
        </button>
      </div>

      <!-- Category Filter Pills -->
      <div>
        <div class="flex items-center justify-between mb-2.5">
          <h2 class="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">Upcoming Schedule</h2>
          <span class="text-[11px] font-mono text-zinc-500">${filteredEvents.length} Active</span>
        </div>
        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          ${filters
            .map((f) => {
              const active = state.selectedFilter === f;
              return `
                <button onclick="setFilter('${f}')" class="px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition active:scale-95 ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-white dark:text-black'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-white'
                }">
                  ${f}
                </button>
              `;
            })
            .join('')}
        </div>
      </div>

      <!-- Event Cards List -->
      <div class="space-y-3">
        ${filteredEvents
          .map((ev) => {
            const pct = Math.min(100, Math.round((ev.registered / ev.capacity) * 100));
            const alreadyApplied = state.passes.some((p) => p.eventId === ev.id);
            return `
              <div onclick="openEventDetail('${escapeHtml(ev.id)}')" class="bg-white dark:bg-[#18181B] hover:bg-zinc-50 dark:hover:bg-zinc-800/80 border border-zinc-200 dark:border-[#27272A] rounded-2xl p-4 cursor-pointer transition active:scale-[0.99] shadow-sm dark:shadow-none">
                <div class="flex items-center justify-between gap-2 mb-2">
                  <span class="px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                    ev.type === 'run'
                      ? 'bg-red-50 dark:bg-red-950/80 text-[#C80000] dark:text-[#E10600] border border-red-200 dark:border-red-900/60'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700'
                  }">
                    ${escapeHtml(ev.category)}
                  </span>
                  ${
                    alreadyApplied
                      ? `<span class="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-2 py-0.5 rounded-full"><i data-lucide="check-circle-2" class="w-3 h-3"></i> APPLIED</span>`
                      : `<span class="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">${escapeHtml(ev.city)}</span>`
                  }
                </div>

                <h3 class="text-[15px] font-bold text-zinc-900 dark:text-white leading-snug mb-2">${escapeHtml(ev.title)}</h3>

                <div class="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400 mb-3">
                  <div class="flex items-center gap-2">
                    <i data-lucide="calendar-days" class="w-3.5 h-3.5 text-[#C80000] shrink-0"></i>
                    <span>${escapeHtml(ev.dateDisplay)}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <i data-lucide="map-pin" class="w-3.5 h-3.5 text-zinc-500 shrink-0"></i>
                    <span class="truncate">${escapeHtml(ev.venue)}</span>
                  </div>
                </div>

                <!-- Capacity Progress -->
                <div class="pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80">
                  <div class="flex items-center justify-between text-[11px] mb-1.5">
                    <span class="text-zinc-600 dark:text-zinc-400 font-medium">${escapeHtml(ev.prizeOrPerk)}</span>
                    <span class="font-mono text-zinc-700 dark:text-zinc-300">${ev.registered}/${ev.capacity}</span>
                  </div>
                  <div class="w-full h-1.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden">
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

function renderRunsView() {
  const runs = EVENTS_DATA.filter((e) => e.type === 'run');
  return `
    <div class="space-y-5 fade-in">
      <div class="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm dark:shadow-none">
        <div class="flex items-center gap-2 text-[#C80000] dark:text-[#E10600] text-xs font-bold uppercase tracking-wider mb-1">
          <i data-lucide="terminal" class="w-4 h-4"></i>
          <span>Kuri Build Runs</span>
        </div>
        <h1 class="text-lg font-extrabold text-zinc-900 dark:text-white mb-1">Active Hackathons &amp; Sprints</h1>
        <p class="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Form a 2–4 person engineering squad, verify eligibility, and ship real software for cash prizes and AWS cloud credits.
        </p>
      </div>

      ${runs
        .map(
          (run) => `
        <div class="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-[#27272A] rounded-2xl p-4 space-y-4 shadow-sm dark:shadow-none">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="inline-block px-2 py-0.5 rounded bg-red-50 dark:bg-[#C80000]/20 border border-red-200 dark:border-[#C80000]/40 text-[#C80000] dark:text-[#E10600] font-mono text-[10px] font-bold uppercase mb-1.5">
                48H SPRINT • OPEN
              </span>
              <h2 class="text-base font-extrabold text-zinc-900 dark:text-white">${escapeHtml(run.title)}</h2>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <div class="bg-zinc-50 dark:bg-black/60 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3">
              <div class="text-[10px] text-zinc-500 uppercase font-semibold mb-0.5">Prize Pool</div>
              <div class="text-xs font-bold text-zinc-900 dark:text-white font-mono">${escapeHtml(run.prizeOrPerk)}</div>
            </div>
            <div class="bg-zinc-50 dark:bg-black/60 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3">
              <div class="text-[10px] text-zinc-500 uppercase font-semibold mb-0.5">Squad Rule</div>
              <div class="text-xs font-bold text-zinc-900 dark:text-white font-mono">${escapeHtml(run.teamRule)}</div>
            </div>
          </div>

          <div>
            <div class="text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-2">Challenge Tracks</div>
            <div class="flex flex-wrap gap-1.5">
              ${run.tracks
                .map(
                  (t) => `
                <span class="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-800 dark:text-zinc-200 font-medium">${escapeHtml(t)}</span>
              `
                )
                .join('')}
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

      <!-- Quick Squad Code Validator Card -->
      <div class="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3 shadow-sm dark:shadow-none">
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">Have a Squad Invite Code?</h3>
          <span class="text-[10px] font-mono text-zinc-500">Format: KURI-XXX</span>
        </div>
        <div class="flex gap-2">
          <input id="quickSquadInput" type="text" placeholder="e.g. KURI-409" class="flex-1 bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-zinc-900 dark:text-white uppercase outline-none" />
          <button onclick="previewJoinSquad()" class="px-4 py-2.5 rounded-xl bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white text-xs font-bold transition active:scale-95">
            Join
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderEventDetailView(state, eventId) {
  const ev = EVENTS_DATA.find((e) => e.id === eventId);
  if (!ev) return '';

  const existingPass = state.passes.find((p) => p.eventId === eventId);

  const allPassed = ev.eligibility.every((rule) => {
    if (rule.type === 'channel') return Boolean(state.verifiedChannels[rule.id]);
    return Boolean(state.eligibilityChecks[rule.id]);
  });

  const roles = ['Frontend', 'Backend / Cloud', 'AI / ML', 'UI/UX', 'Product'];

  return `
    <div class="space-y-4 fade-in">
      <!-- Back Button Row -->
      <button onclick="handleTopLeftAction()" class="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition">
        <i data-lucide="arrow-left" class="w-4 h-4"></i>
        <span>Back to Feed</span>
      </button>

      <!-- Event Header Card -->
      <div class="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-[#27272A] rounded-2xl p-4 space-y-3 shadow-sm dark:shadow-none">
        <div class="flex items-center justify-between gap-2">
          <span class="px-2.5 py-0.5 rounded-md bg-red-50 dark:bg-[#C80000]/20 border border-red-200 dark:border-[#C80000]/40 text-[#C80000] dark:text-[#E10600] text-[10px] font-bold uppercase tracking-wider">
            ${escapeHtml(ev.category)}
          </span>
          <span class="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">${ev.registered}/${ev.capacity} Registered</span>
        </div>

        <h1 class="text-lg font-extrabold text-zinc-900 dark:text-white leading-snug">${escapeHtml(ev.title)}</h1>
        <p class="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">${escapeHtml(ev.overview)}</p>

        <div class="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2 text-xs">
          <div class="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300">
            <i data-lucide="calendar" class="w-4 h-4 text-[#C80000] shrink-0"></i>
            <span>${escapeHtml(ev.dateDisplay)}</span>
          </div>
          <div class="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300">
            <i data-lucide="map-pin" class="w-4 h-4 text-[#C80000] shrink-0"></i>
            <span>${escapeHtml(ev.venue)}</span>
          </div>
          <div class="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300">
            <i data-lucide="award" class="w-4 h-4 text-[#C80000] shrink-0"></i>
            <span>${escapeHtml(ev.prizeOrPerk)}</span>
          </div>
        </div>
      </div>

      ${
        existingPass
          ? `
        <!-- Already Registered Banner -->
        <div class="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-4 space-y-3">
          <div class="flex items-center gap-2.5">
            <i data-lucide="badge-check" class="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0"></i>
            <div>
              <div class="text-sm font-bold text-zinc-900 dark:text-white">You are already registered</div>
              <div class="text-xs text-emerald-700 dark:text-emerald-300/80 font-mono">Pass ID: ${escapeHtml(existingPass.passId)}</div>
            </div>
          </div>
          <button onclick="switchTab('passes')" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-black font-bold text-xs transition">
            View QR Pass in My Pass
          </button>
        </div>
      `
          : `
        <!-- STEP 1: Interactive Eligibility Gate -->
        <div class="bg-white dark:bg-[#111113] border ${allPassed ? 'border-emerald-400 dark:border-emerald-800/70' : 'border-zinc-200 dark:border-zinc-800'} rounded-2xl p-4 space-y-3.5 transition shadow-sm dark:shadow-none">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="shield-check" class="w-4 h-4 ${allPassed ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#C80000]'}"></i>
              <h2 class="text-xs font-extrabold uppercase tracking-wider text-zinc-900 dark:text-white">Step 1 • Eligibility Gate</h2>
            </div>
            <span class="text-[10px] font-mono px-2 py-0.5 rounded-full ${
              allPassed
                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60'
                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800'
            }">
              ${allPassed ? 'ELIGIBLE' : 'REQUIRED'}
            </span>
          </div>

          <div class="space-y-2.5">
            ${ev.eligibility
              .map((rule) => {
                if (rule.type === 'channel') {
                  const isVerified = Boolean(state.verifiedChannels[rule.id]);
                  const isVerifying = Boolean(state.verifyingChannels[rule.id]);
                  const handle = rule.channelHandle || '@KuriCreatives';
                  const btnLabel = rule.buttonLabel || `Verify ${handle}`;
                  const checkingLabel = rule.checkingLabel || `Checking ${handle}...`;

                  return `
                  <div class="${
                    isVerified
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800/70'
                      : 'bg-zinc-50 dark:bg-zinc-900/90 border-zinc-200 dark:border-zinc-800'
                  } border rounded-xl p-3 space-y-2.5 transition">
                    <div class="flex items-start justify-between gap-2">
                      <span class="text-xs text-zinc-800 dark:text-zinc-200 leading-snug">${escapeHtml(rule.label)}</span>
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
                        <span>Verified ${escapeHtml(handle)} via Telegram</span>
                      </div>
                    `
                        : `
                      <button type="button" onclick="verifyTelegramChannel('${escapeHtml(rule.id)}')" ${isVerifying ? 'disabled' : ''} class="w-full py-2 px-3 rounded-lg bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98]">
                        <i data-lucide="${isVerifying ? 'loader-2' : 'send'}" class="w-3.5 h-3.5 ${isVerifying ? 'animate-spin' : ''}"></i>
                        <span>${escapeHtml(isVerifying ? checkingLabel : btnLabel)}</span>
                      </button>
                    `
                    }
                  </div>
                `;
                }

                const checked = Boolean(state.eligibilityChecks[rule.id]);
                return `
                  <div onclick="toggleEligibilityRule('${escapeHtml(rule.id)}')" class="bg-zinc-50 dark:bg-zinc-900/90 border ${checked ? 'border-zinc-300 dark:border-zinc-700' : 'border-zinc-200 dark:border-zinc-800'} rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer select-none">
                    <span class="text-xs text-zinc-800 dark:text-zinc-200 leading-snug">${escapeHtml(rule.label)}</span>
                    <div class="w-10 h-6 rounded-full p-0.5 shrink-0 toggle-track ${checked ? 'bg-[#C80000]' : 'bg-zinc-300 dark:bg-zinc-800'}">
                      <div class="w-5 h-5 rounded-full bg-white shadow toggle-thumb ${checked ? 'translate-x-4' : 'translate-x-0'}"></div>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>

          ${
            !state.eligibilityUnlocked
              ? `
            <button onclick="unlockApplicationForm()" ${!allPassed ? 'disabled' : ''} class="w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition ${
              allPassed
                ? 'bg-[#C80000] hover:bg-[#E10600] text-white cursor-pointer active:scale-[0.98]'
                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400 dark:text-zinc-600 border border-zinc-200 dark:border-zinc-800 cursor-not-allowed'
            }">
              <i data-lucide="${allPassed ? 'unlock' : 'lock'}" class="w-4 h-4"></i>
              <span>${allPassed ? 'Proceed to Application Form' : 'Complete Checks Above to Unlock'}</span>
            </button>
          `
              : ''
          }
        </div>

        <!-- STEP 2: Multi-Step Application Form (Unlocked) -->
        ${
          state.eligibilityUnlocked
            ? `
          <form onsubmit="submitApplication(event, '${escapeHtml(ev.id)}')" class="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-[#27272A] rounded-2xl p-4 space-y-4 fade-in shadow-sm dark:shadow-none">
            <div class="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div class="flex items-center gap-2">
                <i data-lucide="file-text" class="w-4 h-4 text-[#C80000]"></i>
                <h2 class="text-xs font-extrabold uppercase tracking-wider text-zinc-900 dark:text-white">Step 2 • Builder Application</h2>
              </div>
              <span class="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">Auto-filled</span>
            </div>

            <div class="grid grid-cols-1 gap-3">
              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">Full Name</label>
                <input type="text" id="appFullName" required value="${escapeHtml(state.profile.fullName)}" class="w-full bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-zinc-900 dark:text-white outline-none" />
              </div>

              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">Telegram Handle</label>
                  <input type="text" id="appHandle" required value="${escapeHtml(state.profile.handle)}" class="w-full bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-zinc-900 dark:text-white outline-none" />
                </div>
                <div>
                  <label class="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">Phone (+251)</label>
                  <input type="tel" id="appPhone" required value="${escapeHtml(state.profile.phone)}" class="w-full bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-zinc-900 dark:text-white outline-none" />
                </div>
              </div>

              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">University / Organization</label>
                <input type="text" id="appOrg" required value="${escapeHtml(state.profile.organization)}" placeholder="e.g. Jimma University - JiT" class="w-full bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs text-zinc-900 dark:text-white outline-none" />
              </div>

              <!-- Selectable Role Chips -->
              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">Primary Builder Role</label>
                <div class="flex flex-wrap gap-1.5">
                  ${roles
                    .map((r) => {
                      const isSel = state.selectedRole === r;
                      return `
                      <button type="button" onclick="selectAppRole('${r}')" class="px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        isSel
                          ? 'bg-[#C80000] text-white'
                          : 'bg-zinc-100 dark:bg-black border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                      }">
                        ${r}
                      </button>
                    `;
                    })
                    .join('')}
                </div>
              </div>

              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">GitHub or Portfolio URL</label>
                <input type="url" id="appGithub" required value="${escapeHtml(state.profile.github)}" placeholder="https://github.com/username" class="w-full bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-zinc-900 dark:text-white outline-none" />
              </div>

              ${
                ev.type === 'run'
                  ? `
                <!-- Hackathon Squad Formation -->
                <div class="bg-zinc-50 dark:bg-black/70 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 space-y-2.5">
                  <label class="block text-[11px] font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">Squad Participation</label>
                  <div class="grid grid-cols-3 gap-1.5">
                    ${['Solo', 'Create Squad', 'Join Squad']
                      .map(
                        (mode) => `
                      <button type="button" onclick="setSquadMode('${mode}')" class="py-2 px-2 rounded-lg text-[11px] font-semibold transition ${
                        state.squadMode === mode
                          ? 'bg-zinc-900 text-white dark:bg-white dark:text-black'
                          : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800'
                      }">
                        ${mode}
                      </button>
                    `
                      )
                      .join('')}
                  </div>

                  ${
                    state.squadMode === 'Create Squad'
                      ? `
                    <div class="flex items-center justify-between bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2">
                      <span class="text-[11px] text-zinc-600 dark:text-zinc-400">Your Invite Code:</span>
                      <span class="font-mono text-xs font-bold text-[#C80000] dark:text-[#E10600]">${escapeHtml(state.generatedSquadCode)}</span>
                    </div>
                  `
                      : ''
                  }

                  ${
                    state.squadMode === 'Join Squad'
                      ? `
                    <input type="text" id="squadCodeField" required placeholder="Enter Squad Code (e.g. KURI-409)" class="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-lg px-3 py-2 text-xs font-mono text-zinc-900 dark:text-white uppercase outline-none" />
                  `
                      : ''
                  }
                </div>
              `
                  : ''
              }

              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">What do you want to build or learn?</label>
                  <span id="pitchCounter" class="text-[10px] font-mono text-zinc-500">0/200</span>
                </div>
                <textarea id="appPitch" maxlength="200" rows="2" oninput="updatePitchCounter()" placeholder="Briefly share your goal or project idea..." class="w-full bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white outline-none resize-none"></textarea>
              </div>
            </div>

            <button type="submit" class="w-full py-3.5 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white font-extrabold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-lg shadow-red-900/20 dark:shadow-red-950/50">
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

function renderMyPassView(state) {
  if (state.passes.length === 0) {
    return `
      <div class="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center space-y-4 fade-in mt-6 shadow-sm dark:shadow-none">
        <div class="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center mx-auto text-zinc-500 dark:text-zinc-400">
          <i data-lucide="ticket" class="w-6 h-6"></i>
        </div>
        <div>
          <h2 class="text-base font-bold text-zinc-900 dark:text-white mb-1">No Active Event Passes</h2>
          <p class="text-xs text-zinc-600 dark:text-zinc-400">Apply to an upcoming Kuri Creatives workshop or hackathon to generate your check-in QR badge.</p>
        </div>
        <button onclick="switchTab('events')" class="px-5 py-2.5 rounded-xl bg-[#C80000] text-white text-xs font-bold">
          Browse Events
        </button>
      </div>
    `;
  }

  return `
    <div class="space-y-5 fade-in">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-base font-extrabold text-zinc-900 dark:text-white">Digital Builder Passes</h1>
          <p class="text-xs text-zinc-600 dark:text-zinc-400">Present QR code at venue check-in</p>
        </div>
        <span class="px-2.5 py-1 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
          ${state.passes.length} Total
        </span>
      </div>

      ${state.passes
        .map(
          (pass, idx) => `
        <div class="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-[#27272A] rounded-3xl overflow-hidden shadow-md dark:shadow-xl">
          <!-- Crimson Top Accent Strip -->
          <div class="h-2 bg-gradient-to-r from-[#C80000] via-[#E10600] to-[#8a0000]"></div>

          <div class="p-5 space-y-4">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1">KURI CREATIVES &amp; EVENTS</div>
                <h2 class="text-base font-extrabold text-zinc-900 dark:text-white leading-snug">${escapeHtml(pass.eventTitle)}</h2>
              </div>
              <span class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold shrink-0 ${
                pass.checkedIn
                  ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                  : pass.status === 'CONFIRMED'
                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70'
                    : 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70'
              }">
                ${pass.checkedIn ? 'CHECKED IN' : escapeHtml(pass.status)}
              </span>
            </div>

            <div class="grid grid-cols-2 gap-3 text-xs pt-1">
              <div>
                <div class="text-[10px] text-zinc-500 uppercase">Attendee</div>
                <div class="font-bold text-zinc-900 dark:text-white truncate">${escapeHtml(pass.attendeeName)}</div>
                <div class="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">${escapeHtml(pass.handle)}</div>
              </div>
              <div>
                <div class="text-[10px] text-zinc-500 uppercase">Track / Role</div>
                <div class="font-bold text-zinc-900 dark:text-white">${escapeHtml(pass.role)}</div>
                ${
                  pass.squadCode
                    ? `<div class="text-[11px] font-mono text-[#C80000] dark:text-[#E10600]">Squad: ${escapeHtml(pass.squadCode)}</div>`
                    : `<div class="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">Individual Pass</div>`
                }
              </div>
            </div>

            <div class="space-y-1 text-xs text-zinc-600 dark:text-zinc-400 bg-zinc-50 dark:bg-black/50 rounded-xl p-3 border border-zinc-200 dark:border-zinc-800/80">
              <div class="flex items-center gap-2">
                <i data-lucide="calendar" class="w-3.5 h-3.5 text-[#C80000]"></i>
                <span>${escapeHtml(pass.dateDisplay)}</span>
              </div>
              <div class="flex items-center gap-2">
                <i data-lucide="map-pin" class="w-3.5 h-3.5 text-zinc-500"></i>
                <span class="truncate">${escapeHtml(pass.venue)}</span>
              </div>
            </div>

            <!-- Ticket Cutout Divider -->
            <div class="ticket-divider my-2"></div>

            <!-- Scannable QR Code Section -->
            <div class="pt-2 flex flex-col items-center text-center">
              <div class="bg-white p-3 rounded-2xl border border-zinc-200 dark:border-transparent shadow-inner mb-2.5">
                <div id="qr-container-${idx}" class="qr-wrapper w-[132px] h-[132px]"></div>
              </div>
              <div class="font-mono text-xs font-bold text-zinc-900 dark:text-white tracking-wider">${escapeHtml(pass.passId)}</div>
              <div class="text-[10px] text-zinc-500 mt-0.5">TG ID: ${escapeHtml(state.profile.tgId)}</div>
            </div>

            <div class="grid grid-cols-2 gap-2 pt-1">
              <button onclick="copyPassId('${escapeHtml(pass.passId)}')" class="py-2.5 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-900 dark:text-white flex items-center justify-center gap-1.5 transition active:scale-95">
                <i data-lucide="copy" class="w-3.5 h-3.5"></i>
                <span>Copy Pass ID</span>
              </button>
              <button onclick="sharePassInvite('${escapeHtml(pass.eventTitle)}')" class="py-2.5 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-900 dark:text-white flex items-center justify-center gap-1.5 transition active:scale-95">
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

function renderProfileView(state) {
  const checkedInCount = state.passes.filter((p) => p.checkedIn).length;
  const initials = state.profile.fullName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'KC';

  return `
    <div class="space-y-5 fade-in">
      <!-- User Identity Card -->
      <div class="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-[#27272A] rounded-2xl p-4 flex items-center gap-3.5 shadow-sm dark:shadow-none">
        <div class="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#C80000] to-zinc-900 border border-red-500/30 flex items-center justify-center text-lg font-extrabold text-white shrink-0 overflow-hidden">
          ${
            state.profile.photoUrl
              ? `<img src="${escapeHtml(state.profile.photoUrl)}" alt="${escapeHtml(state.profile.fullName)}" class="w-full h-full object-cover" />`
              : initials
          }
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <h1 class="text-base font-extrabold text-zinc-900 dark:text-white truncate">${escapeHtml(state.profile.fullName)}</h1>
            <i data-lucide="badge-check" class="w-4 h-4 text-[#C80000] dark:text-[#E10600] shrink-0"></i>
          </div>
          <div class="text-xs font-mono text-zinc-600 dark:text-zinc-400">${escapeHtml(state.profile.handle)} • ID ${escapeHtml(state.profile.tgId)}</div>
          <div class="text-[11px] text-zinc-500 mt-0.5 truncate">${escapeHtml(state.profile.organization)}</div>
        </div>
      </div>

      <!-- Saved Builder Profile Form -->
      <form onsubmit="saveBuilderProfile(event)" class="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3.5 shadow-sm dark:shadow-none">
        <div class="flex items-center justify-between">
          <h2 class="text-xs font-extrabold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">Saved Builder Profile</h2>
          <span class="text-[10px] font-mono text-zinc-500">1-Tap Autofill</span>
        </div>

        <div class="space-y-3">
          <div>
            <label class="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">Full Name</label>
            <input type="text" id="profName" value="${escapeHtml(state.profile.fullName)}" required class="w-full bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white outline-none" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">University / Company</label>
            <input type="text" id="profOrg" value="${escapeHtml(state.profile.organization)}" required class="w-full bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white outline-none" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">GitHub / Portfolio URL</label>
            <input type="url" id="profGithub" value="${escapeHtml(state.profile.github)}" required class="w-full bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2 text-xs font-mono text-zinc-900 dark:text-white outline-none" />
          </div>
        </div>

        <button type="submit" class="w-full py-2.5 rounded-xl bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white text-xs font-bold transition active:scale-95">
          Save Profile Defaults
        </button>
      </form>

      <!-- Organizer Mode Toggle Card -->
      <div class="bg-white dark:bg-[#18181B] border ${state.organizerMode ? 'border-[#C80000]/60' : 'border-zinc-200 dark:border-[#27272A]'} rounded-2xl p-4 space-y-4 shadow-sm dark:shadow-none">
        <div onclick="toggleOrganizerMode()" class="flex items-center justify-between cursor-pointer select-none">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-[#C80000]/10 dark:bg-[#C80000]/15 border border-[#C80000]/25 dark:border-[#C80000]/30 flex items-center justify-center text-[#C80000] dark:text-[#E10600]">
              <i data-lucide="scan-line" class="w-4 h-4"></i>
            </div>
            <div>
              <div class="text-xs font-bold text-zinc-900 dark:text-white">Organizer Check-In Mode</div>
              <div class="text-[11px] text-zinc-600 dark:text-zinc-400">Door QR scanner &amp; live attendance</div>
            </div>
          </div>
          <div class="w-11 h-6 rounded-full p-0.5 toggle-track ${state.organizerMode ? 'bg-[#C80000]' : 'bg-zinc-300 dark:bg-zinc-800'}">
            <div class="w-5 h-5 rounded-full bg-white shadow toggle-thumb ${state.organizerMode ? 'translate-x-5' : 'translate-x-0'}"></div>
          </div>
        </div>

        ${
          state.organizerMode
            ? `
          <div class="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-3 fade-in">
            <div class="grid grid-cols-2 gap-2.5">
              <div class="bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 rounded-xl p-3">
                <div class="text-[10px] text-zinc-500 uppercase">Your Passes</div>
                <div class="text-base font-extrabold font-mono text-zinc-900 dark:text-white">${state.passes.length}</div>
              </div>
              <div class="bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 rounded-xl p-3">
                <div class="text-[10px] text-zinc-500 uppercase">Checked In</div>
                <div class="text-base font-extrabold font-mono text-emerald-600 dark:text-emerald-400">${checkedInCount}</div>
              </div>
            </div>

            <!-- Primary Telegram Camera QR Scanner -->
            <button type="button" onclick="scanAttendeeQr()" class="w-full py-3 rounded-xl bg-[#C80000] hover:bg-[#E10600] text-white text-xs font-bold flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-md shadow-red-900/20 dark:shadow-red-950/50">
              <i data-lucide="qr-code" class="w-4 h-4"></i>
              <span>Scan Attendee QR</span>
            </button>

            <!-- Desktop Fallback Manual Input -->
            <div class="space-y-2">
              <label class="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">Manual Pass ID / QR JSON (Desktop Fallback)</label>
              <div class="flex gap-2">
                <input id="scanPassInput" type="text" placeholder="${escapeHtml(state.passes[0]?.passId || 'KCE-2026-8419')}" class="flex-1 bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 focus:border-[#C80000] rounded-xl px-3 py-2.5 text-xs font-mono text-zinc-900 dark:text-white uppercase outline-none" />
                <button type="button" onclick="verifyDoorPass()" class="px-4 py-2.5 rounded-xl bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white text-xs font-bold transition active:scale-95">
                  Verify
                </button>
              </div>
            </div>
          </div>
        `
            : ''
        }
      </div>
    </div>
  `;
}

function showToast(message) {
  const banner = document.getElementById('toastBanner');
  const text = document.getElementById('toastText');
  if (!banner || !text) return;

  text.textContent = message;
  banner.classList.remove('opacity-0', '-translate-y-2');
  banner.classList.add('opacity-100', 'translate-y-0');

  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    banner.classList.remove('opacity-100', 'translate-y-0');
    banner.classList.add('opacity-0', '-translate-y-2');
  }, 2800);
}

window.KuriNewUI = {
  renderEventsFeedView,
  renderRunsView,
  renderEventDetailView,
  renderMyPassView,
  renderProfileView,
  showToast,
};
})();
