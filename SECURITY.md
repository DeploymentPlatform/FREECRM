# Security

Businesses keep customer phone numbers, payments and health details in Sahaya CRM, so we take security seriously.

## Report a problem privately

**Do not open a public issue for security problems.**

Use GitHub's private reporting: open the **Security** tab of this repository and click **Report a vulnerability**. Tell us:

- what the problem is and what an attacker could do with it
- steps to reproduce it (a small example is perfect)
- the version or commit you tested

We will reply within 7 days, keep you updated, and credit you when the fix is released (unless you prefer not to be named).

## Supported versions

Security fixes go into the latest release. Please update to the newest version before reporting.

## Keep your own install safe

- Run it behind HTTPS (for example with Caddy, Nginx or your hosting panel) and set `COOKIE_SECURE=true`.
- If it runs behind a proxy, set `TRUST_PROXY=true` so login limits see the real visitor address.
- Use strong passwords. Give team members the **Member** role unless they need to change the setup.
- Treat API tokens like passwords. Delete tokens you no longer use in **Settings → API & integrations**.
- Back up the database file (`data/sahaya.db`, or `/data/sahaya.db` in Docker) regularly and keep backups private.
- Only add webhook URLs you trust. Automations send record details to those URLs.
