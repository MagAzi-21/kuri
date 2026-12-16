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
  if (!serviceKey) {
    console.error("[remove-application] Supabase service key is missing.");
    return respond(res, 500, { error: "Server configuration is incomplete." });
  }

  const authorization = req.headers?.authorization || "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return respond(res, 401, { error: "Super Admin sign-in is required." });
  }

  const applicationId = req.body?.applicationId;
  if (typeof applicationId !== "string" || !applicationId.trim() || applicationId.length > 100) {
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
      return respond(res, 401, { error: "Admin sign-in is invalid or expired." });
    }
    const user = await readJson(userResponse, "Admin authentication failed");
    if (!user?.id) {
      return respond(res, 401, { error: "Admin sign-in is invalid." });
    }

    const profile = await getSupabaseRow(
      projectUrl,
      serviceKey,
      "profiles",
      { id: `eq.${user.id}` },
      "id,role,status",
    );
    const normalizedRole = String(profile?.role || "").toUpperCase();
    if (!profile || profile.status !== "APPROVED" || normalizedRole !== "SUPER_ADMIN") {
      return respond(res, 403, { error: "Only Super Admins can remove applications." });
    }

    const params = new URLSearchParams({
      pass_id: `eq.${applicationId.trim()}`,
      select: "pass_id,event_id,tg_id,status",
    });
    const deleteResponse = await fetch(`${projectUrl}/rest/v1/applications?${params}`, {
      method: "DELETE",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: "return=representation",
      },
    });
    const deletedRows = await readJson(deleteResponse, "Could not remove application");
    if (!Array.isArray(deletedRows) || deletedRows.length === 0) {
      return respond(res, 404, { error: "Application was not found." });
    }

    return respond(res, 200, {
      ok: true,
      removed: deletedRows[0],
    });
  } catch (error) {
    console.error("[remove-application] Failed:", error);
    return respond(res, 500, { error: error.message || "Could not remove the application." });
  }
};
