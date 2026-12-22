# EventEase

College event discovery, email-verified reservations and QR gate passes.

## Run locally

Requires Python 3.10 or newer. From this folder:

```sh
python3 server.py
```

Open http://127.0.0.1:8090. The existing Windows PowerShell launcher also starts the Python server. The catalog starts with the repository's sample events and clubs. Bookings start at zero and persist in SQLite across browsers; the old browser-local demonstration records are excluded.

## Guided Gmail setup

For Windows and macOS, see [SETUP_GUIDE.md](SETUP_GUIDE.md). Run `python3 setup_email.py` (macOS) or `py setup_email.py` (Windows) to enter your Gmail App Password privately, check SMTP authentication and start a configured local server.

## Email verification and organizer tools

Configure an SMTP account and a sender address authorized by that account. Set environment variables before starting the server. For example, with a college or transactional email provider:

```sh
export SMTP_HOST='smtp.your-provider.example'
export SMTP_PORT='587'
export SMTP_SECURITY='starttls'
export SMTP_FROM='EventEase <events@your-college.edu.in>'
export SMTP_USER='your-smtp-username'
export SMTP_PASSWORD='your-smtp-password'
export COLLEGE_EMAIL_DOMAINS='your-college.edu.in'
export EVENTEASE_ADMIN_KEY='choose-a-long-random-secret'
python3 server.py
```

Use the SMTP settings supplied by your provider. SSL SMTP uses `SMTP_SECURITY=ssl` with the appropriate port. The sender may use any authorized SMTP service; recipients must be college addresses. If `COLLEGE_EMAIL_DOMAINS` is omitted, academic domains ending in .edu, .edu.in or .ac.in are accepted. Configure the exact campus domain for a college deployment.

The server sends a real six-digit code (five-minute expiry). It never displays or returns the code to the browser. Email delivery is disabled until SMTP is configured. Students can recover passes on another device by verifying their email again.

Organizer access uses the server's `EVENTEASE_ADMIN_KEY`. Organizers can publish/edit events and clubs, view confirmed attendees, and verify QR passes by ticket ID or QR payload. Students can also save events locally and sort or filter discovery results. Seat capacity cannot be reduced below issued bookings. Events with bookings cannot be deleted; close registration instead.

For a shared campus deployment, run behind HTTPS with a persistent database volume (set `EVENTEASE_DB` to the database path), an exact college domain allowlist and a secure organizer key. The built-in server is intended for development or small controlled deployments. Keep SMTP credentials and the database private.
