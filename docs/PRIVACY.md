# Privacy

* Paperflow runs entirely inside your Nextcloud. Documents, extracted text and the learned model never leave the
  server, unless an administrator enables one of the optional Nextcloud AI features (off by default). Then only
  the extracted text (refinement), the image (OCR fallback) or computed totals (answers) go to the AI provider
  configured in this Nextcloud - which can be a local model.
* Every database query is filtered by the user id. Administrators cannot browse other people's documents in the app.
* The learned data per user (classifier word counts, known senders with their IBAN / VAT id / e-mail domain) is stored
  in the app's own table and deleted together with the account.
* **Shared spaces** are the one deliberate exception: a space's documents are records of the space owner and are
  visible to the space's members (editors can change them, viewers only read). The history of such a document names
  who changed it (the acting user), so members can see each other's edits. Personal documents are never
  included. Due-date and warranty reminders for a shared document go to every member; the calendar entry, if
  enabled, is created only in the owner's calendar. The scope learning (which senders belong to a space) is kept
  in the owner's learned memory and never leaves the server. An administrator can switch shared spaces off
  entirely (Settings in the Nextcloud administration).
* Duplicate detection compares the owner's personal and shared documents with each other; a member is never told
  about a document they cannot open (the duplicate mark is hidden from them).
* **Paid?** reads a bank export in the browser. The file, the names and the purposes in it are never sent to the server,
  stored or logged. When you save, the bill keeps date, amount and direction of its payments (and the total when one
  payment covered several bills).
* The payment QR codes (EPC/GiroCode) are generated in the browser; no external service is used. The app loads no
  scripts, fonts or images from the internet.
* Thumbnails are kept in the app data folder; deleting a document's file removes it from Paperflow.
