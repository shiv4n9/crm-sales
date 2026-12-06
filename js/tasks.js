// Task manager over the SOP, and meetings: book, start, record, transcribe, summarise, fill answers.
'use strict';
const TUI = { st: 'open', grp: '', type: '', q: '', sort: 'due', add: false, focus: false };
function dueLabel(x) {
  if (x.status === 'done') return `<span class="sub2">Closed ${x.closedAt ? when(x.closedAt) : dd(x.closedOn)}</span>`;
  if (x.type === 'norepeat') return tLate(x) ? `<span class="late">${dd(x.due)}</span><span class="sub2">Seven-day response window passed</span>` : `<b>Act today</b><span class="sub2">Follow up by ${dd(x.due)}</span>`;
  if (!x.due) return '<span class="sub2">No deadline</span>'; const n = daysTo(x.due);
  return n < 0 ? `<span class="late">${dd(x.due)}</span><span class="sub2">${-n} day${n === -1 ? '' : 's'} overdue</span>` : n === 0 ? `<b>${dd(x.due)}</b><span class="sub2">Today</span>` : `${dd(x.due)}<span class="sub2">in ${n} day${n === 1 ? '' : 's'}</span>`;
}
function tasksPage() {
  if (NAV.task) return taskPage(TK(NAV.task));
  const all = myTasks(), open = all.filter(x => x.status === 'open'), t0 = today(), t7 = addDays(t0, 7), b7 = addDays(t0, -6);
  const closed7 = all.filter(x => x.status === 'done' && ((x.closedAt && x.closedAt.slice(0, 10) >= b7) || (x.closedOn && x.closedOn >= b7)));
  const q = TUI.q.toLowerCase(), S = TUI.st;
  const rows = all.filter(x => { const a = ACC(x.account);
    if (S === 'open' && x.status !== 'open') return false; if (S === 'late' && !tLate(x)) return false; if (S === 'today' && !tToday(x)) return false;
    if (S === 'week' && !(x.status === 'open' && x.type !== 'norepeat' && x.due && x.due > t0 && x.due <= t7)) return false; if (S === 'done' && x.status !== 'done') return false;
    if (TUI.grp && TTB[x.type].g !== TUI.grp) return false; if (TUI.type && x.type !== TUI.type) return false;
    if (UI.owner && isTeam() && a.owner !== UI.owner) return false;
    if (q && !(a.name.toLowerCase().includes(q) || TTB[x.type].t.toLowerCase().includes(q))) return false; return true; });
  const cmp = { due: (p, r) => (p.due || '9').localeCompare(r.due || '9'), dued: (p, r) => (r.due || '').localeCompare(p.due || ''), cust: (p, r) => nm(ACC(p.account)).localeCompare(nm(ACC(r.account))), type: (p, r) => TT.indexOf(TTB[p.type]) - TT.indexOf(TTB[r.type]) || (p.due || '9').localeCompare(r.due || '9'), added: (p, r) => (r.createdAt || '').localeCompare(p.createdAt || '') }[TUI.sort];
  if (S === 'done') rows.sort((p, r) => (r.closedAt || r.closedOn || '').localeCompare(p.closedAt || p.closedOn || '')); else rows.sort(cmp);
  const chip = (k, l, n) => `<span class="chip${S === k ? ' on' : ''}" data-tst="${k}">${l}${n != null ? ` <span class="cn">${n}</span>` : ''}</span>`, gchip = (k, l) => `<span class="chip${TUI.grp === k ? ' on' : ''}" data-tgp="${k}">${l}</span>`;
  return `<div class="hd"><div><div class="eyebrow">${isTeam() ? who() : esc(VIEWER) + ' · my tasks'}</div><h1>Tasks</h1></div><span class="sp"></span><button class="btn pr" data-tadd="1">+ Add a task</button></div>
   <div class="page">
   ${stats([['Overdue', open.filter(tLate).length, 'deadline passed', open.some(tLate) ? 'warn' : '', 'data-tst="late"', TNARR.Overdue], ['Today', open.filter(tToday).length, dd(t0), '', 'data-tst="today"', TNARR.Today], ['Due in 7 days', open.filter(x => x.type !== 'norepeat' && x.due > t0 && x.due <= t7).length, 'to ' + dd(t7), '', 'data-tst="week"', TNARR['Due in 7 days']], ['Closed in 7 days', closed7.length, 'since ' + dd(b7), '', 'data-tst="done"', TNARR['Closed in 7 days']]])}
   ${TUI.add ? addForm() : ''}
   <div class="toolbar"><div class="chips">${chip('open', 'All pending', open.length)}${chip('late', 'Overdue')}${chip('today', 'Today')}${chip('week', 'Next 7 days')}${chip('done', 'Closed')}</div></div>
   <div class="toolbar"><div class="chips">${gchip('', 'All tasks')}${gchip('A', 'Assessment')}${gchip('C', 'Coordination and follow-up')}</div><span class="sp"></span>
     <select class="inp sel" id="ttype"><option value="">Any task type</option>${TT.filter(x => !TUI.grp || x.g === TUI.grp).map(x => `<option value="${x.k}"${TUI.type === x.k ? ' selected' : ''}>${esc(x.t)}</option>`).join('')}</select>
     ${isTeam() ? `<select class="inp sel" id="ownf"><option value="">All salespeople</option>${L.executives.map(e => `<option value="${esc(e)}"${UI.owner === e ? ' selected' : ''}>${esc(e)}</option>`).join('')}</select>` : ''}
     <select class="inp sel" id="tsort">${[['due', 'Deadline, earliest first'], ['dued', 'Deadline, latest first'], ['cust', 'Customer, A to Z'], ['type', 'Task type, SOP order'], ['added', 'Recently added']].map(([k, l]) => `<option value="${k}"${TUI.sort === k ? ' selected' : ''}>Sort: ${l}</option>`).join('')}</select>
     <input class="inp search" id="tq" placeholder="Search customer or task" value="${esc(TUI.q)}"></div>
   <div class="lh task"><span></span><span class="c1">Task</span><span class="c1">Customer</span><span>Deadline</span><span>Actions</span><span></span></div>
   ${rows.slice(0, UI.show).map(taskRow).join('') || `<div class="hint big">${S === 'open' ? 'No pending tasks.' : 'No tasks match.'}</div>`}
   ${rows.length > UI.show ? `<button class="lk more" data-more="1">Show ${Math.min(25, rows.length - UI.show)} more of ${rows.length - UI.show}</button>` : ''}
   <div class="hint">Open a task to review its company and assessment, complete its stage, or close it at any time with a reason.</div></div>`;
}
const taskTitle = x => x.policyKind === 'dormant-revisit' ? 'Revisit dormant account' : x.revisitFrom ? 'Revisit cross-selling opportunity' : TTB[x.type].t;
function taskRow(x) {
  const a = ACC(x.account), tt = TTB[x.type], dn = x.status === 'done', m = x.meetingId && DB.meetings.find(z => z.id === x.meetingId);
  return row(`<span class="tck${dn ? ' dn' : ''}"${dn ? '' : ` data-task-close-any="${x.id}" title="Close with reason"`}>${dn ? '✓' : ''}</span>
    <span class="c1"><span class="tt${dn ? ' dn' : ''}">${esc(taskTitle(x))}</span><span class="sub2">${m ? `${dd(m.date)} · ${esc(m.time)} IST${m.demo ? ' · demo' : ''}` : tt.k === 'norepeat' && x.sapExpectedBy ? `Repeat expected ${dd(x.sapExpectedBy)} · late as of ${dd(SAPTO())}` : TGN[tt.g]}${!m && x.createdBy && !/^Opened/.test(x.createdBy) ? ' · ' + esc(x.createdBy) : ''}</span></span>
    <span class="c1"><b>${esc(nm(a))}</b><span class="sub2">${esc(disp(a.owner))}</span></span><span class="c1">${dueLabel(x)}</span>
    <span class="task-actions"><button type="button" class="btn task-book" data-task-book="${esc(a.id)}">Book a meeting</button>${!dn ? `<button type="button" class="lk" data-task-close-any="${esc(x.id)}">Close task</button>` : ''}${m && m.status === 'Booked' && VIEWER === a.owner ? `<button type="button" class="btn pr" data-start-meeting="${esc(m.id)}">Start meeting</button>` : ''}</span><span class="chev side"></span>`, { click: `data-task="${x.id}"`, cls: 'task' + (tLate(x) ? ' tlate' : '') });
}
function addForm() {
  const list = mine().slice().sort((p, r) => nm(p).localeCompare(nm(r)));
  return `<div class="addt"><div class="gh"><span class="gt">Add a task</span><span class="sp"></span><button class="lk" data-tadd="0">Cancel</button></div>
   <div class="gr3"><div class="f"><label class="l" for="ta-c">Customer</label><input class="inp" id="ta-c" list="ta-cl" placeholder="Type a customer name"><datalist id="ta-cl">${list.map(a => `<option value="${esc(nm(a))}">`).join('')}</datalist></div>
   <div class="f"><label class="l" for="ta-t">Task</label><select class="inp" id="ta-t">${TT.filter(x => !['norepeat', 'startmeeting'].includes(x.k)).map(x => `<option value="${x.k}">${esc(x.t)}</option>`).join('')}</select></div>
   <div class="f"><label class="l" for="ta-d">Deadline</label><input class="inp" id="ta-d" type="date" value="${addDays(today(), 2)}"></div></div><button class="btn pr" data-tsave="1">Add</button></div>`;
}
function taskPage(x) {
  if (!x) return `<div class="hint big">This task is no longer in the list. <a href="#/tasks">Back to tasks</a></div>`;
  if (x.type === 'startmeeting') return meetingTaskPage(x);
  const a = ACC(x.account), tt = TTB[x.type], nx = ['fb', 'norepeat'].includes(tt.k) ? null : TT[TT.indexOf(tt) + 1], dn = x.status === 'done', s0 = SCREENS.find(s => s.id === tt.scr[0]), ready = taskStageReady(x), z = DB.assessments.find(q => q.id === x.assessmentId);
  CURS = s0.id; TASKV = !dn; TASKTYPE = tt.k;
  const fills = tt.scr.map(id => { const s = SCREENS.find(q => q.id === id); TGRPS = id === tt.scr[0] ? (tt.grps || null) : null; const h = s.fill(); TGRPS = null; return h; }).join('');
  TASKV = false; TASKTYPE = '';
  const close = dn ? `<div class="tclose dn"><div class="gt">Closed</div><div class="sub2">${x.closedAt ? when(x.closedAt, x.closedBy) : dd(x.closedOn) + (x.closedBy ? ' · ' + esc(disp(x.closedBy)) : '')}</div>${x.note ? `<div class="tnote">${esc(x.note)}</div>` : ''}<button class="lk" data-treopen="${x.id}">Reopen this task</button></div>`
    : `<div class="tclose"><div class="gt">Complete stage and continue</div><div class="f"><label class="l" for="tc-n">Note (optional)</label><textarea class="inp" id="tc-n" placeholder="What happened, what was agreed"></textarea></div>
       ${nx ? `<div class="f"><label class="l" for="tc-d">Next task opens: ${esc(nx.t)}</label><input class="inp" id="tc-d" type="date" value="${addDays(today(), 7)}"><span class="sub2">Deadline for the next task</span></div>` : '<div class="hint">This is the last task in the SOP for this customer.</div>'}
       ${ready ? '' : `<div class="hint">Complete stage ${esc(s0.id)} on this assessment, then close the task to open the next stage.</div>`}<button class="btn pr full" data-tclose="${x.id}">Complete stage${nx ? ' and open the next task' : ''}</button></div>`;
  return `<div class="crumb"><a href="#/tasks">Tasks</a><span>/</span>${esc(nm(a))}</div>
   <div class="hd"><div><div class="eyebrow">Stage ${esc(s0.id)} · ${esc(s0.t)}</div><h1>${esc(taskTitle(x))}</h1><div class="meta">${esc(nm(a))} · ${esc(disp(a.owner))}${z ? ' · ' + esc(z.id) + (z.product ? ' · ' + esc(z.product) : '') : ''}</div></div>
     <span class="sp"></span><div class="hd-acts"><button type="button" class="btn task-book" data-task-book="${esc(a.id)}">Book a meeting</button>${!dn ? `<button type="button" class="btn ghost" data-task-loss="${esc(x.id)}">Mark lost</button><button type="button" class="btn ghost" data-task-close-any="${esc(x.id)}">Close with reason</button>` : ''}<a class="btn ghost" href="${href('c', a.id, s0.id)}">Open stage on company page</a></div></div>
   <div class="tmeta"><span><span class="sub2">Deadline</span>${dn || tt.k === 'norepeat' ? dd(x.due) : `<input class="inp tdue" type="date" data-tdue="${x.id}" value="${esc(x.due || '')}">`}${tLate(x) ? ` <span class="late">${taskDaysLate(x)} days overdue</span>` : tt.k === 'norepeat' ? ' <span class="sub2">Act today; seven days to respond</span>' : ''}</span><span><span class="sub2">Added</span>${x.createdAt ? when(x.createdAt, x.createdBy) : esc(x.createdBy || '')}</span>${x.policyKind ? `<span><span class="sub2">Policy</span>Dormant since ${dd(x.dormantSince)} · ${inr(x.revenue)} billed</span>` : ''}</div>
   <div class="task-focus"><div class="task-intro"><b>${esc(s0.id)} · ${esc(s0.t)}</b>${esc(tt.what)}<span class="sub2"> · ${esc(s0.who)}</span></div>${tt.k === 'propose' ? `<section class="task-suggestions"><div class="colh">Choose a product to propose</div>${s0.see()}</section>` : ''}
     <section class="task-fields"><div class="colh">${dn ? 'Recorded for this stage' : s0.plant ? 'Waiting for Plant' : 'What to fill for this stage'}</div>${fills}${close}</section></div>`;
}

