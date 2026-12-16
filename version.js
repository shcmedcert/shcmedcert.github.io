// Version of the Medcert System. Every update gets a new number here (newest first).
window.MEDCERT_VERSION = '2.6.0';
window.MEDCERT_CHANGELOG = [
  { v: '2.6.0', date: '12/16/2026', notes: [
    'Users now log in with a Username and Password (no e-mail needed) and have a Full name',
    'Issued Certificates has a new "Who released" column (name and date/time)'] },
  { v: '2.5.0', date: '12/16/2026', notes: [
    'Status "Not released": a certificate saved with the Save button (not printed) shows Not released; after Save & Print it becomes Valid (released)',
    'Dashboard counts only released certificates, and lists the not-released ones under Needs attention'] },
  { v: '2.4.0', date: '12/16/2026', notes: [
    'New Dashboard tab: numbers for today / week / month, valid vs cancelled, 30-day chart, per physician, barangay and age',
    'Date range filter (today, week, month, year or custom MM/DD/YYYY)',
    'Latest cancellations and needs-attention list (duplicate names)',
    'Download as Excel/CSV and print a summary'] },
  { v: '2.3.0', date: '12/16/2026', notes: [
    'Date Examined: type the digits, the slashes are added automatically (MM/DD/YYYY)',
    'New "Save" button (save without printing) next to "Save & Print"',
    'Cancellations tab now asks for a reason and keeps a log: who, when and why',
    'Version number, credit and copyright added'] },
  { v: '2.2.0', date: '12/08/2026', notes: [
    'New logo and browser-tab icon',
    'Renamed to Babak Super Health Center Medcert System',
    'History renamed to Issued Certificates; new Cancellations tab (Cancel / Reinstate)'] },
  { v: '2.1.0', date: '12/07/2026', notes: [
    'Paper sizes: Letter, A4 and Long (8.5 x 13) fit the whole page',
    'Three logos in a row, QR at bottom center, ruled lines for Diagnosis and Remarks',
    'Diagnosis and Remarks print per line; new Vital Signs and Medications fields',
    'Ordinal day (29th) and venue line; doctor name centered above the QR'] },
  { v: '2.0.0', date: '11/19/2026', notes: [
    'Medcert System goes online (GitHub Pages + Supabase)',
    'Admin account and Users tab; live QR verification page'] }
];
