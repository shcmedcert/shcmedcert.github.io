// ============================================================
// MedCert online — app logic (runs in the browser, talks to Supabase
// through window.api, see web-api.js). In-page dialogs below are used
// instead of alert/confirm.
// ============================================================
const modalOverlay = document.getElementById('modal-overlay');
const modalMessage = document.getElementById('modal-message');
const modalActions = document.getElementById('modal-actions');

function showToast(message) {
  return new Promise((resolve) => {
    modalMessage.textContent = message;
    modalActions.innerHTML = '';
    const okBtn = document.createElement('button');
    okBtn.className = 'btn primary';
    okBtn.textContent = 'OK';
    okBtn.onclick = () => { modalOverlay.style.display = 'none'; resolve(); };
    modalActions.appendChild(okBtn);
    modalOverlay.style.display = 'flex';
    okBtn.focus();
  });
}

function showConfirm(message) {
  return new Promise((resolve) => {
    modalMessage.textContent = message;
    modalActions.innerHTML = '';
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn ghost';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.onclick = () => { modalOverlay.style.display = 'none'; resolve(false); };
    const okBtn = document.createElement('button');
    okBtn.className = 'btn primary';
    okBtn.textContent = 'OK';
    okBtn.onclick = () => { modalOverlay.style.display = 'none'; resolve(true); };
    modalActions.appendChild(cancelBtn);
    modalActions.appendChild(okBtn);
    modalOverlay.style.display = 'flex';
    okBtn.focus();
  });
}

// Asks for a reason (required). Resolves to the text, or null if the person pressed Cancel.
function askReason(message, placeholder, initial) {
  return new Promise((resolve) => {
    modalMessage.textContent = message;
    modalActions.innerHTML = '';
    const box = document.createElement('textarea');
    box.className = 'reason-input';
    box.placeholder = placeholder || 'Reason (required)';
    box.value = initial || '';
    modalMessage.appendChild(box);
    const back = document.createElement('button');
    back.className = 'btn ghost'; back.textContent = 'Back';
    back.onclick = () => { modalOverlay.style.display = 'none'; resolve(null); };
    const ok = document.createElement('button');
    ok.className = 'btn primary'; ok.textContent = 'Confirm'; ok.disabled = !box.value.trim();
    box.addEventListener('input', () => { ok.disabled = !box.value.trim(); });
    ok.onclick = () => { modalOverlay.style.display = 'none'; resolve(box.value.trim()); };
    modalActions.appendChild(back); modalActions.appendChild(ok);
    modalOverlay.style.display = 'flex';
    box.focus();
  });
}

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function escapeHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Wraps a task that talks to the server so a network/permission error is
// shown in a dialog instead of failing silently.
async function guarded(fn) {
  try { return await fn(); }
  catch (err) { await showToast('Something went wrong:\n\n' + (err && err.message ? err.message : err)); return undefined; }
}

// ---------- Tab switching ----------
const navBtns = document.querySelectorAll('.nav-btn');
const tabs = document.querySelectorAll('.tab');
navBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    navBtns.forEach(b => b.classList.remove('active'));
    tabs.forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'dashboard') loadDashboard();
    if (btn.dataset.tab === 'history' || btn.dataset.tab === 'cancellations') loadHistory();
    if (btn.dataset.tab === 'patients') loadPatients();
    if (btn.dataset.tab === 'settings') { loadSettingsIntoForm(); refreshSettingsPreview(); }
    if (btn.dataset.tab === 'new') refreshCertPreview();
    if (btn.dataset.tab === 'users') loadUsers();
    if (btn.dataset.tab === 'verify') document.getElementById('verify-query').focus();
  });
});

// ---------- Helpers ----------
function val(id) { return document.getElementById(id).value.trim(); }
function setVal(id, v) { document.getElementById(id).value = v || ''; }

let physiciansList = [];
let currentSettings = null;

function collectCertForm() {
  const physicianId = val('f-physician');
  const physician = physiciansList.find(p => p.id === physicianId) || {};
  return {
    name: val('f-name'),
    age: val('f-age'),
    addressMode: val('f-addr-mode') || 'samal',
    addressOther: val('f-address-other'),
    purok: val('f-purok'),
    barangay: val('f-barangay'),
    district: val('f-district'),
    dateExamined: val('f-date-examined'),
    diagnosis: document.getElementById('f-diagnosis').value,
    vitalSigns: val('f-vitals'),
    medications: document.getElementById('f-medications').value,
    remarks: document.getElementById('f-remarks').value,
    dateIssuedDay: val('f-day'),
    dateIssuedMonth: val('f-month'),
    dateIssuedYear: val('f-year'),
    purposePronoun: val('f-pronoun'),
    physicianId: physicianId || null,
    physicianName: physician.name || '',
    physicianTitle: physician.title || '',
    physicianLicense: physician.license || '',
    physicianPtr: physician.ptr || ''
  };
}

// ---------- Address mode (Samal Island vs. other / blank) ----------
function applyAddressMode() {
  const other = document.getElementById('f-addr-mode').value === 'other';
  document.querySelectorAll('.samal-only').forEach(el => { el.style.display = other ? 'none' : ''; });
  document.querySelectorAll('.other-only').forEach(el => { el.style.display = other ? '' : 'none'; });
}
document.getElementById('f-addr-mode').addEventListener('change', applyAddressMode);
document.getElementById('cert-form').addEventListener('reset', () => setTimeout(() => { applyAddressMode(); refreshCertPreview(); }, 0));

// ---------- Patient autofill ----------
const nameInput = document.getElementById('f-name');
const suggestionsBox = document.getElementById('patient-suggestions');

nameInput.addEventListener('input', async () => {
  const q = nameInput.value.trim();
  if (!q) { suggestionsBox.classList.remove('show'); return; }
  const results = await window.api.searchPatients(q);
  if (!results.length) { suggestionsBox.classList.remove('show'); return; }
  suggestionsBox.innerHTML = results.map(p =>
    `<div data-id="${p.id}">${escapeHtml(p.name)} — ${escapeHtml(p.barangay || p.addressOther || '')}</div>`
  ).join('');
  suggestionsBox.classList.add('show');
});

