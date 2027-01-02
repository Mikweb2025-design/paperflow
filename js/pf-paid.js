/* Paperflow - "Paid?" (Insights > Paid?, block in every bill): drop a bank export and every payment is tied to the bill it belongs to. The
 * loose ends stay visible: bills without a payment, payments without a bill, paid twice, wrong amount, late, came back.
 * The file is read and matched here in the browser (js/pf-paid-engine.js). It is never uploaded and never stored; only pairs the user
 * saves go to the server, as date and amount. Browser: PF.views.paid, PF.paidBlock, PF.paidDrop. Node: require() gives strings and helpers. */
(function (root) {
  'use strict';
  var PA = {};

  PA.STRINGS = {
    en: {
      sub_paid: 'Paid?', nvd_paid: 'Drop a bank export: every payment tied to its bill, the loose ends left over',
      pa_title: 'Paid?', pa_sub: 'Drop a bank export and see every payment tied to its bill. What stays loose is what you wanted to know.',
      pa_drop_h: 'Drop your bank export here', pa_drop_p: 'CSV, CAMT.053 (XML) or MT940, as your online banking offers it. Several files at once are fine.', pa_pick: 'Choose file', pa_add: 'Add a file',
      pa_private: 'The file is read in this browser. It is not uploaded and not stored. If you save a result, only date and amount are kept on the bill.',
      pa_wait_0: 'There is no bill with an amount in your archive yet. File a few invoices first, then there is something to compare.', pa_wait_1: '1 open bill is waiting for an answer.', pa_wait_n: '{n} open bills are waiting for an answer.', pa_wait_none: 'No bill is open. An export still shows what was paid twice, late or without a bill.',
      pa_reading: 'Reading…', pa_bills: 'Your bills', pa_bank: 'Your bank',
      pa_h_twice: 'paid twice', pa_h_returned_1: '1 payment came back', pa_h_returned_n: '{n} payments came back', pa_h_missing_1: '1 bill without a payment', pa_h_missing_n: '{n} bills without a payment', pa_h_wrong_1: '1 amount does not fit', pa_h_wrong_n: '{n} amounts do not fit', pa_h_check_1: '1 pair to look at', pa_h_check_n: '{n} pairs to look at', pa_h_fit: 'No loose ends', pa_h_none: 'Nothing fits together here',
      pa_line: '{bookings} bookings from {from} to {to}. {paired} tied to a bill.', pa_line_more: 'Also:', pa_f_all: 'All', pa_f_loose: 'Loose ends', pa_f_check: 'Please check', pa_f_fit: 'Tied',
      pa_st_paid: 'Paid', pa_st_late: 'Paid late', pa_st_accepted: 'Paid', pa_st_short: 'Too little', pa_st_over: 'Too much', pa_st_twice: 'Paid twice', pa_st_returned: 'Came back', pa_st_check: 'Please check', pa_st_missing: 'No payment found', pa_st_early: 'Not judged', pa_st_later: 'Not judged', pa_st_elsewhere: 'Paid another way', pa_st_done: 'Marked as paid', pa_st_quiet: 'Not judged', pa_st_nobill: 'No bill',
      pa_s_paid: 'Paid on {date}.', pa_s_late: 'Paid on {date}, {days} days after the due date.', pa_s_late_1: 'Paid on {date}, 1 day after the due date.', pa_s_accepted: 'Paid on {date}. The difference of {diff} is accepted.', pa_s_discount: 'Paid on {date} with the cash discount printed on the bill ({diff} less).',
      pa_s_short: '{paid} of {amount} arrived: {diff} are missing.', pa_s_over: '{paid} instead of {amount}: {diff} too much.', pa_s_twice: 'Paid more than once: {dates}. {diff} should come back to you.', pa_s_returned: 'The payment came back. This bill is open again.',
      pa_s_missing: 'No payment in this export, which covers {from} to {to}. It may have been paid from another account, by card or in cash.', pa_s_check: 'There is a booking that could belong to it. You decide.', pa_s_multi: 'A booking quotes this bill together with others, but the amounts do not add up.', pa_reminder: 'A reminder for it is in your archive too.',
      pa_lv_3: 'Sure', pa_lv_2: 'Likely', pa_lv_1: 'Maybe', pa_lv_0: 'Confirmed by you', pa_lv_k: 'Saved',
      pa_w_amount: 'Same amount to the cent', pa_w_discount: '{v} % cash discount, as printed on the bill', pa_w_discount_late: 'Exactly {pct} % less, but the discount was only valid for {v} days', pa_w_number: 'Bill number {v} in the purpose', pa_w_number_part: 'Part of the bill number {v} in the purpose', pa_w_ref: 'Number {v} from the letter in the purpose', pa_w_iban: 'Same account', pa_w_iban_other: 'Other account than on the bill: {v}', pa_w_name: 'Same name', pa_w_name_like: 'Similar name: {v}', pa_w_name_other: 'Other name: {v}',
      pa_w_date_0: 'On the day of the bill', pa_w_date_n: '{v} days after the bill', pa_w_date_b: '{v} days before the bill', pa_w_rival: '{v} more could fit as well', pa_w_sum: 'Adds up exactly to {v}', pa_w_numbers: '{v} bill numbers in the purpose', pa_w_only_sum: 'Only this selection of open bills adds up', pa_w_equal: '{v} equal payments', pa_w_diff_less: '{v} less than the bill', pa_w_diff_more: '{v} more than the bill', pa_w_gap_0: 'On the same day', pa_w_gap: '{v} days apart', pa_w_same_words: 'Same purpose, word for word', pa_w_back: '{v} came back', pa_w_known: 'You saved this payment before',
      pa_k_group: 'One payment for {n} bills', pa_k_parts: '{n} part payments', pa_k_twice: 'Second payment?', pa_k_back: 'Money back?', pa_k_one: 'Does this belong together?',
      pa_tie: 'Belongs together', pa_cut: 'Cut', pa_untie: 'Take back', pa_fine: 'The amount is fine', pa_open: 'Open bill', pa_copy: 'Copy message', pa_copied: 'Message copied',
      pa_mail: 'Hello,\n\nyour invoice {no} of {date} over {amount} was paid more than once: {dates}.\nPlease refund {diff} to the account the payment came from.\n\nKind regards',
      pa_sec_loose: 'Loose ends', pa_sec_check: 'Please check', pa_sec_check_p: 'These pairs are not proven. Nothing is counted until you say so.', pa_sec_nobill: 'Payments without a bill', pa_sec_nobill_p: 'Nothing in your archive fits these. Senders you already have bills from come first: their bill is probably missing.',
      pa_known: 'You have other bills from this sender', pa_times: '{n} payments', pa_times_1: '1 payment', pa_hint_settled: 'Quotes a bill that is already settled', pa_hint_multi: 'Quotes {n} bills, but is {diff} off their sum',
      pa_sec_not: 'Not judged', pa_not_early_1: '1 bill is older than this export: it may have been paid before.', pa_not_early_n: '{n} bills are older than this export: they may have been paid before.', pa_not_later_1: '1 bill was not yet due for long enough when this export ends.', pa_not_later_n: '{n} bills were not yet due for long enough when this export ends.', pa_not_elsewhere_1: '1 bill says it was paid another way (card, PayPal, cash).', pa_not_elsewhere_n: '{n} bills say they were paid another way (card, PayPal, cash).', pa_partial: 'Only the newest 3000 documents were compared.',
      pa_more: 'Show more', pa_save_1: 'Save 1 result', pa_save_n: 'Save {n} results', pa_save_p: 'Keeps date and amount on each bill and marks what is settled as paid. Undo is in the history.', pa_saved: 'Saved on {n} bills', pa_all_saved: 'Everything certain is saved.', pa_readonly: '{n} shared bills are read-only for you and are not saved.',
      pa_clear: 'Forget the files', pa_remove: 'Remove {name}', pa_file: '{n} bookings, {from} to {to}', pa_file_skipped: '{n} lines left out (pending or without amount)', pa_file_guess: 'Columns found by their content: please check the amounts',
      pa_e_pdf: '{name} is a PDF. Put PDF statements into the inbox, Paperflow reads them there. Here it needs CSV, CAMT or MT940.', pa_e_zip: '{name} is packed. Unpack it first and drop the files inside.', pa_e_xls: '{name} is an Excel file. Export CSV from your bank instead.', pa_e_too_big: '{name} is larger than 12 MB.', pa_e_too_many: '{name} has more than 20,000 bookings. Export a shorter period.', pa_e_no_columns: 'No date and amount columns were recognised in {name}.', pa_e_no_rows: 'There are no bookings in {name}.', pa_e_not_camt: '{name} is XML, but not a CAMT bank statement.', pa_e_xml_entity: '{name} contains XML definitions that do not belong in a bank statement. It was not read.', pa_e_xml: '{name} is damaged XML.', pa_e_read: '{name} could not be read.',
      pa_row_bill: 'Bill {name}, {amount}, {state}', pa_row_tx: 'Booking {date}, {name}, {amount}, {state}', pa_hint: 'Choose a line to see why it was tied.', pa_block: 'Paid?', pa_block_open: 'Not checked against your bank yet.', pa_block_go: 'Check with a bank export', pa_block_forget: 'Untie', pa_block_forgotten: 'Payments taken off. The bill is open again.', pa_back: 'came back'
    },
    de: {
      sub_paid: 'Bezahlt?', nvd_paid: 'Bankexport ablegen: jede Zahlung an ihrer Rechnung, die losen Enden bleiben übrig',
      pa_title: 'Bezahlt?', pa_sub: 'Leg einen Bankexport ab und sieh jede Zahlung an ihrer Rechnung. Was lose bleibt, ist das, was du wissen wolltest.',
      pa_drop_h: 'Bankexport hier ablegen', pa_drop_p: 'CSV, CAMT.053 (XML) oder MT940, so wie dein Online-Banking es anbietet. Auch mehrere Dateien auf einmal.', pa_pick: 'Datei wählen', pa_add: 'Datei hinzufügen',
      pa_private: 'Die Datei wird in diesem Browser gelesen. Sie wird weder hochgeladen noch gespeichert. Speicherst du ein Ergebnis, bleiben nur Datum und Betrag an der Rechnung.',
      pa_wait_0: 'In deinem Archiv liegt noch keine Rechnung mit Betrag. Lege zuerst ein paar Rechnungen ab, dann gibt es etwas zu vergleichen.', pa_wait_1: '1 offene Rechnung wartet auf eine Antwort.', pa_wait_n: '{n} offene Rechnungen warten auf eine Antwort.', pa_wait_none: 'Keine Rechnung ist offen. Ein Export zeigt trotzdem, was doppelt, verspätet oder ohne Rechnung bezahlt wurde.',
      pa_reading: 'Wird gelesen…', pa_bills: 'Deine Rechnungen', pa_bank: 'Deine Bank',
      pa_h_twice: 'doppelt bezahlt', pa_h_returned_1: '1 Zahlung kam zurück', pa_h_returned_n: '{n} Zahlungen kamen zurück', pa_h_missing_1: '1 Rechnung ohne Zahlung', pa_h_missing_n: '{n} Rechnungen ohne Zahlung', pa_h_wrong_1: '1 Betrag passt nicht', pa_h_wrong_n: '{n} Beträge passen nicht', pa_h_check_1: '1 Paar zum Ansehen', pa_h_check_n: '{n} Paare zum Ansehen', pa_h_fit: 'Keine losen Enden', pa_h_none: 'Hier passt nichts zusammen',
      pa_line: '{bookings} Buchungen vom {from} bis {to}. {paired} davon gehören zu einer Rechnung.', pa_line_more: 'Außerdem:', pa_f_all: 'Alle', pa_f_loose: 'Lose Enden', pa_f_check: 'Bitte prüfen', pa_f_fit: 'Verknüpft',
      pa_st_paid: 'Bezahlt', pa_st_late: 'Zu spät bezahlt', pa_st_accepted: 'Bezahlt', pa_st_short: 'Zu wenig', pa_st_over: 'Zu viel', pa_st_twice: 'Doppelt bezahlt', pa_st_returned: 'Kam zurück', pa_st_check: 'Bitte prüfen', pa_st_missing: 'Keine Zahlung gefunden', pa_st_early: 'Nicht beurteilt', pa_st_later: 'Nicht beurteilt', pa_st_elsewhere: 'Anders bezahlt', pa_st_done: 'Als bezahlt markiert', pa_st_quiet: 'Nicht beurteilt', pa_st_nobill: 'Keine Rechnung',
      pa_s_paid: 'Bezahlt am {date}.', pa_s_late: 'Bezahlt am {date}, {days} Tage nach der Fälligkeit.', pa_s_late_1: 'Bezahlt am {date}, 1 Tag nach der Fälligkeit.', pa_s_accepted: 'Bezahlt am {date}. Der Unterschied von {diff} ist in Ordnung.', pa_s_discount: 'Bezahlt am {date} mit dem Skonto von der Rechnung ({diff} weniger).',
      pa_s_short: '{paid} von {amount} sind gezahlt: {diff} fehlen.', pa_s_over: '{paid} statt {amount}: {diff} zu viel.', pa_s_twice: 'Mehr als einmal bezahlt: {dates}. {diff} solltest du zurückbekommen.', pa_s_returned: 'Die Zahlung kam zurück. Diese Rechnung ist wieder offen.',
      pa_s_missing: 'Keine Zahlung in diesem Export, der vom {from} bis {to} reicht. Sie kann von einem anderen Konto, per Karte oder bar bezahlt sein.', pa_s_check: 'Es gibt eine Buchung, die dazugehören könnte. Du entscheidest.', pa_s_multi: 'Eine Buchung nennt diese Rechnung zusammen mit anderen, aber die Beträge gehen nicht auf.', pa_reminder: 'Auch eine Mahnung dazu liegt in deinem Archiv.',
      pa_lv_3: 'Sicher', pa_lv_2: 'Wahrscheinlich', pa_lv_1: 'Vielleicht', pa_lv_0: 'Von dir bestätigt', pa_lv_k: 'Gespeichert',
      pa_w_amount: 'Betrag stimmt auf den Cent', pa_w_discount: '{v} % Skonto, wie auf der Rechnung', pa_w_discount_late: 'Genau {pct} % weniger, aber das Skonto galt nur {v} Tage', pa_w_number: 'Rechnungsnummer {v} im Verwendungszweck', pa_w_number_part: 'Teil der Rechnungsnummer {v} im Verwendungszweck', pa_w_ref: 'Nummer {v} aus dem Brief im Verwendungszweck', pa_w_iban: 'Gleiches Konto', pa_w_iban_other: 'Anderes Konto als auf der Rechnung: {v}', pa_w_name: 'Gleicher Name', pa_w_name_like: 'Ähnlicher Name: {v}', pa_w_name_other: 'Anderer Name: {v}',
      pa_w_date_0: 'Am Tag der Rechnung', pa_w_date_n: '{v} Tage nach der Rechnung', pa_w_date_b: '{v} Tage vor der Rechnung', pa_w_rival: '{v} weitere könnten auch passen', pa_w_sum: 'Ergibt zusammen genau {v}', pa_w_numbers: '{v} Rechnungsnummern im Verwendungszweck', pa_w_only_sum: 'Nur diese Auswahl offener Rechnungen geht auf', pa_w_equal: '{v} gleiche Zahlungen', pa_w_diff_less: '{v} weniger als die Rechnung', pa_w_diff_more: '{v} mehr als die Rechnung', pa_w_gap_0: 'Am selben Tag', pa_w_gap: '{v} Tage Abstand', pa_w_same_words: 'Wortgleicher Verwendungszweck', pa_w_back: '{v} kamen zurück', pa_w_known: 'Diese Zahlung hast du schon gespeichert',
      pa_k_group: 'Eine Zahlung für {n} Rechnungen', pa_k_parts: '{n} Teilzahlungen', pa_k_twice: 'Zweite Zahlung?', pa_k_back: 'Geld zurück?', pa_k_one: 'Gehört das zusammen?',
      pa_tie: 'Gehört zusammen', pa_cut: 'Trennen', pa_untie: 'Zurücknehmen', pa_fine: 'Betrag ist in Ordnung', pa_open: 'Rechnung öffnen', pa_copy: 'Nachricht kopieren', pa_copied: 'Nachricht kopiert',
      pa_mail: 'Guten Tag,\n\nIhre Rechnung {no} vom {date} über {amount} wurde mehr als einmal bezahlt: {dates}.\nBitte erstatten Sie {diff} auf das Konto, von dem die Zahlung kam.\n\nMit freundlichen Grüßen',
      pa_sec_loose: 'Lose Enden', pa_sec_check: 'Bitte prüfen', pa_sec_check_p: 'Diese Paare sind nicht bewiesen. Nichts davon zählt, bevor du es sagst.', pa_sec_nobill: 'Zahlungen ohne Rechnung', pa_sec_nobill_p: 'Dazu passt nichts in deinem Archiv. Absender, von denen du schon Rechnungen hast, stehen oben: Da fehlt wahrscheinlich eine.',
      pa_known: 'Von diesem Absender hast du andere Rechnungen', pa_times: '{n} Zahlungen', pa_times_1: '1 Zahlung', pa_hint_settled: 'Nennt eine Rechnung, die schon beglichen ist', pa_hint_multi: 'Nennt {n} Rechnungen, liegt aber {diff} neben deren Summe',
      pa_sec_not: 'Nicht beurteilt', pa_not_early_1: '1 Rechnung ist älter als dieser Export: Sie kann vorher bezahlt worden sein.', pa_not_early_n: '{n} Rechnungen sind älter als dieser Export: Sie können vorher bezahlt worden sein.', pa_not_later_1: '1 Rechnung war am Ende dieses Exports noch nicht lange genug fällig.', pa_not_later_n: '{n} Rechnungen waren am Ende dieses Exports noch nicht lange genug fällig.', pa_not_elsewhere_1: 'Auf 1 Rechnung steht, dass sie anders bezahlt wurde (Karte, PayPal, bar).', pa_not_elsewhere_n: 'Auf {n} Rechnungen steht, dass sie anders bezahlt wurden (Karte, PayPal, bar).', pa_partial: 'Verglichen wurden nur die neuesten 3000 Dokumente.',
      pa_more: 'Mehr zeigen', pa_save_1: '1 Ergebnis speichern', pa_save_n: '{n} Ergebnisse speichern', pa_save_p: 'Hält Datum und Betrag an jeder Rechnung fest und markiert Beglichenes als bezahlt. Rückgängig geht es im Verlauf.', pa_saved: 'An {n} Rechnungen gespeichert', pa_all_saved: 'Alles Sichere ist gespeichert.', pa_readonly: '{n} geteilte Rechnungen kannst du nur lesen, sie werden nicht gespeichert.',
      pa_clear: 'Dateien vergessen', pa_remove: '{name} entfernen', pa_file: '{n} Buchungen, {from} bis {to}', pa_file_skipped: '{n} Zeilen ausgelassen (vorgemerkt oder ohne Betrag)', pa_file_guess: 'Spalten am Inhalt erkannt: Bitte prüfe die Beträge',
      pa_e_pdf: '{name} ist ein PDF. Leg PDF-Auszüge in den Eingang, dort liest Paperflow sie. Hier braucht es CSV, CAMT oder MT940.', pa_e_zip: '{name} ist gepackt. Entpacke es und leg die Dateien daraus ab.', pa_e_xls: '{name} ist eine Excel-Datei. Exportiere bei deiner Bank stattdessen CSV.', pa_e_too_big: '{name} ist größer als 12 MB.', pa_e_too_many: '{name} hat mehr als 20.000 Buchungen. Exportiere einen kürzeren Zeitraum.', pa_e_no_columns: 'In {name} wurden keine Spalten für Datum und Betrag erkannt.', pa_e_no_rows: 'In {name} stehen keine Buchungen.', pa_e_not_camt: '{name} ist XML, aber kein CAMT-Kontoauszug.', pa_e_xml_entity: '{name} enthält XML-Definitionen, die nicht in einen Kontoauszug gehören. Die Datei wurde nicht gelesen.', pa_e_xml: '{name} ist beschädigtes XML.', pa_e_read: '{name} konnte nicht gelesen werden.',
      pa_row_bill: 'Rechnung {name}, {amount}, {state}', pa_row_tx: 'Buchung {date}, {name}, {amount}, {state}', pa_hint: 'Wähle eine Zeile, um zu sehen, warum sie verknüpft ist.', pa_block: 'Bezahlt?', pa_block_open: 'Noch nicht mit deiner Bank abgeglichen.', pa_block_go: 'Mit Bankexport prüfen', pa_block_forget: 'Lösen', pa_block_forgotten: 'Zahlungen entfernt. Die Rechnung ist wieder offen.', pa_back: 'kam zurück'
    },
    it: {
      sub_paid: 'Pagato?', nvd_paid: 'Lascia un estratto della banca: ogni pagamento legato alla sua fattura, i fili sciolti restano in vista',
      pa_title: 'Pagato?', pa_sub: 'Lascia qui un file della tua banca e vedi ogni pagamento legato alla sua fattura. Quello che resta sciolto è ciò che volevi sapere.',
      pa_drop_h: 'Lascia qui il file della banca', pa_drop_p: 'CSV, CAMT.053 (XML) o MT940, come lo offre il tuo home banking. Vanno bene anche più file insieme.', pa_pick: 'Scegli file', pa_add: 'Aggiungi un file',
      pa_private: 'Il file viene letto in questo browser. Non viene caricato né conservato. Se salvi un risultato, sulla fattura restano solo data e importo.',
      pa_wait_0: 'Nel tuo archivio non c\'è ancora nessuna fattura con un importo. Archivia prima qualche fattura, poi ci sarà qualcosa da confrontare.', pa_wait_1: '1 fattura aperta aspetta una risposta.', pa_wait_n: '{n} fatture aperte aspettano una risposta.', pa_wait_none: 'Nessuna fattura è aperta. Un file della banca mostra comunque cosa è stato pagato due volte, in ritardo o senza fattura.',
      pa_reading: 'Lettura in corso…', pa_bills: 'Le tue fatture', pa_bank: 'La tua banca',
      pa_h_twice: 'pagati due volte', pa_h_returned_1: '1 pagamento è tornato indietro', pa_h_returned_n: '{n} pagamenti sono tornati indietro', pa_h_missing_1: '1 fattura senza pagamento', pa_h_missing_n: '{n} fatture senza pagamento', pa_h_wrong_1: '1 importo non torna', pa_h_wrong_n: '{n} importi non tornano', pa_h_check_1: '1 coppia da guardare', pa_h_check_n: '{n} coppie da guardare', pa_h_fit: 'Nessun filo sciolto', pa_h_none: 'Qui non combacia nulla',
      pa_line: '{bookings} movimenti dal {from} al {to}. {paired} legati a una fattura.', pa_line_more: 'Inoltre:', pa_f_all: 'Tutti', pa_f_loose: 'Fili sciolti', pa_f_check: 'Da controllare', pa_f_fit: 'Legati',
      pa_st_paid: 'Pagata', pa_st_late: 'Pagata in ritardo', pa_st_accepted: 'Pagata', pa_st_short: 'Troppo poco', pa_st_over: 'Troppo', pa_st_twice: 'Pagata due volte', pa_st_returned: 'Tornato indietro', pa_st_check: 'Da controllare', pa_st_missing: 'Nessun pagamento trovato', pa_st_early: 'Non valutata', pa_st_later: 'Non valutata', pa_st_elsewhere: 'Pagata in altro modo', pa_st_done: 'Segnata come pagata', pa_st_quiet: 'Non valutata', pa_st_nobill: 'Senza fattura',
      pa_s_paid: 'Pagata il {date}.', pa_s_late: 'Pagata il {date}, {days} giorni dopo la scadenza.', pa_s_late_1: 'Pagata il {date}, 1 giorno dopo la scadenza.', pa_s_accepted: 'Pagata il {date}. La differenza di {diff} va bene così.', pa_s_discount: 'Pagata il {date} con lo sconto scritto sulla fattura ({diff} in meno).',
      pa_s_short: 'Pagati {paid} su {amount}: mancano {diff}.', pa_s_over: '{paid} invece di {amount}: {diff} di troppo.', pa_s_twice: 'Pagata più di una volta: {dates}. Dovresti riavere {diff}.', pa_s_returned: 'Il pagamento è tornato indietro. Questa fattura è di nuovo aperta.',
      pa_s_missing: 'Nessun pagamento in questo file, che va dal {from} al {to}. Può essere stata pagata da un altro conto, con carta o in contanti.', pa_s_check: 'C\'è un movimento che potrebbe essere il suo. Decidi tu.', pa_s_multi: 'Un movimento cita questa fattura insieme ad altre, ma gli importi non tornano.', pa_reminder: 'In archivio c\'è anche un sollecito per questa fattura.',
      pa_lv_3: 'Sicuro', pa_lv_2: 'Probabile', pa_lv_1: 'Forse', pa_lv_0: 'Confermato da te', pa_lv_k: 'Salvato',
      pa_w_amount: 'Importo uguale al centesimo', pa_w_discount: 'Sconto del {v} %, come scritto sulla fattura', pa_w_discount_late: 'Esattamente il {pct} % in meno, ma lo sconto valeva solo {v} giorni', pa_w_number: 'Numero fattura {v} nella causale', pa_w_number_part: 'Parte del numero fattura {v} nella causale', pa_w_ref: 'Numero {v} della lettera nella causale', pa_w_iban: 'Stesso conto', pa_w_iban_other: 'Conto diverso da quello sulla fattura: {v}', pa_w_name: 'Stesso nome', pa_w_name_like: 'Nome simile: {v}', pa_w_name_other: 'Nome diverso: {v}',
      pa_w_date_0: 'Il giorno della fattura', pa_w_date_n: '{v} giorni dopo la fattura', pa_w_date_b: '{v} giorni prima della fattura', pa_w_rival: 'Potrebbero andare bene anche altri {v}', pa_w_sum: 'La somma fa esattamente {v}', pa_w_numbers: '{v} numeri di fattura nella causale', pa_w_only_sum: 'Solo questa scelta di fatture aperte dà la somma', pa_w_equal: '{v} pagamenti uguali', pa_w_diff_less: '{v} in meno della fattura', pa_w_diff_more: '{v} in più della fattura', pa_w_gap_0: 'Nello stesso giorno', pa_w_gap: 'A {v} giorni di distanza', pa_w_same_words: 'Stessa causale, parola per parola', pa_w_back: 'Tornati indietro {v}', pa_w_known: 'Hai già salvato questo pagamento',
      pa_k_group: 'Un pagamento per {n} fatture', pa_k_parts: '{n} pagamenti parziali', pa_k_twice: 'Secondo pagamento?', pa_k_back: 'Soldi tornati?', pa_k_one: 'Vanno insieme?',
      pa_tie: 'Vanno insieme', pa_cut: 'Taglia', pa_untie: 'Annulla', pa_fine: 'L\'importo va bene', pa_open: 'Apri fattura', pa_copy: 'Copia messaggio', pa_copied: 'Messaggio copiato',
      pa_mail: 'Buongiorno,\n\nla vostra fattura {no} del {date} di {amount} è stata pagata più di una volta: {dates}.\nVi chiedo di rimborsare {diff} sul conto da cui è partito il pagamento.\n\nCordiali saluti',
      pa_sec_loose: 'Fili sciolti', pa_sec_check: 'Da controllare', pa_sec_check_p: 'Queste coppie non sono provate. Non contano finché non lo dici tu.', pa_sec_nobill: 'Pagamenti senza fattura', pa_sec_nobill_p: 'Nel tuo archivio non c\'è nulla che corrisponda. Prima i mittenti di cui hai già fatture: probabilmente ne manca una.',
      pa_known: 'Hai altre fatture di questo mittente', pa_times: '{n} pagamenti', pa_times_1: '1 pagamento', pa_hint_settled: 'Cita una fattura già saldata', pa_hint_multi: 'Cita {n} fatture, ma differisce di {diff} dalla loro somma',
      pa_sec_not: 'Non valutate', pa_not_early_1: '1 fattura è più vecchia di questo file: può essere stata pagata prima.', pa_not_early_n: '{n} fatture sono più vecchie di questo file: possono essere state pagate prima.', pa_not_later_1: '1 fattura non era scaduta da abbastanza tempo alla fine di questo file.', pa_not_later_n: '{n} fatture non erano scadute da abbastanza tempo alla fine di questo file.', pa_not_elsewhere_1: 'Su 1 fattura c\'è scritto che è stata pagata in altro modo (carta, PayPal, contanti).', pa_not_elsewhere_n: 'Su {n} fatture c\'è scritto che sono state pagate in altro modo (carta, PayPal, contanti).', pa_partial: 'Sono stati confrontati solo i 3000 documenti più recenti.',
      pa_more: 'Mostra altri', pa_save_1: 'Salva 1 risultato', pa_save_n: 'Salva {n} risultati', pa_save_p: 'Conserva data e importo su ogni fattura e segna come pagato ciò che è saldato. Puoi annullare dalla cronologia.', pa_saved: 'Salvato su {n} fatture', pa_all_saved: 'Tutto ciò che è certo è salvato.', pa_readonly: '{n} fatture condivise sono in sola lettura per te e non vengono salvate.',
      pa_clear: 'Dimentica i file', pa_remove: 'Togli {name}', pa_file: '{n} movimenti, dal {from} al {to}', pa_file_skipped: '{n} righe escluse (in sospeso o senza importo)', pa_file_guess: 'Colonne riconosciute dal contenuto: controlla gli importi',
      pa_e_pdf: '{name} è un PDF. Metti gli estratti in PDF nella posta in arrivo, Paperflow li legge lì. Qui servono CSV, CAMT o MT940.', pa_e_zip: '{name} è compresso. Estrailo e lascia qui i file che contiene.', pa_e_xls: '{name} è un file Excel. Esporta invece il CSV dalla tua banca.', pa_e_too_big: '{name} supera i 12 MB.', pa_e_too_many: '{name} ha più di 20.000 movimenti. Esporta un periodo più breve.', pa_e_no_columns: 'In {name} non sono state riconosciute le colonne di data e importo.', pa_e_no_rows: 'In {name} non ci sono movimenti.', pa_e_not_camt: '{name} è XML, ma non un estratto conto CAMT.', pa_e_xml_entity: '{name} contiene definizioni XML che non c\'entrano con un estratto conto. Il file non è stato letto.', pa_e_xml: '{name} è un XML danneggiato.', pa_e_read: 'Non è stato possibile leggere {name}.',
      pa_row_bill: 'Fattura {name}, {amount}, {state}', pa_row_tx: 'Movimento {date}, {name}, {amount}, {state}', pa_hint: 'Scegli una riga per vedere perché è stata legata.', pa_block: 'Pagato?', pa_block_open: 'Non ancora confrontata con la tua banca.', pa_block_go: 'Controlla con un file della banca', pa_block_forget: 'Sciogli', pa_block_forgotten: 'Pagamenti tolti. La fattura è di nuovo aperta.', pa_back: 'tornato indietro'
    }
  };
  var node = typeof module !== 'undefined' && module.exports && typeof require === 'function';
  var S = node ? require('./pf-i18n.js') : root.PFStrings;
  if (S) { Object.keys(PA.STRINGS).forEach(function (l) { Object.assign(S[l], PA.STRINGS[l]); }); }
  var PE = node ? require('./pf-paid-engine.js') : root.PFPaid;

  /* ------------------------------------------------------------------ pure helpers */
  PA.TONE = { twice: 'bad', returned: 'bad', missing: 'bad', short: 'warn', over: 'warn', late: 'warn', check: 'ask', paid: 'ok', accepted: 'ok' };
  PA.RANK = ['twice', 'returned', 'short', 'over', 'missing', 'late', 'check', 'paid', 'accepted'];
  /* the word for a bill: "late" is a paid bill too, but worth saying */
  PA.word = function (v) { return v.state === 'paid' || v.state === 'accepted' ? (v.late > 0 ? 'late' : v.state) : v.state; };
  PA.side = function (w) { return w === 'check' ? 'check' : w === 'paid' || w === 'accepted' ? 'fit' : PA.TONE[w] ? 'loose' : ''; };

  /* bills and bookings that hang together, each with its worst state; quiet bills are left out */
  PA.bundles = function (bills, res, view) {
    var by = {}, seen = {}, out = [];
    bills.forEach(function (b) { by[b.id] = b; });
    bills.forEach(function (b) {
      if (seen[b.id] || !PA.side(PA.word(view[b.id]))) { return; }
      var k = { bills: [], txs: [], ties: [] }, todo = [b.id];
      while (todo.length) {
        var id = todo.pop();
        if (seen[id]) { continue; }
        seen[id] = 1; k.bills.push(id);
        view[id].ties.concat(view[id].maybe).forEach(function (t) {
          if (k.ties.indexOf(t) >= 0) { return; }
          k.ties.push(t); t.txs.forEach(function (i) { if (k.txs.indexOf(i) < 0) { k.txs.push(i); } }); t.bills.forEach(function (x) { if (!seen[x]) { todo.push(x); } });
        });
      }
      k.word = k.bills.map(function (x) { return PA.word(view[x]); }).sort(function (a, c) { return PA.RANK.indexOf(a) - PA.RANK.indexOf(c); })[0];
      k.day = Math.max.apply(null, k.bills.map(function (x) { return by[x].day || 0; }));
      out.push(k);
    });
    return out;
  };
  /* what the board shows: loose ends and questions first, filled up with ties, newest first */
  PA.pick = function (bundles, filter, max) {
    var newest = function (a, b) { return b.day - a.day || b.bills[0] - a.bills[0]; }, of = function (s) { return bundles.filter(function (k) { return PA.side(k.word) === s; }).sort(function (a, b) { return PA.RANK.indexOf(a.word) - PA.RANK.indexOf(b.word) || newest(a, b); }); };
    if (filter !== 'all') { return of(filter).slice(0, max); }
    var loose = of('loose'), check = of('check'), fit = of('fit').sort(newest), a = Math.min(loose.length, Math.ceil(max * 0.5)), c = Math.min(check.length, Math.ceil(max * 0.25)), f = Math.min(fit.length, max - a - c);
    a = Math.min(loose.length, max - c - f); c = Math.min(check.length, max - a - f);
    return loose.slice(0, a).concat(check.slice(0, c), fit.slice(0, f));
  };
  /* what is sent when the user saves: new certain payments and accepted differences of bills the user may change */
  PA.toSave = function (bills, view, fine) {
    return bills.filter(function (b) { var v = view[b.id]; return !b.readOnly && v.payments.length && (v.fresh.length || (fine[b.id] && !b.accepted)); }).map(function (b) {
      var v = view[b.id];
      return { docId: b.id, payments: v.payments, ok: v.ok };
    });
  };
  /* a hanging thread pulled tight: p runs 0..1, the sag swings out like a string */
  PA.thread = function (x1, y1, x2, y2, p) {
    var gap = x2 - x1, sag = p >= 1 ? 0 : (26 + gap * 0.35) * Math.exp(-5 * p) * Math.cos(11 * p), f = function (n) { return n.toFixed(1); };
    return 'M' + f(x1) + ' ' + f(y1) + 'C' + f(x1 + gap * 0.42) + ' ' + f(y1 + sag) + ' ' + f(x2 - gap * 0.42) + ' ' + f(y2 + sag) + ' ' + f(x2) + ' ' + f(y2);
  };

  var PF = root.PF;
  if (!PF || !PF.views) { if (node) { module.exports = PA; } return; }
  var h = PF.h, t = function (k, p) { return PF.t(k, p); }, n1 = function (k, n, p) { return t(k + (n === 1 ? '_1' : '_n'), Object.assign({ n: n }, p || {})); };
  var money = function (c, cur) { return PF.money(c, cur); };
  var btn = function (label, icon, fn, cls) { return h('button', { type: 'button', class: 'pf-btn pf-btn-s ' + (cls || ''), onclick: fn }, icon ? PF.icon(icon, 14) : null, label); };

  /* lives as long as the page: changing the view keeps the files, a reload forgets them */
  var M = { files: [], cut: {}, sure: {}, fine: {}, filter: 'all', max: 12, sel: null, take: null };
  function forget() { M.files = []; M.cut = {}; M.sure = {}; M.fine = {}; M.filter = 'all'; M.max = 12; M.sel = null; }

  /* the app hands over files dropped anywhere on this page, so that a bank export never lands in the inbox */
  PF.paidDrop = function (files) { if (!M.take) { return false; } M.take(files); return true; };

  function copy(text) {
    var done = function () { PF.toast(t('pa_copied')); };
    try { navigator.clipboard.writeText(text).then(done, function () { PF.toast(text); }); } catch (e) { PF.toast(text); }
  }

  function reason(w, cur) {
    var v = w.v, k = 'pa_w_' + w.code;
    if (w.code === 'date') { return v === 0 ? t('pa_w_date_0') : t(v > 0 ? 'pa_w_date_n' : 'pa_w_date_b', { v: Math.abs(v) }); }
    if (w.code === 'gap') { return v === 0 ? t('pa_w_gap_0') : t('pa_w_gap', { v: v }); }
    if (w.code === 'diff') { return t(v < 0 ? 'pa_w_diff_less' : 'pa_w_diff_more', { v: money(Math.abs(v), cur) }); }
    if (w.code === 'sum' || w.code === 'back') { return t(k, { v: money(v, cur) }); }
    if (w.code === 'iban_other') { return t(k, { v: PF.ibanFormat(v) }); }
    return t(k, { v: typeof v === 'number' ? v.toLocaleString(PF.LOCALE[PF.lang] || 'en') : v, pct: w.pct });
  }
  var DOUBT = { name_other: 1, name_like: 1, iban_other: 1, rival: 1, diff: 1, discount_late: 1 };

  /* ------------------------------------------------------------------ the page */
  PF.views.paid = function (host, c) {
    host.innerHTML = '';
    var data = null, R = null, raf = 0, watch = null, early = null;
    var body = h('div', { class: 'pf-pa-body' }, h('div', { class: 'pf-skel pf-skel-card' }));
    var box = h('div', { class: 'pf-pa' }, c.section(t('pa_title'), t('pa_sub')), body);
    var live = h('p', { class: 'pf-pa-live', role: 'status' });
    box.appendChild(live);
    host.appendChild(box);
    M.take = function (files) { if (!box.isConnected) { return; } read(files); };

    function load() {
      return PF.api('GET', '/api/paid').then(function (r) { if (!box.isConnected) { return; } data = r; draw(true); if (early) { read(early); early = null; } }).catch(c.fail);
    }

    function pickFile() {
      var inp = h('input', { type: 'file', multiple: true, accept: '.csv,.txt,.tsv,.xml,.sta,.mt940,.940,.camt,text/csv,text/plain,application/xml,text/xml', style: { display: 'none' } });
      inp.addEventListener('change', function () { read(inp.files); inp.remove(); });
      document.body.appendChild(inp);
      inp.click();
    }

    function read(list) {
      var files = Array.prototype.slice.call(list || [], 0, 24), errors = [];
      if (!files.length) { return; }
      if (!data) { early = list; return; }
      live.textContent = t('pa_reading');
      files.reduce(function (p, f) {
        return p.then(function () {
          if (f.size > PE.MAX_BYTES) { var e = new Error('too_big'); e.code = 'too_big'; throw e; }
          return f.arrayBuffer();
        }).then(function (buf) {
          var r = PE.parse(new Uint8Array(buf), data.today);
          r.name = f.name; r.size = f.size;
          M.files = M.files.filter(function (x) { return x.name !== f.name || x.size !== f.size; }).concat(r);
        }).catch(function (e) { errors.push(t(S.en['pa_e_' + e.code] ? 'pa_e_' + e.code : 'pa_e_read', { name: f.name })); });
      }, Promise.resolve()).then(function () {
        if (!box.isConnected) { return; }
        M.errors = errors; M.sel = null;
        draw(true);
      });
    }

    function compute() {
      var j = PE.join(M.files, data.today), res = PE.match(j.txs, data.bills, { cut: M.cut, accounts: j.accounts });
      var view = PE.judge(data.bills, j.txs, res, j.cover, { sure: M.sure, fine: M.fine }), by = {};
      data.bills.forEach(function (b) { by[b.id] = b; });
      R = { txs: j.txs, cover: j.cover, res: res, view: view, by: by, bundles: PA.bundles(data.bills, res, view), strangers: PE.strangers(j.txs, res, data.bills) };
      R.count = { loose: 0, check: 0, fit: 0 };
      R.words = {};
      data.bills.forEach(function (b) { var w = PA.word(view[b.id]), s = PA.side(w); if (s) { R.count[s]++; } R.words[w] = (R.words[w] || 0) + 1; });
    }

    function change() { M.sel = null; draw(false); }

    /* ---------------------------------------------------------------- start: nothing dropped yet */
    function art() {
      var s = PF.svg('svg', { viewBox: '0 0 360 190', class: 'pf-pa-art', 'aria-hidden': 'true' });
      var card = function (x, y, tone) { s.appendChild(PF.svg('rect', { x: x, y: y, width: 104, height: 34, rx: 9, class: 'card ' + (tone || '') })); s.appendChild(PF.svg('rect', { x: x + 12, y: y + 10, width: 46, height: 5, rx: 2.5, class: 'ink' })); s.appendChild(PF.svg('rect', { x: x + 12, y: y + 20, width: 28, height: 4, rx: 2, class: 'ink soft' })); s.appendChild(PF.svg('rect', { x: x + 72, y: y + 14, width: 20, height: 6, rx: 3, class: 'ink' })); };
      [8, 54, 100, 146].forEach(function (y, i) { card(4, y, i === 2 ? 'bad' : ''); card(252, y); });
      [[25, 71, 'ok'], [71, 25, 'ok'], [163, 163, 'ok']].forEach(function (p, i) { s.appendChild(PF.svg('path', { d: PA.thread(108, p[0], 252, p[1], 1), class: 'line ' + p[2], style: '--i:' + i })); });
      s.appendChild(PF.svg('path', { d: 'M108 117c26 2 34 20 50 17s12-22 1-19-4 22 18 22', class: 'line bad', style: '--i:3' }));
      [[108, 25], [252, 71], [108, 71], [252, 25], [108, 163], [252, 163], [108, 117]].forEach(function (p, i) { s.appendChild(PF.svg('circle', { cx: p[0], cy: p[1], r: 4, class: 'eye' + (i === 6 ? ' bad' : '') })); });
      return s;
    }
    function start() {
      var open = data.bills.filter(function (b) { return b.kind === 'bill' && !b.paid; }).length;
      var say = !data.bills.length ? t('pa_wait_0') : open ? n1('pa_wait', open) : t('pa_wait_none');
      return h('section', { class: 'pf-card pf-pa-start' }, art(), h('div', { class: 'pf-pa-drop' }, h('h3', { text: t('pa_drop_h') }), h('p', { text: t('pa_drop_p') }),
        h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: pickFile }, PF.icon('upload', 16), t('pa_pick')), h('p', { class: 'pf-pa-wait', text: say })),
        h('p', { class: 'pf-pa-private' }, PF.icon('lock', 16), h('span', { text: t('pa_private') })));
    }
    function problems() { var e = M.errors || []; return e.length ? h('div', { class: 'pf-pa-errors', role: 'alert' }, e.map(function (x) { return h('p', null, PF.icon('alert', 16), h('span', { text: x })); })) : null; }

    /* ---------------------------------------------------------------- headline, files, filters */
    function headline() {
      var w = R.words, twice = {}, big = null, text, tone = 'bad';
      data.bills.forEach(function (b) { var v = R.view[b.id]; if (v.state === 'twice') { twice[b.currency] = (twice[b.currency] || 0) + v.diff; } });
      var bits = [];
      var wrong = (w.short || 0) + (w.over || 0);
      if (w.twice) { big = Object.keys(twice).map(function (k) { return money(twice[k], k); }).join(' + '); text = t('pa_h_twice'); }
      [['returned', w.returned], ['missing', w.missing], ['wrong', wrong], ['check', w.check]].forEach(function (x) { if (x[1]) { bits.push(n1('pa_h_' + x[0], x[1])); } });
      if (!big) { text = bits.shift(); if (!text) { tone = R.count.fit ? 'ok' : 'plain'; text = t(R.count.fit ? 'pa_h_fit' : 'pa_h_none'); } else if (!w.returned && !w.missing) { tone = wrong ? 'warn' : 'ask'; } }
      var used = {}; R.res.ties.forEach(function (x) { if (x.level === 3 || M.sure[x.id]) { x.txs.forEach(function (i) { used[i] = 1; }); } });
      var from = Math.min.apply(null, R.cover.map(function (x) { return x.from; })), to = Math.max.apply(null, R.cover.map(function (x) { return x.to; }));
      return h('div', { class: 'pf-pa-head t-' + tone }, h('h3', null, big ? h('b', { text: big }) : null, h('span', { class: big ? '' : 'solo', text: text })),
        h('p', { text: t('pa_line', { bookings: R.txs.length, from: PF.date(PE.fromDay(from)), to: PF.date(PE.fromDay(to)), paired: Object.keys(used).length }) + (bits.length ? ' ' + t('pa_line_more') + ' ' + bits.join(', ') + '.' : '') }));
    }
    function fileList() {
      return h('div', { class: 'pf-pa-files' }, M.files.map(function (f, i) {
        var tip = [f.skipped ? t('pa_file_skipped', { n: f.skipped }) : '', f.guessed ? t('pa_file_guess') : ''].filter(Boolean).join('. ');
        return h('div', { class: 'pf-pa-file' + (f.guessed ? ' odd' : '') }, PF.icon('bank', 15), h('span', null, h('b', { text: f.name }), h('small', { text: t('pa_file', { n: f.rows.length, from: PF.date(f.from), to: PF.date(f.to) }) + (tip ? '. ' + tip : '') })),
          h('button', { type: 'button', class: 'pf-icon-btn', 'aria-label': t('pa_remove', { name: f.name }), title: t('pa_remove', { name: f.name }), onclick: function () { M.files.splice(i, 1); M.errors = []; change(); } }, PF.icon('close', 14)));
      }), btn(t('pa_add'), 'plus', pickFile), btn(t('pa_clear'), 'trash', function () { forget(); M.errors = []; draw(false); }, 'pf-btn-ghost'));
    }
    function filters() {
      var all = { all: R.count.loose + R.count.check + R.count.fit, loose: R.count.loose, check: R.count.check, fit: R.count.fit };
      return h('div', { class: 'pf-pa-filters', role: 'group', 'aria-label': t('pa_title') }, ['all', 'loose', 'check', 'fit'].map(function (f) {
        return h('button', { type: 'button', class: 'f-' + f + (M.filter === f ? ' on' : ''), 'aria-pressed': M.filter === f ? 'true' : 'false', disabled: !all[f] && M.filter !== f, onclick: function () { M.filter = f; M.max = 12; M.sel = null; draw(true); var again = body.querySelector('.pf-pa-filters .f-' + f); if (again) { again.focus(); } } }, h('b', { text: String(all[f]) }), h('span', { text: t('pa_f_' + f) }));
      }));
    }

    /* ---------------------------------------------------------------- the board: bills left, bank right, threads between */
    function board(animate) {
      var chosen = PA.pick(R.bundles, M.filter, M.max), total = R.bundles.filter(function (k) { return M.filter === 'all' || PA.side(k.word) === M.filter; }).length;
      var ids = [], idx = [], ties = [];
      chosen.forEach(function (k) { ids = ids.concat(k.bills); idx = idx.concat(k.txs); ties = ties.concat(k.ties); });
      // bookings nobody can explain hang loose on the right
      var lone = M.filter === 'all' || M.filter === 'loose' ? R.strangers.filter(function (g) { return g.known; }).slice(0, 3).map(function (g) { return g.txs[0]; }) : [];
      idx = idx.concat(lone);
      ids.sort(function (a, b) { return (R.by[b].day || 0) - (R.by[a].day || 0) || b - a; });
      idx.sort(function (a, b) { return R.txs[b].day - R.txs[a].day || b - a; });
      var eyes = {}, links = {};
      var rowBill = function (id) {
        var b = R.by[id], w = PA.word(R.view[id]), tone = PA.TONE[w], name = b.sender || b.name;
        var eye = h('i', { class: 'eye', 'aria-hidden': 'true' }); eyes['b' + id] = eye;
        return h('button', { type: 'button', class: 'pf-pa-row t-' + tone, 'data-k': 'b' + id, 'aria-pressed': M.sel === 'b' + id ? 'true' : 'false', 'aria-label': t('pa_row_bill', { name: name, amount: money(b.amount, b.currency), state: t('pa_st_' + w) }), onclick: function () { select('b' + id); } },
          h('span', { class: 'who' }, h('b', { text: name }), h('small', { text: [PF.date(b.date), b.invoiceNo].filter(Boolean).join(' · ') })), h('span', { class: 'sum' }, h('b', { text: money(b.amount, b.currency) }), tone === 'ok' ? null : h('em', { text: t('pa_st_' + w) })), eye);
      };
      var rowTx = function (i) {
        var x = R.txs[i], mine = ties.filter(function (q) { return q.txs.indexOf(i) >= 0; })[0], tone = mine ? tieTone(mine) : 'plain', name = x.name || x.ref || x.type || '';
        var eye = h('i', { class: 'eye', 'aria-hidden': 'true' }); eyes['x' + i] = eye;
        return h('button', { type: 'button', class: 'pf-pa-row tx t-' + tone, 'data-k': 'x' + i, 'aria-pressed': M.sel === 'x' + i ? 'true' : 'false', 'aria-label': t('pa_row_tx', { date: PF.date(x.date), name: name, amount: money(x.amount, x.cur), state: mine ? t(mine.level === 3 || M.sure[mine.id] ? 'pa_f_fit' : 'pa_f_check') : t('pa_st_nobill') }), onclick: function () { select('x' + i); } },
          eye, h('span', { class: 'who' }, h('b', { text: name }), h('small', { text: [PF.date(x.date), x.name ? x.ref : ''].filter(Boolean).join(' · ') })), h('span', { class: 'sum' }, h('b', { text: (x.amount > 0 ? '+' : '') + money(x.amount, x.cur) }), mine ? null : h('em', { text: t('pa_st_nobill') })));
      };
      var svg = PF.svg('svg', { class: 'pf-pa-threads', 'aria-hidden': 'true' });
      var left = h('div', { class: 'pf-pa-col' }, h('h4', null, PF.icon('file', 15), h('span', { text: t('pa_bills') })), ids.map(rowBill)), right = h('div', { class: 'pf-pa-col' }, h('h4', null, PF.icon('bank', 15), h('span', { text: t('pa_bank') })), idx.map(rowTx));
      var el = h('div', { class: 'pf-pa-board' }, left, right, svg);
      var lines = [];
      ties.forEach(function (q) { q.bills.forEach(function (id) { q.txs.forEach(function (i) { lines.push({ a: 'b' + id, b: 'x' + i, tone: tieTone(q, id), tie: q }); (links['b' + id] = links['b' + id] || []).push('x' + i); (links['x' + i] = links['x' + i] || []).push('b' + id); }); }); });
      ids.forEach(function (id) { if (!links['b' + id]) { lines.push({ a: 'b' + id, tone: PA.TONE[PA.word(R.view[id])] }); } });
      lone.forEach(function (i) { lines.push({ b: 'x' + i, tone: 'plain' }); });
      lines.forEach(function (l, n) {
        l.at = Math.min(n, 18) * 70;
        l.path = PF.svg('path', { class: 'th t-' + l.tone + (l.tie && !(l.tie.level === 3 || M.sure[l.tie.id]) ? ' maybe' : '') + (l.tie ? '' : ' frayed'), pathLength: l.tie ? '1' : null });
        svg.appendChild(l.path);
      });
      function place() {
        var r = el.getBoundingClientRect();
        if (!r.width) { return; }
        svg.setAttribute('viewBox', '0 0 ' + r.width + ' ' + r.height);
        var at = {};
        Object.keys(eyes).forEach(function (k) { var e = eyes[k].getBoundingClientRect(); at[k] = [e.left + e.width / 2 - r.left, e.top + e.height / 2 - r.top]; });
        lines.forEach(function (l) {
          if (l.tie) { l.p = [at[l.a][0], at[l.a][1], at[l.b][0], at[l.b][1]]; return; }
          // a loose end: curls into the gap and stops
          var p = at[l.a || l.b], gap = Math.min(64, (at[l.a ? l.a : l.b] && Math.abs(right.getBoundingClientRect().left - left.getBoundingClientRect().right)) * 0.42), d = l.a ? 1 : -1, f = function (x, y) { return (p[0] + d * gap * x).toFixed(1) + ' ' + (p[1] + y).toFixed(1); };
          l.path.setAttribute('d', 'M' + f(0, 0) + 'C' + f(0.35, 1) + ' ' + f(0.45, 15) + ' ' + f(0.66, 13) + 'S' + f(0.84, -2) + ' ' + f(0.64, 1) + 'S' + f(0.7, 18) + ' ' + f(1, 15));
        });
      }
      function paint(p) { lines.forEach(function (l) { if (l.tie && l.p) { l.path.setAttribute('d', PA.thread(l.p[0], l.p[1], l.p[2], l.p[3], typeof p === 'function' ? p(l) : p)); } }); }
      var moving = false;
      function settle() { place(); if (!moving) { paint(1); } }
      function run() {
        if (!animate || PF.reduced()) { settle(); return; }
        moving = true; el.classList.add('weaving'); place();
        var t0 = null;
        lines.forEach(function (l) { l.path.style.setProperty('--d', l.at + 'ms'); });
        var step = function (now) {
          if (!el.isConnected) { return; }
          if (t0 === null) { t0 = now; }
          var ms = now - t0;
          paint(function (l) { return Math.max(0, Math.min(1, (ms - l.at - 260) / 900)); });
          if (ms < 260 + 900 + 18 * 70 + 40) { raf = requestAnimationFrame(step); } else { moving = false; el.classList.remove('weaving'); settle(); }
        };
        raf = requestAnimationFrame(step);
      }
      var glow = function (k) {
        el.classList.toggle('focus', !!k);
        var near = {}; if (k) { near[k] = 1; (links[k] || []).forEach(function (o) { near[o] = 1; (links[o] || []).forEach(function (q) { near[q] = 1; }); }); }
        el.querySelectorAll('.pf-pa-row').forEach(function (r) { r.classList.toggle('hot', !!near[r.dataset.k]); });
        lines.forEach(function (l) { l.path.classList.toggle('hot', !!((l.a && near[l.a] && (!l.b || near[l.b])) || (!l.a && near[l.b]))); });
      };
      ['mouseover', 'focusin'].forEach(function (n) { el.addEventListener(n, function (e) { var r = e.target.closest('.pf-pa-row'); glow(r ? r.dataset.k : M.sel); }); });
      ['mouseleave', 'focusout'].forEach(function (n) { el.addEventListener(n, function () { glow(M.sel); }); });
      var dock = h('div', { class: 'pf-pa-dock', role: 'region', 'aria-live': 'polite', 'aria-label': t('pa_title') });
      function show() {
        dock.innerHTML = '';
        var id = M.sel && (M.sel[0] === 'b' ? +M.sel.slice(1) : +((links[M.sel] || [])[0] || '').slice(1));
        dock.appendChild(id ? card(id, true) : M.sel ? lonely(R.txs[+M.sel.slice(1)]) : h('p', { class: 'pf-muted', text: t('pa_hint') }));
      }
      function select(k) {
        M.sel = M.sel === k ? null : k;
        el.querySelectorAll('.pf-pa-row').forEach(function (r) { r.setAttribute('aria-pressed', r.dataset.k === M.sel ? 'true' : 'false'); });
        glow(M.sel); show();
        if (M.sel) { var d = dock.getBoundingClientRect(); if (d.bottom > root.innerHeight) { dock.scrollIntoView({ block: 'nearest', behavior: PF.reduced() ? 'auto' : 'smooth' }); } }
      }
      show();
      if (watch) { watch.disconnect(); }
      if (root.ResizeObserver) { watch = new ResizeObserver(settle); watch.observe(el); }
      requestAnimationFrame(run);
      var more = total > chosen.length ? h('button', { type: 'button', class: 'pf-btn pf-btn-s pf-pa-more', onclick: function () { M.max += 24; draw(false); } }, PF.icon('chevron', 14), t('pa_more') + ' (' + (total - chosen.length) + ')') : null;
      return [el, more, dock];
    }
    function tieTone(q, only) {
      if (q.level !== 3 && !M.sure[q.id]) { return 'ask'; }
      if (q.kind === 'twice') { return 'bad'; }
      var w = (only ? [only] : q.bills).map(function (id) { return PA.word(R.view[id]); }).sort(function (a, b) { return PA.RANK.indexOf(a) - PA.RANK.indexOf(b); })[0];
      return q.kind === 'back' ? (w === 'returned' ? 'bad' : 'ok') : w === 'twice' ? 'ok' : PA.TONE[w] === 'ask' ? 'ok' : PA.TONE[w] || 'ok';
    }

    /* ---------------------------------------------------------------- one bill in words */
    function booking(x) { return h('p', { class: 'pf-pa-tx' }, h('span', { class: 'd', text: PF.date(x.date) }), h('span', { class: 'n' }, h('b', { text: x.name || x.type || '' }), x.ref ? h('small', { text: x.ref }) : null), h('b', { class: 'm', text: (x.amount > 0 ? '+' : '') + money(x.amount, x.cur) })); }
    function lonely(x) { var hint = R.res.hints[x.i]; return h('div', { class: 'pf-pa-card t-plain' }, h('header', null, h('h4', { text: x.name || x.ref || '' }), h('span', { class: 'pf-pa-chip', text: t('pa_st_nobill') })), booking(x), hint ? h('p', { class: 'pf-pa-say', text: hintText(hint, x.cur) }) : null); }
    function hintText(q, cur) { return q.code === 'settled' ? t('pa_hint_settled') : t('pa_hint_multi', { n: q.n, diff: money(Math.abs(q.diff), cur) }); }
    function sentence(b, v) {
      var w = PA.word(v), d = { date: v.at ? PF.date(v.at) : '', days: v.late, diff: money(Math.abs(v.diff || 0), b.currency), paid: money(v.net || 0, b.currency), amount: money(b.amount, b.currency), dates: dates(v) };
      if (w === 'late') { return t(v.late === 1 ? 'pa_s_late_1' : 'pa_s_late', d); }
      if (w === 'accepted') { return t(v.disc ? 'pa_s_discount' : 'pa_s_accepted', d); }
      if (w === 'missing') { var c = R.cover.filter(function (q) { return q.from <= b.day && q.to >= v.until; })[0]; return t('pa_s_missing', { from: PF.date(PE.fromDay(c.from)), to: PF.date(PE.fromDay(c.to)) }); }
      if (w === 'check') { return t(v.maybe.length ? 'pa_s_check' : 'pa_s_multi'); }
      return S.en['pa_s_' + w] ? t('pa_s_' + w, d) : t('pa_st_' + w);
    }
    function dates(v) { return v.payments.filter(function (p) { return p.kind !== 'back'; }).map(function (p) { return PF.date(p.date); }).join(', '); }
    function tieView(q, b, v) {
      var yes = v.ties.indexOf(q) >= 0, lv = q.kind === 'known' ? 'k' : M.sure[q.id] ? '0' : String(q.level), cur = b.currency;
      var title = q.kind === 'group' ? t('pa_k_group', { n: q.bills.length }) : q.kind === 'parts' ? t('pa_k_parts', { n: q.txs.length }) : yes || ['one', 'twice', 'back'].indexOf(q.kind) < 0 ? '' : t('pa_k_' + q.kind);
      var act = [];
      if (!yes) { act.push(btn(t('pa_tie'), 'link', function () { M.sure[q.id] = true; change(); }, 'pf-btn-primary')); }
      if (q.kind !== 'known') { act.push(btn(t(M.sure[q.id] ? 'pa_untie' : 'pa_cut'), M.sure[q.id] ? 'undo' : 'close', function () { if (M.sure[q.id]) { delete M.sure[q.id]; } else { q.bills.forEach(function (id) { q.txs.forEach(function (i) { M.cut[id + '~' + R.txs[i].key] = true; }); }); } change(); }, yes ? 'pf-btn-ghost' : '')); }
      return h('div', { class: 'pf-pa-tie' + (yes ? '' : ' maybe') }, title ? h('h5', { text: title }) : null, q.txs.slice(0, 12).map(function (i) { return booking(R.txs[i]); }),
        q.kind === 'group' ? h('p', { class: 'pf-pa-also' }, q.bills.map(function (id) { var o = R.by[id]; return h('a', { href: '#doc/' + id, text: (o.invoiceNo || o.sender || o.name) + ' · ' + money(o.kind === 'credit' ? -o.amount : o.amount, o.currency) }); })) : null,
        h('ul', { class: 'pf-pa-why' }, h('li', { class: 'lv l-' + lv }, h('i', { 'aria-hidden': 'true' }), h('span', { text: t('pa_lv_' + lv) })), q.why.map(function (w) { return h('li', { class: DOUBT[w.code] ? 'doubt' : '' }, PF.icon(DOUBT[w.code] ? 'alert' : 'check', 12), h('span', { text: reason(w, cur) })); })),
        act.length ? h('div', { class: 'pf-pa-acts' }, act) : null);
    }
    function card(id, full) {
      var b = R.by[id], v = R.view[id], w = PA.word(v), act = [];
      if ((v.state === 'short' || v.state === 'over') && !b.readOnly) { act.push(btn(t('pa_fine'), 'check', function () { M.fine[id] = true; change(); })); }
      if (M.fine[id] && v.state === 'accepted') { act.push(btn(t('pa_untie'), 'undo', function () { delete M.fine[id]; change(); })); }
      if (v.state === 'twice') { act.push(btn(t('pa_copy'), 'copy', function () { copy(t('pa_mail', { no: b.invoiceNo || b.name, date: PF.date(b.date), amount: money(b.amount, b.currency), dates: dates(v), diff: money(v.diff, b.currency) })); }, 'pf-btn-primary')); }
      act.push(h('a', { class: 'pf-btn pf-btn-s', href: '#doc/' + id }, PF.icon('open', 14), t('pa_open')));
      var shown = full ? v.ties.concat(v.maybe) : w === 'check' ? v.maybe : v.ties.concat(v.maybe);
      return h('div', { class: 'pf-pa-card t-' + (PA.TONE[w] || 'plain') }, h('header', null, h('div', null, h('h4', { text: b.sender || b.name }), h('small', { text: [PF.date(b.date), b.invoiceNo, b.shared ? t('pm_shared') : ''].filter(Boolean).join(' · ') })), h('div', { class: 'sum' }, h('b', { text: money(b.amount, b.currency) }), h('span', { class: 'pf-pa-chip', text: t('pa_st_' + w) }))),
        h('p', { class: 'pf-pa-say', text: sentence(b, v) + (b.reminders && v.state !== 'paid' ? ' ' + t('pa_reminder') : '') }), shown.map(function (q) { return tieView(q, b, v); }), h('div', { class: 'pf-pa-acts' }, act));
    }

    /* ---------------------------------------------------------------- lists under the board */
    function listed(key, title, text, cards) {
      if (!cards.length) { return null; }
      var ul = h('ul', { class: 'pf-pa-list' }), shown = 0, more = btn('', 'chevron', function () { add(12); }, 'pf-pa-more');
      function add(n) { cards.slice(shown, shown + n).forEach(function (f) { ul.appendChild(h('li', null, f())); }); shown = Math.min(cards.length, shown + n); more.hidden = shown >= cards.length; more.lastChild.textContent = t('pa_more') + ' (' + (cards.length - shown) + ')'; }
      add(6);
      return h('section', { class: 'pf-pa-sec s-' + key }, h('h3', { text: title + ' (' + cards.length + ')' }), text ? h('p', { class: 'pf-muted', text: text }) : null, ul, more);
    }
    function lists() {
      var of = function (s) { return data.bills.filter(function (b) { return PA.side(PA.word(R.view[b.id])) === s; }).sort(function (a, b) { return PA.RANK.indexOf(PA.word(R.view[a.id])) - PA.RANK.indexOf(PA.word(R.view[b.id])) || (b.day || 0) - (a.day || 0); }); };
      var one = {}, check = of('check').concat(data.bills.filter(function (b) { return R.view[b.id].maybe.length && R.view[b.id].state !== 'check'; })).filter(function (b) { var q = R.view[b.id].maybe[0]; if (q && one[q.id]) { return false; } if (q) { one[q.id] = 1; } return true; });
      var wrap = function (b) { return function () { return card(b.id, false); }; };
      return [listed('loose', t('pa_sec_loose'), '', of('loose').map(wrap)), listed('check', t('pa_sec_check'), t('pa_sec_check_p'), check.map(wrap)), strangers(), notJudged()];
    }
    function strangers() {
      var all = R.strangers, shown = 0;
      if (!all.length) { return null; }
      var ul = h('ul', { class: 'pf-pa-payees' }), more = btn('', 'chevron', function () { add(20); }, 'pf-pa-more');
      function add(n) {
        all.slice(shown, shown + n).forEach(function (g) {
          var hint = g.txs.map(function (i) { return R.res.hints[i]; }).filter(Boolean)[0];
          ul.appendChild(h('li', { class: g.known ? 'known' : '' }, h('details', null, h('summary', null, h('span', { class: 'n' }, h('b', { text: g.name || t('pa_st_nobill') }), h('small', { text: [n1x(g.txs.length), g.known ? t('pa_known') : '', hint ? hintText(hint, g.cur) : ''].filter(Boolean).join(' · ') })), h('b', { class: 'm', text: money(g.sum, g.cur) }), PF.icon('chevron', 15)), g.txs.slice(0, 30).map(function (i) { return booking(R.txs[i]); }))));
        });
        shown = Math.min(all.length, shown + n); more.hidden = shown >= all.length; more.lastChild.textContent = t('pa_more') + ' (' + (all.length - shown) + ')';
      }
      add(8);
      return h('section', { class: 'pf-pa-sec s-nobill' }, h('h3', { text: t('pa_sec_nobill') + ' (' + all.reduce(function (s, g) { return s + g.txs.length; }, 0) + ')' }), h('p', { class: 'pf-muted', text: t('pa_sec_nobill_p') }), ul, more);
    }
    function n1x(n) { return n === 1 ? t('pa_times_1') : t('pa_times', { n: n }); }
    function notJudged() {
      var w = R.words, rows = ['early', 'later', 'elsewhere'].filter(function (k) { return w[k]; });
      if (!rows.length && !data.partial) { return null; }
      return h('section', { class: 'pf-pa-sec s-not' }, h('h3', { text: t('pa_sec_not') }), rows.map(function (k) {
        var bs = data.bills.filter(function (b) { return R.view[b.id].state === k; });
        return h('details', { class: 'pf-pa-not' }, h('summary', null, PF.icon('chevron', 15), h('span', { text: n1('pa_not_' + k, bs.length) })), h('ul', null, bs.slice(0, 60).map(function (b) { return h('li', null, h('a', { href: '#doc/' + b.id, text: [b.sender || b.name, PF.date(b.date), money(b.amount, b.currency)].join(' · ') })); })));
      }), data.partial ? h('p', { class: 'pf-muted', text: t('pa_partial') }) : null);
    }

    function saveBar() {
      var items = PA.toSave(data.bills, R.view, M.fine), locked = data.bills.filter(function (b) { return b.readOnly && R.view[b.id].fresh.length; }).length;
      var note = locked ? h('small', { text: t('pa_readonly', { n: locked }) }) : null;
      if (!items.length) { return R.count.fit || locked ? h('div', { class: 'pf-pa-save done' }, R.count.fit ? h('p', null, PF.icon('check', 16), h('span', { text: t('pa_all_saved') })) : null, note) : null; }
      var b = h('button', { type: 'button', class: 'pf-btn pf-btn-primary', onclick: function () {
        b.disabled = true;
        var parts = []; for (var i = 0; i < items.length; i += 300) { parts.push(items.slice(i, i + 300)); }
        parts.reduce(function (p, part) { return p.then(function () { return PF.api('POST', '/api/paid', { items: part }); }); }, Promise.resolve()).then(function () {
          var r = b.getBoundingClientRect();
          PF.toast(t('pa_saved', { n: items.length }));
          if (!PF.reduced()) { PF.confetti(r.left + r.width / 2, r.top, 26); }
          M.sure = {}; M.sel = null; c.S.docs = null;
          return PF.api('GET', '/api/paid').then(function (d) { data = d; draw(false); });
        }).catch(function (e) { b.disabled = false; c.fail(e); });
      } }, PF.icon('check', 16), n1('pa_save', items.length));
      return h('div', { class: 'pf-pa-save' }, b, h('p', null, h('span', { text: t('pa_save_p') }), note));
    }

    function draw(animate) {
      cancelAnimationFrame(raf);
      if (watch) { watch.disconnect(); watch = null; }
      body.innerHTML = ''; live.textContent = '';
      if (!M.files.length) { PF.append(body, [problems(), start()]); return; }
      compute();
      PF.append(body, [problems(), h('section', { class: 'pf-card pf-pa-hero' }, h('div', { class: 'pf-pa-top' }, headline(), filters()), R.bundles.length ? board(animate) : h('p', { class: 'pf-pa-nothing', text: data.bills.length ? t('pa_h_none') : t('pa_wait_0') }), saveBar()), fileList(), lists(),
        h('p', { class: 'pf-pa-private' }, PF.icon('lock', 16), h('span', { text: t('pa_private') }))]);
      live.textContent = body.querySelector('.pf-pa-head h3').textContent;
    }
    load();
  };

  /* ------------------------------------------------------------------ block in the document view */
  PF.paidBlock = function (doc, refresh) {
    var box = h('div', { class: 'pf-pa-block', hidden: true }), types = ['invoice', 'tax', 'medical', 'insurance', 'other'];
    var tx = doc.paidTx, pays = tx && Array.isArray(tx.payments) ? tx.payments : [];
    if (!(doc.amount > 0) || (!pays.length && (doc.paid || types.indexOf(doc.type) < 0 || (doc.status !== 'filed' && doc.status !== 'review')))) { return box; }
    box.hidden = false;
    var due = doc.dueKind && doc.dueKind !== 'payment' ? null : PE.day(doc.due), v = pays.length ? PE.settle(doc.amount, pays, !!tx.ok, due) : null, w = v ? PA.word(v) : 'plain', cur = doc.currency || 'EUR';
    box.classList.add('t-' + (PA.TONE[w] || 'plain'));
    box.appendChild(h('div', { class: 'pf-pa-bh' }, PF.icon('link', 18), h('b', { text: t('pa_block') }), v ? h('span', { class: 'pf-pa-chip', text: t('pa_st_' + w) }) : null));
    if (!v) {
      PF.append(box, [h('p', { text: t('pa_block_open') }), h('a', { class: 'pf-btn pf-btn-s', href: '#insights/paid' }, PF.icon('bank', 14), t('pa_block_go'))]);
      return box;
    }
    box.appendChild(h('ul', null, pays.map(function (p) { return h('li', null, h('span', { text: PF.date(p.date) + (p.kind === 'back' ? ' · ' + t('pa_back') : '') }), h('b', { text: money(p.kind === 'back' ? -p.amount : p.amount, cur) })); })));
    var d = { date: v.at ? PF.date(v.at) : '', days: v.late, diff: money(Math.abs(v.diff), cur), paid: money(v.net, cur), amount: money(doc.amount, cur), dates: pays.filter(function (p) { return p.kind !== 'back'; }).map(function (p) { return PF.date(p.date); }).join(', ') };
    if (w !== 'paid') { box.appendChild(h('p', { text: t(w === 'late' && v.late === 1 ? 'pa_s_late_1' : 'pa_s_' + w, d) })); }
    if (!doc.readOnly) { var b = btn(t('pa_block_forget'), 'undo', function () { b.disabled = true; PF.api('POST', '/api/doc/' + doc.id + '/paid/forget', {}).then(function () { PF.toast(t('pa_block_forgotten')); if (refresh) { refresh(); } }).catch(function () { b.disabled = false; }); }, 'pf-btn-ghost'); box.appendChild(b); }
    return box;
  };
})(typeof window !== 'undefined' ? window : globalThis);
