function respond(res, status, body) {
  return res.status(status).json(body);
}

async function readJson(response, message) {
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data?.msg || data?.message || data?.error?.message || data?.error_description || data?.error || `HTTP ${response.status}`;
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

function buildQuestionLabelMap(eventPayload) {
  const map = new Map();
  const lists = [
    eventPayload?.customFormQuestions,
    eventPayload?.customQuestions,
  ];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const q of list) {
      if (!q?.id) continue;
      const label = String(q.label || q.title || q.question || q.id).trim();
      if (label) map.set(String(q.id), label.slice(0, 120));
    }
  }
  return map;
}

function summarizeAnswers(answers, questionLabels) {
  if (!answers || typeof answers !== "object") return {};
  const out = {};
  for (const [k, v] of Object.entries(answers)) {
    if (v === null || v === undefined || v === "") continue;
    const label = questionLabels?.get(String(k)) || String(k).slice(0, 60);
    out[label] = Array.isArray(v)
      ? v.map((item) => String(item).slice(0, 120))
      : String(v).slice(0, 300);
  }
  return out;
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
    console.error("[score-applicants] Supabase service key is missing.");
    return respond(res, 500, { error: "Server configuration is incomplete." });
  }

  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!geminiKey) {
    return respond(res, 500, {
      error: "GEMINI_API_KEY is not configured on Vercel yet. Add it in Project Settings -> Environment Variables.",
    });
  }

  const authorization = req.headers?.authorization || "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return respond(res, 401, { error: "Organizer or Super Admin sign-in is required." });
  }

  const eventId = String(req.body?.eventId || "").trim();
  const criteria = String(req.body?.criteria || "").trim().slice(0, 600);
  const rawPassIds = Array.isArray(req.body?.passIds)
    ? req.body.passIds.map((id) => String(id || "").trim()).filter(Boolean).slice(0, 25)
    : [];

  try {
    const userResponse = await fetch(`${projectUrl}/auth/v1/user`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (userResponse.status === 401 || userResponse.status === 403) {
      return respond(res, 401, { error: "Sign-in session is invalid or expired." });
    }
    const caller = await readJson(userResponse, "Authentication failed");
    if (!caller?.id) {
      return respond(res, 401, { error: "Sign-in session is invalid." });
    }

    const callerProfile = await getSupabaseRow(
      projectUrl,
      serviceKey,
      "profiles",
      { id: `eq.${caller.id}` },
      "id,role,status",
    );
    const role = String(callerProfile?.role || "").toUpperCase();
    if (!callerProfile || callerProfile.status !== "APPROVED" || !["SUPER_ADMIN", "ORGANIZER"].includes(role)) {
      return respond(res, 403, { error: "An approved Organizer or Super Admin account is required." });
    }

    const appParams = new URLSearchParams({
      select: "pass_id,event_id,organizer_id,status,payload",
      order: "created_at.desc",
      limit: "25",
    });
    if (role === "ORGANIZER") {
      appParams.set("organizer_id", `eq.${caller.id}`);
    }
    if (eventId && eventId !== "ALL") {
      appParams.set("event_id", `eq.${eventId}`);
    }
    if (rawPassIds.length > 0) {
      const escaped = rawPassIds.map((id) => `"${id.replace(/"/g, "")}"`).join(",");
      appParams.set("pass_id", `in.(${escaped})`);
    } else {
      appParams.set("status", "eq.PENDING");
    }

    const appsResponse = await fetch(`${projectUrl}/rest/v1/applications?${appParams}`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    });
    const applications = await readJson(appsResponse, "Could not load applications");
    if (!Array.isArray(applications) || applications.length === 0) {
      return respond(res, 200, { ok: true, scoredCount: 0, results: [] });
    }

    const uniqueEventIds = [...new Set(applications.map((a) => a.event_id).filter(Boolean))];
    const eventMap = new Map();
    if (uniqueEventIds.length > 0) {
      const escapedEv = uniqueEventIds.map((id) => `"${String(id).replace(/"/g, "")}"`).join(",");
      const evParams = new URLSearchParams({
        select: "id,campaign_type,category,location,payload",
        id: `in.(${escapedEv})`,
      });
      const evResponse = await fetch(`${projectUrl}/rest/v1/events?${evParams}`, {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      });
      const events = await readJson(evResponse, "Could not load event context");
      if (Array.isArray(events)) {
        for (const ev of events) {
          eventMap.set(ev.id, {
            id: ev.id,
            title: ev.payload?.title || ev.id,
            campaignType: ev.campaign_type || "event",
            category: ev.category || "",
            location: ev.location || "",
            description: String(ev.payload?.description || "").slice(0, 400),
            questionLabels: buildQuestionLabelMap(ev.payload),
          });
        }
      }
    }

    const candidates = applications.map((row) => {
      const p = row.payload && typeof row.payload === "object" ? row.payload : {};
      const ev = eventMap.get(row.event_id) || {};
      return {
        passId: row.pass_id,
        eventTitle: ev.title || p.eventTitle || row.event_id,
        eventType: ev.campaignType || "event",
        eventDescription: ev.description || "",
        attendeeName: String(p.attendeeName || "").slice(0, 80),
        role: String(p.role || "").slice(0, 80),
        organization: String(p.organization || "").slice(0, 100),
        github: String(p.github || "").slice(0, 160),
        pitch: String(p.pitch || "").slice(0, 500),
        priorityMatched: Boolean(p.priorityMatched),
        answers: summarizeAnswers(p.answers, ev.questionLabels),
      };
    });

    const promptText = [
      "You are an objective event application reviewer for Kuri Creatives & Events.",
      "Score each applicant across the FULL 0 to 100 scale based on their relevance, effort, clarity, and fit for the event.",
      "Use the full range decisively — do NOT cluster everyone around 50:",
      "- 80-100 (STRONG): Clear, specific, high-effort answers/pitch matching the event and criteria.",
      "- 55-79 (GOOD): Relevant and decent effort, though missing some depth or specifics.",
      "- 25-54 (WEAK): Generic, vague, or minimal effort.",
      "- 0-24 (WEAK): Empty, spam, gibberish, off-topic, or zero-effort answers.",
      criteria
        ? `Organizer scoring criteria (prioritize this): ${criteria}`
        : "No custom criteria provided; evaluate based on the event title/description, completeness, and quality of pitch/answers.",
      "Return one result per passId in the JSON schema:",
      "- score: integer 0..100",
      "- fit: 'STRONG' (80-100), 'GOOD' (55-79), or 'WEAK' (0-54)",
      "- summary: concise 1-sentence reason (max 140 chars), grounded only in the applicant's submitted fields.",
      "",
      `Applicants JSON:\n${JSON.stringify(candidates)}`,
    ].join("\n");

    const models = [
      "gemini-3.5-flash-lite",
      "gemini-flash-lite-latest",
      "gemini-flash-latest",
    ];
    let geminiData = null;
    let lastError = null;

    for (const model of models) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const geminiResponse = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": geminiKey,
            },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: promptText }] }],
              generationConfig: {
                temperature: 0.2,
                responseMimeType: "application/json",
                responseSchema: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      passId: { type: "STRING" },
                      score: { type: "INTEGER" },
                      fit: { type: "STRING", enum: ["STRONG", "GOOD", "WEAK"] },
                      summary: { type: "STRING" },
                    },
                    required: ["passId", "score", "fit", "summary"],
                  },
                },
              },
            }),
          },
        );

        if (geminiResponse.ok) {
          geminiData = await geminiResponse.json();
          break;
        }

        const errBody = await geminiResponse.json().catch(() => null);
        const detail = errBody?.error?.message || errBody?.message || `HTTP ${geminiResponse.status}`;
        lastError = new Error(`Gemini scoring failed (${model}): ${detail}`);

        const isTransient = geminiResponse.status === 429 || geminiResponse.status === 503 || /high demand|unavailable|overloaded/i.test(detail);
        if (!isTransient) break;
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 900));
        }
      }
      if (geminiData) break;
    }

    if (!geminiData) {
      throw lastError || new Error("Gemini scoring failed.");
    }
    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    let parsedScores;
    try {
      parsedScores = JSON.parse(rawText);
    } catch {
      throw new Error("Gemini returned invalid JSON for applicant scores.");
    }
    if (!Array.isArray(parsedScores)) {
      throw new Error("Gemini did not return an array of scores.");
    }

    const scoreByPassId = new Map();
    for (const item of parsedScores) {
      const id = String(item?.passId || "").trim();
      if (!id) continue;
      const numericScore = Math.max(0, Math.min(100, Math.round(Number(item?.score) || 0)));
      const fit = ["STRONG", "GOOD", "WEAK"].includes(String(item?.fit || "").toUpperCase())
        ? String(item.fit).toUpperCase()
        : numericScore >= 80 ? "STRONG" : numericScore >= 55 ? "GOOD" : "WEAK";
      const summary = String(item?.summary || "").trim().slice(0, 160);
      scoreByPassId.set(id, { score: numericScore, fit, summary });
    }

    const scoredAt = new Date().toISOString();
    const results = [];

    for (const app of applications) {
      const scored = scoreByPassId.get(app.pass_id);
      if (!scored) continue;
      const existingPayload = app.payload && typeof app.payload === "object" ? app.payload : {};
      const nextPayload = {
        ...existingPayload,
        aiScore: scored.score,
        aiFit: scored.fit,
        aiSummary: scored.summary,
        aiScoredAt: scoredAt,
      };

      const patchParams = new URLSearchParams({ pass_id: `eq.${app.pass_id}` });
      const patchResponse = await fetch(`${projectUrl}/rest/v1/applications?${patchParams}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ payload: nextPayload }),
      });
      await readJson(patchResponse, `Could not save AI score for ${app.pass_id}`);

      results.push({
        passId: app.pass_id,
        aiScore: scored.score,
        aiFit: scored.fit,
        aiSummary: scored.summary,
        aiScoredAt: scoredAt,
      });
    }

    return respond(res, 200, {
      ok: true,
      scoredCount: results.length,
      results,
    });
  } catch (error) {
    console.error("[score-applicants] Failed:", error);
    return respond(res, 500, { error: error.message || "Could not score applicants." });
  }
};
