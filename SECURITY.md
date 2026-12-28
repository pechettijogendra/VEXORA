# Security Policy

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Report privately via GitHub's [private vulnerability reporting](../../security/advisories/new)
feature, or email the repository owner directly.

Include:

- A description of the vulnerability and its potential impact.
- Steps to reproduce or a proof of concept.
- Affected versions/commits, if known.

You can expect an acknowledgement within a few days. If the report is
confirmed, a fix and credit (if desired) will follow before public disclosure.

## Scope

This project is currently frontend-only — no backend, authentication, or user
data storage beyond `localStorage` configuration state. Reports about the
3D rendering pipeline, dependency vulnerabilities, or XSS in user-supplied
configuration imports are welcome.
