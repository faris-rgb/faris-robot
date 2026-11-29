// Herinneringen: takenlijst in de stijl van Apple Herinneringen, met Supabase-sync en pushmeldingen.
(() => {
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const dagStr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const vandaag = () => dagStr(new Date());
const morgen = () => { const d = new Date(); d.setDate(d.getDate() + 1); return dagStr(d); };
const tijd5 = t => t ? String(t).slice(0, 5) : '';
const DAGEN = ['zondag','maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag'];
const MND = ['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
const VAPID = 'BD4R2H-rfoZlJYRNGw1OC236bQZDsx8TW8qXfe2CH3ayan195bAlDkJBF8Nhe--Rmj9U8rcnlBAhh9HAMvOqOow';
const KLEUREN = ['#3a4fc4','#ff453a','#ff9f0a','#ffd60a','#30d158','#bf5af2','#ac8e68','#64d2ff'];
const LIJSTICOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="5" cy="7" r="1.8"/><circle cx="5" cy="12" r="1.8"/><circle cx="5" cy="17" r="1.8"/><rect x="9" y="6" width="11" height="2.2" rx="1.1"/><rect x="9" y="11" width="11" height="2.2" rx="1.1"/><rect x="9" y="16" width="11" height="2.2" rx="1.1"/></g></svg>';

const cfg = window.ROBOT_CONFIG || {};
let sb = (cfg.supabaseUrl && window.supabase) ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey) : null;
// Voorbeeldmodus (?demo): alleen om te bekijken, niks wordt opgeslagen.
const DEMO = new URLSearchParams(location.search).has('demo');
if (DEMO) {
  const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return dagStr(x); };
  const db = {
    projecten: [{ id: 'p1', slug: 'algemeen', naam: 'Algemeen', kleur: '#3a4fc4' }, { id: 'p2', slug: 'school', naam: 'School', kleur: '#30d158' }, { id: 'p3', slug: 'thuis', naam: 'Thuis', kleur: '#ff9f0a' }],
    taken: [
      { id: 't1', project_slug: 'school', titel: 'Huiswerk wiskunde', deadline: d(-1), tijd: '16:00', klaar: false, verwijderd: false, gemaakt: '1' },
      { id: 't2', project_slug: 'algemeen', titel: 'Boodschappen doen', notitie: 'Melk, brood, eieren', deadline: d(0), tijd: '19:00', klaar: false, verwijderd: false, gemaakt: '2' },
      { id: 't3', project_slug: 'thuis', titel: 'Kamer opruimen', deadline: d(0), tijd: null, klaar: false, verwijderd: false, gemaakt: '3' },
      { id: 't4', project_slug: 'algemeen', titel: 'Oma bellen', deadline: d(1), tijd: '11:00', klaar: false, verwijderd: false, gemaakt: '4' },
      { id: 't5', project_slug: 'school', titel: 'Boek lezen voor Nederlands', deadline: d(4), tijd: null, klaar: false, verwijderd: false, gemaakt: '5' },
      { id: 't6', project_slug: 'thuis', titel: 'Plantjes water geven', deadline: null, tijd: null, klaar: false, verwijderd: false, gemaakt: '6' },
      { id: 't7', project_slug: 'algemeen', titel: 'Fiets laten maken', deadline: d(-2), tijd: null, klaar: true, verwijderd: false, gemaakt: '7' },
    ],
  };
  const ok = () => Promise.resolve({ error: null });
  sb = {
    from: t => ({
      select() { const p = Promise.resolve({ data: db[t].map(x => ({ ...x })), error: null }); p.order = () => p; return p; },
      insert(o) { db[t].push({ ...o, id: 'n' + Date.now(), gemaakt: new Date().toISOString() }); return ok(); },
      update(v) { return { eq: (k, val) => { db[t].filter(x => x[k] === val).forEach(x => Object.assign(x, v)); return ok(); } }; },
      upsert: ok,
    }),
    auth: { onAuthStateChange() {}, signOut: ok, getSession: () => Promise.resolve({ data: { session: { user: { id: 'demo', user_metadata: { naam: 'Amina' } } } } }) },
    channel() { return { on() { return this; }, subscribe() { return this; } }; },
    removeChannel() {},
  };
}

let user = null, lijsten = [], taken = [], huidige = 'vandaag', bewerk = null, aanmelden = false, nieuweKleur = KLEUREN[0];

/* ---------- datum-teksten ---------- */
function datumTekst(d) {
  if (!d) return '';
  if (d === vandaag()) return 'Vandaag';
  if (d === morgen()) return 'Morgen';
  const g = new Date(); g.setDate(g.getDate() - 1); if (d === dagStr(g)) return 'Gisteren';
  const [y, m, dd] = d.split('-').map(Number), x = new Date(y, m - 1, dd);
  const diff = (x - new Date(new Date().toDateString())) / 864e5;
  if (diff > 0 && diff < 7) return DAGEN[x.getDay()].replace(/^./, c => c.toUpperCase());
  return dd + ' ' + MND[m - 1] + (y !== new Date().getFullYear() ? ' ' + y : '');
}
const moment = t => t.deadline ? new Date(t.deadline + 'T' + (tijd5(t.tijd) || '23:59') + ':00') : null;
const isLaat = t => { const m = moment(t); return !t.klaar && m && m < new Date(); };
const sleutel = t => (t.deadline || '9999-99-99') + ' ' + (tijd5(t.tijd) || '99:99') + ' ' + (t.gemaakt || '');
const sorteer = (a, b) => sleutel(a) < sleutel(b) ? -1 : sleutel(a) > sleutel(b) ? 1 : 0;
const kleurVan = slug => (lijsten.find(l => l.slug === slug) || {}).kleur || KLEUREN[0];
const naamVan = slug => (lijsten.find(l => l.slug === slug) || {}).naam || 'Algemeen';

/* ---------- filters ---------- */
const zichtbaar = () => taken.filter(t => !t.verwijderd);
const open = () => zichtbaar().filter(t => !t.klaar);
const sets = {
  vandaag: () => open().filter(t => t.deadline && t.deadline <= vandaag()).sort(sorteer),
  gepland: () => open().filter(t => t.deadline).sort(sorteer),
  alle: () => open().sort(sorteer),
  voltooid: () => zichtbaar().filter(t => t.klaar).sort((a, b) => sorteer(b, a)),
};
const titels = { vandaag: 'Vandaag', gepland: 'Gepland', alle: 'Alles', voltooid: 'Klaar' };
const kleuren = { vandaag: '#3a4fc4', gepland: '#c8553d', alle: '#5b5f86', voltooid: '#8a8799' };

/* ---------- tekenen ---------- */
function render() {
  if (!user) return;
  for (const k of Object.keys(sets)) { const el = $('n-' + k); if (el) el.textContent = k === 'voltooid' ? '' : sets[k]().length; }
  document.querySelectorAll('.chip').forEach(b => b.classList.toggle('aan', b.dataset.lijst === huidige));
  $('lijsten').innerHTML = lijsten.map(l => {
    const n = open().filter(t => t.project_slug === l.slug).length;
    return `<li class="${l.slug === huidige ? 'aan' : ''}"><button data-lijst="${esc(l.slug)}"><span class="bol" style="background:${esc(l.kleur || KLEUREN[0])}">${LIJSTICOON}</span><span class="naam">${esc(l.naam)}</span><span class="tel">${n}</span></button></li>`;
  }).join('');
  const e = sets.alle().slice(0, 6);
  $('eerst').innerHTML = e.map(t => regel(t, true)).join('') || '<li class="leeg">Alles is klaar. Goed bezig!</li>';
  begroeting();
  renderLijst();
}

function regel(t, toonLijst) {
  const d = [t.deadline ? datumTekst(t.deadline) : '', tijd5(t.tijd)].filter(Boolean).join(', ');
  const cls = isLaat(t) ? 'laat' : '';
  return `<li class="${t.klaar ? 'klaar' : ''}" style="--c:${esc(kleurVan(t.project_slug))}" data-id="${esc(t.id)}">
    <button class="vinkknop" data-vink="${esc(t.id)}" aria-label="${t.klaar ? 'Niet voltooid' : 'Voltooid'}: ${esc(t.titel)}"><span class="vink"></span></button>
    <div class="tekst" data-open="${esc(t.id)}"><div class="t">${esc(t.titel)}</div>
      ${t.notitie ? `<div class="d">${esc(t.notitie)}</div>` : ''}
      ${d ? `<div class="d ${cls}">${esc(d)}</div>` : ''}
      ${toonLijst ? `<div class="lijstnaam">${esc(naamVan(t.project_slug))}</div>` : ''}</div></li>`;
}

function renderLijst() {
  const isSlim = huidige in sets, c = isSlim ? kleuren[huidige] : kleurVan(huidige);
  $('hoofd').style.setProperty('--c', c);
  $('titel').textContent = isSlim ? titels[huidige] : naamVan(huidige);
  $('titel').style.color = c;
  $('nieuw').hidden = huidige === 'voltooid';
  let html = '';
  if (huidige === 'gepland') {
    const per = {};
    for (const t of sets.gepland()) (per[t.deadline] = per[t.deadline] || []).push(t);
    html = Object.keys(per).sort().map(d => `<li class="groep">${esc(datumTekst(d))}</li>` + per[d].map(t => regel(t, true)).join('')).join('');
  } else if (huidige === 'alle') {
    html = lijsten.map(l => { const r = sets.alle().filter(t => t.project_slug === l.slug); return r.length ? `<li class="groep" style="--c:${esc(l.kleur || KLEUREN[0])}">${esc(l.naam)}</li>` + r.map(t => regel(t, false)).join('') : ''; }).join('');
  } else if (isSlim) {
    html = sets[huidige]().map(t => regel(t, true)).join('');
  } else {
    html = open().filter(t => t.project_slug === huidige).sort(sorteer).map(t => regel(t, false)).join('');
  }
  $('taken').innerHTML = html || `<li class="leeg">${huidige === 'voltooid' ? 'Nog niks klaar' : 'Niks te doen hier'}</li>`;
}

function begroeting() {
  const naam = (user && user.user_metadata && user.user_metadata.naam) || '';
  const h = new Date().getHours();
  $('hoi').textContent = (h < 12 ? 'Goeiemorgen' : h < 18 ? 'Goeiemiddag' : 'Goeienavond') + (naam ? ' ' + naam : '') + '!';
  const v = sets.vandaag(), eerst = sets.alle()[0];
  let s = v.length ? `Je hebt vandaag ${v.length} herinnering${v.length === 1 ? '' : 'en'}.` : 'Vandaag staat er niks.';
  if (eerst && eerst.deadline) s += ` Eerstvolgende: ${eerst.titel} (${[datumTekst(eerst.deadline), tijd5(eerst.tijd)].filter(Boolean).join(', ')}).`;
  $('samen').textContent = ' ' + s;
}

/* ---------- navigatie ---------- */
function kies(lijst) { huidige = lijst; $('app').classList.add('lijst-open'); render(); window.scrollTo(0, 0); }
$('zij').addEventListener('click', e => { const b = e.target.closest('button[data-lijst]'); if (b) kies(b.dataset.lijst); });
$('terug').onclick = () => { $('app').classList.remove('lijst-open'); };
$('pop').onclick = () => startTour();

/* ---------- acties ---------- */
const info = t => { $('info').textContent = t; clearTimeout(info.t); if (t) info.t = setTimeout(() => { $('info').textContent = ''; }, 6000); };
async function doe(q) { const { error } = await q; if (error) info('Dat lukte niet: ' + error.message); return !error; }

async function klikTaak(e) {
  const v = e.target.closest('[data-vink]');
  if (v) {
    const t = taken.find(x => x.id === v.dataset.vink); if (!t) return;
    const nieuw = !t.klaar; t.klaar = nieuw; v.closest('li').classList.toggle('klaar', nieuw);
    setTimeout(render, 650);
    await doe(sb.from('taken').update({ klaar: nieuw }).eq('id', t.id));
    return;
  }
  const o = e.target.closest('[data-open]'); if (o) openBlad(taken.find(x => x.id === o.dataset.open));
}
$('taken').addEventListener('click', klikTaak);
$('eerst').addEventListener('click', klikTaak);

function vulLijstkeuze(sel) { $('lijstkeuze').innerHTML = lijsten.map(l => `<option value="${esc(l.slug)}">${esc(l.naam)}</option>`).join(''); $('lijstkeuze').value = sel; }
function openBlad(t) {
  bewerk = t || null;
  const f = $('bladform');
  $('bladtitel').textContent = t ? 'Details' : 'Nieuwe herinnering';
  $('verwijder').hidden = !t;
  f.titel.value = t ? t.titel : ''; f.notitie.value = t ? (t.notitie || '') : '';
  f.deadline.value = t ? (t.deadline || '') : (huidige === 'vandaag' ? vandaag() : '');
  f.tijd.value = t ? tijd5(t.tijd) : '';
  const standaard = t ? t.project_slug : (huidige in sets ? (lijsten[0] && lijsten[0].slug) : huidige);
  vulLijstkeuze(standaard || 'herinneringen');
  $('blad').showModal(); setTimeout(() => f.titel.focus(), 50);
}
$('nieuw').onclick = () => openBlad(null);
document.querySelectorAll('[data-sluit]').forEach(b => b.onclick = () => $(b.dataset.sluit).close('annuleer'));
$('blad').addEventListener('close', async () => {
  if ($('blad').returnValue !== 'bewaar') return;
  const f = $('bladform'), titel = f.titel.value.trim(); if (!titel) return;
  const tijd = f.tijd.value || null, deadline = f.deadline.value || (tijd ? vandaag() : null);
  const velden = { titel, notitie: f.notitie.value.trim() || null, deadline, tijd, project_slug: f.lijst.value };
  if (bewerk) { Object.assign(bewerk, velden); render(); await doe(sb.from('taken').update(velden).eq('id', bewerk.id)); }
  else { await doe(sb.from('taken').insert({ ...velden, klaar: false, verwijderd: false, bron: 'Mijn taken-app' })); await laad(); }
});
$('bladform').addEventListener('submit', e => { if (e.submitter && e.submitter.value === 'bewaar' && !$('bladform').titel.value.trim()) { e.preventDefault(); } });
$('verwijder').onclick = async () => {
  if (!bewerk) return; const t = bewerk; $('blad').close('annuleer');
  t.verwijderd = true; render(); await doe(sb.from('taken').update({ verwijderd: true }).eq('id', t.id));
};

/* nieuwe lijst */
$('kleuren').innerHTML = KLEUREN.map((k, i) => `<button type="button" data-kleur="${k}" style="background:${k}" class="${i ? '' : 'aan'}" aria-label="Kleur ${i + 1}"></button>`).join('');
$('kleuren').onclick = e => { const b = e.target.closest('[data-kleur]'); if (!b) return; nieuweKleur = b.dataset.kleur; $('kleuren').querySelectorAll('button').forEach(x => x.classList.toggle('aan', x === b)); };
$('nieuwelijst').onclick = () => { $('lijstform').naam.value = ''; $('lijstblad').showModal(); };
$('lijstblad').addEventListener('close', async () => {
  if ($('lijstblad').returnValue !== 'bewaar') return;
  const naam = $('lijstform').naam.value.trim(); if (!naam) return;
  let slug = naam.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'lijst';
  if (lijsten.some(l => l.slug === slug)) slug += '-' + Date.now().toString(36);
  if (await doe(sb.from('projecten').insert({ slug, naam, kleur: nieuweKleur, kijkt: true }))) { await laad(); kies(slug); }
});

/* ---------- gegevens ---------- */
async function laad() {
  const [p, t] = await Promise.all([
    sb.from('projecten').select('id,slug,naam,kleur').order('naam'),
    sb.from('taken').select('id,project_slug,titel,notitie,deadline,tijd,klaar,verwijderd,gemaakt'),
  ]);
  const ck = 'mtCache_' + (user && user.id);
  if (p.error || t.error) {
    let c = null; try { c = JSON.parse(localStorage.getItem(ck) || 'null'); } catch (e) {}
    if (c) { lijsten = c.lijsten; taken = c.taken; render(); info('Geen internet. Je ziet je taken van de laatste keer.'); }
    else info('Laden lukte niet. Heb je internet?');
    return;
  }
  lijsten = p.data; taken = t.data;
  if (!DEMO) try { localStorage.setItem(ck, JSON.stringify({ lijsten, taken })); } catch (e) {}
  if (!lijsten.length) {
    await sb.from('projecten').insert({ slug: 'herinneringen', naam: 'Algemeen', kleur: KLEUREN[0], kijkt: true });
    const r = await sb.from('projecten').select('id,slug,naam,kleur').order('naam'); lijsten = r.data || [];
  }
  for (const s of new Set(taken.map(x => x.project_slug))) if (!lijsten.some(l => l.slug === s)) lijsten.push({ slug: s, naam: s, kleur: KLEUREN[0] });
  render();
  meldSync();
}
let kanaal = null;
function luister() {
  if (kanaal) sb.removeChannel(kanaal);
  let t = null; const opnieuw = () => { clearTimeout(t); t = setTimeout(laad, 400); };
  kanaal = sb.channel('herinneringen-' + user.id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'taken', filter: 'user_id=eq.' + user.id }, opnieuw)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projecten', filter: 'user_id=eq.' + user.id }, opnieuw)
    .subscribe();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && user) laad(); });
