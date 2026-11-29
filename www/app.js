// Faris' Robot: taken-app met Supabase-sync en meldingen (web + Android via Capacitor)
(() => {
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const dagStr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const vandaag = () => dagStr(new Date());
const mnd = ['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
const datum = d => { const p = String(d || '').split('-'); return p.length === 3 ? (+p[2]) + ' ' + (mnd[+p[1] - 1] || p[1]) : ''; };
const tijd5 = t => t ? String(t).slice(0, 5) : '';
const dagdeel = () => { const h = new Date().getHours(); return h < 12 ? 'Goeiemorgen' : h < 18 ? 'Goeiemiddag' : 'Goeienavond'; };
const slug = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || ('p-' + Date.now());
const sleutel = t => (t.deadline || '9') + ' ' + (tijd5(t.tijd) || '99');
const sorteer = (a, b) => (a.klaar - b.klaar) || (sleutel(a) < sleutel(b) ? -1 : 1);
const opslag = { get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

const cap = window.Capacitor;
const isApp = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
const LN = isApp && cap.Plugins ? cap.Plugins.LocalNotifications : null;
const cfg = window.ROBOT_CONFIG || {};
const sb = (cfg.supabaseUrl && window.supabase) ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey) : null;

let projecten = [], taken = [], tab = 'taken', openDel = null, user = null;
const pet = $('pet'), statusEl = $('status');

/* ---------- robot ---------- */
function zwaai() { pet.classList.remove('zwaai'); void pet.offsetWidth; pet.classList.add('zwaai'); clearTimeout(zwaai.t); zwaai.t = setTimeout(() => pet.classList.remove('zwaai'), 2800); }
zwaai(); setInterval(() => { if (!document.hidden && !pet.classList.contains('praat')) zwaai(); }, 20000);
const kanPraten = 'speechSynthesis' in window && !isApp;
function zeg(tekst) {
  if (!kanPraten) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(tekst); u.lang = 'nl-NL';
    u.onstart = () => pet.classList.add('praat'); u.onend = u.onerror = () => pet.classList.remove('praat'); speechSynthesis.speak(u); } catch (e) {}
}
if (kanPraten) { $('praat').hidden = false; $('praat').onclick = () => { if (speechSynthesis.speaking) speechSynthesis.cancel(); else zeg('Hoi Faris! ' + samenvatting().tekst); }; }

/* ---------- samenvatting ---------- */
function actief() {
  const aan = projecten.filter(p => p.kijkt !== false), ids = new Set(aan.map(p => p.slug));
  return { aan, open: taken.filter(t => ids.has(t.project_slug) && !t.klaar && !t.verwijderd) };
}
function samenvatting() {
  const { aan, open } = actief(), v = vandaag(), late = open.filter(t => t.deadline && t.deadline < v).length;
  if (!projecten.length) return { tekst: dagdeel() + '! Je hebt nog geen projecten. Voeg er eentje toe bij Projecten.', late: 0 };
  if (!aan.length) return { tekst: dagdeel() + '! Alle projecten staan uit. Zet er eentje aan bij Projecten.', late: 0 };
  if (!open.length) return { tekst: dagdeel() + '! Alles is af. Lekker bezig! 🎉', late: 0 };
  const delen = aan.map(p => { const o = open.filter(t => t.project_slug === p.slug).sort(sorteer); if (!o.length) return '';
    return 'Bij ' + p.naam + ': ' + o.slice(0, 3).map(t => t.titel).join(', ') + (o.length > 3 ? ' en nog ' + (o.length - 3) + ' meer' : '') + '.'; }).filter(Boolean);
  return { tekst: dagdeel() + '! Je hebt nog ' + open.length + (open.length === 1 ? ' taak' : ' taken') + ' open. ' + delen.join(' '), late };
}

/* ---------- render ---------- */
function render() {
  const s = samenvatting(), { open } = actief();
  $('zin').textContent = s.tekst;
  if (s.late) { const b = document.createElement('span'); b.className = 'late'; b.textContent = ' Let op: ' + s.late + (s.late === 1 ? ' taak is' : ' taken zijn') + ' te laat!'; $('zin').appendChild(b); }
  $('badge').textContent = open.length ? String(open.length) : ''; $('badge').classList.toggle('late', s.late > 0);
  if (tab === 'taken') renderTaken(); if (tab === 'projecten') renderProjecten();
}
function rij(x, v) {
  const dl = x.deadline ? `<span class="dl${!x.klaar && x.deadline < v ? ' late' : ''}">${esc(datum(x.deadline))}${x.tijd ? ' ' + esc(tijd5(x.tijd)) : ''}</span>` : '';
  const knop = x.klaar ? `<button class="weg" data-weg="${esc(x.id)}">Verwijderen</button>` : `<button class="x" data-weg="${esc(x.id)}" aria-label="Verwijderen">✕</button>`;
  return `<li class="${x.klaar ? 'klaar' : ''}"><label><input type="checkbox" data-klaar="${esc(x.id)}"${x.klaar ? ' checked' : ''}><span class="t">${esc(x.titel)}</span></label>${dl}${knop}</li>`;
}
function renderTaken() {
  const el = $('tab-taken'), v = vandaag();
  const aan = projecten.filter(p => p.kijkt !== false).sort((a, b) => String(a.naam).localeCompare(String(b.naam)));
  if (!projecten.length) { el.innerHTML = '<p class="empty">Nog geen projecten. Maak er een bij Projecten.</p>'; return; }
  el.innerHTML = aan.map(p => { const t = taken.filter(x => x.project_slug === p.slug && !x.verwijderd).sort(sorteer), o = t.filter(x => !x.klaar), af = t.filter(x => x.klaar);
    return `<h3 class="pname">${esc(p.naam)}</h3><ul>${o.map(x => rij(x, v)).join('') || '<li><span class="meta">Niks meer open 🎉</span></li>'}</ul>` +
      (af.length ? `<p class="afkop">Afgerond (${af.length})</p><ul class="afl">${af.map(x => rij(x, v)).join('')}</ul>` : ''); }).join('') +
    `<form class="add card" id="taakform"><select name="project" class="wide" aria-label="Project">${projecten.map(p => `<option value="${esc(p.slug)}"${p.slug === 'prive' ? ' selected' : ''}>${esc(p.naam)}</option>`).join('')}</select>
     <input name="titel" class="wide" placeholder="Nieuwe taak" aria-label="Nieuwe taak" maxlength="140" required>
     <input type="date" name="deadline" aria-label="Datum"><input type="time" name="tijd" aria-label="Tijd">
     <button class="btn wide">Taak toevoegen</button></form>`;
}
function renderProjecten() {
  const el = $('tab-projecten');
  const lijst = [...projecten].sort((a, b) => String(a.naam).localeCompare(String(b.naam)));
  el.innerHTML = `<ul class="card">${lijst.map(p => { const n = taken.filter(t => t.project_slug === p.slug && !t.klaar && !t.verwijderd).length;
    return `<li><div style="flex:1"><strong>${esc(p.naam)}</strong><div class="meta">${n} open</div></div>
      <label class="sw"><input type="checkbox" data-kijk="${esc(p.id)}"${p.kijkt !== false ? ' checked' : ''}>Kijkt mee</label>
      ${openDel === p.id ? `<button class="weg" data-delja="${esc(p.id)}">Zeker?</button><button class="x" data-delnee>Nee</button>` : `<button class="x" data-del="${esc(p.id)}" aria-label="Project verwijderen">✕</button>`}</li>`; }).join('') || '<li><span class="meta">Nog geen projecten.</span></li>'}</ul>
    <form class="add card" id="projform"><input name="naam" class="wide" placeholder="Nieuw project" aria-label="Naam van nieuw project" maxlength="80" required><button class="btn wide">Project toevoegen</button></form>`;
}
const fout = e => { statusEl.textContent = 'Dat lukte niet: ' + ((e && e.message) || 'onbekende fout') + '. Probeer het nog eens.'; };

/* ---------- data ---------- */
async function laad() {
  if (!sb || !user) return;
  const [p, t] = await Promise.all([sb.from('projecten').select('*'), sb.from('taken').select('*')]);
  if (p.error || t.error) { fout(p.error || t.error); return; }
  projecten = p.data; taken = t.data; statusEl.textContent = '';
  if (!projecten.some(x => x.slug === 'prive') && !laad.bezig) { laad.bezig = true;
    const r = await sb.from('projecten').insert({ slug: 'prive', naam: 'Privé', bijgewerkt: vandaag() }); laad.bezig = false;
    if (!r.error) return laad(); }
  const bekend = new Set(projecten.map(x => x.slug));
  for (const x of taken) if (!bekend.has(x.project_slug)) x.project_slug = 'prive'; // losse taken horen bij Privé
  render(); plan(); meldSync();
}

/* ---------- laatst gesynchroniseerd met de Mac ---------- */
const mijnApparaat = isApp ? 'Telefoon' : 'Web';
async function meldSync() {
  if (!sb || !user) return;
  await sb.from('sync_status').upsert({ user_id: user.id, apparaat: mijnApparaat, laatst: new Date().toISOString() }, { onConflict: 'user_id,apparaat' });
  const { data } = await sb.from('sync_status').select('apparaat,laatst').eq('apparaat', 'Mac');
  const el = $('syncinfo'); if (!el) return;
  if (!data || !data.length) { el.textContent = 'Nog niet met je Mac gesynchroniseerd.'; return; }
  const x = new Date(data[0].laatst), hm = pad(x.getHours()) + ':' + pad(x.getMinutes());
  el.textContent = 'Laatst met je Mac gesynchroniseerd ' + (dagStr(x) === vandaag() ? 'om ' + hm : 'op ' + datum(dagStr(x)) + ' om ' + hm) + '.';
}
setInterval(() => { if (user && !document.hidden) meldSync(); }, 60000);
async function doe(q) { const r = await q; if (r.error) { fout(r.error); return false; } await laad(); return true; }

document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab;
  document.querySelectorAll('.tabs [data-tab]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
  ['taken', 'projecten', 'instellingen'].forEach(t => $('tab-' + t).hidden = t !== tab); render(); });
$('app').addEventListener('change', e => {
  const k = e.target.dataset.kijk, kl = e.target.dataset.klaar;
  if (k) doe(sb.from('projecten').update({ kijkt: e.target.checked }).eq('id', k));
  if (kl) { if (e.target.checked) zwaai(); doe(sb.from('taken').update({ klaar: e.target.checked }).eq('id', kl)); }
});
$('app').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.weg) doe(sb.from('taken').update({ verwijderd: true, klaar: true }).eq('id', b.dataset.weg));
  if (b.dataset.del) { openDel = b.dataset.del; render(); }
  if ('delnee' in b.dataset) { openDel = null; render(); }
  if (b.dataset.delja) { const p = projecten.find(x => x.id === b.dataset.delja); openDel = null;
    if (p) { await sb.from('taken').delete().eq('project_slug', p.slug); doe(sb.from('projecten').delete().eq('id', p.id)); } }
});
$('app').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  if (f.id === 'taakform') { const titel = f.titel.value.trim(); if (!titel) return; const tijd = f.tijd.value || null;
    if (await doe(sb.from('taken').insert({ project_slug: f.project.value, titel, deadline: f.deadline.value || (tijd ? vandaag() : null), tijd, bron: isApp ? 'telefoon' : 'laptop' }))) zwaai(); }
  if (f.id === 'projform') { const naam = f.naam.value.trim(); if (!naam) return; let s = slug(naam); if (projecten.some(p => p.slug === s)) s += '-' + Date.now().toString(36);
    doe(sb.from('projecten').insert({ slug: s, naam, bijgewerkt: vandaag() })); }
});

