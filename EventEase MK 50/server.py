"""EventEase web server, email verification and shared booking database."""
import argparse
import hashlib
import hmac
import json
import os
import re
import secrets
import smtplib
import sqlite3
import ssl
import time
from datetime import datetime, timezone, timedelta
from email.message import EmailMessage
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DATABASE = Path(os.environ.get("EVENTEASE_DB", str(ROOT / "eventease.sqlite3")))
ADMIN_KEY = os.environ.get("EVENTEASE_ADMIN_KEY", "")
SMTP_HOST = os.environ.get("SMTP_HOST", "")
SMTP_FROM = os.environ.get("SMTP_FROM", os.environ.get("SMTP_USER", ""))
COLLEGE_DOMAINS = {d.strip().lower() for d in os.environ.get("COLLEGE_EMAIL_DOMAINS", "").split(",") if d.strip()}
OTP_LIFETIME = 300


class APIError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def connect():
    db = sqlite3.connect(DATABASE, timeout=15)
    db.row_factory = sqlite3.Row
    return db


def initialize():
    with connect() as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS catalog (id INTEGER PRIMARY KEY, data TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS tickets (
                id TEXT PRIMARY KEY, event_id TEXT NOT NULL, email TEXT NOT NULL,
                student_id TEXT NOT NULL, data TEXT NOT NULL,
                UNIQUE(event_id, email), UNIQUE(event_id, student_id)
            );
            CREATE TABLE IF NOT EXISTS challenges (
                id TEXT PRIMARY KEY, session TEXT NOT NULL, email TEXT NOT NULL,
                ip TEXT NOT NULL, code_hash TEXT NOT NULL, data TEXT NOT NULL,
                created INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
                used INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS session_emails (
                session TEXT NOT NULL, email TEXT NOT NULL, PRIMARY KEY(session, email)
            );
        """)
        db.execute("INSERT OR IGNORE INTO catalog VALUES (1, ?)", ((ROOT / "seed.json").read_text(),))


def catalog(db):
    return json.loads(db.execute("SELECT data FROM catalog WHERE id=1").fetchone()[0])


def tickets(db, event_id=None):
    if event_id:
        rows = db.execute("SELECT data FROM tickets WHERE event_id=? ORDER BY rowid", (event_id,))
    else:
        rows = db.execute("SELECT data FROM tickets ORDER BY rowid")
    return [json.loads(row[0]) for row in rows]


def email_address(value):
    value = str(value or "").strip().lower()
    if not re.fullmatch(r"[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}", value) or len(value) > 254:
        raise APIError("Enter a valid college email address.")
    domain = value.rsplit("@", 1)[1]
    blocked = {"gmail.com", "googlemail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "proton.me", "protonmail.com"}
    if domain in blocked or (COLLEGE_DOMAINS and domain not in COLLEGE_DOMAINS) or (not COLLEGE_DOMAINS and not domain.endswith((".edu.in", ".edu", ".ac.in"))):
        raise APIError("Use an official college email address. Gmail and personal email addresses are blocked.")
    return value


def required(value, label, maximum=200):
    if not isinstance(value, str) or not value.strip() or len(value) > maximum:
        raise APIError(f"Enter a valid {label}.")
    return value.strip()


def event_status(event, filled):
    today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date().isoformat()
    if event["date"] < today or event.get("status") == "Closed":
        return "Closed"
    if filled >= event["capacity"]:
        return "Full"
    if event.get("status") == "Upcoming":
        return "Upcoming"
    return "Filling Fast" if filled / event["capacity"] >= 0.8 else "Open"


def get_event(db, event_id):
    event = next((e for e in catalog(db)["events"] if e["id"] == event_id), None)
    if not event:
        raise APIError("This event is no longer available.", 404)
    return event


def send_email(email, code):
    if not SMTP_HOST or not SMTP_FROM:
        raise APIError("Email verification is unavailable until the organizer connects an email service.", 503)
    msg = EmailMessage()
    msg["From"] = SMTP_FROM
    msg["To"] = email
    msg["Subject"] = "Your EventEase verification code"
    msg.set_content(f"Your EventEase code is {code}. It expires in 5 minutes. If you did not request it, ignore this email.")
    port = int(os.environ.get("SMTP_PORT", "587"))
    mode = os.environ.get("SMTP_SECURITY", "starttls")
    try:
        client = smtplib.SMTP_SSL(SMTP_HOST, port, context=ssl.create_default_context(), timeout=15) if mode == "ssl" else smtplib.SMTP(SMTP_HOST, port, timeout=15)
        with client:
            if mode == "starttls":
                client.starttls(context=ssl.create_default_context())
            if os.environ.get("SMTP_USER"):
                client.login(os.environ["SMTP_USER"], os.environ.get("SMTP_PASSWORD", ""))
            client.send_message(msg)
    except (OSError, smtplib.SMTPException):
        raise APIError("The email service could not deliver your code. Please try again shortly.", 503)


def code_hash(challenge, code):
    return hashlib.sha256(f"{challenge}:{code}".encode()).hexdigest()


def request_otp(db, body, session, ip):
    email = email_address(body.get("email"))
    event_id = body.get("eventId")
    student = {"email": email}
    if event_id:
        student.update(
            eventId=event_id,
            studentName=required(body.get("name"), "full name"),
            studentId=required(body.get("studentId"), "student ID", 40).upper(),
            dept=required(body.get("dept"), "department and semester"),
        )
        event = get_event(db, event_id)
        existing = tickets(db, event_id)
        if not any(t["email"] == email for t in existing) and event_status(event, len(existing)) not in ("Open", "Filling Fast"):
            raise APIError("Registration is currently closed for this event.", 409)

    now = int(time.time())
    db.execute("BEGIN IMMEDIATE")
    db.execute("DELETE FROM challenges WHERE created < ?", (now - 86400,))
    recent = db.execute("SELECT COUNT(*) FROM challenges WHERE email=? AND created>?", (email, now - 60)).fetchone()[0]
    email_hourly = db.execute("SELECT COUNT(*) FROM challenges WHERE email=? AND created>?", (email, now - 3600)).fetchone()[0]
    ip_hourly = db.execute("SELECT COUNT(*) FROM challenges WHERE ip=? AND created>?", (ip, now - 3600)).fetchone()[0]
    if recent or email_hourly >= 5 or ip_hourly >= 120:
        raise APIError("Please wait before requesting another verification code.", 429)
    challenge = secrets.token_urlsafe(32)
    code = f"{secrets.randbelow(1000000):06d}"
    db.execute("INSERT INTO challenges(id,session,email,ip,code_hash,data,created) VALUES (?,?,?,?,?,?,?)",
               (challenge, session, email, ip, code_hash(challenge, code), json.dumps(student), now))
    db.commit()
    try:
        send_email(email, code)
    except APIError:
        with db:
            db.execute("UPDATE challenges SET used=1 WHERE id=?", (challenge,))
        raise
    with db:
        db.execute("UPDATE challenges SET used=1 WHERE session=? AND email=? AND id<>? AND created<=?", (session, email, challenge, now))
    return {"challengeId": challenge, "expiresAt": (now + OTP_LIFETIME) * 1000}


def verify_otp(db, body, session):
    challenge = str(body.get("challengeId", ""))
    code = str(body.get("code", ""))
    db.execute("BEGIN IMMEDIATE")
    row = db.execute("SELECT * FROM challenges WHERE id=? AND session=?", (challenge, session)).fetchone()
    if not row or row["used"] or row["created"] + OTP_LIFETIME <= time.time() or row["attempts"] >= 5:
        raise APIError("This code has expired or is no longer valid. Request a new code.")
    if not hmac.compare_digest(row["code_hash"], code_hash(challenge, code)):
        db.execute("UPDATE challenges SET attempts=attempts+1 WHERE id=?", (challenge,))
        db.commit()
        raise APIError("Incorrect verification code. Check your inbox and try again.")
    student = json.loads(row["data"])
    ticket = None
    if student.get("eventId"):
        event = get_event(db, student["eventId"])
        existing = tickets(db, event["id"])
        ticket = next((t for t in existing if t["email"] == student["email"]), None)
        if ticket is None:
            if any(t["studentId"] == student["studentId"] for t in existing):
                raise APIError("This student ID already has a pass for this event.", 409)
            if event_status(event, len(existing)) not in ("Open", "Filling Fast"):
                raise APIError("This event is full or registration is closed.", 409)
            ticket = {
                **student, "ticketId": "EVT-" + secrets.token_hex(12).upper(),
                "seat": len(existing) + 1, "otpChannel": "email", "otpVerified": True,
                "checkedIn": False, "issuedAt": datetime.now(timezone.utc).isoformat(),
            }
            db.execute("INSERT INTO tickets VALUES (?,?,?,?,?)",
                       (ticket["ticketId"], event["id"], ticket["email"], ticket["studentId"], json.dumps(ticket)))
    db.execute("UPDATE challenges SET used=1 WHERE id=?", (challenge,))
    db.execute("INSERT OR IGNORE INTO session_emails VALUES (?,?)", (session, student["email"]))
    db.commit()
    return {"ticket": ticket}


def public_state(db, session):
    data = catalog(db)
    all_tickets = tickets(db)
    for event in data["events"]:
        booked = [t for t in all_tickets if t["eventId"] == event["id"]]
        event["filled"] = len(booked)
        event["checkedIn"] = sum(t["checkedIn"] for t in booked)
        event["displayStatus"] = event_status(event, len(booked))
    data["tickets"] = [json.loads(r[0]) for r in db.execute(
        "SELECT data FROM tickets WHERE email IN (SELECT email FROM session_emails WHERE session=?) ORDER BY rowid", (session,))]
    data["emailReady"] = bool(SMTP_HOST and SMTP_FROM)
    data["collegeDomains"] = sorted(COLLEGE_DOMAINS)
    return data


def edit_catalog(db, body):
    db.execute("BEGIN IMMEDIATE")
    data = catalog(db)
    kind, action = body.get("kind"), body.get("action")
    if kind not in ("events", "clubs"):
        raise APIError("Invalid catalog item.")
    item = body.get("item")
    if not isinstance(item, dict):
        raise APIError("Invalid item.")
    item_id = required(item.get("id"), "item ID", 100)
    existing = next((x for x in data[kind] if x["id"] == item_id), None)
    if action == "delete":
        if kind == "events" and tickets(db, item_id):
            raise APIError("An event with issued passes cannot be deleted. Close registration instead.", 409)
        if kind == "clubs" and any(e["clubId"] == item_id for e in data["events"]):
            raise APIError("Remove or reassign this club's events before deleting it.", 409)
        data[kind] = [x for x in data[kind] if x["id"] != item_id]
    elif action == "save":
        if kind == "events":
            capacity = item.get("capacity")
            if type(capacity) is not int or not 1 <= capacity <= 2000 or capacity < len(tickets(db, item_id)):
                raise APIError("Capacity must be between 1 and 2000 and cannot be lower than confirmed bookings.")
            if not any(c["id"] == item.get("clubId") for c in data["clubs"]):
                raise APIError("Choose an existing host club.")
            try:
                datetime.strptime(item.get("date", ""), "%Y-%m-%d")
            except (ValueError, TypeError):
                raise APIError("Enter a valid event date.")
            for key in ("title", "category", "time", "venue", "description"):
                required(item.get(key), key, 5000)
            if item.get("status") not in ("Open", "Upcoming", "Closed"):
                raise APIError("Choose a valid registration status.")
        else:
            for key in ("name", "shortName", "category", "tagline", "venue", "facultyAdvisor"):
                required(item.get(key), key)
            if type(item.get("members")) is not int or not 0 <= item["members"] <= 2000:
                raise APIError("Enter a valid member count.")
        head = item.get("head")
        if not isinstance(head, dict):
            raise APIError("Enter organizer details.")
        for key in ("name", "role", "dept"):
            required(head.get(key), key)
        head["email"] = email_address(head.get("email"))
        head.pop("phone", None)
        steps = item.get("procedures" if kind == "events" else "procedure")
        if not isinstance(steps, list) or not steps or any(not isinstance(s, str) for s in steps):
            raise APIError("Enter participation instructions.")
        if existing:
            data[kind] = [item if x["id"] == item_id else x for x in data[kind]]
        else:
            data[kind].insert(0, item)
    else:
        raise APIError("Invalid catalog action.")
    db.execute("UPDATE catalog SET data=? WHERE id=1", (json.dumps(data),))
    db.commit()
    return {"ok": True}


class Handler(BaseHTTPRequestHandler):
    def session(self):
        cookie = SimpleCookie(self.headers.get("Cookie", ""))
        value = cookie.get("eventease_session")
        if value and re.fullmatch(r"[a-f0-9]{64}", value.value):
            return value.value
        self.new_session = secrets.token_hex(32)
        return self.new_session

    def reply(self, data, status=200):
        payload = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        if getattr(self, "new_session", None):
            secure = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
            self.send_header("Set-Cookie", f"eventease_session={self.new_session}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000{secure}")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def authorize(self):
        if not ADMIN_KEY or not hmac.compare_digest(self.headers.get("X-Organizer-Key", ""), ADMIN_KEY):
            raise APIError("Organizer access requires a valid organizer key.", 403)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/state":
            with connect() as db:
                self.reply(public_state(db, self.session()))
            return
        static = {"/": "index.html", "/index.html": "index.html", "/css/styles.css": "css/styles.css", "/js/app.js": "js/app.js", "/js/qr.js": "js/qr.js"}
        if path not in static:
            self.send_error(404)
            return
        file = ROOT / static[path]
        payload = file.read_bytes()
        self.send_response(200)
        mime = {".html": "text/html", ".css": "text/css", ".js": "application/javascript"}[file.suffix]
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self):
        try:
            if self.headers.get_content_type() != "application/json":
                raise APIError("Expected a JSON request.")
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= 65536:
                raise APIError("Invalid request size.")
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise APIError("Invalid request.")
            path = urlparse(self.path).path
            session = self.session()
            with connect() as db:
                if path == "/api/otp/send":
                    result = request_otp(db, body, session, self.client_address[0])
                elif path == "/api/otp/verify":
                    result = verify_otp(db, body, session)
                else:
                    self.authorize()
                    if path == "/api/organizer":
                        result = {"ok": True}
                    elif path == "/api/catalog":
                        result = edit_catalog(db, body)
                    elif path == "/api/roster":
                        event = get_event(db, body.get("eventId"))
                        result = {"attendees": [
                            {key: ticket[key] for key in ("seat", "studentName", "studentId", "dept", "checkedIn")}
                            for ticket in tickets(db, event["id"])
                        ]}
                    elif path in ("/api/ticket/lookup", "/api/ticket/check-in"):
                        db.execute("BEGIN IMMEDIATE")
                        row = db.execute("SELECT data FROM tickets WHERE id=?", (str(body.get("ticketId", "")).upper(),)).fetchone()
                        if not row:
                            raise APIError("No ticket found with this ID.", 404)
                        ticket = json.loads(row[0])
                        if path.endswith("check-in"):
                            if ticket["checkedIn"]:
                                raise APIError("This ticket is already checked in.", 409)
                            ticket["checkedIn"] = True
                            db.execute("UPDATE tickets SET data=? WHERE id=?", (json.dumps(ticket), ticket["ticketId"]))
                            db.commit()
                        result = {"ticket": ticket}
                    else:
                        raise APIError("Unknown endpoint.", 404)
            self.reply(result)
        except APIError as err:
            self.reply({"error": str(err)}, err.status)
        except (ValueError, TypeError, KeyError):
            self.reply({"error": "Invalid request."}, 400)
        except Exception as err:
            print("Server error:", type(err).__name__, flush=True)
            self.reply({"error": "Something went wrong. Please try again."}, 500)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8090)
    parser.add_argument("--host", default="127.0.0.1")
    args = parser.parse_args()
    initialize()
    print(f"EventEase running at http://{args.host}:{args.port}", flush=True)
    if not SMTP_HOST or not SMTP_FROM:
        print("Email delivery requires SMTP_HOST and SMTP_FROM configuration.", flush=True)
    if not ADMIN_KEY:
        print("Set EVENTEASE_ADMIN_KEY to enable organizer tools.", flush=True)
    ThreadingHTTPServer((args.host, args.port), Handler).serve_forever()