setInterval(() => { if (user && !document.hidden) render(); }, 60000);


/* ---------- laatst gesynchroniseerd ---------- */
const UA = navigator.userAgent;
const apparaat = /iPhone|iPod/.test(UA) ? 'iPhone' : (/iPad/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) ? 'iPad' : /Android/.test(UA) ? 'telefoon' : /Mac/.test(navigator.platform || UA) ? 'Mac' : 'computer';
function tijdTekst(iso) { const x = new Date(iso), hm = pad(x.getHours()) + ':' + pad(x.getMinutes()), dg = dagStr(x); return dg === vandaag() ? hm : datumTekst(dg).toLowerCase() + ' om ' + hm; }
function toonSync(rows) {
  const ander = rows.filter(r => r.apparaat !== apparaat).sort((a, b) => a.laatst < b.laatst ? 1 : -1)[0];
  $('syncinfo').textContent = ander ? 'Laatst gesynchroniseerd met je ' + ander.apparaat + ' om ' + tijdTekst(ander.laatst) + '.' : 'Nog niet gesynchroniseerd met een ander apparaat.';
}
async function meldSync() {
  if (!user) return;
  if (DEMO) { toonSync([{ apparaat: apparaat === 'iPhone' ? 'Mac' : 'iPhone', laatst: new Date(Date.now() - 6 * 60000).toISOString() }]); return; }
  await sb.from('sync_status').upsert({ user_id: user.id, apparaat, laatst: new Date().toISOString() }, { onConflict: 'user_id,apparaat' });
  const { data } = await sb.from('sync_status').select('apparaat,laatst');
  toonSync(data || []);
}
setInterval(() => { if (user && !document.hidden) meldSync(); }, 60000);

