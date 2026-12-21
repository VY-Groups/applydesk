# Applydesk 1.0

A single-user job search assistant for DevOps, cloud and infrastructure roles. The private web edition and the desktop edition use the same interface. You can change all job preferences.

## जल्दी शुरू करें

1. Windows पर ZIP को पूरा निकालें। Python 3.10 या नया इंस्टॉल हो तो **Start-Windows.cmd** खोलें। Linux या macOS पर इसी फ़ोल्डर में `sh start.sh` चलाएँ।
2. ब्राउज़र में **My profile** खोलें। अपना PDF चुनें, नाम, ईमेल, अनुभव और स्किल जाँचें, फिर **Save profile** दबाएँ। उदाहरण वाली नौकरियाँ आपके असली इनबॉक्स से अलग हैं।
3. **Add job** में पोस्ट पेस्ट करें या **Read screenshot** से अंग्रेज़ी वाला स्क्रीनशॉट चुनें। पद, कंपनी और HR का ईमेल मूल पोस्ट से मिलाएँ। फिर **Add to inbox** दबाएँ।
4. **Prepare application** से ड्राफ़्ट बनाएँ। **Review email** में पता और PDF जाँचें। **Download .eml** में PDF भी रहेगा। Gmail कनेक्ट किया है तो **Create Gmail draft** से ड्राफ़्ट बना सकते हैं। भेजने के लिए Gmail में ड्राफ़्ट खोलें।
5. आवेदन जमा करने के बाद **Activity** में **Applied** दर्ज करें। **Applications** में **Follow-up due** से अगली कार्रवाई देखें।

फ़ोन और कंप्यूटर का डेटा अलग रहता है। **Data & backup** से अपना JSON सुरक्षित रखें। दूसरे डिवाइस पर JSON बहाल करने के बाद PDF फिर से चुनना होगा। Gmail का पासवर्ड या OAuth फ़ाइल कभी चैट में साझा न करें।

## Run locally

