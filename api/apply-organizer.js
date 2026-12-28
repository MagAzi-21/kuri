function respond(res, status, body) {
  return res.status(status).json(body);
}

async function readJson(response, message) {
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data?.msg || data?.message || data?.error_description || data?.error || `HTTP ${response.status}`;
    const err = new Error(`${message}: ${detail}`);
    err.status = response.status;
    err.detail = detail;
    throw err;
  }
  return data;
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
    console.error("[apply-organizer] Supabase service key is missing.");
    return respond(res, 500, { error: "Server configuration is incomplete." });
  }

  const name = String(req.body?.name || "").trim();
  const orgName = String(req.body?.orgName || "").trim();
  const tgId = String(req.body?.tgId || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  if (!name || !orgName || !tgId || !email || !password) {
    return respond(res, 400, { error: "All fields are required." });
  }
  if (!/^\d+$/.test(tgId)) {
    return respond(res, 400, { error: "Telegram User ID must be numeric." });
  }
  if (password.length < 8) {
    return respond(res, 400, { error: "Password must be at least 8 characters." });
  }

  try {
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
          telegram_id: tgId,
        },
      }),
    });
    const createdUser = await readJson(createUserResponse, "Could not submit organizer application");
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
          telegram_id: Number(tgId),
          role: "ORGANIZER",
          status: "PENDING",
        }),
      },
    );
    await readJson(profileUpdateResponse, "Application created, but profile initialization failed");

    return respond(res, 200, {
      ok: true,
      organizer: {
        id: createdUser.id,
        name,
        orgName,
        email,
        status: "PENDING",
      },
    });
  } catch (error) {
    console.error("[apply-organizer] Failed:", error);
    const detail = String(error?.detail || error?.message || "");
    if (/already been registered|already exists/i.test(detail)) {
      return respond(res, 409, {
        error: "An account with this email already exists. Switch to Sign In or contact the Super Admin.",
      });
    }
    return respond(res, error?.status && error.status < 500 ? error.status : 500, {
      error: error.message || "Could not submit the organizer application.",
    });
  }
};