/* ---------- meldingen ---------- */
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
let swReg = null;
async function startSW() {
  if (!('serviceWorker' in navigator)) return;
  try { swReg = await navigator.serviceWorker.register('sw.js'); } catch (e) { swReg = null; }
  await toonMeldknop();
}
async function toonMeldknop() {
  const knop = $('meldknop');
  if (!swReg || !('PushManager' in window) || !('Notification' in window)) {
    if (isIOS && !standalone()) { knop.hidden = false; knop.textContent = 'Meldingen: zet me eerst op je beginscherm'; knop.onclick = () => info('Tik in Safari op het deel-icoon en kies "Zet op beginscherm". Open de app daarna vanaf je beginscherm.'); }
    return;
  }
  let sub = null; try { sub = await swReg.pushManager.getSubscription(); } catch (e) {}
  if (sub && Notification.permission === 'granted') { knop.hidden = true; bewaarAbo(sub); return; }
  knop.hidden = false; knop.textContent = 'Meldingen aanzetten';
  knop.onclick = async () => {
    try {
      const p = await Notification.requestPermission();
      if (p !== 'granted') { info('Meldingen staan uit. Je kunt ze aanzetten in Instellingen → Meldingen.'); return; }
      const s = await swReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) });
      if (await bewaarAbo(s)) { knop.hidden = true; info('Meldingen staan aan. Je krijgt een melding op het moment dat een taak gepland is.'); }
    } catch (e) { info('Meldingen aanzetten lukte niet.'); }
  };
}
async function bewaarAbo(s) {
  const j = s.toJSON();
  if (!j.keys) return false;
  return doe(sb.from('push_abonnementen').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_id: user.id }, { onConflict: 'endpoint' }));
}