suggestionsBox.addEventListener('click', (e) => {
  const div = e.target.closest('div[data-id]');
  if (!div) return;
  window.api.searchPatients(nameInput.value).then(results => {
    const p = results.find(r => r.id === div.dataset.id);
    if (p) {
      setVal('f-name', p.name);
      setVal('f-age', p.age);
      document.getElementById('f-addr-mode').value = p.addressMode || 'samal';
      setVal('f-address-other', p.addressOther);
      applyAddressMode();
      setVal('f-purok', p.purok);
      setVal('f-barangay', p.barangay);
      setVal('f-district', p.district);
    }
    suggestionsBox.classList.remove('show');
    refreshCertPreview();
  });
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.autocomplete-wrap')) suggestionsBox.classList.remove('show');
});

// ---------- Paper size + true-shape preview ----------
// The preview shows the whole sheet, shrunk to fit its box, so what you see
// has the same shape as the paper you will print on.
function fitPreview(frame, settings) {
  const p = window.PAPER_SIZES[settings.paperSize] || window.PAPER_SIZES.letter;
  const wrap = frame.parentElement;
  const avail = Math.max(200, wrap.clientWidth - 24);
  const k = Math.min(1, avail / p.w);
  frame.style.cssText = 'width:' + p.w + 'px;height:' + p.h + 'px;transform:scale(' + k + ');transform-origin:top left;' +
    'margin-bottom:' + (-(p.h * (1 - k))) + 'px;border:1px solid #c7cfd8;background:#fff;display:block;';
  frame.dataset.paper = settings.paperSize || 'letter';
}
window.addEventListener('resize', debounce(() => { refreshCertPreview(); refreshSettingsPreview(); }, 200));

function initPaperSelects() {
  const chosen = window.api.paper.get() || (currentSettings && currentSettings.paperSize) || 'letter';
  document.querySelectorAll('.paper-select').forEach(sel => { sel.value = chosen; });
}
document.querySelectorAll('.paper-select').forEach(sel => {
  sel.addEventListener('change', () => {
    window.api.paper.set(sel.value);
    document.querySelectorAll('.paper-select').forEach(o => { o.value = sel.value; });
    refreshCertPreview();
  });
});

// ---------- Live preview: New Certificate ----------
const certPreviewFrame = document.getElementById('cert-preview-frame');
const refreshCertPreview = debounce(async () => {
  if (!currentSettings) currentSettings = await window.api.getSettings();
  const cert = collectCertForm();
  const effective = window.api.paper.apply(currentSettings);
  const html = await window.api.previewHtml(effective, cert);
  fitPreview(certPreviewFrame, effective);
  certPreviewFrame.srcdoc = html;
}, 300);

document.getElementById('cert-form').addEventListener('input', refreshCertPreview);
document.getElementById('cert-form').addEventListener('change', refreshCertPreview);

// ---------- Edit-certificate state ----------
let editingCertId = null;
let editingReleased = true;
let editingReleasedMeta = {};   // released = printed / handed out

function enterEditMode(cert) {
  editingCertId = cert.id;
  editingReleased = cert.released !== false;
  editingReleasedMeta = { releasedBy: cert.releasedBy || '', releasedAt: cert.releasedAt || '' };
  setVal('f-name', cert.name);
  setVal('f-age', cert.age);
  document.getElementById('f-addr-mode').value = cert.addressMode || 'samal';
  setVal('f-address-other', cert.addressOther);
  applyAddressMode();
  setVal('f-purok', cert.purok);
  setVal('f-barangay', cert.barangay);
  setVal('f-district', cert.district);
  setVal('f-date-examined', cert.dateExamined);
  setVal('f-diagnosis', cert.diagnosis);
  setVal('f-vitals', cert.vitalSigns);
  setVal('f-medications', cert.medications);
  setVal('f-remarks', cert.remarks);
  setVal('f-day', cert.dateIssuedDay);
  setVal('f-month', cert.dateIssuedMonth);
  setVal('f-year', cert.dateIssuedYear);
  document.getElementById('f-pronoun').value = cert.purposePronoun || 'her';
  if (cert.physicianId) document.getElementById('f-physician').value = cert.physicianId;

  document.getElementById('editing-banner').style.display = 'flex';
  document.getElementById('btn-save-cert').textContent = 'Update & Print';
  document.getElementById('btn-save-only').textContent = 'Update';
  document.querySelector('[data-tab="new"]').click();
  refreshCertPreview();
}

function exitEditMode() {
  editingCertId = null;
  editingReleased = true;
  editingReleasedMeta = {};
  document.getElementById('editing-banner').style.display = 'none';
  document.getElementById('btn-save-cert').textContent = 'Save & Print';
  document.getElementById('btn-save-only').textContent = 'Save';
  document.getElementById('cert-form').reset();
  refreshCertPreview();
}

document.getElementById('btn-cancel-edit').addEventListener('click', exitEditMode);

// ---------- New Certificate form ----------
async function saveCertificate(andPrint) {
  const cert = collectCertForm();
  if (!cert.name) { await showToast('Patient name is required.'); return; }

  const btns = [document.getElementById('btn-save-cert'), document.getElementById('btn-save-only')];
  btns.forEach(b => b.disabled = true);
  try {
    const wasEditing = !!editingCertId;
    // Save & Print releases the certificate; Save only keeps it "Not released" (an already released one stays released)
    cert.released = andPrint ? true : (wasEditing ? editingReleased : false);
    if (cert.released) {   // remember who released it (the first release stays on record)
      const keep = wasEditing && editingReleased && editingReleasedMeta.releasedBy;
      cert.releasedBy = keep ? editingReleasedMeta.releasedBy : myName;
      cert.releasedAt = keep ? editingReleasedMeta.releasedAt : new Date().toISOString();
    }
    const saved = wasEditing
      ? await window.api.updateCertificate(editingCertId, cert)
      : await window.api.addCertificate(cert);
    if (andPrint) await window.api.exportPdf(saved.id);   // opens the print window
    await showToast(
      (wasEditing ? 'Certificate updated.' : 'Certificate saved.') + (cert.released ? '' : ' (status: Not released)') +
      '\n\nCertificate No. ' + (saved.controlNumber || '') +
      (andPrint
        ? '\n\nIn the print window, choose your printer — or "Save as PDF" to keep a PDF file. (If it did not open, allow pop-ups/printing for this site and use Issued Certificates > Save & Print.)'
        : (cert.released ? '' : '\n\nNot printed, so its status is "Not released". Print it from Issued Certificates > Save & Print and it becomes Valid (released).'))
    );
    exitEditMode();
  } catch (err) {
    await showToast('Could not save the certificate:\n\n' + (err && err.message ? err.message : err));
  } finally {
    btns.forEach(b => b.disabled = false);
  }
}
document.getElementById('cert-form').addEventListener('submit', (e) => { e.preventDefault(); saveCertificate(true); });
document.getElementById('btn-save-only').addEventListener('click', () => saveCertificate(false));

