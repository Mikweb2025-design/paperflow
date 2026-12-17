<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Case templates (Vorgänge, pratiche): ready checklists of document slots and tasks for a real-life event. A slot names the
 * document type it expects (the real types of the app) and a few keywords in en/de/it that the auto-fill uses; a task may carry a
 * due date relative to the reference date of the case. The lists are indicative, never legal advice.
 */
final class CaseTemplates {
	public const KEYS = ['empty', 'moving', 'car', 'claim', 'tax', 'job', 'baby', 'rent', 'build', 'estate'];

	/** d = document slot, t = task. [kind, type, due offset in days (null = none), keywords, [en, de, it]] */
	private const ITEMS = [
		'moving' => [
			['d', 'contract', null, 'mietvertrag,kaufvertrag,contratto di locazione,compravendita,lease,rental agreement,purchase agreement', ['Lease or purchase contract of the new home', 'Miet- oder Kaufvertrag der neuen Wohnung', 'Contratto di locazione o acquisto della nuova casa']],
			['d', 'letter', null, 'kündigung,kuendigung,disdetta,termination,notice', ['Termination confirmation of the old home', 'Kündigungsbestätigung der alten Wohnung', 'Conferma di disdetta della vecchia casa']],
			['d', 'letter', null, 'übergabeprotokoll,uebergabeprotokoll,verbale di consegna,handover,protocol', ['Handover protocol of the old home', 'Übergabeprotokoll der alten Wohnung', 'Verbale di riconsegna della vecchia casa']],
			['d', 'contract', null, 'umzug,spedition,trasloco,removal,moving company,movers', ['Moving company quote or contract', 'Angebot oder Vertrag der Umzugsfirma', 'Preventivo o contratto della ditta di traslochi']],
			['d', 'receipt', null, 'umzugskosten,umzug,trasloco,moving,spedition,kartons', ['Moving costs and receipts (tax relevant)', 'Umzugskosten und Belege (steuerlich relevant)', 'Spese e ricevute del trasloco (rilevanti per le tasse)']],
			['d', 'contract', null, 'strom,gas,internet,energie,energia,electricity,broadband', ['Electricity, gas or internet contract at the new address', 'Strom-, Gas- oder Internetvertrag der neuen Adresse', 'Contratto luce, gas o internet del nuovo indirizzo']],
			['t', null, -10, '', ['Order a mail forwarding service', 'Nachsendeauftrag einrichten', 'Attivare il servizio di inoltro della posta']],
			['t', null, 14, '', ['Register the new address (DE/CH about 2 weeks, AT 3 days, IT 20 days)', 'Neue Adresse anmelden (DE/CH ca. 2 Wochen, AT 3 Tage, IT 20 Tage)', 'Registrare il nuovo indirizzo (DE/CH circa 2 settimane, AT 3 giorni, IT 20 giorni)']],
			['t', null, 14, '', ['Tell bank, insurers, employer and car registration the new address', 'Neue Adresse Bank, Versicherungen, Arbeitgeber und Zulassungsstelle mitteilen', 'Comunicare il nuovo indirizzo a banca, assicurazioni, datore di lavoro e motorizzazione']],
		],
		'car' => [
			['d', 'contract', null, 'kaufvertrag,purchase agreement,contratto di acquisto,compravendita,bill of sale', ['Purchase contract', 'Kaufvertrag', 'Contratto di acquisto']],
			['d', 'invoice', null, 'rechnung,fattura,invoice,händler,haendler,autohaus,concessionaria', ['Invoice of the dealer', 'Rechnung des Händlers', 'Fattura del concessionario']],
			['d', 'other', null, 'zulassungsbescheinigung,fahrzeugschein,fahrzeugbrief,fahrzeugausweis,libretto,carta di circolazione,registration certificate,logbook', ['Vehicle registration papers', 'Fahrzeugpapiere (Zulassungsbescheinigung)', 'Documenti del veicolo (libretto di circolazione)']],
			['d', 'insurance', null, 'kfz,evb,haftpflicht,vollkasko,teilkasko,rca,car insurance,motor insurance,auto', ['Car insurance policy or confirmation', 'Kfz-Versicherung (Police oder eVB-Nummer)', 'Polizza assicurativa auto (RCA)']],
			['d', 'contract', null, 'finanzierung,darlehen,leasing,finanziamento,financing,loan', ['Financing or leasing contract', 'Finanzierungs- oder Leasingvertrag', 'Contratto di finanziamento o leasing']],
			['d', 'warranty', null, 'garantie,gewährleistung,garanzia,warranty', ['Warranty documents', 'Garantieunterlagen', 'Documenti di garanzia']],
			['d', 'letter', null, 'hauptuntersuchung,tüv,tuev,dekra,mfk,revisione,inspection,roadworthiness', ['Inspection report (TÜV/MFK/revisione)', 'Prüfbericht (TÜV/HU/MFK)', 'Verbale di revisione']],
			['t', null, 3, '', ['Register the vehicle and get the plates', 'Fahrzeug zulassen und Kennzeichen holen', 'Immatricolare il veicolo e ritirare le targhe']],
			['t', null, 0, '', ['Cancel the insurance of the old vehicle', 'Versicherung des alten Fahrzeugs kündigen oder ummelden', 'Disdire o trasferire l’assicurazione del vecchio veicolo']],
			['t', null, 30, '', ['Check the vehicle tax notice', 'Kfz-Steuerbescheid prüfen', 'Controllare la tassa di circolazione (bollo)']],
		],
		'claim' => [
			['d', 'insurance', null, 'police,versicherungsschein,polizza,policy,versicherung,assicurazione,insurance', ['Insurance policy', 'Versicherungspolice', 'Polizza assicurativa']],
			['d', 'letter', null, 'schadenmeldung,schadenanzeige,denuncia di sinistro,sinistro,claim,schaden', ['Claim report to the insurer', 'Schadenmeldung an die Versicherung', 'Denuncia di sinistro all’assicurazione']],
			['d', 'other', null, 'foto,fotos,photo,photos,schaden,danno,damage,bild', ['Photos or proof of the damage', 'Fotos oder Nachweise des Schadens', 'Foto o prove del danno']],
			['d', 'invoice', null, 'kostenvoranschlag,kostenschätzung,preventivo,estimate,quote,angebot', ['Cost estimate', 'Kostenvoranschlag', 'Preventivo dei costi']],
			['d', 'invoice', null, 'reparatur,rechnung,riparazione,fattura,repair,werkstatt', ['Repair invoice', 'Reparaturrechnung', 'Fattura della riparazione']],
			['d', 'receipt', null, 'kaufbeleg,kassenbon,beleg,scontrino,ricevuta,receipt,purchase', ['Proof of purchase of the damaged item', 'Kaufbeleg des beschädigten Gegenstands', 'Prova d’acquisto dell’oggetto danneggiato']],
			['d', 'letter', null, 'polizei,polizia,carabinieri,denuncia,police report,anzeige', ['Police report (if needed)', 'Polizeiliche Anzeige (falls nötig)', 'Denuncia alle autorità (se necessaria)']],
			['d', 'letter', null, 'regulierung,ablehnung,liquidazione,indennizzo,settlement,decision,entscheidung', ['Decision or settlement letter of the insurer', 'Regulierungs- oder Ablehnungsschreiben der Versicherung', 'Lettera di liquidazione o rifiuto dell’assicurazione']],
			['t', null, 3, '', ['Report the claim to the insurer (do it promptly, check your policy)', 'Schaden der Versicherung melden (zügig, Police prüfen)', 'Denunciare il sinistro all’assicurazione (subito, controlla la polizza)']],
			['t', null, 30, '', ['Follow up on the payout', 'Nach der Auszahlung nachfassen', 'Sollecitare il pagamento dell’indennizzo']],
		],
		'tax' => [
			['d', 'payslip', null, 'lohnsteuerbescheinigung,lohnsteuer,certificazione unica,cu,jahresbescheinigung,income statement,tax certificate', ['Income statement of the employer', 'Lohnsteuerbescheinigung des Arbeitgebers', 'Certificazione Unica del datore di lavoro']],
			['d', 'bank', null, 'jahressteuerbescheinigung,kapitalerträge,zinsen,interessi,interest,tax certificate,steuerbescheinigung', ['Bank interest and capital income statements', 'Zins- und Kapitalertragsbescheinigungen der Bank', 'Certificati di interessi e redditi da capitale']],
			['d', 'insurance', null, 'versicherungsbeitrag,beitrag,premio,contribution,krankenversicherung,rentenversicherung,polizza', ['Insurance and pension contributions', 'Versicherungs- und Rentenbeiträge', 'Contributi assicurativi e previdenziali']],
			['d', 'medical', null, 'arzt,arztrechnung,zahnarzt,medical,spese mediche,fattura medica,apotheke,farmacia', ['Medical expenses', 'Krankheitskosten und Arztrechnungen', 'Spese mediche']],
			['d', 'receipt', null, 'spende,spenden,donazione,donation,zuwendungsbestätigung,erogazioni', ['Donation receipts', 'Spendenbescheinigungen', 'Ricevute di donazioni']],
			['d', 'receipt', null, 'werbungskosten,arbeitsmittel,fortbildung,home office,fahrtkosten,spese lavoro,work expenses', ['Work-related expenses', 'Werbungskosten und Arbeitsmittel', 'Spese legate al lavoro']],
			['d', 'invoice', null, 'handwerker,handwerkerleistung,haushaltsnahe,ristrutturazione,craftsman,kita,kinderbetreuung', ['Craftsman and childcare invoices', 'Handwerker- und Kinderbetreuungsrechnungen', 'Fatture di artigiani e assistenza ai figli']],
			['d', 'tax', null, 'steuerbescheid,vorjahr,avviso di accertamento,dichiarazione,assessment,previous return', ['Last tax assessment', 'Letzter Steuerbescheid', 'Ultimo avviso di accertamento']],
			['t', null, null, '', ['Check the filing deadline of your country (e.g. DE 31 Jul, AT 30 Jun, CH by canton, IT 30 Sep)', 'Abgabefrist deines Landes prüfen (z. B. DE 31.7., AT 30.6., CH je Kanton, IT 30.9.)', 'Verificare la scadenza del tuo paese (es. DE 31/7, AT 30/6, CH per cantone, IT 30/9)']],
			['t', null, 60, '', ['Submit the tax return', 'Steuererklärung abgeben', 'Presentare la dichiarazione dei redditi']],
			['t', null, 150, '', ['Check the assessment notice (objections have a short deadline)', 'Steuerbescheid prüfen (Einsprüche haben eine kurze Frist)', 'Controllare l’avviso (i ricorsi hanno scadenze brevi)']],
		],
		'job' => [
			['d', 'contract', null, 'arbeitsvertrag,anstellungsvertrag,contratto di lavoro,employment contract,job offer', ['New employment contract', 'Neuer Arbeitsvertrag', 'Nuovo contratto di lavoro']],
			['d', 'letter', null, 'kündigung,kuendigung,dimissioni,resignation,termination,aufhebungsvertrag', ['Resignation or termination letter', 'Kündigungsschreiben oder Aufhebungsvertrag', 'Lettera di dimissioni o licenziamento']],
			['d', 'letter', null, 'arbeitszeugnis,zeugnis,referenz,reference,certificato di lavoro,lettera di referenze', ['Reference letter of the old employer', 'Arbeitszeugnis des alten Arbeitgebers', 'Certificato di lavoro del vecchio datore']],
			['d', 'payslip', null, 'gehalt,lohn,abrechnung,payslip,busta paga,cedolino,salary', ['Last payslips', 'Letzte Gehaltsabrechnungen', 'Ultime buste paga']],
			['d', 'letter', null, 'arbeitsbescheinigung,bescheinigung,certificate of employment,certificato,sozialversicherung', ['Certificate of employment and social security', 'Arbeits- und Sozialversicherungsbescheinigung', 'Certificato di lavoro e previdenza']],
			['d', 'insurance', null, 'krankenkasse,krankenversicherung,pension,rente,pensionskasse,assicurazione sanitaria,health insurance', ['Health insurance and pension fund papers', 'Kranken- und Rentenversicherungsunterlagen', 'Documenti di assicurazione sanitaria e previdenza']],
			['t', null, -60, '', ['Hand in your notice (check your notice period)', 'Kündigung einreichen (Kündigungsfrist prüfen)', 'Presentare le dimissioni (controlla il preavviso)']],
			['t', null, -14, '', ['Ask for a reference letter and the last documents', 'Arbeitszeugnis und letzte Unterlagen anfordern', 'Richiedere il certificato di lavoro e gli ultimi documenti']],
			['t', null, -7, '', ['Send tax ID and bank details to the new employer', 'Steuer-ID und Bankdaten an den neuen Arbeitgeber senden', 'Inviare codice fiscale e IBAN al nuovo datore di lavoro']],
			['t', null, 14, '', ['Check the health insurance and company pension', 'Krankenversicherung und Betriebsrente prüfen', 'Verificare assicurazione sanitaria e previdenza integrativa']],
		],
		'baby' => [
			['d', 'letter', null, 'geburtsurkunde,geburtsbescheinigung,certificato di nascita,atto di nascita,birth certificate', ['Birth certificate', 'Geburtsurkunde', 'Certificato di nascita']],
			['d', 'letter', null, 'elterngeld,elternzeit,congedo parentale,parental leave,karenz,mutterschaft,maternità', ['Parental leave and parental allowance', 'Elternzeit und Elterngeld', 'Congedo parentale e indennità']],
			['d', 'letter', null, 'kindergeld,assegno unico,familienbeihilfe,child benefit,kinderzulage', ['Child benefit', 'Kindergeld', 'Assegno unico per i figli']],
			['d', 'insurance', null, 'krankenversicherung,krankenkasse,versicherung,assicurazione,health insurance,kind', ['Health insurance of the child', 'Krankenversicherung des Kindes', 'Assicurazione sanitaria del bambino']],
			['d', 'medical', null, 'u-heft,vorsorge,impfpass,pediatra,vaccin,gelbes heft,libretto pediatrico', ['Medical booklet and vaccinations', 'Vorsorgeheft und Impfpass', 'Libretto pediatrico e vaccinazioni']],
			['d', 'contract', null, 'kita,krippe,betreuungsvertrag,asilo nido,daycare,childcare,tagesmutter', ['Daycare contract', 'Kita- oder Betreuungsvertrag', 'Contratto dell’asilo nido']],
			['d', 'letter', null, 'arbeitgeber,mutterschutz,meldung,datore di lavoro,employer,notification', ['Notification to the employer', 'Mitteilung an den Arbeitgeber', 'Comunicazione al datore di lavoro']],
			['t', null, 7, '', ['Register the birth (DE/AT about 1 week, CH 3 days, IT 10 days)', 'Geburt anmelden (DE/AT ca. 1 Woche, CH 3 Tage, IT 10 Tage)', 'Registrare la nascita (DE/AT circa 1 settimana, CH 3 giorni, IT 10 giorni)']],
			['t', null, 14, '', ['Add the baby to your health insurance', 'Baby bei der Krankenversicherung anmelden', 'Iscrivere il bambino all’assicurazione sanitaria']],
			['t', null, 60, '', ['Apply for parental allowance and child benefit', 'Eltern- und Kindergeld beantragen', 'Richiedere indennità parentale e assegno per i figli']],
		],
		'rent' => [
			['d', 'contract', null, 'mietvertrag,contratto di locazione,affitto,lease,rental agreement,tenancy', ['Signed lease', 'Unterschriebener Mietvertrag', 'Contratto di locazione firmato']],
			['d', 'other', null, 'schufa,bonitätsauskunft,selbstauskunft,mietschuldenfreiheit,credit report,referenze', ['Credit report or landlord reference', 'Schufa- oder Bonitätsauskunft', 'Referenze o report di solvibilità']],
			['d', 'payslip', null, 'gehalt,lohn,abrechnung,payslip,busta paga,cedolino,einkommensnachweis', ['Proof of income', 'Einkommensnachweise', 'Prova di reddito']],
			['d', 'bank', null, 'kaution,mietkaution,deposito cauzionale,cauzione,deposit,sicherheit', ['Deposit payment proof', 'Nachweis der Mietkaution', 'Prova del deposito cauzionale']],
			['d', 'letter', null, 'wohnungsgeberbestätigung,wohnungsgeberbestaetigung,bestätigung,landlord confirmation,ospitalità', ['Landlord confirmation for the registration', 'Wohnungsgeberbestätigung für die Anmeldung', 'Conferma del proprietario per la residenza']],
			['d', 'letter', null, 'übergabeprotokoll,uebergabeprotokoll,verbale di consegna,handover,inventory,inventar', ['Handover protocol of the new flat', 'Übergabeprotokoll der Mietwohnung', 'Verbale di consegna dell’appartamento']],
			['d', 'insurance', null, 'haftpflicht,hausrat,polizza,responsabilità civile,liability,contents insurance', ['Liability or contents insurance', 'Haftpflicht- oder Hausratversicherung', 'Assicurazione responsabilità civile o contenuto']],
			['d', 'contract', null, 'strom,gas,internet,rundfunk,energia,electricity,broadband', ['Utility contracts', 'Verträge für Strom, Gas und Internet', 'Contratti delle utenze']],
			['t', null, -3, '', ['Pay the deposit', 'Kaution überweisen', 'Versare il deposito cauzionale']],
			['t', null, 0, '', ['Take photos at the handover and note the meter readings', 'Fotos bei der Übergabe machen, Zählerstände notieren', 'Scattare foto alla consegna e annotare i contatori']],
			['t', null, 30, '', ['Register the lease (IT: within 30 days) and the address', 'Mietvertrag melden (IT: binnen 30 Tagen) und Adresse anmelden', 'Registrare il contratto (IT: entro 30 giorni) e la residenza']],
		],
		'build' => [
			['d', 'letter', null, 'baugenehmigung,bauantrag,permesso di costruire,scia,cila,building permit,planning permission', ['Building permit or notification', 'Baugenehmigung oder Bauanzeige', 'Permesso di costruire o comunicazione (SCIA/CILA)']],
			['d', 'contract', null, 'architekt,bauvertrag,generalunternehmer,progettista,appalto,architect,builder,contractor', ['Architect and building contracts', 'Architekten- und Bauverträge', 'Contratti con progettista e impresa']],
			['d', 'invoice', null, 'angebot,kostenvoranschlag,preventivo,offerta,quote,estimate', ['Quotes of the craftsmen', 'Angebote der Handwerker', 'Preventivi degli artigiani']],
			['d', 'invoice', null, 'rechnung,handwerker,fattura,invoice,bauunternehmen,abschlagsrechnung', ['Invoices of the works', 'Rechnungen der Gewerke', 'Fatture dei lavori']],
			['d', 'bank', null, 'überweisung,zahlung,bonifico,pagamento,payment,transfer,baukredit', ['Proof of payment', 'Zahlungsnachweise', 'Prove di pagamento (bonifici)']],
			['d', 'warranty', null, 'abnahme,gewährleistung,mängel,collaudo,garanzia,acceptance,defects,warranty', ['Acceptance protocol and warranties', 'Abnahmeprotokoll und Gewährleistung', 'Verbale di collaudo e garanzie']],
			['d', 'letter', null, 'förderung,foerderung,kfw,bafa,bonus,detrazione,superbonus,ecobonus,subsidy,grant', ['Subsidy or tax bonus papers', 'Förderbescheid oder Steuerbonus', 'Documenti di incentivi o detrazioni fiscali']],
			['d', 'other', null, 'energieausweis,ape,energy certificate,energetic,gutachten', ['Energy certificate', 'Energieausweis', 'Attestato di prestazione energetica']],
			['d', 'insurance', null, 'bauherren,bauleistung,rohbau,construction insurance,polizza cantiere', ['Construction insurance', 'Bauherrenhaftpflicht und Bauleistungsversicherung', 'Assicurazione di cantiere']],
			['t', null, -30, '', ['Apply for subsidies before the works start (many programmes require it)', 'Förderung vor Baubeginn beantragen (viele Programme verlangen das)', 'Richiedere gli incentivi prima dell’inizio lavori (molti lo richiedono)']],
			['t', null, 0, '', ['Hold the final inspection and write down defects', 'Abnahme durchführen und Mängel notieren', 'Effettuare il collaudo e annotare i difetti']],
		],
		'estate' => [
			['d', 'letter', null, 'sterbeurkunde,todesbescheinigung,certificato di morte,atto di morte,death certificate', ['Death certificate (order several copies)', 'Sterbeurkunde (mehrere Ausfertigungen bestellen)', 'Certificato di morte (richiedere più copie)']],
			['d', 'letter', null, 'testament,erbvertrag,erbschein,successione,will,probate,dichiarazione di successione', ['Will, certificate of inheritance or succession papers', 'Testament, Erbschein oder Nachlassunterlagen', 'Testamento, certificato ereditario o dichiarazione di successione']],
			['d', 'bank', null, 'konto,depot,girokonto,sparbuch,conto,banca,account,bank', ['Bank accounts and securities', 'Konten und Depots', 'Conti correnti e titoli']],
			['d', 'insurance', null, 'lebensversicherung,sterbegeld,versicherung,polizza,assicurazione,life insurance', ['Insurance policies and life insurance', 'Versicherungen und Lebensversicherung', 'Polizze assicurative e vita']],
			['d', 'letter', null, 'rente,pension,rentenversicherung,pensione,inps,ahv,pension office', ['Pension office notifications', 'Mitteilungen der Rentenversicherung', 'Comunicazioni dell’ente pensionistico']],
			['d', 'contract', null, 'vertrag,abo,mietvertrag,contratto,subscription,contract', ['Contracts to cancel or transfer', 'Verträge zum Kündigen oder Übertragen', 'Contratti da disdire o trasferire']],
			['d', 'invoice', null, 'bestattung,beerdigung,trauerfeier,funerale,pompe funebri,funeral,grabstein', ['Funeral invoices', 'Rechnungen der Bestattung', 'Fatture delle onoranze funebri']],
			['d', 'tax', null, 'erbschaftsteuer,nachlass,steuer,imposta di successione,inheritance tax,estate tax', ['Inheritance tax papers', 'Unterlagen zur Erbschaftsteuer', 'Documenti sull’imposta di successione']],
			['t', null, 3, '', ['Order the death certificates', 'Sterbeurkunden bestellen', 'Richiedere i certificati di morte']],
			['t', null, 14, '', ['Inform the bank, insurers, pension office and employer', 'Bank, Versicherungen, Rentenstelle und Arbeitgeber informieren', 'Informare banca, assicurazioni, ente pensionistico e datore di lavoro']],
			['t', null, 42, '', ['Ask a notary or the court about the deadline to accept or renounce the inheritance (DE 6 weeks, CH 3 months)', 'Frist zur Annahme oder Ausschlagung der Erbschaft beim Notar oder Gericht erfragen (DE 6 Wochen, CH 3 Monate)', 'Chiedere al notaio il termine per accettare o rinunciare all’eredità (DE 6 settimane, CH 3 mesi)']],
		],
	];

