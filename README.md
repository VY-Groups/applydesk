# Applydesk

A private, single-user job search and application assistant.

Applydesk imports LinkedIn job-alert emails, reads job-post screenshots, matches job descriptions to a verified résumé, prepares application drafts, and tracks follow-ups. Its core features use local data. Optional Gmail integration creates drafts for the user to review and send, and an optional local Ollama model can help with rewriting.

## Quick start

Use Python 3.10 or newer and a modern browser.

- Windows: run `Start-Windows.cmd`.
- Linux or macOS: run `sh start.sh`.
- Open [the local app](http://127.0.0.1:8765), upload your résumé under **My profile**, and add a job under **Job inbox**.

See [START-HERE.md](START-HERE.md) for instructions, optional Gmail and Ollama setup, storage and privacy details, and limitations.

## Tests

Run the automated checks from the repository root.

```sh
python3 -m unittest discover -s tests -v
node --test tests/engine.test.mjs
```

Node 22 or newer is required for the JavaScript tests.

## Privacy

Keep your résumé, job history, exported emails, backups and Google OAuth credentials outside this repository. Never commit them. The application does not automate LinkedIn website interactions or send email automatically.

Third-party component notices are in [dist/vendor/licenses](dist/vendor/licenses/).

