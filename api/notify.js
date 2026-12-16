const APP_URL = "https://kuri-beta.vercel.app";
const PASS_CODE_PATTERN = /^KURI-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

function respond(res, status, body) {
  return res.status(status).json(body);
}

async function readJson(response, message) {
  if (!response.ok) {
    throw new Error(`${message} (HTTP ${response.status}).`);
  }
  return response.json();
}

async function getSupabaseRow(projectUrl, serviceKey, table, filters, select) {
  const params = new URLSearchParams({ select, ...filters, limit: "1" });
  const response = await fetch(`${projectUrl}/rest/v1/${table}?${params}`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
  });
  const rows = await readJson(response, `Supabase ${table} lookup failed`);
  if (!Array.isArray(rows)) {
    throw new Error(`Supabase ${table} lookup returned an invalid response.`);
  }
  return rows[0] || null;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return respond(res, 405, { error: "Method not allowed." });
  }

  const projectUrl = (process.env.SUPABASE_URL || "https://dkoyjkxjpblburnjjopz.supabase.co")
    .replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SECRET_KEY
    || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const botToken = (process.env.BOT_TOKEN || "").trim();
  if (!serviceKey || !botToken) {
    console.error("[notify] Supabase or Telegram server configuration is missing.");
    return respond(res, 500, { error: "Pass notifications are not configured." });
  }

  const authorization = req.headers?.authorization || "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return respond(res, 401, { error: "Organizer sign-in is required." });
  }

  const passId = req.body?.passId;
  if (typeof passId !== "string" || !passId.trim() || passId.length > 100) {
    return respond(res, 400, { error: "A valid application ID is required." });
  }

  try {
    const userResponse = await fetch(`${projectUrl}/auth/v1/user`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (userResponse.status === 401 || userResponse.status === 403) {
      return respond(res, 401, { error: "Organizer sign-in is invalid or expired." });
    }
    const user = await readJson(userResponse, "Organizer authentication failed");
    if (!user?.id) return respond(res, 401, { error: "Organizer sign-in is invalid." });

    const profile = await getSupabaseRow(
      projectUrl,
      serviceKey,
      "profiles",
      { id: `eq.${user.id}` },
      "id,role,status",
    );
    if (!profile || profile.status !== "APPROVED"
        || !["SUPER_ADMIN", "ORGANIZER"].includes(profile.role)) {
      return respond(res, 403, { error: "An approved organizer account is required." });
    }

    const application = await getSupabaseRow(
      projectUrl,
      serviceKey,
      "applications",
      { pass_id: `eq.${passId.trim()}` },
      "pass_id,pass_code,tg_id,event_id,organizer_id,status,payload",
    );
    if (!application) return respond(res, 404, { error: "Application not found." });
    if (profile.role !== "SUPER_ADMIN" && application.organizer_id !== profile.id) {
      return respond(res, 403, { error: "You cannot notify applicants for this event." });
    }
    if (!["APPROVED", "REJECTED", "PENDING"].includes(application.status)) {
      return respond(res, 409, { error: "Only pending, approved, or rejected applications can be notified." });
    }

    const payload = application.payload && typeof application.payload === "object"
      ? application.payload
      : {};
    const event = await getSupabaseRow(
      projectUrl,
      serviceKey,
      "events",
      { id: `eq.${application.event_id}` },
      "id,campaign_type,pass_mode,payload",
    );
    const eventPayload = event?.payload && typeof event.payload === "object"
      ? event.payload
      : {};
    const passMode = event?.pass_mode || payload.passMode || "qr_entry";
    const campaignType = event?.campaign_type || payload.campaignType || "event";
    const hasValidPassCode = typeof application.pass_code === "string"
      && PASS_CODE_PATTERN.test(application.pass_code);
    if (application.status === "APPROVED"
        && (passMode === "status_only" ? application.pass_code !== null : !hasValidPassCode)) {
      return respond(res, 409, {
        error: passMode === "status_only"
          ? "Status-only approvals must not have a pass code."
          : "Only an approved application with an unlocked pass can be notified.",
      });
    }
    const eventTitle = typeof payload.eventTitle === "string" && payload.eventTitle.trim()
      ? payload.eventTitle.trim()
      : "your event";
    const isRecruitment = campaignType === "recruitment";
    const title = typeof eventPayload.title === "string" && eventPayload.title.trim()
      ? eventPayload.title.trim()
      : eventTitle;
    const message = application.status === "APPROVED"
      ? (passMode === "status_only"
        ? `Your application for ${title} has been approved. Open Kuri to view your updated application status.`
        : passMode === "digital_badge"
          ? `Your application for ${title} has been approved. Your official acceptance credential is now available.\nCredential ID: ${application.pass_code}`
          : `Your application for ${title} has been approved. Your QR entry pass is now unlocked.\nPass code: ${application.pass_code}`)
      : application.status === "PENDING"
        ? `Update on your application for ${title}: your status has been moved back to Under Review by the organizer.`
        : `Update on your application for ${title}: your application was not approved at this time.`;
    const buttonText = application.status === "APPROVED"
      ? (passMode === "status_only"
        ? "View Application Status"
        : passMode === "digital_badge" || isRecruitment
          ? "View Acceptance Credential"
          : "View My QR Pass")
      : "View Application Status";
    const telegramResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: application.tg_id,
          text: message,
          reply_markup: {
            inline_keyboard: [[{
              text: buttonText,
              web_app: { url: `${APP_URL}/app.html?startapp=mypass` },
            }]],
          },
        }),
      },
    );
    const telegramResult = await readJson(telegramResponse, "Telegram notification failed");
    if (telegramResult?.ok !== true) {
      throw new Error("Telegram did not accept the pass notification.");
    }
    return respond(res, 200, { ok: true });
  } catch (error) {
    console.error("[notify] Could not send approval notification:", error.message);
    return respond(res, 502, { error: error.message || "Could not notify the applicant." });
  }
};
