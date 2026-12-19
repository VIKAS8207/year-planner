# Security policy

YearReflector holds personal data (journals, photos, listening, searches), so security reports are taken seriously. This policy follows the spirit of the [Kubernetes security release process](https://github.com/kubernetes/security/blob/main/security-release-process.md), scaled to a one-maintainer project.

## Reporting a vulnerability

**Do not open a public issue.** Use GitHub's private channel: *Security → Report a vulnerability* on this repository. Include steps to reproduce, affected version or commit, and impact.

If a vulnerability is reported publicly by mistake, it is treated as already disclosed: the fix is prioritised immediately.

## What happens next

| Step | Target |
|---|---|
| Acknowledge the report | 3 days |
| Triage: reproduce, score with [CVSS 3.1](https://www.first.org/cvss/calculator/3.1), decide severity | 7 days |
| Fix, developed on a private branch or draft advisory (no public PR for Critical/High) | Critical/High: 7 days. Medium: next release. Low: normal public fix |
| Release and publish an advisory: severity, impact, affected and fixed versions, workaround | Same day as the fix. Never on a Friday |
| Credit the reporter (if they wish) and request a CVE for High/Critical | At disclosure |

Severity guide (CVSS base score): Low < 4.0, Medium 4.0–6.9, High 7.0–8.9, Critical 9.0+. The maintainer has the final say; CVSS is a guide, not a verdict. If a fix is delayed and a mitigation exists, users are warned first.

After any High or Critical issue, a short blameless post-mortem is written within 3 days.

## Supported versions

Only the latest commit on `main`.

## Security model

- Listens on `127.0.0.1` only. Requests with a non-loopback `Host` (DNS rebinding) or a cross-site `Origin` on writes are refused.
- Strict Content-Security-Policy and other headers; no third-party scripts.
- Data never leaves the machine except what you approve: AI generation (your chosen provider, redacted) and Gemini thumbnails for folders you consent to. See the "What leaves this machine" table in Settings.
- API keys are stored in the local database (owner-only directory), never returned by the API, never logged.
- Rate limits on endpoints that can spend money on a cloud AI provider.
- Original photos are served only from folders you connected; system, home and hidden folders cannot be connected.
- Automated: `npm audit` and tests run in CI; Dependabot proposes dependency updates weekly.

## Out of scope

Attacks that need local access to your unlocked machine or database files, and running the server exposed to a network (it is not designed for that).