document.getElementById('btn-preview').addEventListener('click', async () => {
  const cert = collectCertForm();
  if (!cert.name) { await showToast('Enter a patient name first.'); return; }
  await guarded(() => window.api.previewExportPdf(cert));
});

// ---------- Dates: type digits only, the slashes are added automatically (MM/DD/YYYY) ----------
function maskDate(raw) {
  const d = String(raw || '').replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return d.slice(0, 2) + '/' + d.slice(2);
  return d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4);
}
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.classList || !el.classList.contains('date-mask')) return;
  if (e.inputType && e.inputType.startsWith('delete')) {
    // allow backspacing over a slash
    const v = el.value.replace(/\/$/, '');
    el.value = maskDate(v);
  } else {
    el.value = maskDate(el.value);
  }
}, true); // capture phase: mask first, so the live preview sees the slashes

// ---------- History ----------
let historyCache = [];

let logCache = [];
async function loadHistory() {
  historyCache = await window.api.listCertificates();
  try { logCache = await window.api.listCertificateLog(); } catch (e) { logCache = []; }
  renderHistory(historyCache);
  renderCancellations();
}
function fmtWhen(iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const p = (n) => String(n).padStart(2, '0');
  let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()} ${h}:${p(d.getMinutes())} ${ap}`;
}

function statusBadge(c) {
  if (c.status === 'cancelled') return '<span class="badge bad">Cancelled</span>';
  if (c.released === false) return '<span class="badge warn">Not released</span>';
  return '<span class="badge good">Valid</span>';
}

function releasedByHtml(c) {
  if (c.status !== 'cancelled' && c.released === false) return '<span style="color:#9aa7b5">not released</span>';
  if (!c.releasedBy) return '<span style="color:#9aa7b5">\u2014</span>';
  return escapeHtml(c.releasedBy) + (c.releasedAt ? '<br>' + escapeHtml(fmtWhen(c.releasedAt)) : '');
}

function renderHistory(list) {
  const body = document.getElementById('history-body');
  body.innerHTML = list.map(c => {
    const cancelled = c.status === 'cancelled';
    return `
    <tr${cancelled ? ' class="row-cancelled"' : ''}>
      <td>${escapeHtml(c.controlNumber)}</td>
      <td>${escapeHtml(c.name)}</td>
      <td>${escapeHtml(c.age)}</td>
      <td>${escapeHtml(c.dateExamined)}</td>
      <td>${escapeHtml([c.dateIssuedDay, c.dateIssuedMonth, c.dateIssuedYear].filter(Boolean).join(' '))}</td>
      <td>${statusBadge(c)}</td>
      <td class="last-change">${releasedByHtml(c)}</td>
      <td>
        <button class="btn secondary" data-action="edit" data-id="${c.id}">Edit</button>
        <button class="btn secondary" data-action="reprint" data-id="${c.id}">Save &amp; Print</button>
      </td>
    </tr>`;
  }).join('') || '<tr><td colspan="8">No certificates yet.</td></tr>';
}

// ---------- Cancellations ----------
function renderCancellations() {
  const q = document.getElementById('cancel-search').value.toLowerCase();
  const f = document.getElementById('cancel-filter').value;
  const list = historyCache.filter(c =>
    (f === 'all' || (f === 'cancelled') === (c.status === 'cancelled')) &&
    ((c.name || '').toLowerCase().includes(q) || (c.controlNumber || '').toLowerCase().includes(q)));
  document.getElementById('cancel-body').innerHTML = list.map(c => {
    const cancelled = c.status === 'cancelled';
    return `
    <tr${cancelled ? ' class="row-cancelled"' : ''}>
      <td>${escapeHtml(c.controlNumber)}</td>
      <td>${escapeHtml(c.name)}</td>
      <td>${escapeHtml(c.dateExamined)}</td>
      <td>${escapeHtml([c.dateIssuedDay, c.dateIssuedMonth, c.dateIssuedYear].filter(Boolean).join(' '))}</td>
      <td>${statusBadge(c)}</td>
      <td><button class="btn ghost" data-action="${cancelled ? 'reinstate' : 'cancel'}" data-id="${c.id}">${cancelled ? 'Reinstate' : 'Cancel certificate'}</button></td>
      <td class="last-change">${lastChangeHtml(c.id)}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="7">No certificates found.</td></tr>';

  const byId = Object.fromEntries(historyCache.map(c => [c.id, c]));
  document.getElementById('log-body').innerHTML = logCache.map(r => {
    const c = byId[r.certificateId] || {};
    return `<tr>
      <td>${escapeHtml(fmtWhen(r.at))}</td>
      <td>${escapeHtml(c.controlNumber || '')}</td>
      <td>${escapeHtml(c.name || '')}</td>
      <td>${r.action === 'cancelled' ? '<span class="badge bad">Cancelled</span>' : '<span class="badge good">Reinstated</span>'}</td>
      <td>${escapeHtml(usernameOf(r.by))}</td>
      <td>${escapeHtml(r.reason)}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="6">No cancellations or reinstatements yet.</td></tr>';
}
function lastChangeHtml(certId) {
  const r = logCache.find(x => x.certificateId === certId);   // newest first
  if (!r) return '<span style="color:#9aa7b5">—</span>';
  return `${r.action === 'cancelled' ? 'Cancelled' : 'Reinstated'} by ${escapeHtml(usernameOf(r.by))}<br>${escapeHtml(fmtWhen(r.at))}<br><em>${escapeHtml(r.reason)}</em>`;
}

document.getElementById('cancel-search').addEventListener('input', renderCancellations);
document.getElementById('cancel-filter').addEventListener('change', renderCancellations);
document.getElementById('cancel-body').addEventListener('click', async (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.action === 'cancel') {
    const reason = await askReason('Cancel this certificate? Its QR page will show CANCELLED and any reprint is watermarked CANCELLED. You can reinstate it later.\n\nWhy is it being cancelled?');
    if (!reason) return;
    await guarded(() => window.api.setCertificateStatus(id, 'cancelled', reason));
  } else if (btn.dataset.action === 'reinstate') {
    const reason = await askReason('Reinstate this certificate? Its QR page will show GENUINE again.\n\nWhy is it being reinstated?');
    if (!reason) return;
    await guarded(() => window.api.setCertificateStatus(id, 'valid', reason));
  } else return;
  await loadHistory();
});

document.getElementById('history-body').addEventListener('click', async (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.action === 'edit') {
    const cert = historyCache.find(c => c.id === id);
    if (cert) enterEditMode(cert);
  } else if (btn.dataset.action === 'reprint') {
    await guarded(async () => {
      await window.api.exportPdf(id);               // opens the print window
      const c = historyCache.find(x => x.id === id);
      if (c && c.status !== 'cancelled' && c.released === false) {
        await window.api.markCertificateReleased(id, myName);  // printed -> Valid (released)
        await loadHistory();
      }
    });
  }
});

document.getElementById('history-search').addEventListener('input', (e) => {
  const q = e.target.value.toLowerCase();
  renderHistory(historyCache.filter(c => (c.name || '').toLowerCase().includes(q) || (c.controlNumber || '').toLowerCase().includes(q)));
});

// ---------- Patients tab ----------
async function loadPatients() {
  const list = await window.api.listPatients();
  renderPatients(list);
}

function renderPatients(list) {
  const body = document.getElementById('patients-body');
  body.innerHTML = list.map(p => `
    <tr>
      <td>${escapeHtml(p.name)}</td>
      <td>${escapeHtml(p.age)}</td>
      <td>${escapeHtml(p.purok)}</td>
      <td>${escapeHtml(p.barangay)}</td>
      <td>${escapeHtml(p.district)}</td>
      <td><button class="btn ghost" data-action="delete-patient" data-id="${p.id}">Delete</button></td>
    </tr>
  `).join('') || '<tr><td colspan="6">No patients yet.</td></tr>';
}

document.getElementById('patients-body').addEventListener('click', async (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.action === 'delete-patient') {
    const row = btn.closest('tr');
    const name = row ? row.children[0].textContent.trim() : '';
    if (await showConfirm('Delete this patient record?\n\nThis only removes the saved patient (used for auto-fill). Certificates already issued stay valid and their QR codes keep saying GENUINE until you cancel them.')) {
      await guarded(async () => {
        await window.api.deletePatient(btn.dataset.id);
        const certs = (await window.api.listCertificates()).filter(c =>
          c.status !== 'cancelled' && String(c.name || '').trim().toLowerCase() === name.toLowerCase());
        if (certs.length && await showConfirm(
          name + ' still has ' + certs.length + ' valid certificate(s):\n' +
          certs.map(c => '• ' + c.controlNumber).join('\n') +
          '\n\nCancel them too? Their QR codes will then show CANCELLED. (You can reinstate them later in the Cancellations tab.)')) {
          for (const c of certs) await window.api.setCertificateStatus(c.id, 'cancelled', 'Patient record deleted');
        }
      });
      loadPatients();
    }
  }
});

document.getElementById('patients-search').addEventListener('input', async (e) => {
  const list = await window.api.listPatients();
  const q = e.target.value.toLowerCase();
  renderPatients(list.filter(p => p.name.toLowerCase().includes(q)));
});

// ---------- Physicians ----------
let editingPhysicianId = null;

async function loadPhysicians() {
  physiciansList = await window.api.listPhysicians();
  renderPhysiciansTable();
  renderPhysicianSelect();
}

function renderPhysiciansTable() {
  const body = document.getElementById('physicians-body');
  body.innerHTML = physiciansList.map(p => `
    <tr>
      <td>${escapeHtml(p.name)}</td>
      <td>${escapeHtml(p.title)}</td>
      <td>${escapeHtml(p.license)}</td>
      <td>${escapeHtml(p.ptr)}</td>
      <td>
        <button class="btn ghost" data-action="edit-physician" data-id="${p.id}">Edit</button>
        <button class="btn ghost" data-action="delete-physician" data-id="${p.id}">Delete</button>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="5">No physicians saved yet.</td></tr>';
}

function renderPhysicianSelect() {
  const select = document.getElementById('f-physician');
  const previousValue = select.value;
  if (!physiciansList.length) {
    select.innerHTML = '<option value="">No physicians saved — add one in Settings</option>';
    return;
  }
  select.innerHTML = physiciansList.map(p =>
    `<option value="${p.id}">${escapeHtml(p.name)}${p.license ? ' — Lic. ' + escapeHtml(p.license) : ''}</option>`
  ).join('');
  if (physiciansList.some(p => p.id === previousValue)) select.value = previousValue;
}

document.getElementById('physicians-body').addEventListener('click', async (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.action === 'edit-physician') {
    const p = physiciansList.find(x => x.id === id);
    if (!p) return;
    editingPhysicianId = p.id;
    setVal('p-name', p.name);
    setVal('p-title', p.title);
    setVal('p-license', p.license);
    setVal('p-ptr', p.ptr);
    document.getElementById('btn-save-physician').textContent = 'Update Physician';
    document.getElementById('btn-cancel-physician-edit').style.display = 'inline-block';
  } else if (btn.dataset.action === 'delete-physician') {
    if (await showConfirm('Delete this physician? Past certificates already keep their own copy of the physician info, so history is unaffected.')) {
      await window.api.deletePhysician(id);
      loadPhysicians();
    }
  }
});

