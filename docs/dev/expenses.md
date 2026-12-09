# Expense reports

Pure rules in `lib/Domain/ExpenseReport.php` (integer cents, VAT taken out of the gross amount and rounded half up per receipt, manual exchange rates in micro-units,
selection rules, category and VAT detection, CSV, file names, numbering, status flow) and `lib/Domain/ReportPdf.php` (PDF writer without libraries:
cover sheet, itemised table, receipt pages as JPEG with the number stamped). `lib/Service/Expenses.php` stores reports in `pf_reports`
(lines and settings as JSON), writes `/Paperflow/Reports/<year>/`, shares through `Shares::publish`, and proposes reimbursement bookings with `PaymentMatcher`
(a submitted report is a receivable, the report number the reference). Deleting writes an `expense_del` entry to `pf_log`; `POST /api/expenses/undo/{logId}` restores it.

API (all under `/apps/paperflow/api`): `GET expenses`, `POST expenses/candidates|preview|dismiss`, `POST expenses` (create), `GET|PUT|DELETE expenses/{id}`,
`POST expenses/{id}/status|export|share`, `GET expenses/{id}/download/{pdf|csv|zip}`, `POST expenses/undo/{logId}`, `GET viewer-test`.
UI: `js/pf-expenses.js` (+ `pf-i18n-050.js`, `css/pf-expenses.css`). Tests: `tests/Domain/ExpenseReportTest.php`, `ReportPdfTest.php`, `tests/frontend/expenses.test.js`, `tests/e2e/expenses.py`, `expenses_ui.py`, `viewer.py`.
