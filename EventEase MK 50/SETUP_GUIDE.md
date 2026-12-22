# EventEase — email OTP setup on any computer

Use the same steps on a different macOS or Windows computer, with the account of the person who will send the OTP emails. An authorized Google account is the sender. Students use their actual college email addresses as recipients.

## 1. Get the project ready

Choose one way to obtain the updated application.

- **Git:** Install [Git](https://git-scm.com/downloads), then run:
  ```
  git clone https://github.com/samyaksrijan/eventease.git
  cd "eventease/EventEase MK 50"
  ```
- **ZIP:** Open the [GitHub repository](https://github.com/samyaksrijan/eventease), choose Code → Download ZIP, extract it, and open the EventEase MK 50 folder.

The application folder should contain `server.py`, `setup_email.py`, `index.html`, `seed.json`, `css` and `js`. SMTP configuration is entered when launching the application. There is no need to change, commit or push the code when configuring email on another device. Keep passwords private.

## 2. Install Python

EventEase requires Python 3.10 or later. Download Python from [python.org](https://www.python.org/downloads/). A recent Python 3 release is suitable.

### On macOS

1. Install Python using the macOS installer.
2. Open Terminal and enter:

```sh
python3 --version
```

The command should show Python 3.10 or newer.

### On Windows

1. Install Python for Windows from the official download page. If the installer offers the option to add Python to PATH, enable it.
2. Open PowerShell and enter:

```powershell
py --version
```

If `py` is unavailable but Python is installed, try `python --version`. If neither command works, reopen PowerShell after installing Python.

No npm packages or pip dependencies are required for the current EventEase server.

## 3. Prepare the sending Google account

A dedicated Gmail account for EventEase is convenient. You can use a Google account that allows App Passwords.

1. Sign in to the Google account you intend to use as the email sender.
2. Go to [Google Account Security](https://myaccount.google.com/security).
3. Enable [2-Step Verification](https://myaccount.google.com/signinoptions/two-step-verification).
4. Open [App Passwords](https://myaccount.google.com/apppasswords).
5. Name the app **EventEase**, select Create, and copy the generated 16-character App Password. The account may ask you to sign in again.
6. Keep the code private. The setup script accepts it with or without the spaces displayed by Google.

Use the App Password in the launcher. Your normal Google account password will not work for this setup.

Some managed college/work accounts, Advanced Protection accounts and accounts with certain 2-Step Verification configurations do not provide App Passwords. If the option is unavailable, use an authorized Google account that supports it or an SMTP provider supplied by the college.

Google reference: [How to create App Passwords](https://support.google.com/accounts/answer/185833).

## 4. Start the guided setup

### On macOS

1. Open Terminal.
2. Type `cd ` (including a space), drag the extracted `EventEase MK 50` folder from Finder into Terminal, then press Return.
3. Run:

```sh
python3 setup_email.py
```

### On Windows

1. Open the extracted `EventEase MK 50` folder in File Explorer.
2. Click the address bar, type `powershell`, and press Enter. PowerShell should open in that folder.
3. Run:

```powershell
py setup_email.py
```

If your system uses `python` instead of `py`, run `python setup_email.py`.

### Answer the four prompts

| Prompt | Input |
|---|---|
| Google account email used to send OTPs | Full email address of the Google account from Step 3 |
| Google App Password | Paste the 16-character password you generated. The input stays hidden. |
| College email domain | Enter only the part after @ from the students' official email address (for example, `college.edu.in`). Use the actual campus domain. Comma-separated domains are also supported. Leave blank to accept academic domains ending in .edu, .edu.in, or .ac.in. |
| Organizer access key | Choose a private key that only organizers know. Press Enter if you only want student registration. |

The setup launcher uses the following Gmail SMTP settings:

| Setting | Value |
|---|---|
| SMTP server | smtp.gmail.com |
| Port | 587 |
| Encryption | STARTTLS |
| Username | Your sending Google email address |
| Password | Your Google App Password |

It checks secure SMTP authentication before starting EventEase. No email is sent during the authentication check. The credential is kept in memory for the session. [Gmail SMTP settings](https://support.google.com/mail/answer/7104828).

If setup succeeds, it prints the local URL. Normally this is `http://127.0.0.1:8090/`. If another preview occupies that port, it automatically selects the next available port. Open the exact URL printed in the terminal. Keep the terminal open.

## 5. Test real registration

1. Open the website URL printed by the terminal.
2. Check that the events page displays **Live bookings** instead of **Email setup pending**.
3. Select an open event and click Register.
4. Enter your name, student ID/USN, department/semester, and an official college email address you can access.
5. Click **Send email code**.
6. Open the college mailbox and look for “Your EventEase verification code”. Check spam if needed.
7. Enter the six-digit code within five minutes and click Verify code.
8. The application will issue a QR pass, create a confirmed reservation, update the seat count and show the ticket in My Tickets.
9. Click Download QR pass to save the pass image.

The sender can be a Gmail account. The student recipient must use a permitted academic email address; personal Gmail registrations are blocked.

Test an invalid or personal email address to see the validation popup. Test a valid college address to confirm actual email delivery. The fresh example events start with zero bookings, and the counts update only after successful verification.

## 6. Configure organizer tools (optional)

At setup time, enter an organizer access key. Then:

1. Click Organizer access on the website.
2. Enter the key you selected.
3. Manage event and club details or view attendee rosters.
4. To test gate entry, open Verify QR, paste a valid ticket ID or QR scanner payload, and confirm check-in.
5. Verify the same ticket a second time. EventEase displays an already-checked-in message.

The organizer key is independent of the sending email App Password.

## 7. Stop and restart

- Press Ctrl+C in the server terminal to stop the website.
- When restarting with email enabled, rerun `python3 setup_email.py` on macOS or `py setup_email.py` on Windows and enter your settings again.
- You can reuse the same App Password while it remains valid.
- Event and booking data persist in `eventease.sqlite3` in the project folder. Keep that file if you want to retain registrations across restarts.
- The Python script prompts for SMTP credentials each time. No credentials are saved in the project files.
- The application can also be run without configured email using `python3 server.py` or `py server.py`.

## Troubleshooting

| Problem | What to check |
|---|---|
| Python command not found | Install Python, reopen the terminal, then try the OS-specific command above. |
| Cannot find setup_email.py | Make sure the terminal is in the extracted EventEase MK 50 folder. |
| App Password option missing | Check 2-Step Verification and account eligibility; some managed accounts restrict the feature. |
| Gmail rejected the login | Confirm the app password belongs to the exact sender account, and generate a new one if it was revoked. |
| Cannot connect to SMTP | Verify internet access and access to smtp.gmail.com port 587. |
| Certificate validation failed | For a python.org macOS installation, complete its Install Certificates setup; check the Python trust store or network. |
| Website URL differs | Open the precise port printed by the launcher. Another server may already use 8090. |
| Email setup pending | You may be viewing an older server. Open the configured server URL printed by the launcher. |
| College email rejected | Verify the domain you entered in the launcher matches the actual student email domain. |
| Code has not arrived | Check inbox and spam, check the entered address, and wait at least one minute before resending. |
| Code expired or repeatedly incorrect | Request a fresh OTP and enter it before five minutes pass. |
| Event marked closed or full | Organizers can configure eligible dates, registration status and capacity. A new database starts with the repository's sample listings. |

## Multiple computers and shared registrations

Any compatible computer can run the project. Each local installation has its own SQLite database, so two independently run local servers will have independent booking counts. A real campus deployment needs one shared backend/database with an accessible HTTPS URL, the appropriate campus email domain allowlist and an authorized SMTP service. All students would use that deployment URL.

The local launcher is deliberately bound to 127.0.0.1, so it is for individual demonstrations on the host computer. No production hosting or shared infrastructure is required to test on localhost.
