"""Interactive Gmail SMTP setup for a local EventEase server.

Credentials are entered privately and kept only for this server session.
"""
import argparse
import getpass
import os
import re
import smtplib
import ssl
import sys
from http.server import ThreadingHTTPServer


def collect_settings():
    sender = input("Google account email used to send OTPs: ").strip().lower()
    if not re.fullmatch(r"[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}", sender):
        raise ValueError("Enter the complete Google account email address.")

    password = "".join(getpass.getpass("Google App Password (hidden): ").split())
    if len(password) != 16:
        raise ValueError("Enter the 16-character Google App Password.")

    domains = input("College email domain (after @; leave blank for academic domains): ").strip().lower()
    domains = ",".join(domain.strip().removeprefix("@") for domain in domains.split(","))
    if domains and any(
        not re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,}", domain)
        or domain in {"gmail.com", "googlemail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "proton.me", "protonmail.com"}
        for domain in domains.split(",")
    ):
        raise ValueError("Enter an official college email domain, such as college.edu.in.")

    key = getpass.getpass("Choose an organizer access key (hidden; Enter to disable): ").strip()
    return {
        "SMTP_HOST": "smtp.gmail.com",
        "SMTP_PORT": "587",
        "SMTP_SECURITY": "starttls",
        "SMTP_USER": sender,
        "SMTP_FROM": f"EventEase <{sender}>",
        "SMTP_PASSWORD": password,
        "COLLEGE_EMAIL_DOMAINS": domains,
        "EVENTEASE_ADMIN_KEY": key,
    }


def verify_smtp(settings):
    """Check authentication without sending an email."""
    with smtplib.SMTP(settings["SMTP_HOST"], int(settings["SMTP_PORT"]), timeout=20) as client:
        client.starttls(context=ssl.create_default_context())
        client.login(settings["SMTP_USER"], settings["SMTP_PASSWORD"])


def choose_server(handler, preferred_port):
    for port in range(preferred_port, min(preferred_port + 20, 65536)):
        try:
            return ThreadingHTTPServer(("127.0.0.1", port), handler)
        except OSError as error:
            # A running local preview may already occupy the requested port.
            if error.errno not in (48, 98, 10048):
                raise
    raise OSError("No available local port found. Stop an existing local server or choose another port.")


def main():
    if sys.version_info < (3, 10):
        print("EventEase requires Python 3.10 or newer.")
        return 1

    parser = argparse.ArgumentParser(description="Configure Gmail SMTP and launch EventEase.")
    parser.add_argument("--port", type=int, default=8090, help="Preferred localhost port")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("port must be between 1 and 65535")

    print("\nEventEase email OTP setup")
    print("Create a Google App Password at https://myaccount.google.com/apppasswords first.")
    print("Your credentials will be used for this running session only.\n")
    try:
        settings = collect_settings()
        print("\nChecking secure Gmail SMTP authentication...")
        verify_smtp(settings)
    except ValueError as error:
        print(f"Setup incomplete: {error}")
        return 1
    except smtplib.SMTPAuthenticationError:
        print("Gmail rejected the login. Confirm the sender account, 2-Step Verification and App Password.")
        return 1
    except ssl.SSLError:
        print("Could not establish a trusted TLS connection. Check the Python certificate setup and network.")
        return 1
    except (OSError, smtplib.SMTPException):
        print("Unable to connect to Gmail SMTP. Check network access to smtp.gmail.com on port 587.")
        return 1

    # The server reads these values on import. Nothing is saved to a settings file.
    os.environ.update(settings)
    import server

    print("Gmail SMTP authentication succeeded.")
    with choose_server(server.Handler, args.port) as httpd:
        server.initialize()
        port = httpd.server_address[1]
        print(f"Open http://127.0.0.1:{port}/ in your browser.")
        print("Keep this terminal open. Press Ctrl+C to stop the server.")
        if not server.ADMIN_KEY:
            print("Organizer tools are disabled for this session.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nEventEase stopped.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
