# Privacy

* Paperflow runs entirely inside your Nextcloud. Documents, extracted text and the learned model never leave the
  server, unless an administrator enables one of the optional Nextcloud AI features (off by default). Then only
  the extracted text (refinement), the image (OCR fallback) or computed totals (answers) go to the AI provider
  configured in this Nextcloud - which can be a local model.
* Every database query is filtered by the user id. Administrators cannot browse other people's documents in the app.
* The learned data per user (classifier word counts, known senders with their IBAN / VAT id / e-mail domain) is stored
  in the app's own table and deleted together with the account.
* The payment QR codes (EPC/GiroCode) are generated in the browser; no external service is used. The app loads no
  scripts, fonts or images from the internet.
* Thumbnails are kept in the app data folder; deleting a document's file removes it from Paperflow.