/* ---------- meldingen ---------- */
const instel = { dagtijd: () => opslag.get('dagtijd', '08:00'), vooraf: () => Math.max(0, +opslag.get('vooraf', '10') || 0) };
$('dagtijd').value = instel.dagtijd(); $('vooraf').value = instel.vooraf();
$('dagtijd').onchange = e => { opslag.set('dagtijd', e.target.value || '08:00'); plan(); };
$('vooraf').onchange = e => { opslag.set('vooraf', String(Math.max(0, +e.target.value || 0))); plan(); };
function herinnerTekst(t, min) { return min > 0 ? 'Hoi Faris, hoe gaat het? 👋 Nog even een herinnering: over ' + min + (min === 1 ? ' minuut' : ' minuten') + ' heb je ' + t.titel + '.' : 'Hoi Faris! Het is tijd voor ' + t.titel + '.'; }
function dagTekst(dag) {
  const { open } = actief(), d = dagStr(dag), vd = open.filter(t => t.deadline === d), late = open.filter(t => t.deadline && t.deadline < d);
  if (!open.length) return 'Goeiemorgen Faris! ☀️ Je lijstje is leeg. Geniet ervan!';
  return 'Hoi Faris! ☀️ Je hebt nog ' + open.length + (open.length === 1 ? ' taak' : ' taken') + ' open' + (vd.length ? ', vandaag: ' + vd.slice(0, 3).map(t => t.titel).join(', ') : '') + (late.length ? '. ' + late.length + ' te laat!' : '.');
}
function herinneringen() { // komende meldingen: [{id, at, body}]
  const nu = Date.now(), uit = [], vooraf = instel.vooraf();
  for (const t of actief().open) {
    if (!t.deadline || !t.tijd) continue;
    const ts = new Date(t.deadline + 'T' + tijd5(t.tijd)).getTime(); if (isNaN(ts)) continue;
    const at = ts - vooraf * 60000; if (at > nu) uit.push({ id: hash(t.id + t.deadline + t.tijd), at, body: herinnerTekst(t, vooraf) });
  }
  const [h, m] = instel.dagtijd().split(':').map(Number);
  for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() + i); d.setHours(h || 8, m || 0, 0, 0);
    if (d.getTime() > nu) uit.push({ id: 900000 + i, at: d.getTime(), body: dagTekst(d) }); }
  return uit;
}
function hash(s) { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) | 0; return Math.abs(x) % 800000 + 1; }
async function plan() {
  if (LN) { // Android: echte meldingen, ook als de app dicht is
    try {
      const p = await LN.checkPermissions(); if (p.display !== 'granted') { $('meldinfo').textContent = 'Meldingen staan nog uit.'; return; }
      const pend = await LN.getPending(); if (pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
      const lijst = herinneringen().slice(0, 60);
      if (lijst.length) await LN.schedule({ notifications: lijst.map(n => ({ id: n.id, title: "Faris' Robot", body: n.body, schedule: { at: new Date(n.at), allowWhileIdle: true } })) });
      $('meldinfo').textContent = lijst.length + ' meldingen ingepland.';
    } catch (e) { $('meldinfo').textContent = 'Meldingen inplannen lukte niet: ' + e.message; }
  } else {
    $('meldinfo').textContent = ('Notification' in window && Notification.permission === 'granted') ? 'Meldingen staan aan (zolang deze pagina openstaat).' : 'Meldingen staan nog uit.';
  }
}
$('meldaan').onclick = async () => {
  try {
    if (LN) { await LN.requestPermissions(); try { const ex = await LN.checkExactNotificationSetting(); if (ex.exact_alarm !== 'granted') await LN.changeExactNotificationSetting(); } catch (e) {} }
    else if ('Notification' in window) await Notification.requestPermission();
  } catch (e) {}
  plan();
};
// laptop/web: zelf checken terwijl de pagina openstaat
const gezien = new Set(JSON.parse(opslag.get('gezien', '[]')));
setInterval(() => {
  if (LN || !user) return; const nu = Date.now();
  for (const t of actief().open) {
    if (!t.deadline || !t.tijd) continue; const ts = new Date(t.deadline + 'T' + tijd5(t.tijd)).getTime(), k = t.id + t.deadline + t.tijd;
    if (gezien.has(k) || isNaN(ts)) continue; const vooraf = instel.vooraf();
    if (nu >= ts - vooraf * 60000 && nu < ts + 30 * 60000) { gezien.add(k); opslag.set('gezien', JSON.stringify([...gezien].slice(-200)));
      const min = Math.round((ts - nu) / 60000), body = herinnerTekst(t, min); meld(body); }
  }
  const dk = 'dag-' + vandaag(), [h, m] = instel.dagtijd().split(':').map(Number), d = new Date(); d.setHours(h || 8, m || 0, 0, 0);
  if (!gezien.has(dk) && nu >= d.getTime() && nu < d.getTime() + 3 * 3600000) { gezien.add(dk); opslag.set('gezien', JSON.stringify([...gezien].slice(-200))); meld(dagTekst(new Date())); }
}, 20000);
function meld(body) {
  zwaai(); statusEl.textContent = body;
  try { if ('Notification' in window && Notification.permission === 'granted') new Notification("Faris' Robot", { body, icon: 'robot/icon-192.png' }); } catch (e) {}
  zeg(body);
}

/* ---------- login ---------- */
async function start() {
  if (!sb) { $('zin').textContent = 'Ik ben nog niet gekoppeld aan de database (config.js).'; return; }
  const { data } = await sb.auth.getSession(); toon(data.session);
  sb.auth.onAuthStateChange((_e, s) => toon(s));
}
let kanaal = null;
function toon(sessie) {
  user = sessie ? sessie.user : null;
  $('login').hidden = !!user; $('app').hidden = !user;
  if (!user) { $('zin').textContent = 'Hoi! Log eerst even in, dan zoek ik je taken op.'; return; }
  $('wie').textContent = 'Ingelogd als ' + user.email;
  laad();
  if (!kanaal) kanaal = sb.channel('robot').on('postgres_changes', { event: '*', schema: 'public', table: 'taken' }, laad)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projecten' }, laad).subscribe();
}
$('loginform').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, actie = e.submitter ? e.submitter.value : 'in', email = f.email.value.trim(), password = f.ww.value;
  $('loginstatus').textContent = 'Even geduld…';
  const r = actie === 'nieuw' ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
  $('loginstatus').textContent = r.error ? 'Dat lukte niet: ' + r.error.message : (actie === 'nieuw' && !r.data.session ? 'Account gemaakt! Klik op de link in je e-mail en log daarna in.' : '');
});
$('uitlog').onclick = () => sb.auth.signOut();
document.addEventListener('visibilitychange', () => { if (!document.hidden) laad(); });
if ('serviceWorker' in navigator && !isApp && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
start();
})();
