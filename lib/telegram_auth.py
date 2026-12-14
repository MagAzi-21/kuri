import hashlib
import hmac
import json
import time
from urllib.parse import parse_qsl

import requests

ALLOWED_CHAT_MEMBER_STATUSES = {"creator", "administrator", "member"}


def verify_telegram_init_data(init_data: str, bot_token: str, max_age_seconds: int = 86400):
    if not init_data or not bot_token:
        return None

    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received_hash = pairs.pop("hash", None)
    if not received_hash:
        return None

    data_check_string = "\n".join(f"{key}={value}" for key, value in sorted(pairs.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    computed_hash = hmac.new(secret_key, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()

    if not hmac.compare_digest(computed_hash, received_hash):
        return None

    try:
        auth_date = int(pairs.get("auth_date", ""))
        user = json.loads(pairs.get("user", ""))
    except (ValueError, TypeError):
        return None

    now = int(time.time())
    if auth_date > now + 60 or now - auth_date > max_age_seconds:
        return None
    if not isinstance(user, dict) or not user.get("id"):
        return None

    return user


def verify_telegram_chat_membership(bot_token: str, chat_id: str, user_id: int):
    response = requests.get(
        f"https://api.telegram.org/bot{bot_token}/getChatMember",
        params={"chat_id": chat_id, "user_id": user_id},
        timeout=8,
    )
    response.raise_for_status()
    result = response.json()
    if not result.get("ok"):
        return False, "", result.get("description", "User is not a member.")

    member = result.get("result", {})
    status = member.get("status", "")
    verified = status in ALLOWED_CHAT_MEMBER_STATUSES or (
        status == "restricted" and member.get("is_member") is True
    )
    return verified, status, None if verified else "User is not a member."