/* ---------- rondleiding met het poppetje ---------- */
const naamKort = () => (user && user.user_metadata && user.user_metadata.naam) || '';
function stappen() {
  const n = naamKort();
  return [
    { el: null, t: 'Hoi' + (n ? ' ' + n : '') + '!', z: 'Ik ben je takenmaatje. Ik laat je in een paar stapjes zien hoe alles werkt. Tik op Volgende.' },
    { el: () => $('eerst'), t: 'Eerst aan de beurt', z: 'Hier staat wat het eerst moet. Bovenaan staat wat het dringendst is. Is iets te laat, dan wordt de datum rood.' },
    { el: () => $('eerst').querySelector('.vinkknop'), t: 'Klaar? Tik op het rondje', z: 'Heb je iets gedaan? Tik op het rondje ervoor. Dan zet ik er een vinkje bij en gaat de taak naar Klaar.' },
    { el: () => $('eerst').querySelector('.tekst'), t: 'Taak veranderen', z: 'Tik op de naam van een taak om de datum, de tijd, de lijst of een notitie te veranderen. Daar kun je hem ook verwijderen.' },
    { el: () => $('nieuwthuis'), t: 'Nieuwe taak', z: 'Tik hier om een nieuwe taak te maken. Kies een tijd, dan krijg je op dat moment een melding.' },
    { el: () => document.querySelector('.chips'), t: 'Knopjes om te kiezen', z: 'Vandaag: wat vandaag moet. Gepland: alles met een datum. Alles: al je taken. Klaar: wat je al gedaan hebt.' },
    { el: () => $('lijsten'), t: 'Je lijsten', z: 'Hier staan je lijsten, bijvoorbeeld School of Thuis. Tik op een lijst om de taken erin te zien.' },
    { el: () => $('nieuwelijst'), t: 'Nieuwe lijst', z: 'Wil je een eigen lijst? Tik hier, kies een naam en een kleur.' },
    { el: () => $('meldknop').hidden ? null : $('meldknop'), t: 'Meldingen', z: 'Tik hier en daarna op Sta toe. Dan krijg je een seintje op het moment dat een taak gepland is.' },
    { el: () => $('syncinfo'), t: 'Wat betekent dit?', z: 'Hier zie je wanneer je laatst op je andere apparaat was. Staat er "Laatst gesynchroniseerd met je iPhone om 19:21"? Dan waren om 19:21 je taken op je iPhone en hier precies hetzelfde. Alles wat je daarna verandert, komt vanzelf op allebei.' },
    { el: () => $('syncinfo'), t: 'Alleen met internet', z: 'Synchroniseren gebeurt alleen als je internet hebt, via wifi of je mobiele data. Heb je even geen internet? Dan zie je je taken van de laatste keer. Veranderen kan pas weer als je internet hebt. Daarna wordt alles weer gelijk.' },
    { el: () => $('pop'), t: 'Klaar!', z: 'Zo werkt het. Wil je deze uitleg nog een keer zien? Tik dan op mij, of op Uitleg bekijken onderaan.' },
  ];
}
let tourStap = 0, tourLijst = [];
function toonStap() {
  const s = tourLijst[tourStap], el = s.el ? s.el() : null;
  $('tourtitel').textContent = s.t; $('tourzin').textContent = s.z;
  $('tourvolg').textContent = tourStap === tourLijst.length - 1 ? 'Begin' : 'Volgende';
  $('stippen').innerHTML = tourLijst.map((_, i) => '<i class="' + (i === tourStap ? 'aan' : '') + '"></i>').join('');
  const gat = $('gat'), kaart = $('tourkaart');
  if (!el || !el.getClientRects().length) { gat.className = 'gat leeg'; gat.removeAttribute('style'); kaart.style.top = ''; kaart.style.bottom = 'calc(24px + env(safe-area-inset-bottom))'; return; }
  el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  setTimeout(() => {
    const r = el.getBoundingClientRect(), m = 6;
    gat.className = 'gat'; gat.style.left = (r.left - m) + 'px'; gat.style.top = (r.top - m) + 'px'; gat.style.width = (r.width + 2 * m) + 'px'; gat.style.height = (r.height + 2 * m) + 'px';
    if (r.top + r.height / 2 > innerHeight / 2) { kaart.style.bottom = ''; kaart.style.top = 'calc(16px + env(safe-area-inset-top))'; }
    else { kaart.style.top = ''; kaart.style.bottom = 'calc(24px + env(safe-area-inset-bottom))'; }
  }, 350);
}
function startTour() {
  $('app').classList.remove('lijst-open');
  if (matchMedia('(min-width:760px)').matches) $('app').classList.add('lijst-open');
  tourLijst = stappen().filter(s => !s.el || s.el());
  tourStap = 0; $('tour').hidden = false; toonStap(); $('tourvolg').focus();
}
function stopTour() { $('tour').hidden = true; try { localStorage.setItem('mtTourGezien', '1'); } catch (e) {} }
$('tourvolg').onclick = () => { if (tourStap < tourLijst.length - 1) { tourStap++; toonStap(); } else stopTour(); };
$('tourskip').onclick = stopTour;
addEventListener('resize', () => { if (!$('tour').hidden) toonStap(); });
$('uitlegknop').onclick = startTour;
$('nieuwthuis').onclick = () => { huidige = huidige in { vandaag: 1, gepland: 1, alle: 1, voltooid: 1 } ? 'vandaag' : huidige; openBlad(null); };