	private const META = [
		'empty' => ['folder', 'slate', ['Empty case', 'Leere Mappe', 'Pratica vuota'], ['Start from scratch and add your own list.', 'Von Null starten und die eigene Liste anlegen.', 'Parti da zero e crea la tua lista.']],
		'moving' => ['home', 'blue', ['Moving house', 'Umzug', 'Trasloco'], ['Contracts, handover, address changes and costs.', 'Verträge, Übergabe, Ummeldung und Kosten.', 'Contratti, consegna, cambio indirizzo e spese.']],
		'car' => ['car', 'teal', ['Buying a car', 'Autokauf', 'Acquisto auto'], ['Contract, papers, insurance and registration.', 'Vertrag, Papiere, Versicherung und Zulassung.', 'Contratto, documenti, assicurazione e immatricolazione.']],
		'claim' => ['shield', 'orange', ['Insurance claim', 'Schadensfall', 'Sinistro assicurativo'], ['Policy, proof, estimates and the answer of the insurer.', 'Police, Nachweise, Kostenvoranschläge und Antwort der Versicherung.', 'Polizza, prove, preventivi e risposta dell’assicurazione.']],
		'tax' => ['briefcase', 'violet', ['Tax return', 'Steuererklärung', 'Dichiarazione dei redditi'], ['Everything you need for the return, in one place.', 'Alles für die Steuererklärung an einem Ort.', 'Tutto per la dichiarazione in un unico posto.']],
		'job' => ['briefcase', 'green', ['Changing job', 'Jobwechsel', 'Cambio lavoro'], ['Contracts, references, payslips and to-dos.', 'Verträge, Zeugnisse, Gehaltsabrechnungen und Aufgaben.', 'Contratti, referenze, buste paga e cose da fare.']],
		'baby' => ['heart', 'pink', ['New baby', 'Nachwuchs', 'Nuovo arrivato'], ['Birth, benefits, insurance and the first appointments.', 'Geburt, Leistungen, Versicherung und erste Termine.', 'Nascita, sussidi, assicurazione e primi appuntamenti.']],
		'rent' => ['home', 'amber', ['Renting a flat', 'Wohnung mieten', 'Affittare casa'], ['Lease, deposit, proofs and move-in tasks.', 'Mietvertrag, Kaution, Nachweise und Einzugsaufgaben.', 'Contratto, deposito, prove e cose da fare.']],
		'build' => ['star', 'red', ['Renovation or building', 'Bau oder Sanierung', 'Ristrutturazione o costruzione'], ['Permits, quotes, invoices, payments and warranties.', 'Genehmigungen, Angebote, Rechnungen, Zahlungen und Gewährleistung.', 'Permessi, preventivi, fatture, pagamenti e garanzie.']],
		'estate' => ['users', 'slate', ['Estate of a relative', 'Nachlass eines Angehörigen', 'Eredità di un familiare'], ['A calm checklist for the paperwork after a death.', 'Eine ruhige Liste für den Papierkram nach einem Todesfall.', 'Una lista tranquilla per le pratiche dopo un lutto.']],
	];