Use a recent Chromium-based browser and [Python 3.10+](https://www.python.org/downloads/). The base app needs only Python’s standard library. Keep the terminal open while you work. Press Ctrl+C to stop it. Keep the extracted folder together, including dist/vendor. A PDF, API key or paid service is unnecessary for exploring the sample workspace.

| Platform | Start |
| --- | --- |
| Windows | Double-click **Start-Windows.cmd**. If you prefer a terminal, run `py -3 start.py`. |
| Linux / macOS | In this folder, run `sh start.sh`. |
| Already running | Open [Applydesk locally](http://127.0.0.1:8765) in your usual browser profile. |

The desktop service listens only on 127.0.0.1 port 8765. Use a trusted personal computer. Do not expose the service through a tunnel, reverse proxy or shared computer. Opening index.html directly skips the desktop service and may prevent module and PDF loading.

## Set up your application workflow

- **My profile** reads text PDFs up to 6 MB and 30 pages. Enter details manually for scanned PDFs. Check all extracted fields. Adding a new PDF clears the default example sentences to prevent accidentally reusing the previous résumé’s claims.
- **Experience examples** accepts one sentence per line. Use examples you can substantiate. The draft builder chooses one with the closest vocabulary to the job. For instance, if accurate, “I maintain Jenkins pipelines for Java services.” A default experience sentence is optional.
- **Add job** supports pasted descriptions, PNG, JPEG and WebP screenshots up to 12 MB. For better OCR, crop to the job description with the email address visible. Check the employer’s address letter by letter. If several addresses are present, select the correct one manually. Avoid personal or unexpected payment requests.
- **Import alerts** accepts text with LinkedIn job links on their own lines or complete postings separated by a line containing `---`. Review titles before adding. The parser can miss unusual layouts. Add a job manually if necessary. Open source links yourself to check the current vacancy.
- Save or archive a role, move it into **Applications** with **Save draft**, then update dates, stage and notes in **Activity**. **Applied** records a manual confirmation. The follow-up is a tracker date, without an external notification. Check **Applications → Follow-up due**. A closed or archived job clears the reminder.
- With no hiring email available, use **Copy message** and the original application form. Use LinkedIn Easy Apply directly for those roles. Applydesk never submits a form or sends an email. A downloaded EML contains the PDF and is marked unsent. Some clients display EML as read-only. Use the Gmail draft flow below or attach the PDF manually in those clients.
- **Data & backup** exports a job CSV for spreadsheets and a JSON backup for restoring the personal workspace. Restore replaces the current personal data. Back up before restoring. The JSON includes personal fields, contacts and messages. The résumé file and Gmail credentials are excluded. Store the JSON privately. Exported EML files contain personal data and the attached PDF.

## Optional desktop Gmail integration

The private web app works without Gmail access. Connecting Gmail in ChatGPT does not grant access to a separate program on your computer. To enable scheduled imports and Gmail drafts for your own account, use your own Google Cloud project.

1. In [Google Cloud Console](https://console.cloud.google.com/), select or create a project and enable the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com). Configure the OAuth consent screen in Google Auth Platform. For an external app in testing, add your Gmail address as a test user. Follow [Google’s Python quickstart](https://developers.google.com/workspace/gmail/api/quickstart/python) for the Google Cloud steps.
2. Create an OAuth client of type **Desktop app** under **Clients**. Download its JSON. Never put it in the app folder, the web app, a shared drive or version control. Use the fixed location below and restrict it to your account.
3. On Windows run **Enable-Gmail.cmd** once from the extracted package. This installs the optional dependencies into a local virtual environment. Save your file as `%USERPROFILE%\.applydesk\google-desktop.json`. Make sure Windows did not append another .json extension.
4. For Linux or macOS use the commands below in the extracted folder. Adjust the downloaded filename in the install command.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-gmail.txt
mkdir -p -m 700 "$HOME/.applydesk"
install -m 600 "$HOME/Downloads/client.json" "$HOME/.applydesk/google-desktop.json"
sh start.sh
```

5. Restart the desktop app. Open **Automation → Connect Gmail**. Sign in directly with Google. Review the [Gmail permissions](https://developers.google.com/workspace/gmail/api/auth/scopes). The read scope can read mailbox content. The compose scope allows managing drafts and sending messages. Applydesk queries selected LinkedIn alert senders and uses only the draft creation endpoint for writes. If you do not want to grant those permissions, use manual import and EML.
6. In [LinkedIn Jobs](https://www.linkedin.com/jobs/), set [email alerts](https://www.linkedin.com/help/linkedin/answer/a511279) for your preferred searches. Try DevOps Engineer in Noida, Cloud Engineer in Delhi NCR and Site Reliability Engineer in remote India. Set the delivery address to the linked account.
7. Choose **Sync now** or select a 15, 30, 60 or 180 minute interval and save. The schedule defaults to Manual. The desktop process and network must be available. The browser can be closed during scheduled polling. Reopen the usual desktop browser to load the queue. A desktop process restart requires a fresh Google sign-in. The interval is remembered. **Disconnect** clears the local mailbox queue, draft receipts and interval. To revoke Google consent, use [Google Account connections](https://myaccount.google.com/connections).
8. For jobs with a verified employer email, set the profile sender to your connected Gmail address. Open **Prepare application → Review email → Create Gmail draft**. Inspect the message and PDF in Gmail and send it there. Existing Gmail drafts do not update when you edit a local copy. If a write times out, check Gmail Drafts before proceeding. A local receipt blocks replay on that job while retained.

### What the importer can see

Each run checks up to 120 recent messages from the past 14 days at four LinkedIn job-alert sender addresses, listed in desktop/bridge.py. The parser extracts direct LinkedIn job links and nearby text from plain text or HTML. It never opens a LinkedIn session or follows tracking links. Alerts often omit the description and employer email. These fields stay empty until you supply them. Forwarded or localized messages, uncommon sender addresses and redirect-only links may need manual import. An alert sender address does not verify the employer.

Imported LinkedIn IDs are deduplicated. For manually added jobs without a shared URL, the app compares the role and employer or email, with location when available. Review reposts or separate requisitions yourself. The desktop queue retains up to 1,200 job records per account. The personal workspace supports up to 2,000 jobs. Clear or back up older jobs periodically.

## Matching and AI

- Names and skills are extracted with text parsing and a DevOps vocabulary. English screenshot OCR uses the bundled Tesseract LSTM model. The app displays an interpretable fit score from skill overlap (55 points), target roles (25), location (10) and years of experience (10). Unknown locations and years get half credit. Optional qualifications can count. Missing descriptions or unrecognized skills produce no percentage. This score cannot estimate the likelihood of being hired.
- **Relevant** and **Skip** train a Bernoulli naïve Bayes preference model locally. At least one rating of each type is needed. Its adjustment is limited to 10 points in either direction. **Skip** is feedback only. Archive to hide a job.
- Default drafts use verified profile text, matched skills and BM25 ranking of your examples. The optional generative writer can rewrite a single draft with [Ollama](https://docs.ollama.com/api/chat) on your computer. Install Ollama separately and choose a local model you have permission and capacity to run. Use `ollama list` to get the exact installed model name including its tag. Enter it under **Automation**, save it and choose **Rewrite with local AI** in a draft. This passes the job title, company, relevant skills and current message including its signature to the local Ollama service on port 11434. Only use a local model you trust. Check every generated statement.
- No LinkedIn password, cookies, scraping or browser automation are used. See [LinkedIn’s automated activity policy](https://www.linkedin.com/help/linkedin/answer/a1341543).

## Storage and troubleshooting

The PDF, profile, ratings and personal jobs live in the browser’s IndexedDB. The private web app and desktop use separate browser origins. Private windows may lose data when closed. No cloud synchronization is enabled. The desktop settings directory stores the optional OAuth client config and SQLite alert cache, including application IDs and draft receipts. Tokens are held in memory. Neither local storage nor the backup is encrypted by the program. Use a locked user account and device encryption. To erase all desktop data, disconnect Gmail, clear the personal workspace, stop the process, then remove your own .applydesk folder and exported backups if no longer needed.

If Gmail is absent, open the desktop version at the exact local URL. If port 8765 is already in use, close the previous copy. If PDF extraction fails, try a text-based unencrypted PDF. If a listing was updated, edit it and refresh the draft from the profile before exporting. If several tabs are open and changes conflict, reload the stale tab. Keep one active workspace tab.

## Source and tests

- `dist/app.mjs` implements the UI and review flow. `dist/engine.mjs` implements scoring, deduplication, feedback and MIME generation. `dist/files.mjs` handles PDF, OCR and storage.
- `start.py` serves the loopback-only desktop app. `desktop/alerts.py` parses local alert messages. `desktop/bridge.py` handles Google consent, queueing, draft protection and Ollama.
- Run `python3 -m unittest discover -s tests -v` and `node --test tests/engine.test.mjs` with Python 3.10+ and Node 22+ for the automated checks. The tests use synthetic messages and simulated service responses. They never contact an employer. Run a live sync and inspect a single draft on your own machine after connecting.
- Third-party assets include PDF.js, Tesseract.js, Tesseract.js Core, English tessdata, Lucide, Inter and Manrope. License notices are under `dist/vendor/licenses` and alongside the bundled worker files.

