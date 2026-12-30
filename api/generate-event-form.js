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

const ALLOWED_FIELD_TYPES = new Set([
  "short_text",
  "long_text",
  "select",
  "multi_select",
  "number",
  "url",
  "file_link",
  "file_upload",
]);

const ALLOWED_PASS_MODES = new Set(["qr_entry", "digital_badge", "status_only"]);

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
    console.error("[generate-event-form] Supabase service key is missing.");
    return respond(res, 500, { error: "Server configuration is incomplete." });
  }

  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!geminiKey) {
    return respond(res, 500, {
      error: "GEMINI_API_KEY is not configured on Vercel yet.",
    });
  }

  const authorization = req.headers?.authorization || "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return respond(res, 401, { error: "Organizer or Super Admin sign-in is required." });
  }

  const prompt = String(req.body?.prompt || "").trim().slice(0, 1200);
  if (!prompt) {
    return respond(res, 400, { error: "Describe the event or form you want to build." });
  }
  const existingDraft = req.body?.existingDraft && typeof req.body.existingDraft === "object"
    ? req.body.existingDraft
    : null;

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

    const nowEat = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
    const promptLines = [
      "You are Kuri AI, an intelligent Event & Application Form Builder for Kuri Creatives & Events.",
      `Current local date/time in EAT (UTC+3): ${nowEat}.`,
      "Based on the organizer's prompt, generate a complete, ready-to-review event draft, schedule/deadline (if mentioned), custom info sections, application form questions, and an AI scoring criteria rubric.",
      "Rules:",
      "- title: crisp, clear event or opportunity title (max 100 chars).",
      "- badgeText: short label like 'Event', 'Workshop', 'Hackathon', 'Core Team', or 'Showcase'.",
      "- category: short category like 'Tech & Cloud', 'Design', 'Community', or 'Business'.",
      "- overview: concise 2-3 sentence introduction for applicants.",
      "- ctaLabel: short action button label like 'Register Now', 'Apply Now', or 'Submit Pitch'.",
      "- passMode: 'qr_entry' for in-person events/workshops/hackathons, 'digital_badge' for core team/cohort/membership, 'status_only' for simple approvals.",
      "- capacity: positive integer if mentioned or sensible (e.g. 60, 100), or 0 if unlimited/unspecified.",
      "- eventDate: if the prompt mentions an event/meeting date or time, return 'YYYY-MM-DDTHH:mm' in EAT (UTC+3); otherwise return ''.",
      "- applicationDeadline: if the prompt mentions a submission deadline (e.g. 'today at 1:15 PM EAT', 'in 2 hours', 'Friday 5 PM'), return 'YYYY-MM-DDTHH:mm' in EAT (UTC+3) using the current EAT date/time above; otherwise return ''.",
      "- customSections: 2 to 3 helpful info sections (e.g. 'Who Should Apply', 'What You Will Gain', 'Requirements'). Use format 'bullets' (one bullet per line in content, no leading bullet symbols) or 'paragraph'.",
      "- customFormQuestions: 4 to 7 tailored questions. Do NOT duplicate basic profile fields (Full Name, Telegram Handle, Phone, Organization, GitHub, and Short Pitch are already built into the form unless extra detail is needed). Choose smart field types from: 'short_text', 'long_text', 'select', 'multi_select', 'number', 'url', 'file_upload'. Include 3-6 options whenever type is 'select' or 'multi_select'. Use 'file_upload' if CV/resume/portfolio/deck upload makes sense.",
      "- aiScoringCriteria: concise rubric (max 450 chars) explaining what makes an applicant STRONG (80-100), GOOD (55-79), or WEAK (0-54) for this specific form.",
      "",
      `Organizer Prompt: ${prompt}`,
    ];

    if (existingDraft && (existingDraft.title || (Array.isArray(existingDraft.customFormQuestions) && existingDraft.customFormQuestions.length))) {
      promptLines.push(
        "",
        `Existing Draft (refine or expand upon this if the organizer asked to update/add to it): ${JSON.stringify(existingDraft).slice(0, 2000)}`,
      );
    }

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
              contents: [{ role: "user", parts: [{ text: promptLines.join("\n") }] }],
              generationConfig: {
                temperature: 0.4,
                responseMimeType: "application/json",
                responseSchema: {
                  type: "OBJECT",
                  properties: {
                    title: { type: "STRING" },
                    badgeText: { type: "STRING" },
                    category: { type: "STRING" },
                    overview: { type: "STRING" },
                    ctaLabel: { type: "STRING" },
                    passMode: { type: "STRING", enum: ["qr_entry", "digital_badge", "status_only"] },
                    capacity: { type: "INTEGER" },
                    eventDate: { type: "STRING" },
                    applicationDeadline: { type: "STRING" },
                    customSections: {
                      type: "ARRAY",
                      items: {
                        type: "OBJECT",
                        properties: {
                          title: { type: "STRING" },
                          format: { type: "STRING", enum: ["paragraph", "bullets"] },
                          content: { type: "STRING" },
                        },
                        required: ["title", "format", "content"],
                      },
                    },
                    customFormQuestions: {
                      type: "ARRAY",
                      items: {
                        type: "OBJECT",
                        properties: {
                          label: { type: "STRING" },
                          helperText: { type: "STRING" },
                          placeholder: { type: "STRING" },
                          type: {
                            type: "STRING",
                            enum: ["short_text", "long_text", "select", "multi_select", "number", "url", "file_upload"],
                          },
                          required: { type: "BOOLEAN" },
                          options: {
                            type: "ARRAY",
                            items: { type: "STRING" },
                          },
                        },
                        required: ["label", "type", "required"],
                      },
                    },
                    aiScoringCriteria: { type: "STRING" },
                  },
                  required: ["title", "badgeText", "overview", "ctaLabel", "passMode", "customSections", "customFormQuestions", "aiScoringCriteria"],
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
        lastError = new Error(`Kuri AI generation failed (${model}): ${detail}`);

        const isTransient = geminiResponse.status === 429 || geminiResponse.status === 503 || /high demand|unavailable|overloaded/i.test(detail);
        if (!isTransient) break;
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 900));
        }
      }
      if (geminiData) break;
    }

    if (!geminiData) {
      throw lastError || new Error("Kuri AI generation failed.");
    }

    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    let rawDraft;
    try {
      rawDraft = JSON.parse(rawText);
    } catch {
      throw new Error("Kuri AI returned invalid JSON.");
    }

    const nowStamp = Date.now();
    const customSections = (Array.isArray(rawDraft.customSections) ? rawDraft.customSections : [])
      .slice(0, 5)
      .map((sec, idx) => ({
        id: `sec_${nowStamp}_${idx}`,
        title: String(sec?.title || "").trim().slice(0, 80),
        format: sec?.format === "bullets" ? "bullets" : "paragraph",
        content: String(sec?.content || "").trim().slice(0, 4000),
      }))
      .filter((sec) => sec.title && sec.content);

    const customFormQuestions = (Array.isArray(rawDraft.customFormQuestions) ? rawDraft.customFormQuestions : [])
      .slice(0, 10)
      .map((q, idx) => {
        const type = ALLOWED_FIELD_TYPES.has(String(q?.type || "")) ? String(q.type) : "short_text";
        const options = ["select", "multi_select"].includes(type) && Array.isArray(q?.options)
          ? q.options.map((opt) => String(opt || "").trim().slice(0, 80)).filter(Boolean).slice(0, 20)
          : [];
        return {
          id: `q_${nowStamp}_${idx}`,
          label: String(q?.label || "").trim().slice(0, 160),
          helperText: String(q?.helperText || "").trim().slice(0, 180),
          placeholder: String(q?.placeholder || "").trim().slice(0, 120),
          type,
          required: Boolean(q?.required),
          options,
        };
      })
      .filter((q) => q.label);

    const normalizeLocalDt = (val) => {
      const s = String(val || "").trim();
      return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) ? s : null;
    };
    const capacityNum = Number(rawDraft.capacity);
    const draft = {
      title: String(rawDraft.title || "").trim().slice(0, 160),
      badgeText: String(rawDraft.badgeText || "Event").trim().slice(0, 40),
      category: String(rawDraft.category || "").trim().slice(0, 48),
      overview: String(rawDraft.overview || "").trim().slice(0, 4000),
      ctaLabel: String(rawDraft.ctaLabel || "Apply Now").trim().slice(0, 40),
      passMode: ALLOWED_PASS_MODES.has(rawDraft.passMode) ? rawDraft.passMode : "qr_entry",
      capacity: Number.isFinite(capacityNum) && capacityNum > 0 ? Math.round(capacityNum) : null,
      eventDate: normalizeLocalDt(rawDraft.eventDate),
      applicationDeadline: normalizeLocalDt(rawDraft.applicationDeadline),
      customSections,
      customFormQuestions,
      aiScoringCriteria: String(rawDraft.aiScoringCriteria || "").trim().slice(0, 600),
    };

    return respond(res, 200, { ok: true, draft });
  } catch (error) {
    console.error("[generate-event-form] Failed:", error);
    return respond(res, 500, { error: error.message || "Could not generate event draft." });
  }
};
