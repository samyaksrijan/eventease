# EventEase

A campus event discovery, college email verification, seat-reservation and QR pass portal.

## Run on another computer

Install [Git](https://git-scm.com/downloads) and [Python 3.10 or newer](https://www.python.org/downloads/). The repository contains the complete application. No additional dependency installation or source-code changes are required.

### macOS

Open Terminal and run:

```sh
git clone https://github.com/samyaksrijan/eventease.git
cd "eventease/EventEase MK 50"
python3 setup_email.py
```

### Windows

Open PowerShell and run:

```powershell
git clone https://github.com/samyaksrijan/eventease.git
cd "eventease/EventEase MK 50"
py setup_email.py
```

If Windows uses the `python` command, run `python setup_email.py` instead. You can also download the ZIP from GitHub's Code menu and extract it before opening a terminal in the EventEase MK 50 folder.

## Enable email OTP on the new computer

1. Use an authorized Google account that will send OTPs and enable [2-Step Verification](https://myaccount.google.com/signinoptions/two-step-verification).
2. Open [Google App Passwords](https://myaccount.google.com/apppasswords), create one named EventEase and copy the generated 16-character App Password.
3. When `setup_email.py` prompts, enter the sender account email, its App Password, the official college email domain (the part after @), and an optional private organizer key. The password entry is hidden, and the launcher keeps the configuration in memory for the current server session.
4. After authentication succeeds, open the localhost URL printed in the terminal. Keep that terminal running.
5. Register using an official college email address. Enter the received six-digit OTP to confirm a seat and obtain a QR pass.

The setup is runtime configuration on the computer running the server. You do not need to edit, commit or push code again to enable email or switch the sending account. Keep credentials private.

For a preview without SMTP, run `python3 server.py` on macOS or `py server.py` on Windows and open http://127.0.0.1:8090/.

Read the [complete setup and troubleshooting guide](EventEase%20MK%2050/SETUP_GUIDE.md) for account eligibility, restarting, organizer tools and local data persistence.

Each locally run installation has its own SQLite booking database. A campus-wide deployment requires a single shared server and database accessible to students.
