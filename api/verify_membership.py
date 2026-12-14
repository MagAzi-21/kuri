import logging
import json
import os
from http.server import BaseHTTPRequestHandler

import requests

from lib.telegram_auth import verify_telegram_chat_membership, verify_telegram_init_data

logger = logging.getLogger(__name__)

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
            is_verified, member_status, error = verify_telegram_chat_membership(
                bot_token,
                chat_id,
                user["id"],
            )
        except requests.RequestException as exc:
            logger.error("Telegram membership check failed (%s).", type(exc).__name__)
            self._send_json(
                502,
                {"verified": False, "error": "Telegram membership check failed. Try again shortly."},
            )
            return

        self._send_json(
            200,
            {
                "verified": is_verified,
                "status": member_status or "not_member",
                "error": error,
            },
        )
