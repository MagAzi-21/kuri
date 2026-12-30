(() => {
  const STORAGE_KEYS = {
    EVENTS: 'kuri_prod_events_v1',
    APPLICATIONS: 'kuri_all_applications_v1',
    ORGANIZERS: 'kuri_organizers_v1',
    GALLERY: 'kuri_social_proof_gallery_v1',
  };
  const LEGACY_MIGRATION_KEY = 'kuri_supabase_legacy_migration_v1';
  const EVENT_POSTER_BUCKET = 'event-posters';
  const GALLERY_BUCKET = 'social-proof-gallery';
  const MAX_EVENT_POSTER_SIZE = 5 * 1024 * 1024;
  const EVENT_POSTER_EXTENSIONS = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };

  let EVENTS_DATA = [];
  let APPLICATIONS_DATA = [];
  let GALLERY_DATA = [];
  const supabase = window.KuriSupabase?.client;

  function requireSupabase() {
    if (!supabase) throw new Error('Supabase is not configured.');
    return supabase;
  }

  function throwOnSupabaseError(error) {
    if (error) throw new Error(error.message || 'Supabase request failed.');
  }

  function mapEventRow(row) {
    const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
    const enabledModules = row.enabled_modules && typeof row.enabled_modules === 'object'
      && Object.keys(row.enabled_modules).length
      ? row.enabled_modules
      : payload.enabledModules;
    const priorityConfig = row.priority_config && typeof row.priority_config === 'object'
      && Object.keys(row.priority_config).length
      ? row.priority_config
      : payload.priorityConfig || {};
    return {
      ...payload,
      id: row.id,
      status: row.status,
      featured: row.featured,
      organizerId: row.organizer_id,
      dateISO: row.date_iso || payload.dateISO || '',
      eventDate: row.event_date || payload.eventDate || row.date_iso || payload.dateISO || '',
      campaignType: row.campaign_type === 'event' && payload.type === 'run'
        ? 'hackathon'
        : row.campaign_type || payload.campaignType || 'event',
      applicationDeadline: row.application_deadline || payload.applicationDeadline || null,
      capacity: row.capacity ?? payload.capacity ?? null,
      location: row.location ?? payload.location ?? payload.venue ?? null,
      city: row.city ?? payload.city ?? null,
      category: row.category ?? payload.category ?? null,
      bannerUrl: row.banner_url ?? payload.bannerUrl ?? payload.posterUrl ?? null,
      customSections: Array.isArray(row.custom_sections) && row.custom_sections.length
        ? row.custom_sections
        : payload.customSections || [],
      enabledModules,
      priorityConfig,
      passMode: row.pass_mode || payload.passMode || 'qr_entry',
      ctaLabel: row.cta_label || payload.ctaLabel || 'Apply Now',
      applicantCount: Number(row.applicant_count) || 0,
      createdAt: row.created_at || payload.createdAt,
    };
  }

  function mapApplicationRow(row) {
    const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
    return {
      ...payload,
      passId: row.pass_id,
      passCode: row.pass_code,
      tgId: row.tg_id,
      eventId: row.event_id,
      organizerId: row.organizer_id,
      status: row.status,
      checkedIn: Boolean(row.checked_in),
      checkedInAt: row.checked_in_at,
      createdAt: row.created_at || payload.createdAt,
    };
  }

  function cacheEvents(events) {
    writeJson(STORAGE_KEYS.EVENTS, events);
    EVENTS_DATA = events;
  }

  function cacheGallery(items) {
    writeJson(STORAGE_KEYS.GALLERY, items);
    GALLERY_DATA = items;
  }

  function getSocialProofGallery() {
    const list = readJson(STORAGE_KEYS.GALLERY, []);
    GALLERY_DATA = Array.isArray(list) ? list : [];
    return GALLERY_DATA;
  }

  function cacheApplications(applications) {
    writeJson(STORAGE_KEYS.APPLICATIONS, applications);
    APPLICATIONS_DATA = applications;
  }

  function generateApplicationRecordId() {
    if (!window.crypto?.getRandomValues) {
      throw new Error('Secure application IDs are unavailable in this browser.');
    }
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function mergeApplicationsForTelegramUser(tgId, remoteApplications) {
    cacheApplications(remoteApplications);
    writeJson(passesKey(tgId), remoteApplications);
  }

  async function callApplicantApi(action, body = {}) {
    const initData = window.KuriNewTelegram?.getInitData?.() || '';
    if (!initData) throw new Error('Open Kuri inside Telegram to sync your account.');

    const response = await fetch('/api/applicant_data', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
      body: JSON.stringify({ ...body, action }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Could not sync your account. Try again shortly.');
    }
    return result;
  }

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

  async function saveEvent(eventObj) {
    const events = getEvents();
    const idx = events.findIndex((e) => e.id === eventObj.id);
    const existing = idx >= 0 ? events[idx] : null;
    const record = {
      status: existing?.status || 'OPEN',
      featured: Boolean(existing?.featured),
      createdAt: existing?.createdAt || new Date().toISOString(),
      applicantCount: Number(existing?.applicantCount) || 0,
      ...eventObj,
      id: eventObj.id,
    };
    if (idx >= 0) {
      events[idx] = { ...events[idx], ...record };
    } else {
      events.unshift(record);
    }

    const supabase = requireSupabase();
    const eventRow = {
      id: record.id,
      status: record.status,
      featured: Boolean(record.featured),
      organizer_id: record.organizerId,
      date_iso: record.dateISO || record.eventDate || null,
      event_date: record.eventDate || record.dateISO || null,
      campaign_type: record.campaignType || null,
      application_deadline: record.applicationDeadline || null,
      capacity: record.capacity ?? null,
      location: record.location || null,
      city: record.city || null,
      category: record.category || null,
      banner_url: record.bannerUrl || record.posterUrl || null,
      custom_sections: Array.isArray(record.customSections) ? record.customSections : [],
      enabled_modules: record.enabledModules && typeof record.enabledModules === 'object'
        ? record.enabledModules
        : {},
      priority_config: record.priorityConfig && typeof record.priorityConfig === 'object'
        ? record.priorityConfig
        : {},
      pass_mode: record.passMode || 'qr_entry',
      cta_label: record.ctaLabel || 'Apply Now',
      applicant_count: record.applicantCount,
      payload: record,
    };
    let { data, error } = await supabase.from('events').upsert(eventRow).select('id').single();
    if (error?.code === 'PGRST204' || error?.code === '42703') {
      const compatibleRow = {
        id: record.id,
        status: record.status,
        featured: Boolean(record.featured),
        organizer_id: record.organizerId,
        date_iso: record.dateISO || record.eventDate || null,
        applicant_count: record.applicantCount,
        payload: record,
      };
      ({ data, error } = await supabase.from('events').upsert(compatibleRow).select('id').single());
    }
    throwOnSupabaseError(error);
    if (!data) throw new Error('The event was not saved.');
    cacheEvents(events);
    return record;
  }

  async function uploadEventPoster(file, userId) {
    const extension = EVENT_POSTER_EXTENSIONS[file?.type];
    if (!extension) throw new Error('Choose a JPG, PNG, or WebP image for the poster.');
    if (file.size > MAX_EVENT_POSTER_SIZE) throw new Error('Poster images must be 5 MB or smaller.');
    if (!userId) throw new Error('Could not identify the signed-in organizer.');

    const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
    const { data, error } = await requireSupabase()
      .storage.from(EVENT_POSTER_BUCKET)
      .upload(path, file, {
        cacheControl: '3600',
        contentType: file.type,
        upsert: false,
      });
    throwOnSupabaseError(error);
    if (!data?.path) throw new Error('The poster image was not uploaded.');

    const { data: publicUrlData } = requireSupabase()
      .storage.from(EVENT_POSTER_BUCKET)
      .getPublicUrl(data.path);
    if (!publicUrlData?.publicUrl) throw new Error('Could not create a public link for the poster.');

    return { path: data.path, url: publicUrlData.publicUrl };
  }

  async function deleteEventPoster(path) {
    if (!path) return;
    const { error } = await requireSupabase()
      .storage.from(EVENT_POSTER_BUCKET)
      .remove([path]);
    throwOnSupabaseError(error);
  }

  async function deleteEvent(eventId) {
    const { data, error } = await requireSupabase()
      .from('events')
      .delete()
      .eq('id', eventId)
      .select('id');
    throwOnSupabaseError(error);
    if (!data?.length) throw new Error('Event was not found or you do not have permission to delete it.');
    const events = getEvents().filter((e) => e.id !== eventId);
    cacheEvents(events);
    return events;
  }

  async function toggleEventStatus(eventId) {
    const events = getEvents();
    const target = events.find((e) => e.id === eventId);
    if (!target) return null;
    const nextStatus = target.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    const { data, error } = await requireSupabase()
      .from('events')
      .update({ status: nextStatus })
      .eq('id', eventId)
      .select('id')
      .single();
    throwOnSupabaseError(error);
    if (!data) throw new Error('The event status was not updated.');
    target.status = nextStatus;
    cacheEvents(events);
    return target;
  }

  async function toggleEventFeatured(eventId) {
    const events = getEvents();
    const target = events.find((e) => e.id === eventId);
    if (!target) return null;
    const nextFeatured = !target.featured;
    const { data, error } = await requireSupabase()
      .from('events')
      .update({ featured: nextFeatured })
      .eq('id', eventId)
      .select('id')
      .single();
    throwOnSupabaseError(error);
    if (!data) throw new Error('The featured status was not updated.');
    target.featured = nextFeatured;
    cacheEvents(events);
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

  async function updateOrganizerStatus(orgId, status) {
    const auth = await window.KuriAdminAuth?.checkAdminAuth?.();
    if (!auth?.authenticated || String(auth.role || '').toUpperCase() !== 'SUPER_ADMIN') {
      throw new Error('Only Super Admins may update organizer status.');
    }
    const { data: sessionData, error: sessionError } = await requireSupabase().auth.getSession();
    throwOnSupabaseError(sessionError);
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) {
      throw new Error('Super Admin sign-in session is missing or expired.');
    }

    const response = await fetch('/api/organizer-status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ orgId, status }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error || 'Could not update organizer status.');
    }

    const list = getOrganizers();
    const target = list.find((o) => o.id === orgId);
    if (!target) return null;
    target.status = status;
    writeJson(STORAGE_KEYS.ORGANIZERS, list);
    return target;
  }

  async function deleteOrganizer(orgId) {
    const auth = await window.KuriAdminAuth?.checkAdminAuth?.();
    if (!auth?.authenticated || String(auth.role || '').toUpperCase() !== 'SUPER_ADMIN') {
      throw new Error('Only Super Admins may remove staff accounts.');
    }
    const { data: sessionData, error: sessionError } = await requireSupabase().auth.getSession();
    throwOnSupabaseError(sessionError);
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) {
      throw new Error('Super Admin sign-in session is missing or expired.');
    }

    const response = await fetch('/api/delete-organizer', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ orgId }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error || 'Could not remove the staff account.');
    }

    const list = getOrganizers().filter((o) => o.id !== orgId);
    writeJson(STORAGE_KEYS.ORGANIZERS, list);
    return list;
  }

  async function createStaffAccount({ name, orgName, tgId, email, password, role }) {
    const auth = await window.KuriAdminAuth?.checkAdminAuth?.();
    if (!auth?.authenticated || String(auth.role || '').toUpperCase() !== 'SUPER_ADMIN') {
      throw new Error('Only Super Admins can create staff accounts.');
    }
    const { data: sessionData, error: sessionError } = await requireSupabase().auth.getSession();
    throwOnSupabaseError(sessionError);
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) {
      throw new Error('Super Admin sign-in session is missing or expired.');
    }

    const response = await fetch('/api/create-staff', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ name, orgName, tgId, email, password, role }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result?.ok || !result?.profile) {
      throw new Error(result?.error || 'Could not create the staff account.');
    }

    const p = result.profile;
    const mapped = {
      id: p.id,
      email: p.email,
      name: p.full_name,
      orgName: p.org_name,
      tgId: p.telegram_id,
      role: p.role,
      status: p.status,
      createdAt: p.created_at || new Date().toISOString(),
    };
    const list = [mapped, ...getOrganizers().filter((item) => item.id !== mapped.id)];
    writeJson(STORAGE_KEYS.ORGANIZERS, list);
    return mapped;
  }

  function getApplications() {
    const list = readJson(STORAGE_KEYS.APPLICATIONS, []);
    APPLICATIONS_DATA = Array.isArray(list) ? list : [];
    return APPLICATIONS_DATA;
  }

  async function saveApplication(appObj) {
    if (window.KuriNewTelegram?.getInitData?.()) {
      const result = await callApplicantApi('application.create', {
        eventId: appObj.eventId,
        applicant: {
          fullName: appObj.attendeeName,
          handle: appObj.handle,
          phone: appObj.phone,
          organization: appObj.organization,
          github: appObj.github,
          pitch: appObj.pitch,
          role: appObj.role,
          squadMode: appObj.squadMode,
          squadCode: appObj.squadCode,
        },
        answers: appObj.answers || {},
        eligibilityChecks: appObj.eligibilityChecks || {},
      });
      const saved = result.application;
      const apps = getApplications().filter((item) => String(item.tgId) !== String(saved.tgId));
      const userApps = getApplications().filter(
        (item) =>
          String(item.tgId) === String(saved.tgId)
          && String(item.passId) !== String(saved.passId)
      );
      userApps.unshift(saved);
      cacheApplications([...userApps, ...apps]);
      writeJson(passesKey(saved.tgId), userApps);
      return saved;
    }

    const apps = getApplications();
    const existingApplication = apps.find(
      (item) =>
        String(item.tgId) === String(appObj.tgId)
        && String(item.eventId) === String(appObj.eventId)
    );
    if (existingApplication) return existingApplication;

    const record = {
      ...appObj,
      passId: appObj.passId || generateApplicationRecordId(),
      passCode: null,
      status: 'PENDING',
      checkedIn: false,
      checkedInAt: null,
      createdAt: appObj.createdAt || new Date().toISOString(),
    };
    const idx = apps.findIndex((a) => a.passId === record.passId);
    if (idx >= 0) {
      apps[idx] = { ...apps[idx], ...record };
    } else {
      apps.unshift(record);
    }
    cacheApplications(apps);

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

  function generateApplicationPassCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const randomBytes = new Uint8Array(8);
    if (!window.crypto?.getRandomValues) {
      throw new Error('Secure pass-code generation is unavailable in this browser.');
    }
    window.crypto.getRandomValues(randomBytes);
    const code = Array.from(randomBytes, (value) => alphabet[value % alphabet.length]).join('');
    return `KURI-${code.slice(0, 4)}-${code.slice(4)}`;
  }

  async function notifyApprovedApplicant(passId) {
    const client = requireSupabase();
    const { data, error } = await client.auth.getSession();
    throwOnSupabaseError(error);
    const accessToken = data.session?.access_token;
    if (!accessToken) throw new Error('Sign in again before sending the pass notification.');

    const response = await fetch('/api/notify', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ passId }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'The application was approved, but its Telegram notification could not be sent.');
    }
  }

  async function updateApplicationStatus(passId, status) {
    if (!['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      throw new Error('Applications can only be set to Pending, Approved, or Rejected.');
    }

    const client = requireSupabase();
    const apps = getApplications();
    const existingApp = apps.find((item) => item.passId === passId);
    const previousStatus = existingApp?.status || null;
    let data;
    if (status === 'APPROVED') {
      const event = existingApp
        ? getEvents().find((item) => item.id === existingApp.eventId)
        : null;
      const statusOnly = event?.passMode === 'status_only';
      const attempts = statusOnly ? 1 : 5;
      for (let attempt = 0; attempt < attempts; attempt++) {
        const passCode = statusOnly ? null : generateApplicationPassCode();
        const result = await client
          .from('applications')
          .update({ status: 'APPROVED', pass_code: passCode, checked_in: false, checked_in_at: null })
          .eq('pass_id', passId)
          .in('status', ['PENDING', 'REJECTED'])
          .select('*')
          .maybeSingle();
        if (result.error?.code === '23505' && attempt < 4) continue;
        throwOnSupabaseError(result.error);
        data = result.data;
        break;
      }
    } else {
      const result = await client
        .from('applications')
        .update({ status, pass_code: null, checked_in: false, checked_in_at: null })
        .eq('pass_id', passId)
        .in('status', ['PENDING', 'APPROVED', 'REJECTED'])
        .neq('status', status)
        .select('*')
        .maybeSingle();
      throwOnSupabaseError(result.error);
      data = result.data;
    }
    if (!data) throw new Error('This application could not be updated (it may already have that status or be checked in).');

    const updated = mapApplicationRow(data);
    const target = apps.find((a) => a.passId === passId);
    if (target) Object.assign(target, updated);
    else apps.unshift(updated);
    cacheApplications(apps);

    if (previousStatus && previousStatus !== status && updated.eventId) {
      const events = getEvents();
      const targetEvent = events.find((item) => String(item.id) === String(updated.eventId));
      if (targetEvent) {
        if (previousStatus === 'REJECTED' && status !== 'REJECTED') {
          targetEvent.applicantCount = (Number(targetEvent.applicantCount) || 0) + 1;
          cacheEvents(events);
        } else if (previousStatus !== 'REJECTED' && status === 'REJECTED') {
          targetEvent.applicantCount = Math.max(0, (Number(targetEvent.applicantCount) || 0) - 1);
          cacheEvents(events);
        }
      }
    }

    if (status === 'APPROVED' || previousStatus === 'APPROVED') {
      try {
        await notifyApprovedApplicant(passId);
      } catch (error) {
        throw new Error(`Application updated, but Telegram notification failed: ${error.message}`);
      }
    }
    return updated;
  }

  async function markApplicationCheckedIn(passCode) {
    if (typeof passCode !== 'string' || !passCode) {
      throw new Error('A valid approved pass code is required.');
    }
    const checkedInAt = new Date().toISOString();
    const { data, error } = await requireSupabase()
      .from('applications')
      .update({ status: 'CHECKED_IN', checked_in: true, checked_in_at: checkedInAt })
      .eq('pass_code', passCode)
      .eq('status', 'APPROVED')
      .select('*')
      .maybeSingle();
    throwOnSupabaseError(error);
    if (!data) throw new Error('This pass is not approved or has already been checked in.');
    const updated = mapApplicationRow(data);
    const apps = getApplications();
    const target = apps.find((a) => a.passCode === passCode);
    if (target) Object.assign(target, updated);
    else apps.unshift(updated);
    cacheApplications(apps);
    return updated;
  }

  async function removeApplication(applicationId, eventId) {
    const auth = await window.KuriAdminAuth?.checkAdminAuth?.();
    const normalizedRole = String(auth?.role || '').toUpperCase();
    if (!auth?.authenticated || normalizedRole !== 'SUPER_ADMIN') {
      throw new Error('Only Super Admins can remove applications.');
    }
    if (typeof applicationId !== 'string' || !applicationId.trim()) {
      throw new Error('A valid application ID is required.');
    }

    const { data: sessionData, error: sessionError } = await requireSupabase().auth.getSession();
    throwOnSupabaseError(sessionError);
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) {
      throw new Error('Super Admin sign-in session is missing or expired.');
    }

    const response = await fetch('/api/remove-application', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        applicationId: applicationId.trim(),
        eventId: eventId || null,
      }),
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error || 'Could not remove the application.');
    }

    const removed = result.removed || { pass_id: applicationId, event_id: eventId };
    const resolvedEventId = eventId || removed.event_id;
    const remainingApps = getApplications().filter(
      (app) => String(app.passId) !== String(applicationId)
    );
    cacheApplications(remainingApps);

    if (removed.tg_id !== undefined && removed.tg_id !== null) {
      const userLocalPasses = readJson(passesKey(removed.tg_id), []);
      if (Array.isArray(userLocalPasses)) {
        writeJson(
          passesKey(removed.tg_id),
          userLocalPasses.filter((app) => String(app.passId) !== String(applicationId))
        );
      }
    }

    if (resolvedEventId && removed.status !== 'REJECTED') {
      const events = getEvents();
      const targetEvent = events.find((item) => String(item.id) === String(resolvedEventId));
      if (targetEvent) {
        targetEvent.applicantCount = Math.max(0, (Number(targetEvent.applicantCount) || 0) - 1);
        cacheEvents(events);
      }
    }

    return removed;
  }

  async function scoreApplicants({ eventId = 'ALL', passIds = null, criteria = '' } = {}) {
    const auth = await window.KuriAdminAuth?.checkAdminAuth?.();
    const role = String(auth?.role || '').toUpperCase();
    if (!auth?.authenticated || !['SUPER_ADMIN', 'ORGANIZER'].includes(role)) {
      throw new Error('Only approved Organizers or Super Admins can score applications.');
    }
    const { data: sessionData, error: sessionError } = await requireSupabase().auth.getSession();
    throwOnSupabaseError(sessionError);
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) {
      throw new Error('Sign-in session is missing or expired.');
    }

    const response = await fetch('/api/score-applicants', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ eventId, passIds, criteria }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error || 'Could not score applicants.');
    }

    const byId = new Map((result.results || []).map((item) => [item.passId, item]));
    const updated = getApplications().map((app) => {
      const scored = byId.get(app.passId);
      if (!scored) return app;
      return {
        ...app,
        aiScore: scored.aiScore,
        aiFit: scored.aiFit,
        aiSummary: scored.aiSummary,
        aiScoredAt: scored.aiScoredAt,
      };
    });
    cacheApplications(updated);
    return result;
  }

  async function generateEventFormWithAi({ prompt, existingDraft = null } = {}) {
    const auth = await window.KuriAdminAuth?.checkAdminAuth?.();
    const role = String(auth?.role || '').toUpperCase();
    if (!auth?.authenticated || !['SUPER_ADMIN', 'ORGANIZER'].includes(role)) {
      throw new Error('Only approved Organizers or Super Admins can use Kuri AI Builder.');
    }
    const { data: sessionData, error: sessionError } = await requireSupabase().auth.getSession();
    throwOnSupabaseError(sessionError);
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) {
      throw new Error('Sign-in session is missing or expired.');
    }

    const response = await fetch('/api/generate-event-form', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ prompt, existingDraft }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result?.ok || !result?.draft) {
      throw new Error(result?.error || 'Could not generate event & form draft.');
    }
    return result.draft;
  }

  function getEventApplicantCount(eventId) {
    const event = getEvents().find((item) => item.id === eventId);
    const cachedCount = getApplications().filter(
      (app) => app.eventId === eventId && app.status !== 'REJECTED'
    ).length;
    const remoteCount = Number(event?.applicantCount);
    return Number.isFinite(remoteCount) ? remoteCount : cachedCount;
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

  async function saveUserProfile(tgId, profile) {
    const record = { ...profile, tgId };
    if (window.KuriNewTelegram?.getInitData?.()) {
      const result = await callApplicantApi('profile.save', { profile: record });
      writeJson(profileKey(tgId), result.profile);
      return result.profile;
    }
    writeJson(profileKey(tgId), record);
    return record;
  }

  function getUserPasses(tgId) {
    const allApps = getApplications().filter((a) => String(a.tgId) === String(tgId));
    if (window.KuriNewTelegram?.getInitData?.()) {
      return [...allApps].sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      );
    }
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

  async function initializePublicData() {
    const [eventsRes, galleryRes] = await Promise.all([
      requireSupabase()
        .from('events')
        .select('id,status,featured,organizer_id,date_iso,event_date,campaign_type,application_deadline,capacity,location,city,category,banner_url,custom_sections,enabled_modules,priority_config,pass_mode,cta_label,applicant_count,payload,created_at')
        .in('status', ['OPEN', 'CLOSED'])
        .order('featured', { ascending: false })
        .order('date_iso', { ascending: true }),
      requireSupabase()
        .from('social_proof_gallery')
        .select('id,image_url,image_path,caption,event_label,sort_order,created_at')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false }),
    ]);
    throwOnSupabaseError(eventsRes.error);
    cacheEvents((eventsRes.data || []).map(mapEventRow));
    if (!galleryRes.error) {
      cacheGallery(galleryRes.data || []);
    }
  }

  async function initializeMiniAppData(user) {
    await initializePublicData();

    if (!window.KuriNewTelegram?.getInitData?.()) return;

    const result = await callApplicantApi('bootstrap');
    if (result.profile && Object.keys(result.profile).length > 0) {
      writeJson(profileKey(user.id), { ...result.profile, tgId: user.id });
    }
    mergeApplicationsForTelegramUser(
      user.id,
      Array.isArray(result.applications) ? result.applications : []
    );
  }

  async function migrateLegacyLocalData(client, auth) {
    if (auth.role !== 'SUPER_ADMIN' || readJson(LEGACY_MIGRATION_KEY, false)) return;

    const legacyEvents = getEvents();
    const legacyApplications = getApplications();
    const existingEventIds = new Set();
    const existingPassIds = new Set();

    for (let index = 0; index < legacyEvents.length; index += 100) {
      const ids = legacyEvents
        .slice(index, index + 100)
        .map((event) => event.id)
        .filter((id) => typeof id === 'string' && id.length > 0);
      if (!ids.length) continue;
      const { data, error } = await client.from('events').select('id').in('id', ids);
      throwOnSupabaseError(error);
      (data || []).forEach((row) => existingEventIds.add(row.id));
    }

    for (let index = 0; index < legacyApplications.length; index += 100) {
      const passIds = legacyApplications
        .slice(index, index + 100)
        .map((application) => application.passId)
        .filter((passId) => typeof passId === 'string' && passId.length > 0);
      if (!passIds.length) continue;
      const { data, error } = await client
        .from('applications')
        .select('pass_id')
        .in('pass_id', passIds);
      throwOnSupabaseError(error);
      (data || []).forEach((row) => existingPassIds.add(row.pass_id));
    }

    const seenEventIds = new Set(existingEventIds);
    const eventRows = [];
    for (const event of legacyEvents) {
      if (!event || typeof event.id !== 'string' || !event.id) {
        throw new Error('Legacy events contain an invalid event ID; fix the local records before migration.');
      }
      if (seenEventIds.has(event.id)) continue;
      seenEventIds.add(event.id);
      eventRows.push({
        id: event.id,
        status: event.status === 'CLOSED' ? 'CLOSED' : 'OPEN',
        featured: Boolean(event.featured),
        organizer_id: event.organizerId || auth.id,
        date_iso: event.dateISO || null,
        event_date: event.eventDate || event.dateISO || null,
        campaign_type: event.campaignType || (event.type === 'run' ? 'hackathon' : null),
        application_deadline: event.applicationDeadline || null,
        capacity: event.capacity ?? null,
        location: event.location || event.venue || null,
        city: event.city || null,
        category: event.category || null,
        banner_url: event.bannerUrl || event.posterUrl || null,
        custom_sections: Array.isArray(event.customSections) ? event.customSections : [],
        enabled_modules: event.enabledModules && typeof event.enabledModules === 'object'
          ? event.enabledModules
          : {},
        pass_mode: event.passMode || (event.campaignType === 'recruitment' ? 'digital_badge' : 'qr_entry'),
        cta_label: event.ctaLabel || 'Apply Now',
        applicant_count: 0,
        payload: event,
      });
    }

    for (let index = 0; index < eventRows.length; index += 100) {
      const { error } = await client.from('events').insert(eventRows.slice(index, index + 100));
      throwOnSupabaseError(error);
    }

    const eventById = new Map(legacyEvents.map((event) => [event.id, event]));
    const seenPassIds = new Set(existingPassIds);
    const applicationRows = [];
    for (const application of legacyApplications) {
      if (!application || typeof application.passId !== 'string' || !application.passId) {
        throw new Error('Legacy applications contain an invalid pass ID; fix the local records before migration.');
      }
      if (seenPassIds.has(application.passId)) continue;
      seenPassIds.add(application.passId);

      const tgId = Number(application.tgId);
      if (tgId === 999999999) {
        console.warn(`Guest preview pass ${application.passId} was not imported.`);
        continue;
      }
      if (!Number.isSafeInteger(tgId) || tgId <= 0) {
        throw new Error(`Legacy pass ${application.passId} has an invalid Telegram ID.`);
      }
      const event = eventById.get(application.eventId);
      const organizerId = application.organizerId || event?.organizerId || auth.id;
      applicationRows.push({
        pass_id: application.passId,
        pass_code: null,
        tg_id: tgId,
        event_id: application.eventId,
        organizer_id: organizerId,
        status: application.status === 'REJECTED' ? 'REJECTED' : 'PENDING',
        checked_in: false,
        checked_in_at: null,
        payload: { ...application, passCode: null, tgId, organizerId },
      });
    }

    for (let index = 0; index < applicationRows.length; index += 100) {
      const { error } = await client
        .from('applications')
        .insert(applicationRows.slice(index, index + 100));
      throwOnSupabaseError(error);
    }

    try {
      localStorage.setItem(
        LEGACY_MIGRATION_KEY,
        JSON.stringify({ completedAt: new Date().toISOString() })
      );
    } catch (error) {
      throw new Error(`Legacy data migrated, but the migration marker could not be saved: ${error.message}`);
    }
  }

  async function initializeAdminData(auth) {
    const resolvedAuth = auth || await window.KuriAdminAuth?.checkAdminAuth?.();
    if (!resolvedAuth?.authenticated) {
      throw new Error('Organizer sign-in session is missing or expired.');
    }
    const client = requireSupabase();
    await migrateLegacyLocalData(client, resolvedAuth);
    let eventQuery = client
      .from('events')
      .select('id,status,featured,organizer_id,date_iso,event_date,campaign_type,application_deadline,capacity,location,city,category,banner_url,custom_sections,enabled_modules,priority_config,pass_mode,cta_label,applicant_count,payload,created_at')
      .order('created_at', { ascending: false });
    let applicationQuery = client
      .from('applications')
      .select('pass_id,pass_code,tg_id,event_id,organizer_id,status,checked_in,checked_in_at,created_at,payload')
      .order('created_at', { ascending: false });

    if (resolvedAuth.role === 'DOOR_STAFF') {
      eventQuery = eventQuery.eq('status', 'OPEN');
      applicationQuery = applicationQuery.in('status', ['APPROVED', 'CHECKED_IN']);
    } else if (resolvedAuth.role !== 'SUPER_ADMIN') {
      eventQuery = eventQuery.eq('organizer_id', resolvedAuth.id);
      applicationQuery = applicationQuery.eq('organizer_id', resolvedAuth.id);
    }

    const [eventsResult, applicationsResult] = await Promise.all([eventQuery, applicationQuery]);
    throwOnSupabaseError(eventsResult.error);
    throwOnSupabaseError(applicationsResult.error);

    cacheEvents((eventsResult.data || []).map(mapEventRow));
    cacheApplications((applicationsResult.data || []).map(mapApplicationRow));

    if (resolvedAuth.role === 'SUPER_ADMIN') {
      const { data, error } = await client
        .from('profiles')
        .select('id,email,full_name,org_name,telegram_id,role,status,created_at')
        .in('role', ['ORGANIZER', 'DOOR_STAFF'])
        .order('created_at', { ascending: false });
      throwOnSupabaseError(error);
      const organizers = (data || []).map((profile) => ({
        id: profile.id,
        email: profile.email,
        name: profile.full_name,
        orgName: profile.org_name,
        tgId: profile.telegram_id,
        role: profile.role,
        status: profile.status,
        createdAt: profile.created_at,
      }));
      writeJson(STORAGE_KEYS.ORGANIZERS, organizers);

      const { data: galleryRows, error: galleryError } = await client
        .from('social_proof_gallery')
        .select('id,image_url,image_path,caption,event_label,sort_order,created_at')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false });
      if (!galleryError) {
        cacheGallery(galleryRows || []);
      }
    }
  }

  function clearAdminCache() {
    const publicEvents = getEvents().filter((event) => ['OPEN', 'CLOSED'].includes(event.status));
    try {
      localStorage.removeItem(STORAGE_KEYS.APPLICATIONS);
      localStorage.removeItem(STORAGE_KEYS.ORGANIZERS);
    } catch (error) {
      throw new Error(`Could not clear private admin data from this browser: ${error.message}`);
    }
    APPLICATIONS_DATA = [];
    cacheEvents(publicEvents);
  }

  // Hydrate initial arrays
  getEvents();
  getApplications();

  async function getEventPriorityMembers(eventId) {
    const { data, error } = await requireSupabase()
      .from('event_priority_members')
      .select('id,event_id,identifier_type,identifier_normalized,display_label,created_at')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false });
    throwOnSupabaseError(error);
    return data || [];
  }

  async function saveEventPriorityMembers(eventId, entries, appendMode = false) {
    const { data, error } = await requireSupabase().rpc('replace_event_priority_members', {
      target_event_id: eventId,
      entries: Array.isArray(entries) ? entries : [],
      append_mode: Boolean(appendMode),
    });
    throwOnSupabaseError(error);
    return data || {};
  }

  async function removeEventPriorityMember(memberId) {
    const { error } = await requireSupabase()
      .from('event_priority_members')
      .delete()
      .eq('id', memberId);
    throwOnSupabaseError(error);
  }

  async function reconcileEventPriorityMatches(eventId) {
    const { data, error } = await requireSupabase().rpc('reconcile_event_priority_matches', {
      target_event_id: eventId,
    });
    throwOnSupabaseError(error);
    return data || {};
  }

  async function addSocialProofItem({ file, caption = '', eventLabel = '', userId = null }) {
    const extension = EVENT_POSTER_EXTENSIONS[file?.type];
    if (!extension) throw new Error('Choose a JPG, PNG, or WebP image.');
    if (file.size > MAX_EVENT_POSTER_SIZE) throw new Error('Gallery images must be 5 MB or smaller.');

    const client = requireSupabase();
    const path = `gallery/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
    const { data: uploadData, error: uploadError } = await client
      .storage.from(GALLERY_BUCKET)
      .upload(path, file, { cacheControl: '3600', upsert: false });
    throwOnSupabaseError(uploadError);

    const { data: urlData } = client.storage.from(GALLERY_BUCKET).getPublicUrl(uploadData.path);
    const { data: row, error: insertError } = await client
      .from('social_proof_gallery')
      .insert({
        image_url: urlData.publicUrl,
        image_path: uploadData.path,
        caption: String(caption || '').trim() || null,
        event_label: String(eventLabel || '').trim() || null,
        created_by: userId || null,
      })
      .select('id,image_url,image_path,caption,event_label,sort_order,created_at')
      .single();
    if (insertError) {
      await client.storage.from(GALLERY_BUCKET).remove([uploadData.path]).catch(() => {});
      throwOnSupabaseError(insertError);
    }
    const next = [row, ...getSocialProofGallery()];
    cacheGallery(next);
    return row;
  }

  async function updateSocialProofItem(id, { eventLabel = '', caption = '' }) {
    const client = requireSupabase();
    const { data: row, error } = await client
      .from('social_proof_gallery')
      .update({
        event_label: String(eventLabel || '').trim() || null,
        caption: String(caption || '').trim() || null,
      })
      .eq('id', id)
      .select('id,image_url,image_path,caption,event_label,sort_order,created_at')
      .single();
    throwOnSupabaseError(error);
    cacheGallery(getSocialProofGallery().map((entry) => (entry.id === id ? row : entry)));
    return row;
  }

  async function deleteSocialProofItem(item) {
    if (!item?.id) return;
    const client = requireSupabase();
    const { error } = await client
      .from('social_proof_gallery')
      .delete()
      .eq('id', item.id);
    throwOnSupabaseError(error);
    if (item.image_path) {
      await client.storage.from(GALLERY_BUCKET).remove([item.image_path]).catch(() => {});
    }
    cacheGallery(getSocialProofGallery().filter((entry) => entry.id !== item.id));
  }

  async function checkEventPriorityMembership(eventId, identifier) {
    return callApplicantApi('priority.check', { eventId, identifier });
  }

  window.KuriNewData = {
    STORAGE_KEYS,
    EVENTS_DATA,
    APPLICATIONS_DATA,
    initializePublicData,
    initializeMiniAppData,
    initializeAdminData,
    clearAdminCache,
    getEvents,
    saveEvent,
    uploadEventPoster,
    deleteEventPoster,
    deleteEvent,
    toggleEventStatus,
    toggleEventFeatured,
    getOrganizers,
    saveOrganizer,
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
  };
})();