/* ---------- inloggen ---------- */
function toonLogin() { $('login').hidden = false; $('app').hidden = true; }
function zetModus(nieuw) {
  aanmelden = nieuw;
  $('loginknop').textContent = nieuw ? 'Account maken' : 'Inloggen';
  $('wissel').textContent = nieuw ? 'Heb je al een account? Log in' : 'Nog geen account? Maak er een';
  $('loginsub').textContent = nieuw ? 'Kies een gebruikersnaam en een wachtwoord. Alleen jij ziet je taken.' : 'Log in met je gebruikersnaam en wachtwoord.';
  $('loginform').ww.autocomplete = nieuw ? 'new-password' : 'current-password';
}
// Supabase wil een e-mailadres; van de gebruikersnaam maken we een vast intern adres.
const sleutelNaam = n => n.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9._-]+/g, '');
const internMail = n => sleutelNaam(n) + '@gebruiker.mijntaken.example';
$('wissel').onclick = () => zetModus(!aanmelden);
$('loginform').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target; $('loginfout').textContent = '';
  const naam = f.gebruiker.value.trim(), password = f.ww.value;
  if (sleutelNaam(naam).length < 2) { $('loginfout').textContent = 'Kies een gebruikersnaam van minstens 2 letters of cijfers.'; return; }
  const email = internMail(naam);
  const r = aanmelden
    ? await sb.auth.signUp({ email, password, options: { data: { naam } } })
    : await sb.auth.signInWithPassword({ email, password });
  if (r.error) {
    const m = r.error.message || '';
    $('loginfout').textContent = /already|registered|exists/i.test(m) ? 'Deze gebruikersnaam is al bezet. Kies een andere, of log in.'
      : /invalid/i.test(m) ? 'Gebruikersnaam of wachtwoord klopt niet.'
      : /password/i.test(m) ? 'Kies een wachtwoord van minstens 6 tekens.' : m;
    return;
  }
  if (!r.data.session) $('loginfout').textContent = 'Account gemaakt, maar inloggen lukte nog niet. Probeer in te loggen.';
});
$('uitlog').onclick = async () => { await sb.auth.signOut(); };

let gestart = '';
async function start(sessie) {
  const id = sessie ? sessie.user.id : '';
  if (id === gestart && id) return; gestart = id;
  user = sessie ? sessie.user : null;
  if (!user) { toonLogin(); return; }
  $('login').hidden = true; $('app').hidden = false;
  if (matchMedia('(min-width:760px)').matches) $('app').classList.add('lijst-open');
  await laad();
  let gezien = false; try { gezien = localStorage.getItem('mtTourGezien') === '1'; } catch (e) {}
  if (DEMO || !gezien) setTimeout(startTour, 700);
  if (DEMO) { info('Dit is een voorbeeld. Niks wordt opgeslagen.'); return; } luister(); startSW();
}
if (!sb) { toonLogin(); $('loginfout').textContent = 'De app kan de server niet bereiken.'; return; }
sb.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') start(s); });
sb.auth.getSession().then(({ data }) => start(data.session));
})();
