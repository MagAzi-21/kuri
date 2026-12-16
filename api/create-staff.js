function respond(res, status, body) {
  return res.status(status).json(body);
}

async function readJson(response, message) {
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data?.msg || data?.message || data?.error_description || data?.error || `HTTP ${response.status}`;
    throw new Error(`${message}: ${detail}`);
  }
  return data;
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
  if (!serviceKey) {
    console.error("[create-staff] Supabase service key is missing.");
    return respond(res, 500, { error: "Server configuration is incomplete." });
  }

  const authorization = req.headers?.authorization || "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return respond(res, 401, { error: "Super Admin sign-in is required." });
  }

  const name = String(req.body?.name || "").trim();
  const orgName = String(req.body?.orgName || "").trim() || "Kuri Door Team";
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const tgIdRaw = String(req.body?.tgId || "").trim();
  const role = String(req.body?.role || "DOOR_STAFF").trim().toUpperCase();

  if (!name || !email || !password) {
    return respond(res, 400, { error: "Name, email, and password are required." });
  }
  if (!["DOOR_STAFF", "ORGANIZER"].includes(role)) {
    return respond(res, 400, { error: "Role must be DOOR_STAFF or ORGANIZER." });
  }
  if (password.length < 8) {
    return respond(res, 400, { error: "Password must be at least 8 characters." });
  }
  if (tgIdRaw && !/^\d+$/.test(tgIdRaw)) {
    return respond(res, 400, { error: "Telegram User ID must be numeric." });
  }

  try {
    const userResponse = await fetch(`${projectUrl}/auth/v1/user`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (userResponse.status === 401 || userResponse.status === 403) {
      return respond(res, 401, { error: "Admin sign-in is invalid or expired." });
    }
    const caller = await readJson(userResponse, "Admin authentication failed");
    if (!caller?.id) {
      return respond(res, 401, { error: "Admin sign-in is invalid." });
    }

    const callerProfile = await getSupabaseRow(
      projectUrl,
      serviceKey,
      "profiles",
      { id: `eq.${caller.id}` },
      "id,role,status",
    );
    if (!callerProfile || callerProfile.status !== "APPROVED" || String(callerProfile.role || "").toUpperCase() !== "SUPER_ADMIN") {
      return respond(res, 403, { error: "Only Super Admins can create staff accounts." });
    }

    const createUserResponse = await fetch(`${projectUrl}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: name,
          org_name: orgName,
          telegram_id: tgIdRaw || null,
        },
      }),
    });
    const createdUser = await readJson(createUserResponse, "Could not create auth account");
    if (!createdUser?.id) {
      throw new Error("Supabase did not return a user ID.");
    }

    const profileUpdateResponse = await fetch(
      `${projectUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(createdUser.id)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          full_name: name,
          org_name: orgName,
          telegram_id: tgIdRaw ? Number(tgIdRaw) : null,
          role,
          status: "APPROVED",
        }),
      },
    );
    const updatedProfiles = await readJson(profileUpdateResponse, "Account created, but profile update failed");
    const profile = Array.isArray(updatedProfiles) ? updatedProfiles[0] : null;

    return respond(res, 200, {
      ok: true,
      profile: profile || {
        id: createdUser.id,
        email,
        full_name: name,
        org_name: orgName,
        telegram_id: tgIdRaw ? Number(tgIdRaw) : null,
        role,
        status: "APPROVED",
      },
    });
  } catch (error) {
    console.error("[create-staff] Failed:", error);
    return respond(res, 500, { error: error.message || "Could not create the staff account." });
  }
};