document.getElementById('btn-cancel-physician-edit').addEventListener('click', () => {
  editingPhysicianId = null;
  document.getElementById('physician-form').reset();
  document.getElementById('btn-save-physician').textContent = 'Add Physician';
  document.getElementById('btn-cancel-physician-edit').style.display = 'none';
});

document.getElementById('physician-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = val('p-name');
  if (!name) { await showToast('Physician name is required.'); return; }
  const physicianPayload = {
    name,
    title: val('p-title'),
    license: val('p-license'),
    ptr: val('p-ptr')
  };
  if (editingPhysicianId) physicianPayload.id = editingPhysicianId; // omit entirely when adding new
  await window.api.upsertPhysician(physicianPayload);
  editingPhysicianId = null;
  document.getElementById('physician-form').reset();
  document.getElementById('btn-save-physician').textContent = 'Add Physician';
  document.getElementById('btn-cancel-physician-edit').style.display = 'none';
  loadPhysicians();
  refreshSettingsPreview();
});

// ---------- Settings ----------
const currentLogos = { 1: null, 2: null, 3: null };

async function loadSettingsIntoForm() {
  const s = await window.api.getSettings();
  currentSettings = s;
  setVal('s-orgName', s.orgName);
  setVal('s-orgSubtitle', s.orgSubtitle);
  setVal('s-officeLine', s.officeLine);
  setVal('s-cityProvince', s.cityProvince);
  setVal('s-closingVenue', s.closingVenue);
  setVal('s-footerAddress', s.footerAddress);
  setVal('s-footerEmail', s.footerEmail);
  setVal('s-footerTagline', s.footerTagline);
  setVal('s-controlPrefix', s.controlPrefix || 'MEDCERT');
  setVal('s-logo1Size', s.logo1Size || 70);
  setVal('s-logo2Size', s.logo2Size || 70);
  setVal('s-logo3Size', s.logo3Size || 70);
  setVal('s-paperSize', s.paperSize || 'letter');
  initPaperSelects();
  document.getElementById('s-qrEnabled').checked = !!s.qrEnabled;

  [1, 2, 3].forEach(n => {
    currentLogos[n] = s['logo' + n] || null;
    document.getElementById('logo' + n + '-preview').src = s['logo' + n] || '';
  });

  if (!physiciansList.length) await loadPhysicians();
}

