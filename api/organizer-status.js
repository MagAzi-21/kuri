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
    console.error("[organizer-status] Supabase service key is missing.");
    return respond(res, 500, { error: "Server configuration is incomplete." });
  }

  const authorization = req.headers?.authorization || "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return respond(res, 401, { error: "Super Admin sign-in is required." });
  }

  const orgId = String(req.body?.orgId || "").trim();
  const status = String(req.body?.status || "").trim().toUpperCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orgId)) {
    return respond(res, 400, { error: "A valid organizer account ID is required." });
  }
  if (!["PENDING", "APPROVED", "SUSPENDED"].includes(status)) {
    return respond(res, 400, { error: "Invalid organizer status." });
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
      return respond(res, 403, { error: "Only Super Admins may update organizer status." });
    }

    const profileParams = new URLSearchParams({
      id: `eq.${orgId}`,
      role: "in.(ORGANIZER,DOOR_STAFF)",
      select: "id,email,full_name,org_name,telegram_id,role,status",
    });
    const updateProfileResponse = await fetch(`${projectUrl}/rest/v1/profiles?${profileParams}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: "return=representation",
      },
      body: JSON.stringify({ status }),
    });
    const updatedProfiles = await readJson(updateProfileResponse, "Could not update organizer status");
    if (!Array.isArray(updatedProfiles) || updatedProfiles.length === 0) {
      return respond(res, 404, { error: "Staff account not found." });
    }

    if (status === "APPROVED") {
      const confirmResponse = await fetch(
        `${projectUrl}/auth/v1/admin/users/${encodeURIComponent(orgId)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
          body: JSON.stringify({ email_confirm: true }),
        },
      );
      await readJson(confirmResponse, "Organizer approved, but auth confirmation failed");
    }

    return respond(res, 200, {
      ok: true,
      profile: updatedProfiles[0],
    });
  } catch (error) {
    console.error("[organizer-status] Failed:", error);
    return respond(res, 500, { error: error.message || "Could not update organizer status." });
  }
};
