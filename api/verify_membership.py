import hashlib
import hmac
import json
import os
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qsl

import requests

ALLOWED_STATUSES = {"creator", "administrator", "member", "restricted"}


def verify_telegram_init_data(init_data: str, bot_token: str):
    """Validate Telegram WebApp initData using HMAC-SHA256 and return parsed user dict or None."""
    if not init_data or not bot_token:
        return None

    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received_hash = pairs.pop("hash", None)
    if not received_hash:
        return None

    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    computed_hash = hmac.new(secret_key, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()

    if not hmac.compare_digest(computed_hash, received_hash):
        return None

    raw_user = pairs.get("user")
    if not raw_user:
        return None

    try:
        user = json.loads(raw_user)
        return user if isinstance(user, dict) and user.get("id") else None
    except (ValueError, TypeError):
        return None


class handler(BaseHTTPRequestHandler):
    def _send_json(self, status_code: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Telegram-Init-Data")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Telegram-Init-Data")
        self.end_headers()

    def do_POST(self):
        bot_token = os.environ.get("BOT_TOKEN", "").strip()
        if not bot_token:
            self._send_json(500, {"verified": False, "error": "Server BOT_TOKEN is not configured"})
            return

        init_data = self.headers.get("X-Telegram-Init-Data", "").strip()
        user = verify_telegram_init_data(init_data, bot_token)
        if not user:
            self._send_json(401, {"verified": False, "error": "Invalid or missing Telegram initData"})
            return

        content_length = int(self.headers.get("Content-Length", "0") or 0)
        try:
            raw_body = self.rfile.read(content_length).decode("utf-8") if content_length > 0 else "{}"
            body = json.loads(raw_body)
        except (ValueError, UnicodeDecodeError):
            self._send_json(400, {"verified": False, "error": "Invalid JSON body"})
            return

        chat_id = str(body.get("chat_id", "")).strip()
        if not chat_id:
            self._send_json(400, {"verified": False, "error": "Missing chat_id"})
            return

        try:
            resp = requests.get(
                f"https://api.telegram.org/bot{bot_token}/getChatMember",
                params={"chat_id": chat_id, "user_id": user["id"]},
                timeout=8,
            )
            tg_data = resp.json()
        except requests.RequestException as exc:
            self._send_json(502, {"verified": False, "error": f"Telegram API request failed: {exc}"})
            return

        if not tg_data.get("ok"):
            self._send_json(
                200,
                {
                    "verified": False,
                    "status": "not_member",
                    "error": tg_data.get("description", "User is not a member"),
                },
            )
            return

        member_status = tg_data.get("result", {}).get("status", "")
        is_verified = member_status in ALLOWED_STATUSES
        self._send_json(200, {"verified": is_verified, "status": member_status})