[1, 2, 3].forEach(n => {
  document.getElementById('btn-logo' + n).addEventListener('click', async () => {
    const dataUrl = await window.api.pickLogo();
    if (dataUrl) {
      currentLogos[n] = dataUrl;
      document.getElementById('logo' + n + '-preview').src = dataUrl;
      refreshSettingsPreview();
    }
  });
  document.getElementById('btn-logo' + n + '-clear').addEventListener('click', () => {
    currentLogos[n] = null;
    document.getElementById('logo' + n + '-preview').src = '';
    refreshSettingsPreview();
  });
});

function collectSettingsDraft() {
  return {
    logo1: currentLogos[1],
    logo2: currentLogos[2],
    logo3: currentLogos[3],
    logo1Size: parseInt(val('s-logo1Size'), 10) || 70,
    logo2Size: parseInt(val('s-logo2Size'), 10) || 70,
    logo3Size: parseInt(val('s-logo3Size'), 10) || 70,
    paperSize: document.getElementById('s-paperSize').value || 'letter',
    orgName: val('s-orgName'),
    orgSubtitle: val('s-orgSubtitle'),
    officeLine: val('s-officeLine'),
    cityProvince: val('s-cityProvince'),
    closingVenue: val('s-closingVenue'),
    footerAddress: val('s-footerAddress'),
    footerEmail: val('s-footerEmail'),
    footerTagline: val('s-footerTagline'),
    controlPrefix: val('s-controlPrefix') || 'MEDCERT',
    templateMode: 'builtin',
    qrEnabled: document.getElementById('s-qrEnabled').checked
  };
}

document.getElementById('settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const saved = await guarded(() => window.api.saveSettings(collectSettingsDraft()));
  if (!saved) return;
  currentSettings = saved;
  window.MedcertBrand.set(saved.logo1 || '');
  initPaperSelects();
  await showToast('Settings saved.');
  refreshCertPreview();
});

const settingsPreviewFrame = document.getElementById('settings-preview-frame');
const SAMPLE_CERT = {
  name: 'Juan Dela Cruz',
  age: '34 M',
  addressMode: 'samal',
  purok: '5',
  barangay: 'Sto. Niño',
  district: 'Babak',
  dateExamined: '09/29/2026',
  diagnosis: 'Normal P.E. Findings',
  vitalSigns: 'BP 120/80, PR 80, RR 18, Temp 36.5 °C',
  medications: '',
  remarks: 'For work purposes',
  dateIssuedDay: '29',
  dateIssuedMonth: 'September',
  dateIssuedYear: '2026',
  purposePronoun: 'his'
};
const refreshSettingsPreview = debounce(async () => {
  const draft = collectSettingsDraft();
  const samplePhysician = physiciansList[0] || {};
  const cert = {
    ...SAMPLE_CERT,
    physicianName: samplePhysician.name || 'Dr. Juan P. Reyes',
    physicianTitle: samplePhysician.title || 'Rural Health Physician',
    physicianLicense: samplePhysician.license || '0000000',
    physicianPtr: samplePhysician.ptr || ''
  };
  const html = await window.api.previewHtml(draft, cert);
  fitPreview(settingsPreviewFrame, draft);
  settingsPreviewFrame.srcdoc = html;
}, 300);

document.getElementById('settings-form').addEventListener('input', refreshSettingsPreview);
document.getElementById('settings-form').addEventListener('change', refreshSettingsPreview);

// ---------- Verify (staff look-up while on the phone) ----------
function fmtIssued(c) {
  return [c.dateIssuedMonth, c.dateIssuedDay, c.dateIssuedYear].filter(Boolean).join(' ');
}

async function runVerifySearch() {
  const q = val('verify-query');
  const box = document.getElementById('verify-results');
  if (!q) { box.innerHTML = ''; return; }
  const results = await guarded(() => window.api.verifyLookup(q));
  if (!results) return;
  if (!results.length) {
    box.innerHTML = '<p class="hint">No certificate matches that name or Certificate No. If someone claims to hold one, do not confirm it.</p>';
    return;
  }
  box.innerHTML = results.map(c => `
    <div class="verify-card">
      <div class="verify-card-row"><strong>${escapeHtml(c.controlNumber)}</strong> ${c.status === 'cancelled' ? '<span class="badge bad">CANCELLED</span>' : '<span class="badge good">Valid</span>'}</div>
      <div class="verify-card-row">Patient: ${escapeHtml(c.name)} (${escapeHtml(c.age)})</div>
      <div class="verify-card-row">Date Examined: ${escapeHtml(c.dateExamined)}</div>
      <div class="verify-card-row">Date Issued: ${escapeHtml(fmtIssued(c))}</div>
      <div class="verify-card-row">Physician: ${escapeHtml(c.physicianName)}${c.physicianLicense ? ' (Lic. ' + escapeHtml(c.physicianLicense) + ')' : ''}</div>
    </div>
  `).join('');
}