// ---------- meetings ----------
let MEETING_RECOG = null, ACTIVE_REC = null, PLAYBACK_URL = null;
function fillMeetingFromSpeech(spoken) {
  const say = document.getElementById('meeting-say'); if (say && spoken !== say.value) say.value = [say.value.trim(), spoken.trim()].filter(Boolean).join(' ');
  const put = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
  const s = spoken.toLowerCase(), base = new Date(today() + 'T12:00:00'); let date = null;
  if (/\bday after tomorrow\b/.test(s)) date = addDays(today(), 2); else if (/\btomorrow\b/.test(s)) date = addDays(today(), 1); else if (/\btoday\b/.test(s)) date = today();
  else {
    const months = 'january february march april may june july august september october november december'.split(' '), names = months.map(m => m + '|' + m.slice(0, 3)).join('|');
    const mf = s.match(new RegExp('\\b(' + names + ')\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d{2}))?\\b')), df = s.match(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(' + names + ')(?:\\s+(20\\d{2}))?\\b')), m = mf || df;
    if (m) { const mon = (mf ? m[1] : m[2]).slice(0, 3), day = Number(mf ? m[2] : m[1]), year = Number(m[3] || base.getFullYear()), idx = months.findIndex(x => x.startsWith(mon)), d = new Date(year, idx, day);
      if (idx >= 0 && d.getMonth() === idx) { if (!m[3] && d < base) d.setFullYear(d.getFullYear() + 1); date = isoOf(d); } }
    const wd = s.match(/\bnext (monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/);
    if (!date && wd) { const want = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(wd[1]), d = new Date(base); do d.setDate(d.getDate() + 1); while (d.getDay() !== want); date = isoOf(d); }
  }
  put('meeting-date', date);
  const tm = s.match(/\b(?:at|around|by)\s+(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?|am|pm)\b/);
  if (tm) { let h = Number(tm[1]); if (h >= 1 && h <= 12) { h = h % 12 + (tm[3].startsWith('p') ? 12 : 0); put('meeting-time', `${pad2(h)}:${tm[2] || '00'}`); } }
  const mins = s.match(/\b(30|45|60|90|120)\s*(?:minutes?|mins?)\b/);
  if (mins) put('meeting-duration', mins[1]); else if (/\btwo hours?\b/.test(s)) put('meeting-duration', '120'); else if (/\b(?:one|an) hour\b/.test(s)) put('meeting-duration', '60');
  if (/\b(?:they|customer|client) called us\b|\binbound\b/.test(s)) put('meeting-initiated', 'They called us'); else if (/\b(?:we reached out|we called|outbound)\b/.test(s)) put('meeting-initiated', 'We reached out');
  if (/\b(?:pitch|new product)\b/.test(s)) put('meeting-next', 'Pitch something new'); else if (/\b(?:requirement|specification|their need)\b/.test(s)) put('meeting-next', 'Their requirement'); else if (/\b(?:check.?in|follow.?up)\b/.test(s)) put('meeting-next', 'Check-in'); else if (/\bcontact\b/.test(s)) put('meeting-next', 'Contact');
  if (/\b(?:google meet|video|online|teams|zoom)\b/.test(s)) put('meeting-where', 'Video'); else if (/\b(?:phone|telephone|call)\b/.test(s)) put('meeting-where', 'Phone'); else if (/\b(?:in person|visit|office|factory|plant)\b/.test(s)) put('meeting-where', 'In person');
  const place = s.match(/\b(?:at|in)\s+(their office|our office|customer'?s office|the factory|the plant)\b/); if (place) put('meeting-location', place[1]);
  const person = spoken.match(/\bwith\s+((?:Mr|Mrs|Ms|Dr)\.?\s+[A-Za-z]+(?:\s+(?!(?:tomorrow|today|next|at|on|for|to|in)\b)[A-Za-z]+)?)/i); if (person) put('meeting-customer', person[1]);
}
function listenForMeeting() {
  if (MEETING_RECOG) { MEETING_RECOG.stop(); return; }
  const R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!R) { toast('Speech recognition is unavailable in this browser; type and use "Fill from text"'); return; }
  const rec = new R(), b = document.getElementById('meeting-voice'); rec.lang = 'en-IN'; rec.interimResults = false; rec.continuous = false;
  rec.onresult = e => { const sp = Array.from(e.results).map(r => r[0] ? r[0].transcript : '').join(' ').trim(); if (sp) { fillMeetingFromSpeech(sp); toast('Speech filled the meeting form'); } };
  rec.onerror = e => { if (e.error !== 'no-speech') toast('Microphone could not capture speech'); };
  rec.onend = () => { MEETING_RECOG = null; if (b) b.textContent = '🎙 Speak and autofill'; };
  try { MEETING_RECOG = rec; if (b) b.textContent = 'Listening… tap to stop'; rec.start(); } catch (e) { MEETING_RECOG = null; if (b) b.textContent = '🎙 Speak and autofill'; toast('Could not start microphone'); }
}
function audioDB() { return new Promise((res, rej) => { if (typeof indexedDB === 'undefined') return rej(new Error('no storage')); const r = indexedDB.open('gt-crm-meeting-audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('rec'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function putAudio(id, blob) { const db = await audioDB(); try { await new Promise((res, rej) => { const tx = db.transaction('rec', 'readwrite'); tx.objectStore('rec').put(blob, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } finally { db.close(); } }
async function getAudio(id) { const db = await audioDB(); try { return await new Promise((res, rej) => { const q = db.transaction('rec', 'readonly').objectStore('rec').get(id); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); } finally { db.close(); } }
async function loadPlayback(id) {
  const el = document.getElementById('meeting-playback'); if (!el) return;
  try { const blob = await getAudio(id); if (!blob || document.getElementById('meeting-playback') !== el) return; if (PLAYBACK_URL) URL.revokeObjectURL(PLAYBACK_URL); PLAYBACK_URL = URL.createObjectURL(blob); el.src = PLAYBACK_URL; }
  catch (e) { const n = document.getElementById('meeting-audio-note'); if (n) n.textContent = 'Recording could not be loaded from this browser.'; }
}
async function startRecording(id) {
  const m = DB.meetings.find(z => z.id === id); if (!m || m.status !== 'Started' || ACTIVE_REC) return;
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) || !window.MediaRecorder) { toast('Audio recording is unavailable in this browser'); return; }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream), chunks = [], t0 = Date.now(), ses = { id, stream, rec, speech: null }; ACTIVE_REC = ses;
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async () => { stream.getTracks().forEach(t => t.stop()); if (ses.speech) try { ses.speech.stop(); } catch (e) { }
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      try { if (blob.size) { await putAudio(id, blob); m.audioSavedAt = nowISO(); m.recordedSeconds = Math.round((Date.now() - t0) / 1000); m.audioError = ''; } else m.audioError = 'No audio was captured'; } catch (e) { m.audioError = 'Recording could not be saved in this browser'; }
      ACTIVE_REC = null; save(); render(); };
    const SP = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SP) { const sp = new SP(); ses.speech = sp; sp.lang = 'en-IN'; sp.continuous = true; sp.interimResults = true;
      sp.onresult = e => { let fin = '', inter = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const l = (e.results[i][0] || {}).transcript || ''; if (e.results[i].isFinal) fin += ' ' + l.trim(); else inter += ' ' + l.trim(); }
        if (fin.trim()) { m.transcript = [m.transcript || '', fin.trim()].filter(Boolean).join(' ').trim(); m.transcriptSource = 'Browser live speech'; save(); const ar = document.getElementById('meeting-transcript'); if (ar) ar.value = m.transcript; }
        const live = document.getElementById('meeting-live-text'); if (live) live.textContent = inter.trim() || 'Listening for speech…'; };
      try { sp.start(); } catch (e) { ses.speech = null; } }
    rec.start(1000); render();
  } catch (e) { if (stream) stream.getTracks().forEach(t => t.stop()); ACTIVE_REC = null; toast('Microphone access was not available'); }
}
function stopRecording() { const s = ACTIVE_REC; if (s && s.rec.state !== 'inactive') s.rec.stop(); }
async function uploadAudio(id, file) { const m = DB.meetings.find(z => z.id === id); if (!m || !file) return; try { await putAudio(id, file); m.audioSavedAt = nowISO(); m.audioError = ''; save(); toast('Recording saved in this browser'); render(); } catch (e) { toast('Could not save this recording'); } }
function demoTranscript(m) {
  const a = ACC(m.account), x = SX(m.account), app = PF.apps[(m.account.length + (x ? x.inv : 0)) % PF.apps.length], eq = L.equipment[(x ? x.inv : 3) % 4];
  return `Customer makes ${app.n.toLowerCase()} parts for ${segBy[app.s].toLowerCase()}. They use ${eq}. They need 300 kg per month for ${app.n}. Target price is Rs ${x ? Math.round(x.rev / Math.max(1, x.qty)) : 150} per kg. Current supplier is a local chemical trader. They asked for a sample and a TDS. Plant head ${a.reached || 'Mr Sharma'} will run the trial next week.`;
}
function summariseAndFill(m, fillAnswers = true) {
  const text = (m.transcript || '').trim(); if (!text) return 0;
  const sents = (text.match(/[^.!?]+[.!?]?/g) || []).map(s => s.trim()).filter(Boolean);
  m.pointers = sents.slice(0, 6).map(s => s.replace(/[.!?]$/, '')); m.summary = m.pointers.slice(0, 4).map(s => s + '.').join(' ');
  if (!fillAnswers) { m.summarisedAt = nowISO(); save(); return 0; }
  const prevCur = CUR; CUR = m.account; ensure(); CUR = prevCur;
  const p = DB.profiles.find(z => z.account === m.account), n = m.assessmentId ? DB.needs.find(z => z.assessmentId === m.assessmentId) : activeNeed(m.account), r = n && DB.requirements.find(z => z.need === n.id), u = n && DB.followups.find(z => z.need === n.id);
  const ans = [], touched = new Set(), rec2 = (o, k, v, stage, label) => { if (!o || v == null || v === '') return; const old = o[k]; if (!(old == null || old === '' || (Array.isArray(old) && !old.length))) return; o[k] = v; touched.add(o); ans.push({ stage, label, value: Array.isArray(v) ? v.join(', ') : String(v) }); };
  const low = text.toLowerCase(), prod = text.match(/\b(?:customer|they)\s+(?:makes|manufactures|produces)\s+([^.!?]+)/i);
  if (prod) rec2(p, 'productLines', [prod[1].trim()], 'Understand the customer', 'Products');
  const eq = L.equipment.filter(e => low.includes(e.toLowerCase())); if (eq.length) rec2(p, 'equipment', eq, 'Understand the customer', 'Equipment');
  const app = PF.apps.find(x => low.includes(x.n.toLowerCase()));
  if (app) { rec2(p, 'applications', [app.id], 'Understand the customer', 'Applications'); rec2(p, 'attributes', app.aa.slice(0, 2), 'Understand the customer', 'Attributes'); rec2(n, 'application', app.id, 'Propose a product', 'Application'); }
  const vol = text.match(/\b(\d+(?:\.\d+)?)\s*(kg|kgs|litres?|liters?|l|tonnes?|mt)\s*(?:per month|a month|monthly)\b/i);
  if (vol) { const q = Math.round(Number(vol[1]) * (/^(t|mt)/i.test(vol[2]) ? 1000 : 1)); rec2(n, 'volumeMonth', q, 'Punch in the need', 'Monthly volume'); rec2(r, 'monthlyQty', q, 'Discuss needs', 'Monthly requirement'); }
  const price = text.match(/\btarget price\s*(?:is|of|:)?\s*(?:rs\.?|₹|inr)?\s*(\d+(?:\.\d+)?)/i); if (price) rec2(n, 'targetPrice', Number(price[1]), 'Punch in the need', 'Target price');
  const sup = text.match(/\bcurrent supplier\s+(?:is|:)?\s*([^.!?]+)/i); if (sup) rec2(r, 'suppliers', sup[1].trim(), 'Discuss needs', 'Current supplier');
  const fb = text.match(/\b(?:sample|product)\s+(?:performed|worked|ran)\s+(?:well|poorly|badly)\b/i); if (fb) rec2(u, 'feedback', fb[0], 'Feedback and repeat', 'Feedback');
  if (!p.on && m.status !== 'Booked') rec2(p, 'on', m.date <= today() ? m.date : today(), 'Understand the customer', 'Met on');
  touched.forEach(o => { stampSave(o); o.aiMeetingId = m.id; });
  m.aiAnswers = ans; m.aiAppliedAt = nowISO(); save(); return ans.length;
}
function meetingTaskPage(x) {
  const m = DB.meetings.find(z => z.id === x.meetingId), a = ACC(x.account);
  if (!m) return `<div class="hint big">This booking could not be found. <a href="#/tasks">Back to tasks</a></div>`;
  const linked = DB.assessments.find(z => z.id === m.assessmentId), own = VIEWER === a.owner, recNow = ACTIVE_REC && ACTIVE_REC.id === m.id;
  const facts = view([['When', `${dd(m.date)} · ${esc(m.time)} IST · ${esc(m.duration)} min`], ['Why', `${esc(m.initiatedBy)} · ${esc(m.nextStep)}`], ['Where', `${esc(m.where)}${m.location ? ' · ' + esc(m.location) : ''}${m.mapsUrl ? ` · <a href="${esc(m.mapsUrl)}" target="_blank" rel="noopener noreferrer">map</a>` : ''}`], ['Customer people', esc(m.customerPeople)], ['Our team', esc(m.ourTeam)], ['Assessment', linked ? esc(linked.product || linked.topic || linked.id) : 'General customer meeting'], ['Booked note', esc(m.note)]]);
  const action = (m.status === 'Booked' && own ? `<button class="btn pr" data-start-meeting="${esc(m.id)}">Start meeting</button>` : m.status === 'Booked' ? '<span class="hint">Only the account owner can start this meeting. Switch "Viewing as" to ' + esc(a.owner) + '.</span>' : '') + (x.status === 'open' ? `<button type="button" class="btn ghost" data-task-loss="${esc(x.id)}">Mark lost</button><button type="button" class="btn ghost" data-task-close-any="${esc(x.id)}">Close with reason</button>` : '');
  const record = m.status !== 'Booked' ? `<div class="meeting-form"><div class="gt">Transcript</div>${m.transcriptSource ? `<div class="hint">${esc(m.transcriptSource)}</div>` : ''}
    ${m.status === 'Started' && own ? `<textarea class="inp meeting-transcript" id="meeting-transcript" placeholder="Live speech appears here. You can also correct or paste transcript text.">${esc(m.transcript || '')}</textarea><div class="hint" id="meeting-live-text">${recNow ? 'Listening for speech…' : 'Browser speech recognition fills this while recording, when available.'}</div>` : `<div class="note">${esc(m.transcript || 'No transcript saved.')}</div>`}
    <div class="gt">Recording</div><div class="recording-state">${recNow ? '● Recording now · microphone on' : m.audioSavedAt ? `Saved in this browser · ${m.recordedSeconds || 0} seconds` : m.audioError ? esc(m.audioError) : 'No recording yet'}</div>
    ${m.audioSavedAt ? `<audio controls class="meeting-audio" id="meeting-playback"></audio><div class="hint" id="meeting-audio-note">Recording saved locally in this browser.</div>` : ''}
    ${m.status === 'Started' && own ? `<div class="meeting-actions">${recNow ? `<button class="btn pr" data-meeting-record="stop">Stop recording</button>` : `<button class="btn pr" data-meeting-record="start" data-meeting-id="${esc(m.id)}">Record meeting</button>`}<label class="btn ghost">Upload a recording <input type="file" accept="audio/*" data-meeting-upload="${esc(m.id)}" hidden></label><button class="btn ghost" data-meeting-demo="${esc(m.id)}">Use demo transcript</button></div>` : ''}
    <div class="gt">Summary</div>${m.status === 'Started' && own ? `<textarea class="inp" id="meeting-summary" rows="3" placeholder="Topics, product points, outcome and next steps.">${esc(m.summary || '')}</textarea><div class="meeting-actions"><button class="btn ghost" data-meeting-summarise="${esc(m.id)}">Summarise</button></div>` : `<div class="note">${esc(m.summary || 'No summary saved.')}</div>`}
    ${(m.pointers || []).length ? `<ul class="meeting-pointers">${m.pointers.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}</div>` : '';
  const follow = m.status === 'Started' && own ? `<div class="meeting-form"><div class="f"><label class="gt" for="meeting-result">Did the meeting happen?</label><select class="inp" id="meeting-result"><option>Held</option><option>Postponed</option><option>Did not happen</option></select></div>
    <div class="f"><label class="gt" for="meeting-outcome">What was the outcome?</label><select class="inp" id="meeting-outcome"><option value="">Pick an outcome</option><option>Repeat order only</option><option>New requirement</option><option>Sample or quote asked</option><option>Nothing new</option></select></div>
    <div class="gt">Answer questions</div><div class="hint">Fill Marketing stage answers that the transcript clearly supports. Only empty fields are filled.</div><div class="meeting-actions"><button class="btn ghost" data-meeting-ai="${esc(m.id)}">Answer with AI (demo)</button></div>
    ${(m.aiAnswers || []).length ? `<div class="hint">Filled: ${m.aiAnswers.map(z => esc(z.stage + ' · ' + z.label + ': ' + z.value)).join('; ')}.</div>` : ''}
    <div class="gt">After saving</div><div class="hint">The transcript, recording, summary, pointers and outcome appear under Assessment history for this company.</div><button class="btn pr" data-finish-meeting="${esc(m.id)}">Save meeting</button></div>` : '';
  return `<div class="crumb"><a href="#/tasks">Tasks</a><span>/</span>${esc(nm(a))}</div><div class="hd"><div><div class="eyebrow">${m.status === 'Started' ? 'After the meeting' : 'Booked meeting'}${m.demo ? ' · demo' : ''}</div><h1>${m.status === 'Booked' ? 'Start meeting' : m.status === 'Started' ? 'Document the meeting' : 'Meeting ' + esc(m.status.toLowerCase())}</h1><div class="meta">${dd(m.date)} · ${esc(m.time)} IST · ${esc(m.duration)} min · ${esc(nm(a))}</div></div><span class="sp"></span><div class="hd-acts"><button type="button" class="btn task-book" data-task-book="${esc(a.id)}">Book a meeting</button><button class="btn ghost" data-open-assessment-history="${esc(a.id)}">Open company history</button></div></div>
    <div class="page">${facts}<div class="meeting-actions">${action}${m.status !== 'Booked' ? pill(m.status === 'Cancelled' ? 'p-er' : 'p-ok', m.status) : ''}</div>${x.closedMode === 'reason' ? `<div class="hint">Task closed: ${esc(x.note || '')}</div>` : ''}${record}${follow}${m.status !== 'Started' && m.outcome ? view([['Result', esc(m.result || '')], ['Outcome', esc(m.outcome)]]) : ''}<div class="hint">Recording is saved in this browser. Live transcript uses browser speech recognition when available. Summary and answers use a labelled AI demo.</div></div>`;
}
