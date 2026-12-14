const APP_URL = "https://kuri-beta.vercel.app";

function appButton(text, url) {
  return {
    inline_keyboard: [[{ text, web_app: { url } }]],
  };
}

async function sendTelegramMessage(botToken, chatId, text, replyMarkup) {
  const response = await fetch(
    `https://api.telegram.org/bot${botToken}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    },
  );
  let result;
  try {
    result = await response.json();
  } catch {
    result = null;
  }
  if (!response.ok || result?.ok !== true) {
    throw new Error(`Telegram sendMessage failed with status ${response.status}.`);
  }
}

async function supabaseRows(table, select, filters) {
  const projectUrl = (
    process.env.SUPABASE_URL || "https://dkoyjkxjpblburnjjopz.supabase.co"
  ).replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SECRET_KEY
    || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!projectUrl || !serviceKey) {
    throw new Error("Supabase integration is not configured.");
  }

  const params = new URLSearchParams({ select, ...filters });
  const response = await fetch(`${projectUrl}/rest/v1/${table}?${params}`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
  });
  if (!response.ok) {
    throw new Error(`Supabase ${table} lookup failed with status ${response.status}.`);
  }
  const rows = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error(`Supabase ${table} lookup returned an invalid response.`);
  }
  return rows;
}

function getCommand(text) {
  const match = text.trim().match(/^\/([a-z]+)(?:@[a-z0-9_]+)?(?:\s+[\s\S]*)?$/i);
  return match ? match[1].toLowerCase() : null;
}

async function handleCommand(command, message, botToken) {
  const chatId = message.chat.id;
  const telegramId = String(message.from.id);

  switch (command) {
    case "start":
      await sendTelegramMessage(
        botToken,
        chatId,
        "Welcome to Kuri Creatives and Events. Discover events, apply, and manage your passes in Kuri.",
        appButton("Open Kuri", `${APP_URL}/`),
      );
      return;

    case "events":
      await sendTelegramMessage(
        botToken,
        chatId,
        "Explore active events and apply through the Kuri Mini App.",
        appButton("Explore Live Events", `${APP_URL}/app.html?startapp=apply`),
      );
      return;

    case "mypass": {
      let text;
      try {
        const rows = await supabaseRows("applications", "pass_id,status,payload", {
          tg_id: `eq.${telegramId}`,
          order: "created_at.desc",
          limit: "1",
        });
        if (rows.length === 0) {
          text = "You do not have an application yet. Browse active events in Kuri.";
        } else {
          const application = rows[0];
          const payload = application.payload && typeof application.payload === "object"
            ? application.payload
            : {};
          const eventTitle = payload.eventTitle || "Kuri event";
          text = `Your latest application:\nEvent: ${eventTitle}\nPass: ${application.pass_id}\nStatus: ${application.status}`;
        }
      } catch (error) {
        console.error("[telegram-webhook] Pass lookup failed:", error.message);
        text = "Your pass status is temporarily unavailable. Please try again in a moment.";
      }
      await sendTelegramMessage(
        botToken,
        chatId,
        text,
        appButton("View My QR Pass", `${APP_URL}/app.html?startapp=mypass`),
      );
      return;
    }

    case "admin": {
      let profile;
      try {
        const rows = await supabaseRows("profiles", "role,status", {
          telegram_id: `eq.${telegramId}`,
          limit: "1",
        });
        profile = rows[0];
      } catch (error) {
        console.error("[telegram-webhook] Organizer lookup failed:", error.message);
        await sendTelegramMessage(
          botToken,
          chatId,
          "Organizer access could not be checked right now. Please try again shortly.",
        );
        return;
      }

      const role = String(profile?.role || "").toLowerCase();
      const isStaff = role === "super_admin" || role === "organizer";
      if (!isStaff) {
        await sendTelegramMessage(
          botToken,
          chatId,
          "This Telegram account does not have an organizer portal account. To apply, open the Organizer Portal and select Apply as Organizer.",
          appButton("Apply as Organizer", `${APP_URL}/admin.html`),
        );
        return;
      }
      if (String(profile.status || "").toUpperCase() !== "APPROVED") {
        await sendTelegramMessage(
          botToken,
          chatId,
          "Your organizer account is awaiting Super Admin approval. You can open the portal to check its status.",
          appButton("Open Organizer Portal", `${APP_URL}/admin.html`),
        );
        return;
      }
      await sendTelegramMessage(
        botToken,
        chatId,
        "Your Kuri organizer portal is ready.",
        appButton("Open Organizer Portal", `${APP_URL}/admin.html`),
      );
      return;
    }

    case "help":
      await sendTelegramMessage(
        botToken,
        chatId,
        "Kuri Creatives and Events support: contact the Kuri team through its official channels. For organizer onboarding, open the Organizer Portal, select Apply as Organizer, submit your details, and wait for Super Admin approval.",
        appButton("Organizer Portal", `${APP_URL}/admin.html`),
      );
      return;
  }
}

module.exports = async function handler(req, res) {
  if (req.method === "GET") {
    return res.status(200).json({ ok: true });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }

  const update = req.body;
  const message = update?.message;
  const command = typeof message?.text === "string" ? getCommand(message.text) : null;
  if (!command || !message?.chat?.id || !message?.from?.id) {
    return res.status(200).json({ ok: true });
  }

  const botToken = (process.env.BOT_TOKEN || "").trim();
  if (!botToken) {
    console.error("[telegram-webhook] BOT_TOKEN is not configured.");
    return res.status(200).json({ ok: false });
  }

  try {
    await handleCommand(command, message, botToken);
  } catch (error) {
    console.error("[telegram-webhook] Could not process update:", error.message);
  }
  return res.status(200).json({ ok: true });
};