document.getElementById('btn-verify-search').addEventListener('click', runVerifySearch);
document.getElementById('verify-query').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') runVerifySearch();
});

// ---------- Users (admin only) ----------
let myEmail = '';
let myName = '';   // full name shown as "Who released"
const usernameOf = (email) => String(email || '').replace(/@medcert\.local$/i, '');
async function loadUsers() {
  await guarded(async () => {
    const list = await window.api.users.list();
    document.getElementById('users-body').innerHTML = list.map(u => `
      <tr>
        <td>${escapeHtml(u.full_name || '')}</td>
        <td>${escapeHtml(usernameOf(u.email))}</td>
        <td>${u.role === 'admin' ? '<span class="badge good">Admin</span>' : 'Staff'}</td>
        <td>
          <button class="btn secondary" data-action="rename" data-email="${escapeHtml(u.email)}" data-name="${escapeHtml(u.full_name || '')}">Edit name</button>
          ${u.role === 'admin' ? '' : `
          <button class="btn secondary" data-action="reset" data-email="${escapeHtml(u.email)}">Reset password</button>
          <button class="btn ghost" data-action="remove" data-email="${escapeHtml(u.email)}">Remove</button>`}</td>
      </tr>`).join('') || '<tr><td colspan="4">No users.</td></tr>';
  });
}

document.getElementById('users-body').addEventListener('click', async (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const email = btn.dataset.email;
  if (btn.dataset.action === 'rename') {
    const name = await askReason('Full name for ' + usernameOf(email) + ':', 'Full name', btn.dataset.name);
    if (!name) return;
    await guarded(async () => { await window.api.users.setName(email, name); await showToast('Full name saved.'); });
    loadUsers();
    return;
  }
  if (btn.dataset.action === 'reset') {
    const pw = window.prompt('New temporary password for ' + usernameOf(email) + ' (8+ characters):');
    if (!pw) return;
    await guarded(async () => { await window.api.users.reset(email, pw); await showToast('Password changed for ' + usernameOf(email) + '.'); });
  } else if (btn.dataset.action === 'remove') {
    if (await showConfirm('Remove ' + usernameOf(email) + '? They will no longer be able to log in. Certificates they made stay in the records.')) {
      await guarded(() => window.api.users.remove(email));
      loadUsers();
    }
  }
});

function randomPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const a = new Uint32Array(10);
  crypto.getRandomValues(a);
  return Array.from(a, n => chars[n % chars.length]).join('');
}
document.getElementById('u-generate').addEventListener('click', () => {
  document.getElementById('u-password').value = randomPassword();
});

document.getElementById('user-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = val('u-email').toLowerCase(), fullName = val('u-fullname'), pw = document.getElementById('u-password').value;
  await guarded(async () => {
    await window.api.users.add(username, fullName, pw);
    await showToast('User added.\n\nFull name: ' + fullName + '\nUsername: ' + username + '\nTemporary password: ' + pw + '\n\nGive these to the person. They can change the password after logging in.');
    document.getElementById('user-form').reset();
    loadUsers();
  });
});

document.getElementById('btn-chpw').addEventListener('click', async () => {
  const pw = window.prompt('Type your new password (8+ characters):');
  if (!pw) return;
  if (pw.length < 8) { await showToast('Password must be at least 8 characters.'); return; }
  await guarded(async () => { await window.api.auth.changeOwnPassword(pw); await showToast('Your password was changed.'); });
});

// ---------- Login + start-up ----------
const loginOverlay = document.getElementById('login-overlay');
let started = false;

async function startApp() {
  if (started) return;
  started = true;
  await guarded(async () => {
    currentSettings = await window.api.getSettings();
    window.MedcertBrand.set(currentSettings.logo1 || '');
    initPaperSelects();
    await loadPhysicians();
    await loadSettingsIntoForm();
    refreshCertPreview();
    refreshSettingsPreview();
  });
}

function showLogin(note) {
  document.getElementById('login-note').textContent = note || 'Staff login';
  loginOverlay.style.display = 'flex';
}

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errBox = document.getElementById('login-error');
  const btn = document.getElementById('login-submit');
  errBox.textContent = '';
  btn.disabled = true;
  try {
    await window.api.auth.signIn(val('login-email'), document.getElementById('login-password').value);
    document.getElementById('login-password').value = '';
    await enterApp();
  } catch (err) {
    errBox.textContent = /invalid/i.test(err.message) ? 'Wrong e-mail or password.' : err.message;
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('btn-logout').addEventListener('click', async () => {
  await window.api.auth.signOut();
  location.reload();
});

async function enterApp() {
  const session = await window.api.auth.session();
  if (!session) { showLogin(); return; }
  loginOverlay.style.display = 'none';
  myEmail = session.user.email || '';
  try { myName = (await window.api.auth.profile()).fullName || ''; } catch (e) { myName = ''; }
  if (!myName) myName = usernameOf(myEmail);
  document.getElementById('user-email').textContent = myName;
  window.api.auth.isAdmin().then(ok => { document.getElementById('nav-users').style.display = ok ? '' : 'none'; });
  await startApp();
}

(async function init() {
  if (!window.api.auth.configured) {
    showLogin('Not set up yet: open config.js and paste your Supabase URL and key (see SETUP.md).');
    document.getElementById('login-submit').disabled = true;
    return;
  }
  await enterApp();
})();


// ---------- Dashboard ----------
let dashRange = { kind: 'today' };
let dashCerts = [];
let dashPatientCount = 0;

const pad2 = (n) => String(n).padStart(2, '0');
const mdy = (d) => `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}/${d.getFullYear()}`;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
function parseMdy(t) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t || '');
  if (!m) return null;
  const d = new Date(+m[3], +m[1] - 1, +m[2]);
  return (d.getMonth() === +m[1] - 1 && d.getDate() === +m[2]) ? d : null;
}
function rangeBounds(r, now) {
  const today = startOfDay(now);
  if (r.kind === 'today') return { from: today, to: addDays(today, 1), label: 'Today' };
  if (r.kind === 'week') { const f = addDays(today, -today.getDay()); return { from: f, to: addDays(f, 7), label: 'This week' }; }
  if (r.kind === 'month') return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: new Date(now.getFullYear(), now.getMonth() + 1, 1), label: 'This month' };
  if (r.kind === 'year') return { from: new Date(now.getFullYear(), 0, 1), to: new Date(now.getFullYear() + 1, 0, 1), label: 'This year' };
  return { from: r.from, to: addDays(r.to, 1), label: 'Custom' };
}
const inRange = (c, b) => { const t = new Date(c.createdAt); return t >= b.from && t < b.to; };
const isValid = (c) => c.status !== 'cancelled';