	public const COLORS = ['violet', 'blue', 'teal', 'green', 'amber', 'orange', 'red', 'pink', 'slate'];
	public const ICONS = ['folder', 'home', 'car', 'shield', 'briefcase', 'heart', 'receipt', 'star', 'users', 'clock'];

	private static function li(string $lang): int {
		return ['en' => 0, 'de' => 1, 'it' => 2][$lang] ?? 0;
	}

	/** @return list<array{key:string,icon:string,color:string,name:string,desc:string,count:int,docs:int,tasks:int,preview:list<string>}> */
	public static function all(string $lang): array {
		$i = self::li($lang);
		$out = [];
		foreach (self::KEYS as $k) {
			$m = self::META[$k];
			$items = self::ITEMS[$k] ?? [];
			$out[] = ['key' => $k, 'icon' => $m[0], 'color' => $m[1], 'name' => $m[2][$i], 'desc' => $m[3][$i], 'count' => count($items),
				'docs' => count(array_filter($items, fn ($x) => $x[0] === 'd')), 'tasks' => count(array_filter($items, fn ($x) => $x[0] === 't')),
				'preview' => array_map(fn ($x) => $x[4][$i], array_slice($items, 0, 4))];
		}
		return $out;
	}

	public static function exists(string $key): bool {
		return in_array($key, self::KEYS, true);
	}

	public static function name(string $key, string $lang): string {
		return self::META[$key][2][self::li($lang)] ?? self::META['empty'][2][0];
	}

	public static function icon(string $key): string {
		return self::META[$key][0] ?? 'folder';
	}

	public static function color(string $key): string {
		return self::META[$key][1] ?? 'violet';
	}

	/**
	 * the items of a template for a case that starts at $start (the reference date: moving day, accident, birth ...)
	 * @return list<array{kind:string,label:string,type:?string,keywords:string,due:?string}>
	 */
	public static function build(string $key, string $lang, ?string $start): array {
		$i = self::li($lang);
		$out = [];
		foreach (self::ITEMS[$key] ?? [] as $x) {
			$due = $x[2] !== null && $start !== null ? Dates::addDays($start, $x[2]) : null;
			$out[] = ['kind' => $x[0] === 'd' ? 'document' : 'task', 'label' => $x[4][$i], 'type' => $x[1], 'keywords' => $x[3], 'due' => $due];
		}
		return $out;
	}
}
