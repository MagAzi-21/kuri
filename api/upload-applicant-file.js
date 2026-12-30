const MAX_FILE_BYTES = 3 * 1024 * 1024; // 3 MB decoded (stays within Vercel body limits)
const BUCKET_ID = "applicant-files";
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "application/zip",
  "application/x-zip-compressed",
]);

function respond(res, status, body) {
  return res.status(status).json(body);
}

async function ensureBucketExists(projectUrl, serviceKey) {
  const checkRes = await fetch(`${projectUrl}/storage/v1/bucket/${BUCKET_ID}`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
  });
  if (checkRes.ok) return;

  const createRes = await fetch(`${projectUrl}/storage/v1/bucket`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
    body: JSON.stringify({
      id: BUCKET_ID,
      name: BUCKET_ID,
      public: true,
      file_size_limit: 5242880,
    }),
  });
  if (!createRes.ok && createRes.status !== 409) {
    const err = await createRes.json().catch(() => null);
    throw new Error(err?.message || err?.error || `Could not initialize ${BUCKET_ID} storage bucket.`);
  }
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
    console.error("[upload-applicant-file] Supabase service key is missing.");
    return respond(res, 500, { error: "Server configuration is incomplete." });
  }

  const eventId = String(req.body?.eventId || "general").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "general";
  const questionId = String(req.body?.questionId || "file").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60) || "file";
  const rawName = String(req.body?.fileName || "upload.bin").trim();
  const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "upload.bin";
  const mimeType = String(req.body?.mimeType || "application/octet-stream").toLowerCase().split(";")[0].trim();
  const rawBase64 = String(req.body?.base64Data || "").replace(/^data:[^;]+;base64,/, "").trim();

  if (!rawBase64) {
    return respond(res, 400, { error: "File data is required." });
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return respond(res, 400, {
      error: "Unsupported file type. Upload a PDF, image (JPG/PNG/WebP), Word doc, TXT, or ZIP.",
    });
  }

  const buffer = Buffer.from(rawBase64, "base64");
  if (!buffer.length || buffer.length > MAX_FILE_BYTES) {
    return respond(res, 400, { error: "File must be smaller than 3 MB." });
  }

  try {
    await ensureBucketExists(projectUrl, serviceKey);

    const objectPath = `${eventId}/${questionId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
    const uploadRes = await fetch(
      `${projectUrl}/storage/v1/object/${BUCKET_ID}/${objectPath}`,
      {
        method: "POST",
        headers: {
          "Content-Type": mimeType,
          "x-upsert": "true",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        body: buffer,
      },
    );

    if (!uploadRes.ok) {
      const err = await uploadRes.json().catch(() => null);
      throw new Error(err?.message || err?.error || `Storage upload failed (HTTP ${uploadRes.status}).`);
    }

    const publicUrl = `${projectUrl}/storage/v1/object/public/${BUCKET_ID}/${objectPath}`;
    return respond(res, 200, {
      ok: true,
      url: publicUrl,
      fileName: rawName,
      size: buffer.length,
    });
  } catch (error) {
    console.error("[upload-applicant-file] Failed:", error);
    return respond(res, 500, { error: error.message || "Could not upload file." });
  }
};