function barRows(entries, color) {
  if (!entries.length) return '<div class="dash-empty">No data for this period.</div>';
  const max = Math.max(...entries.map(e => e[1]), 1);
  return entries.map(([n, v]) => `<div class="bar-row"><span class="nm" title="${escapeHtml(n)}">${escapeHtml(n)}</span><div class="tr"><div class="f" style="width:${Math.round(v / max * 100)}%;background:${color}"></div></div><span class="v">${v}</span></div>`).join('');
}
function countBy(list, keyFn) {
  const m = new Map();
  list.forEach(c => { const k = keyFn(c); m.set(k, (m.get(k) || 0) + 1); });
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
function deltaHtml(cur, prev, what) {
  if (!prev && !cur) return `<div class="d flat">no certificates yet</div>`;
  if (!prev) return `<div class="d flat">${what}: none</div>`;
  const diff = cur - prev;
  if (diff === 0) return `<div class="d flat">same as ${what}</div>`;
  return `<div class="d ${diff < 0 ? 'down' : ''}">${diff > 0 ? '&#9650;' : '&#9660;'} ${Math.abs(diff)} vs ${what}</div>`;
}

async function loadDashboard() {
  await guarded(async () => {
    const [certs, patients] = await Promise.all([window.api.listCertificatesAll(), window.api.listPatients()]);
    dashCerts = certs; dashPatientCount = patients.length;
    try { logCache = await window.api.listCertificateLog(); } catch (e) { logCache = []; }
    renderDashboard();
  });
}

function renderDashboard() {
  const now = new Date(), today = startOfDay(now);
  const pending = dashCerts.filter(c => isValid(c) && c.released === false);       // saved, not printed yet
  const all = dashCerts.filter(c => !(isValid(c) && c.released === false)), valid = all.filter(isValid);
  const countIn = (from, to, list) => list.filter(c => { const t = new Date(c.createdAt); return t >= from && t < to; }).length;

  // KPIs: today / this week / this month (valid certificates only)
  const wkStart = addDays(today, -today.getDay());
  const moStart = new Date(now.getFullYear(), now.getMonth(), 1), prevMoStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const tCount = countIn(today, addDays(today, 1), valid), yCount = countIn(addDays(today, -1), today, valid);
  const wCount = countIn(wkStart, addDays(wkStart, 7), valid), pwCount = countIn(addDays(wkStart, -7), wkStart, valid);
  const mCount = countIn(moStart, new Date(now.getFullYear(), now.getMonth() + 1, 1), valid), pmCount = countIn(prevMoStart, moStart, valid);

  const b = rangeBounds(dashRange, now);
  const sel = all.filter(c => inRange(c, b)), selValid = sel.filter(isValid), selCancelled = sel.length - selValid.length;
  const pct = sel.length ? (selCancelled / sel.length * 100).toFixed(1) : '0.0';
  document.getElementById('dash-range-label').textContent = `Showing: ${b.label} (${mdy(b.from)} to ${mdy(addDays(b.to, -1))}) — ${sel.length} certificate(s)`;

  document.getElementById('dash-kpis').innerHTML = `
    <div class="kpi"><div class="l">Issued today</div><div class="n">${tCount}</div>${deltaHtml(tCount, yCount, 'yesterday')}</div>
    <div class="kpi"><div class="l">This week</div><div class="n">${wCount}</div>${deltaHtml(wCount, pwCount, 'last week')}</div>
    <div class="kpi"><div class="l">This month</div><div class="n">${mCount}</div>${deltaHtml(mCount, pmCount, 'last month')}</div>
    <div class="kpi"><div class="l">Valid / Cancelled (selected period)</div><div class="n">${selValid.length} <span class="bad-n">/ ${selCancelled}</span></div><div class="d flat">${pct}% cancelled</div></div>
    <div class="kpi"><div class="l">Patients on file</div><div class="n">${dashPatientCount.toLocaleString()}</div><div class="d flat">address book</div></div>`;

  // trend: last 30 days (valid)
  const days = [], vals = [];
  for (let i = 29; i >= 0; i--) { const d = addDays(today, -i); days.push(d); vals.push(countIn(d, addDays(d, 1), valid)); }
  const mx = Math.max(4, Math.ceil(Math.max(...vals) / 4) * 4);
  let s = '';
  for (let i = 0; i <= 4; i++) { const y = 10 + i * 40; s += `<line x1="30" x2="555" y1="${y}" y2="${y}" stroke="#edf0f3"/><text x="0" y="${y + 4}" font-size="10" fill="#7b8794">${Math.round(mx - i * mx / 4)}</text>`; }
  const pts = vals.map((v, i) => [30 + i * (525 / 29), 170 - v / mx * 160]);
  s += `<path d="M${pts[0][0]} 170 ${pts.map(p => 'L' + p[0] + ' ' + p[1]).join(' ')} L${pts[29][0]} 170Z" fill="#2f7fc4" opacity=".15"/><path d="${pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ')}" fill="none" stroke="#2f7fc4" stroke-width="2.5"/>`;
  s += [0, 15, 29].map(i => `<text x="${pts[i][0] - (i === 29 ? 30 : 0)}" y="186" font-size="10" fill="#7b8794">${pad2(days[i].getMonth() + 1)}/${pad2(days[i].getDate())}</text>`).join('');
  document.getElementById('dash-trend').innerHTML = `<svg width="100%" viewBox="0 0 560 192">${s}</svg>`;

  // physician, barangay, age (valid certificates in the selected period)
  document.getElementById('dash-phys').innerHTML = barRows(countBy(selValid, c => c.physicianName || '(none)').slice(0, 8), '#2f7fc4');
  document.getElementById('dash-brgy').innerHTML = barRows(countBy(selValid, c => c.addressMode === 'other' ? 'Other address' : (String(c.barangay || '').trim() || '(blank)')).slice(0, 6), '#1f9d6a');
  const groups = [['0-17', 0, 17], ['18-29', 18, 29], ['30-44', 30, 44], ['45-59', 45, 59], ['60+', 60, 200]];
  document.getElementById('dash-age').innerHTML = barRows(groups.map(([n, lo, hi]) => [n, selValid.filter(c => { const a = parseInt(c.age, 10); return a >= lo && a <= hi; }).length]), '#14314f');

  // per month of this year
  const yr = now.getFullYear(), mv = [];
  for (let m = 0; m < 12; m++) mv.push(countIn(new Date(yr, m, 1), new Date(yr, m + 1, 1), valid));
  const mm = Math.max(...mv, 1);
  document.getElementById('dash-year').textContent = yr;
  document.getElementById('dash-months').innerHTML = `<svg width="100%" viewBox="0 0 300 84">${mv.map((v, i) => `<rect x="${i * 25 + 4}" y="${62 - v / mm * 56}" width="17" height="${Math.max(v / mm * 56, 1)}" rx="2" fill="${i === now.getMonth() ? '#1f9d6a' : '#9fb3c8'}"><title>${MONTH_ABBR[i]}: ${v}</title></rect><text x="${i * 25 + 12.5}" y="78" font-size="8" text-anchor="middle" fill="#7b8794">${MONTH_ABBR[i][0]}</text>`).join('')}</svg>`;

  // latest cancellations
  const byId = Object.fromEntries(all.map(c => [c.id, c]));
  const canc = logCache.filter(r => r.action === 'cancelled').slice(0, 5);
  document.getElementById('dash-cancels').innerHTML = canc.length
    ? `<table class="mini-table"><tr><th>When</th><th>Patient</th><th>Reason</th></tr>${canc.map(r => `<tr><td>${escapeHtml(fmtWhen(r.at))}</td><td>${escapeHtml((byId[r.certificateId] || {}).name || '')}</td><td>${escapeHtml(r.reason)}<br><span style="color:#7b8794">${escapeHtml(usernameOf(r.by))}</span></td></tr>`).join('')}</table>`
    : '<div class="dash-empty">No cancellations recorded yet.</div>';

  // needs attention
  const todays = valid.filter(c => { const t = new Date(c.createdAt); return t >= today && t < addDays(today, 1); });
  const dupNames = countBy(todays, c => String(c.name || '').trim().toLowerCase()).filter(e => e[1] > 1 && e[0]);
  const cancelThisMonth = all.filter(c => !isValid(c) && inRange(c, { from: moStart, to: new Date(now.getFullYear(), now.getMonth() + 1, 1) })).length;
  document.getElementById('dash-attn').innerHTML =
    (dupNames.length ? `<div class="attn"><span class="pill">${dupNames.length}</span>possible duplicate(s) today (same name): ${escapeHtml(dupNames.map(e => e[0]).join(', '))}</div>` : `<div class="attn"><span class="pill ok">0</span>no duplicate names today</div>`) +
    `<div class="attn"><span class="pill ${pending.length ? '' : 'ok'}">${pending.length}</span>saved but not released (not printed yet)${pending.length ? ': ' + escapeHtml(pending.slice(0, 3).map(c => c.name).join(', ') + (pending.length > 3 ? '...' : '')) : ''}</div>` +
    `<div class="attn"><span class="pill ${cancelThisMonth ? 'red' : 'ok'}">${cancelThisMonth}</span>cancelled certificate(s) this month</div>`;
}
const MONTH_ABBR = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

document.querySelectorAll('.dash-bar .chip[data-range]').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.dash-bar .chip').forEach(b => b.classList.remove('on'));
  btn.classList.add('on');
  dashRange = { kind: btn.dataset.range };
  renderDashboard();
}));
document.getElementById('dash-apply').addEventListener('click', async () => {
  const f = parseMdy(document.getElementById('dash-from').value), t = parseMdy(document.getElementById('dash-to').value);
  if (!f || !t || f > t) { await showToast('Enter a valid From and To date as MM/DD/YYYY (From must not be after To).'); return; }
  document.querySelectorAll('.dash-bar .chip').forEach(b => b.classList.remove('on'));
  dashRange = { kind: 'custom', from: f, to: t };
  renderDashboard();
});
document.getElementById('dash-csv').addEventListener('click', () => {
  const b = rangeBounds(dashRange, new Date());
  const rows = dashCerts.filter(c => inRange(c, b));
  const head = ['Certificate No.', 'Patient', 'Age', 'Barangay', 'Date Examined', 'Date Issued', 'Physician', 'Status', 'Saved on'];
  const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const lines = [head.map(q).join(',')].concat(rows.map(c => [
    c.controlNumber, c.name, c.age, c.addressMode === 'other' ? 'Other address' : c.barangay, c.dateExamined,
    [c.dateIssuedMonth, c.dateIssuedDay, c.dateIssuedYear].filter(Boolean).join(' '), c.physicianName,
    c.status === 'cancelled' ? 'Cancelled' : 'Valid', fmtWhen(c.createdAt)].map(q).join(',')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `medcert-${mdy(b.from).replace(/\//g, '-')}_to_${mdy(addDays(b.to, -1)).replace(/\//g, '-')}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
document.getElementById('dash-print').addEventListener('click', () => {
  document.body.classList.add('print-dashboard');
  window.print();
  setTimeout(() => document.body.classList.remove('print-dashboard'), 500);
});

// ---------- Version ----------
document.querySelectorAll('.app-version').forEach(el => { el.textContent = window.MEDCERT_VERSION || ''; });
document.addEventListener('click', (e) => {
  if (!e.target.closest('.version-link')) return;
  e.preventDefault();
  showToast('Medcert System - what is new\n\n' + window.MEDCERT_CHANGELOG.map(r =>
    'Version ' + r.v + '  (' + r.date + ')\n' + r.notes.map(n => '  - ' + n).join('\n')).join('\n\n'));
});
