import json
import logging
import os
import re
import secrets
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler
from urllib.parse import quote, urlsplit

import requests

from lib.telegram_auth import verify_telegram_chat_membership, verify_telegram_init_data

logger = logging.getLogger(__name__)


def _supabase_request(method, table, api_key, project_url, params=None, payload=None, prefer=None):
    headers = {
        "apikey": api_key,
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer

    response = requests.request(
        method,
        f"{project_url.rstrip('/')}/rest/v1/{quote(table)}",
        headers=headers,
        params=params,
        json=payload,
        timeout=10,
    )
    if not response.ok:
        logger.error("Supabase request failed with status %s.", response.status_code)
        response.raise_for_status()
    if not response.content:
        return []
    return response.json()


def _application_from_row(row):
    payload = row.get("payload")
    if not isinstance(payload, dict):
        payload = {}
    return {
        **payload,
        "passId": row.get("pass_id"),
        "passCode": row.get("pass_code"),
        "tgId": row.get("tg_id"),
        "eventId": row.get("event_id"),
        "organizerId": row.get("organizer_id"),
        "status": row.get("status"),
        "checkedIn": row.get("checked_in", False),
        "checkedInAt": row.get("checked_in_at"),
        "createdAt": row.get("created_at"),
    }


def _find_existing_application(event_id, telegram_id, project_url, api_key):
    rows = _supabase_request(
        "GET",
        "applications",
        api_key,
        project_url,
        params={
            "select": "pass_id,pass_code,tg_id,event_id,organizer_id,status,checked_in,checked_in_at,created_at,payload",
            "event_id": f"eq.{event_id}",
            "tg_id": f"eq.{telegram_id}",
            "order": "created_at.desc",
            "limit": "1",
        },
    )
    return rows[0] if rows else None


def _clean_profile(body, telegram_id):
    profile = body.get("profile")
    if not isinstance(profile, dict):
        raise ValueError("A profile object is required.")

    allowed_fields = ("fullName", "handle", "phone", "organization", "role", "github", "photoUrl")
    cleaned = {}
    for field in allowed_fields:
        value = profile.get(field, "")
        if not isinstance(value, str):
            raise ValueError(f"Invalid profile field: {field}.")
        cleaned[field] = value.strip()[:300]
    cleaned["tgId"] = telegram_id
    return cleaned


def _validate_event_eligibility(event_payload, body, telegram_user, bot_token):
    rules = event_payload.get("eligibility", [])
    checks = body.get("eligibilityChecks", {})
    if not isinstance(rules, list) or not isinstance(checks, dict):
        raise ValueError("Event eligibility data is invalid.")

    for rule in rules:
        if not isinstance(rule, dict) or not rule.get("required", True):
            continue
        rule_id = rule.get("id")
        if rule.get("type") == "toggle":
            if not rule_id or checks.get(rule_id) is not True:
                raise ValueError("Complete all required eligibility checks before applying.")
            continue
        if rule.get("type") != "channel":
            raise ValueError("This event has an unsupported eligibility requirement.")

        chat_id = rule.get("channelHandle") or rule.get("chatId")
        if not isinstance(chat_id, str) or not chat_id.strip():
            raise ValueError("This event has an invalid Telegram channel requirement.")
        is_member, _, error = verify_telegram_chat_membership(
            bot_token,
            chat_id.strip(),
            int(telegram_user["id"]),
        )
        if not is_member:
            raise ValueError(error or f"Join {chat_id} before applying.")


def _validate_custom_answers(event_payload, submitted_answers):
    questions = event_payload.get("customQuestions", event_payload.get("custom_questions", []))
    if not isinstance(questions, list):
        raise ValueError("This campaign has an invalid application form.")
    if not isinstance(submitted_answers, dict):
        raise ValueError("Application answers must be an object.")

    question_ids = set()
    cleaned_answers = {}
    allowed_types = {"short_text", "long_text", "select", "multi_select", "number", "url", "file_link", "file_upload"}
    for question in questions:
        if not isinstance(question, dict):
            raise ValueError("This campaign has an invalid application question.")
        question_id = question.get("id")
        field_type = question.get("type")
        if not isinstance(question_id, str) or not question_id or question_id in question_ids:
            raise ValueError("This campaign has an invalid application question ID.")
        if field_type not in allowed_types:
            raise ValueError("This campaign has an unsupported application field.")
        question_ids.add(question_id)

        value = submitted_answers.get(question_id)
        if field_type == "multi_select":
            if value is None:
                value = []
            if not isinstance(value, list) or any(not isinstance(item, str) for item in value):
                raise ValueError("Select valid options for every multi-select question.")
            options = question.get("options", [])
            if not isinstance(options, list) or any(item not in options for item in value):
                raise ValueError("Select valid options for every multi-select question.")
            value = list(dict.fromkeys(item.strip() for item in value if item.strip()))
        elif field_type == "number":
            if value in (None, ""):
                value = None
            elif isinstance(value, bool):
                raise ValueError("Enter a valid number for every number question.")
            else:
                try:
                    value = float(value)
                except (TypeError, ValueError) as exc:
                    raise ValueError("Enter a valid number for every number question.") from exc
                if not value.is_integer():
                    raise ValueError("Enter a whole number for every number question.")
                value = int(value)
        else:
            if value is None:
                value = ""
            if not isinstance(value, str):
                raise ValueError("Enter text for every text question.")
            max_length = 5000 if field_type == "long_text" else 2000 if field_type in {"url", "file_link", "file_upload"} else 500
            value = value.strip()[:max_length]
            if field_type == "select":
                options = question.get("options", [])
                if value and (not isinstance(options, list) or value not in options):
                    raise ValueError("Select a valid option.")
            if field_type in {"url", "file_link", "file_upload"} and value:
                try:
                    parsed_url = urlsplit(value)
                except ValueError as exc:
                    raise ValueError("Enter a valid HTTP or HTTPS link.") from exc
                if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
                    raise ValueError("Enter a valid HTTP or HTTPS link.")

        if question.get("required", False):
            is_empty = value is None or value == "" or value == []
            if is_empty:
                raise ValueError(f"{question.get('label') or 'A required question'} is required.")
        cleaned_answers[question_id] = value

    if any(key not in question_ids for key in submitted_answers):
        raise ValueError("The submitted form has changed. Reload the campaign and try again.")
    return cleaned_answers


def _normalize_priority_phone(raw_value):
    digits = re.sub(r"\D", "", str(raw_value or ""))
    if not digits:
        return ""
    if len(digits) >= 12 and digits.startswith("251"):
        digits = digits[3:]
    elif len(digits) == 10 and digits.startswith("0"):
        digits = digits[1:]
    return digits


def _lookup_priority_match(event_id, candidates, project_url, api_key):
    if not candidates:
        return None
    try:
        rows = _supabase_request(
            "GET",
            "event_priority_members",
            api_key,
            project_url,
            params={
                "select": "identifier_type,identifier_normalized",
                "event_id": f"eq.{event_id}",
            },
        )
    except requests.RequestException as exc:
        logger.warning("Priority member lookup failed (%s).", type(exc).__name__)
        return None

    member_set = {
        (str(row.get("identifier_type") or "").lower(), str(row.get("identifier_normalized") or "").lower())
        for row in (rows or [])
        if isinstance(row, dict)
    }
    for id_type, id_norm in candidates:
        if (id_type, id_norm) in member_set:
            return id_type
    return None


def _match_priority_member(event_id, priority_config, cleaned_applicant, custom_answers, project_url, api_key):
    if not isinstance(priority_config, dict) or not priority_config.get("enabled"):
        return False, None, None

    label = str(priority_config.get("label") or "").strip() or "Priority"
    email_qid = str(priority_config.get("emailQuestionId") or "").strip()
    custom_qid = str(priority_config.get("customQuestionId") or "").strip()

    candidates = []
    email_val = ""
    if email_qid and isinstance(custom_answers, dict):
        email_val = str(custom_answers.get(email_qid) or "").strip().lower()
    if not email_val and isinstance(custom_answers, dict):
        for val in custom_answers.values():
            if isinstance(val, str) and re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", val.strip()):
                email_val = val.strip().lower()
                break
    if email_val:
        candidates.append(("email", email_val))

    phone_val = _normalize_priority_phone(cleaned_applicant.get("phone", ""))
    if phone_val:
        candidates.append(("phone", phone_val))

    handle_val = re.sub(r"^@+", "", str(cleaned_applicant.get("handle") or "").strip().lower())
    if handle_val:
        candidates.append(("handle", handle_val))

    if custom_qid and isinstance(custom_answers, dict):
        custom_val = str(custom_answers.get(custom_qid) or "").strip().lower()
        if custom_val:
            candidates.append(("custom", custom_val))

    matched_type = _lookup_priority_match(event_id, candidates, project_url, api_key)
    if matched_type:
        return True, label, matched_type

    return False, None, None


def _handle_action(action, body, telegram_user, project_url, api_key, bot_token):
    telegram_id = int(telegram_user["id"])

    if action == "bootstrap":
        profile_rows = _supabase_request(
            "GET",
            "applicant_profiles",
            api_key,
            project_url,
            params={"select": "payload", "tg_id": f"eq.{telegram_id}", "limit": "1"},
        )
        application_rows = _supabase_request(
            "GET",
            "applications",
            api_key,
            project_url,
            params={
                "select": "pass_id,pass_code,tg_id,event_id,organizer_id,status,checked_in,checked_in_at,created_at,payload",
                "tg_id": f"eq.{telegram_id}",
                "order": "created_at.desc",
            },
        )
        profile = profile_rows[0].get("payload") if profile_rows else {}
        return {
            "profile": profile if isinstance(profile, dict) else {},
            "applications": [_application_from_row(row) for row in application_rows],
        }

    if action == "profile.save":
        profile = _clean_profile(body, telegram_id)
        _supabase_request(
            "POST",
            "applicant_profiles",
            api_key,
            project_url,
            params={"on_conflict": "tg_id"},
            payload={"tg_id": telegram_id, "payload": profile},
            prefer="resolution=merge-duplicates,return=representation",
        )
        return {"profile": profile}

    if action == "priority.check":
        event_id = body.get("eventId")
        identifier = str(body.get("identifier") or "").strip()
        if not isinstance(event_id, str) or not event_id.strip():
            raise ValueError("An event ID is required.")
        if not identifier:
            raise ValueError("Enter your email, phone, or @handle to check.")
        event_id = event_id.strip()

        event_rows = _supabase_request(
            "GET",
            "events",
            api_key,
            project_url,
            params={
                "select": "id,priority_config,payload",
                "id": f"eq.{event_id}",
                "limit": "1",
            },
        )
        if not event_rows:
            raise ValueError("Event not found.")
        event = event_rows[0]
        event_payload = event.get("payload") if isinstance(event.get("payload"), dict) else {}
        priority_config = event.get("priority_config")
        if not isinstance(priority_config, dict) or not priority_config:
            priority_config = event_payload.get("priorityConfig")
        if not isinstance(priority_config, dict) or not priority_config.get("enabled"):
            return {"matched": False, "label": "Member"}

        label = str(priority_config.get("label") or "").strip() or "Member"
        candidates = []
        if re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", identifier):
            candidates.append(("email", identifier.lower()))
        else:
            phone_norm = _normalize_priority_phone(identifier)
            if phone_norm and len(phone_norm) >= 7:
                candidates.append(("phone", phone_norm))
            handle_norm = re.sub(r"^@+", "", identifier.lower())
            if handle_norm:
                candidates.append(("handle", handle_norm))
            candidates.append(("custom", identifier.lower()))

        matched_type = _lookup_priority_match(event_id, candidates, project_url, api_key)
        return {"matched": bool(matched_type), "label": label}

    if action == "application.create":
        event_id = body.get("eventId")
        if not isinstance(event_id, str) or not event_id.strip():
            raise ValueError("An event ID is required.")
        event_id = event_id.strip()
        existing_application = _find_existing_application(
            event_id,
            telegram_id,
            project_url,
            api_key,
        )
        if existing_application:
            return {"application": _application_from_row(existing_application)}

        event_rows = _supabase_request(
            "GET",
            "events",
            api_key,
            project_url,
            params={
                "select": "id,status,organizer_id,payload,campaign_type,pass_mode,cta_label,application_deadline,event_date,capacity,applicant_count,enabled_modules,priority_config",
                "id": f"eq.{event_id}",
                "status": "eq.OPEN",
                "limit": "1",
            },
        )
        if not event_rows:
            raise ValueError("This event is no longer open for applications.")

        event = event_rows[0]
        enabled_modules = event.get("enabled_modules")
        if not isinstance(enabled_modules, dict):
            enabled_modules = {}
        capacity = event.get("capacity")
        capacity_enabled = enabled_modules.get("capacity")
        if capacity_enabled is None:
            capacity_enabled = capacity is not None
        if capacity_enabled and capacity is not None:
            try:
                capacity_limit = int(capacity)
                applicant_count = int(event.get("applicant_count") or 0)
            except (TypeError, ValueError) as exc:
                raise ValueError("This event has an invalid capacity limit.") from exc
            if applicant_count >= capacity_limit:
                raise ValueError("This event has reached its application capacity.")

        deadline = event.get("application_deadline")
        if deadline:
            try:
                deadline_at = datetime.fromisoformat(deadline.replace("Z", "+00:00"))
            except (AttributeError, ValueError) as exc:
                raise ValueError("This campaign has an invalid application deadline.") from exc
            if deadline_at.tzinfo is None:
                deadline_at = deadline_at.replace(tzinfo=timezone.utc)
            if deadline_at <= datetime.now(timezone.utc):
                raise ValueError("The application deadline for this campaign has passed.")

        event_payload = event.get("payload")
        if not isinstance(event_payload, dict):
            event_payload = {}
        schedule_mode = event_payload.get("scheduleMode")
        raw_event_date = event.get("event_date") or event_payload.get("eventDate") or event_payload.get("dateISO")
        if not deadline and schedule_mode != "custom_text" and raw_event_date:
            try:
                event_at = datetime.fromisoformat(str(raw_event_date).replace("Z", "+00:00"))
            except (AttributeError, ValueError):
                event_at = None
            if event_at is not None:
                if event_at.tzinfo is None:
                    event_at = event_at.replace(tzinfo=timezone.utc)
                if event_at <= datetime.now(timezone.utc):
                    raise ValueError("Registration has closed because this event has already started or ended.")
        _validate_event_eligibility(event_payload, body, telegram_user, bot_token)
        custom_answers = _validate_custom_answers(
            event_payload,
            body.get("answers", {}),
        )
        applicant = body.get("applicant")
        if not isinstance(applicant, dict):
            raise ValueError("Application details are required.")

        text_fields = {
            "attendeeName": ("fullName", 160, True),
            "handle": ("handle", 100, False),
            "phone": ("phone", 80, False),
            "organization": ("organization", 160, False),
            "github": ("github", 200, False),
            "pitch": ("pitch", 200, False),
            "role": ("role", 100, False),
            "squadMode": ("squadMode", 40, False),
            "squadCode": ("squadCode", 40, False),
        }
        cleaned_applicant = {}
        for field, (source, max_length, required) in text_fields.items():
            value = applicant.get(source, "")
            if value is None and not required:
                value = ""
            if not isinstance(value, str):
                raise ValueError(f"Invalid application field: {source}.")
            value = value.strip()
            if required and not value:
                raise ValueError("Full name is required.")
            cleaned_applicant[field] = value[:max_length]

        pass_id = secrets.token_hex(16)
        created_at = datetime.now(timezone.utc).isoformat()
        status = "PENDING"
        organizer_id = event.get("organizer_id") or ""
        organizer_name = (
            event_payload.get("organizerName")
            or event_payload.get("organizer")
            or "Kuri Creatives & Events"
        )
        priority_config = event.get("priority_config")
        if not isinstance(priority_config, dict) or not priority_config:
            priority_config = event_payload.get("priorityConfig")
        priority_matched, priority_label, priority_matched_by = _match_priority_member(
            event["id"],
            priority_config,
            cleaned_applicant,
            custom_answers,
            project_url,
            api_key,
        )
        record = {
            "passId": pass_id,
            "passCode": None,
            "tgId": telegram_id,
            "organizerId": organizer_id,
            "organizerName": organizer_name,
            "eventId": event["id"],
            "eventTitle": event_payload.get("title", ""),
            "campaignType": event.get("campaign_type") or event_payload.get("campaignType", "event"),
            "passMode": event.get("pass_mode") or event_payload.get("passMode", "qr_entry"),
            "ctaLabel": event.get("cta_label") or event_payload.get("ctaLabel", "Apply Now"),
            "dateDisplay": event_payload.get("dateDisplay", ""),
            "venue": event_payload.get("venue", ""),
            "answers": custom_answers,
            "priorityMatched": priority_matched,
            "priorityLabel": priority_label,
            **({"priorityMatchedBy": priority_matched_by} if priority_matched_by else {}),
            **cleaned_applicant,
            "checkedIn": False,
            "checkedInAt": None,
            "status": status,
            "createdAt": created_at,
        }
        try:
            rows = _supabase_request(
                "POST",
                "applications",
                api_key,
                project_url,
                payload={
                    "pass_id": pass_id,
                    "pass_code": None,
                    "tg_id": telegram_id,
                    "event_id": event["id"],
                    "organizer_id": organizer_id,
                    "status": status,
                    "checked_in": False,
                    "payload": record,
                },
                prefer="return=representation",
            )
        except requests.HTTPError as exc:
            error_response = getattr(exc, "response", None)
            try:
                error_body = error_response.json()
                error_code = error_body.get("code")
            except (AttributeError, ValueError):
                error_body = {}
                error_code = None
            if error_code != "23505":
                error_message = error_body.get("message", "")
                if error_code == "23514" and "capacity" in error_message.lower():
                    raise ValueError("This event has reached its application capacity.") from exc
                raise
            existing_application = _find_existing_application(
                event_id,
                telegram_id,
                project_url,
                api_key,
            )
            if not existing_application:
                raise
            return {"application": _application_from_row(existing_application)}
        return {"application": _application_from_row(rows[0])}

    raise ValueError("Unsupported applicant data action.")


class handler(BaseHTTPRequestHandler):
    def _send_json(self, status_code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header(
            "Access-Control-Allow-Headers",
            "Content-Type, X-Telegram-Init-Data",
        )
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header(
            "Access-Control-Allow-Headers",
            "Content-Type, X-Telegram-Init-Data",
        )
        self.end_headers()

    def do_POST(self):
        bot_token = os.environ.get("BOT_TOKEN", "").strip()
        api_key = (
            os.environ.get("SUPABASE_SECRET_KEY")
            or os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
        ).strip()
        project_url = os.environ.get(
            "SUPABASE_URL",
            "https://dkoyjkxjpblburnjjopz.supabase.co",
        ).strip()
        if not bot_token or not api_key or not project_url:
            self._send_json(500, {"error": "Server integration settings are incomplete."})
            return

        init_data = self.headers.get("X-Telegram-Init-Data", "").strip()
        telegram_user = verify_telegram_init_data(init_data, bot_token)
        if not telegram_user:
            self._send_json(401, {"error": "Open Kuri inside Telegram to access your account."})
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0") or 0)
            if content_length > 65536:
                self._send_json(413, {"error": "Request is too large."})
                return
            raw_body = self.rfile.read(content_length).decode("utf-8") if content_length else "{}"
            body = json.loads(raw_body)
            if not isinstance(body, dict):
                raise ValueError("Invalid request body.")
            result = _handle_action(
                body.get("action"),
                body,
                telegram_user,
                project_url,
                api_key,
                bot_token,
            )
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
            return
        except (requests.RequestException, UnicodeDecodeError) as exc:
            detail = ""
            resp = getattr(exc, "response", None)
            if resp is not None:
                try:
                    err_json = resp.json()
                    detail = str(err_json.get("message") or err_json.get("error") or "").strip()
                except (ValueError, AttributeError):
                    detail = ""
            logger.error("Applicant data request failed (%s): %s", type(exc).__name__, detail or str(exc))
            msg = f"Could not complete the data request: {detail}" if detail else "Could not complete the data request. Try again shortly."
            self._send_json(502, {"error": msg})
            return

        self._send_json(200, result)
