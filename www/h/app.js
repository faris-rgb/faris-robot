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
    projecten: [{ id: 'p1', slug: 'algemeen', naam: 'Algemeen', kleur: '#3a4fc4' }, { id: 'p2', slug: 'school', naam: 'School', kleur: '#30d158', emoji: '📚' }, { id: 'p3', slug: 'thuis', naam: 'Thuis', kleur: '#ff9f0a', emoji: '🏠' }],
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
      insert(o) { const id = 'n' + Date.now(); db[t].push({ ...o, id, gemaakt: new Date().toISOString() }); const p = ok(); p.select = () => ({ single: () => Promise.resolve({ data: { id }, error: null }) }); return p; },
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
const emojiVan = slug => (lijsten.find(l => l.slug === slug) || {}).emoji || '';
const metEmoji = slug => (emojiVan(slug) ? emojiVan(slug) + ' ' : '') + naamVan(slug);
let sortKeuze = (() => { try { return localStorage.getItem('mtSort') || 'datum'; } catch (e) { return 'datum'; } })();
const SORTEER = {
  datum: sorteer,
  naam: (a, b) => String(a.titel).localeCompare(String(b.titel), 'nl'),
  nieuw: (a, b) => String(b.gemaakt || '').localeCompare(String(a.gemaakt || '')),
  lijst: (a, b) => naamVan(a.project_slug).localeCompare(naamVan(b.project_slug), 'nl') || sorteer(a, b),
};
const opVolgorde = r => r.slice().sort(SORTEER[sortKeuze] || sorteer);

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
  if (window.mijnMac && window.mijnMac.aantal) window.mijnMac.aantal(user ? sets.vandaag().length : 0);
  if (!user) return;
  for (const k of Object.keys(sets)) { const el = $('n-' + k); if (el) el.textContent = k === 'voltooid' ? '' : sets[k]().length; }
  document.querySelectorAll('.chip').forEach(b => b.classList.toggle('aan', b.dataset.lijst === huidige));
  $('lijsten').innerHTML = lijsten.map(l => {
    const n = open().filter(t => t.project_slug === l.slug).length;
    return `<li class="${l.slug === huidige ? 'aan' : ''}"><button data-lijst="${esc(l.slug)}">${l.emoji ? `<span class="bol emoji">${esc(l.emoji)}</span>` : `<span class="bol" style="background:${esc(l.kleur || KLEUREN[0])}">${LIJSTICOON}</span>`}<span class="naam">${esc(l.naam)}</span><span class="tel">${n}</span></button></li>`;
  }).join('');
  const e = sets.alle().slice(0, 6);
  $('eerst').innerHTML = e.map(t => regel(t, true)).join('') || `<li class="leeg"><img src="${POSE('aureool')}" alt="">Alles is klaar. Goed bezig!</li>`;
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
      ${toonLijst ? `<div class="lijstnaam">${esc(metEmoji(t.project_slug))}</div>` : ''}</div></li>`;
}

function renderLijst() {
  const isSlim = huidige in sets, c = isSlim ? kleuren[huidige] : kleurVan(huidige);
  $('hoofd').style.setProperty('--c', c);
  $('titel').textContent = isSlim ? titels[huidige] : metEmoji(huidige);
  $('lijstbewerk').hidden = isSlim;
  $('sorteer').value = sortKeuze;
  $('titel').style.color = c;
  $('nieuw').hidden = huidige === 'voltooid';
  let html = '';
  if (huidige === 'gepland') {
    const per = {};
    for (const t of sets.gepland()) (per[t.deadline] = per[t.deadline] || []).push(t);
    html = Object.keys(per).sort().map(d => `<li class="groep">${esc(datumTekst(d))}</li>` + opVolgorde(per[d]).map(t => regel(t, true)).join('')).join('');
  } else if (huidige === 'alle') {
    html = lijsten.map(l => { const r = sets.alle().filter(t => t.project_slug === l.slug); return r.length ? `<li class="groep" style="--c:${esc(l.kleur || KLEUREN[0])}">${esc((l.emoji ? l.emoji + ' ' : '') + l.naam)}</li>` + opVolgorde(r).map(t => regel(t, false)).join('') : ''; }).join('');
  } else if (isSlim) {
    html = (huidige === 'voltooid' ? sets.voltooid() : opVolgorde(sets[huidige]())).map(t => regel(t, true)).join('');
  } else {
    html = opVolgorde(open().filter(t => t.project_slug === huidige)).map(t => regel(t, false)).join('');
  }
  $('taken').innerHTML = html || `<li class="leeg"><img src="${POSE(huidige === 'voltooid' ? 'schouders' : 'aureool')}" alt="">${huidige === 'voltooid' ? 'Nog niks klaar' : 'Niks te doen hier'}</li>`;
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
function knipoog(root) { (root || document).querySelectorAll('.popwrap').forEach(w => { const k = w.querySelector('.knip'); [w, k].forEach(x => { if (!x) return; x.style.animation = 'none'; void x.offsetWidth; x.style.animation = ''; }); }); }
$('pop').onclick = () => { const w = $('pop').querySelector('.popwrap'); w.classList.remove('zwaait'); void w.offsetWidth; w.classList.add('zwaait'); knipoog($('pop')); };
setInterval(() => { if (!document.hidden && $('tour').hidden) knipoog($('pop')); }, 25000);

/* ---------- acties ---------- */
const info = t => { $('info').textContent = t; clearTimeout(info.t); if (t) info.t = setTimeout(() => { $('info').textContent = ''; }, 6000); };
async function doe(q) { const { error } = await q; if (error) info('Dat lukte niet: ' + error.message); return !error; }

/* ---------- terugdraaien (Cmd+Z) ---------- */
const stappen = [];
function onthoud(tabel, id, oud) { stappen.push({ tabel, id, oud }); if (stappen.length > 50) stappen.shift(); }
async function ongedaan() {
  const s = stappen.pop();
  if (!s) { info('Er is niks om terug te draaien.'); return; }
  const lijst = s.tabel === 'taken' ? taken : lijsten, x = lijst.find(r => r.id === s.id);
  if (x) Object.assign(x, s.oud);
  render(); if (typeof renderLijst === 'function' && !(huidige in sets)) renderLijst();
  if (await doe(sb.from(s.tabel).update(s.oud).eq('id', s.id))) toast('Teruggedraaid', 'schouders');
  if (!x) laad();
}
function cmdZ() {
  const el = document.activeElement;
  if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) { document.execCommand('undo'); return; }
  if (document.querySelector('dialog[open]') || !$('tour').hidden || !user) return;
  ongedaan();
}
if (window.mijnMac && window.mijnMac.opCmdZ) window.mijnMac.opCmdZ(cmdZ);
else document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
    const el = document.activeElement;
    if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
    e.preventDefault(); cmdZ();
  }
});

async function klikTaak(e) {
  const v = e.target.closest('[data-vink]');
  if (v) {
    const t = taken.find(x => x.id === v.dataset.vink); if (!t) return;
    const nieuw = !t.klaar; onthoud('taken', t.id, { klaar: !nieuw }); t.klaar = nieuw; v.closest('li').classList.toggle('klaar', nieuw);
    if (nieuw) toast(PRIJS[Math.floor(Math.random() * PRIJS.length)], Math.random() < .5 ? 'sterren' : 'juichen');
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
  if (bewerk) { onthoud('taken', bewerk.id, { titel: bewerk.titel, notitie: bewerk.notitie ?? null, deadline: bewerk.deadline ?? null, tijd: bewerk.tijd ?? null, project_slug: bewerk.project_slug }); Object.assign(bewerk, velden); render(); await doe(sb.from('taken').update(velden).eq('id', bewerk.id)); }
  else { const r = await sb.from('taken').insert({ ...velden, klaar: false, verwijderd: false, bron: "Mijn to-do's-app" }).select('id').single(); if (r.error) info('Dat lukte niet: ' + r.error.message); else { onthoud('taken', r.data.id, { verwijderd: true }); toast('Staat erop!', 'idee'); } await laad(); }
});
$('bladform').addEventListener('submit', e => { if (e.submitter && e.submitter.value === 'bewaar' && !$('bladform').titel.value.trim()) { e.preventDefault(); } });
$('verwijder').onclick = async () => {
  if (!bewerk) return; const t = bewerk; $('blad').close('annuleer');
  onthoud('taken', t.id, { verwijderd: false }); t.verwijderd = true; render(); await doe(sb.from('taken').update({ verwijderd: true }).eq('id', t.id));
};

/* nieuwe lijst */
$('kleuren').innerHTML = KLEUREN.map((k, i) => `<button type="button" data-kleur="${k}" style="background:${k}" class="${i ? '' : 'aan'}" aria-label="Kleur ${i + 1}"></button>`).join('');
$('kleuren').onclick = e => { const b = e.target.closest('[data-kleur]'); if (!b) return; nieuweKleur = b.dataset.kleur; $('kleuren').querySelectorAll('button').forEach(x => x.classList.toggle('aan', x === b)); };
const EMOJIS = ['', '📚', '🏠', '🛒', '⚽', '🎮', '🎨', '💼', '❤️', '⭐', '🕌', '✈️', '🎂', '🐱', '🎵', '🧹'];
let bewerkLijst = null;
$('emojis').innerHTML = EMOJIS.map(e => `<button type="button" data-emoji="${e}" aria-label="${e ? 'Emoji ' + e : 'Geen emoji'}">${e || '—'}</button>`).join('');
const zetEmojiKnop = v => $('emojis').querySelectorAll('button').forEach(b => b.classList.toggle('aan', b.dataset.emoji === v));
$('emojis').onclick = e => { const b = e.target.closest('[data-emoji]'); if (!b) return; $('lijstform').emoji.value = b.dataset.emoji; zetEmojiKnop(b.dataset.emoji); };
$('lijstform').emoji.addEventListener('input', e => zetEmojiKnop(e.target.value.trim()));
const zetKleurKnop = k => { nieuweKleur = k; $('kleuren').querySelectorAll('button').forEach(x => x.classList.toggle('aan', x.dataset.kleur === k)); };
function openLijstBlad(l) {
  bewerkLijst = l || null; const f = $('lijstform');
  $('lijsttitel').textContent = l ? 'Lijst bewerken' : 'Nieuwe lijst';
  f.naam.value = l ? l.naam : ''; f.emoji.value = l ? (l.emoji || '') : '';
  zetEmojiKnop(f.emoji.value); zetKleurKnop(l ? (l.kleur || KLEUREN[0]) : KLEUREN[0]);
  $('lijstblad').showModal();
}
$('nieuwelijst').onclick = () => openLijstBlad(null);
$('lijstbewerk').onclick = () => { const l = lijsten.find(x => x.slug === huidige); if (l) openLijstBlad(l); };
$('sorteer').onchange = e => { sortKeuze = e.target.value; try { localStorage.setItem('mtSort', sortKeuze); } catch (x) {} renderLijst(); };
$('lijstblad').addEventListener('close', async () => {
  if ($('lijstblad').returnValue !== 'bewaar') return;
  const f = $('lijstform'), naam = f.naam.value.trim(), emoji = f.emoji.value.trim().slice(0, 8) || null; if (!naam) return;
  if (bewerkLijst) {
    onthoud('projecten', bewerkLijst.id, { naam: bewerkLijst.naam, emoji: bewerkLijst.emoji ?? null, kleur: bewerkLijst.kleur ?? null });
    if (await doe(sb.from('projecten').update({ naam, emoji, kleur: nieuweKleur }).eq('id', bewerkLijst.id))) { await laad(); }
    return;
  }
  let slug = naam.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'lijst';
  if (lijsten.some(l => l.slug === slug)) slug += '-' + Date.now().toString(36);
  if (await doe(sb.from('projecten').insert({ slug, naam, emoji, kleur: nieuweKleur, kijkt: true }))) { await laad(); kies(slug); toast('Nieuwe lijst gemaakt!', 'lijst'); }
});

/* ---------- gegevens ---------- */
async function laad() {
  const [p, t] = await Promise.all([
    sb.from('projecten').select('id,slug,naam,kleur,emoji').order('naam'),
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
    const r = await sb.from('projecten').select('id,slug,naam,kleur,emoji').order('naam'); lijsten = r.data || [];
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
// Mac-app: geen pushserver nodig, de app geeft zelf een melding op de geplande tijd (zolang hij aan staat).
const MAC = !!window.mijnMac;
function meldAan(knop, aan) { knop.hidden = false; knop.disabled = aan; knop.textContent = aan ? 'Meldingen staan aan ✓' : 'Meldingen aanzetten'; }
function startMacMeldingen() {
  if (startMacMeldingen.bezig) { meldAan($('meldknop'), localStorage.getItem('mtMacMeld') === '1'); return; } startMacMeldingen.bezig = true;
  const knop = $('meldknop'), aan = () => localStorage.getItem('mtMacMeld') === '1';
  const zet = () => meldAan(knop, aan());
  zet();
  knop.onclick = async () => {
    const p = await Notification.requestPermission();
    if (p !== 'granted') { info('Meldingen staan uit. Zet ze aan in Systeeminstellingen → Berichtgeving → Mijn to-do\'s.'); return; }
    localStorage.setItem('mtMacMeld', '1'); zet(); toast('Meldingen staan aan!', 'hart');
    info('Meldingen staan aan. Je krijgt een melding op het moment dat een taak gepland is, zolang de app aan staat. Sluit je het venster, dan blijft hij aan. Helemaal stoppen doe je met Cmd+Q.');
  };
  let gemeld = {}; try { gemeld = JSON.parse(localStorage.getItem('mtMacGemeld') || '{}'); } catch (e) {}
  setInterval(() => {
    if (!aan() || !user) return;
    const nu = Date.now();
    for (const t of taken) {
      if (t.klaar || t.verwijderd || !t.deadline || !t.tijd) continue;
      const wanneer = new Date(t.deadline + 'T' + tijd5(t.tijd) + ':00').getTime(), sleutel = t.id + '@' + t.deadline + ' ' + tijd5(t.tijd);
      if (wanneer <= nu && wanneer > nu - 5 * 60000 && !gemeld[sleutel]) {
        gemeld[sleutel] = nu;
        const n = new Notification('Herinnering', { body: t.titel + ' (nu, ' + tijd5(t.tijd) + ')', icon: 'icon-192.png' });
        n.onclick = () => window.mijnMac.toon();
      }
    }
    for (const k in gemeld) if (gemeld[k] < nu - 2 * 86400000) delete gemeld[k];
    localStorage.setItem('mtMacGemeld', JSON.stringify(gemeld));
  }, 20000);
}
async function startSW() {
  if (MAC) { startMacMeldingen(); return; }
  if (!('serviceWorker' in navigator)) return;
  try { swReg = await navigator.serviceWorker.register('sw.js'); } catch (e) { swReg = null; }
  await toonMeldknop();
}
async function toonMeldknop() {
  const knop = $('meldknop');
  if (!swReg || !('PushManager' in window) || !('Notification' in window)) {
    if (isIOS && !standalone()) { knop.hidden = false; knop.textContent = 'Meldingen: zet me eerst op je beginscherm'; knop.onclick = () => info('Tik in je browser op het deel-icoon en kies "Zet op beginscherm". Open de app daarna vanaf je beginscherm.'); }
    return;
  }
  let sub = null; try { sub = await swReg.pushManager.getSubscription(); } catch (e) {}
  if (sub && Notification.permission === 'granted') { meldAan(knop, true); bewaarAbo(sub); return; }
  meldAan(knop, false);
  knop.onclick = async () => {
    try {
      const p = await Notification.requestPermission();
      if (p !== 'granted') { info('Meldingen staan uit. Je kunt ze aanzetten in Instellingen → Meldingen.'); return; }
      const s = await swReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) });
      if (await bewaarAbo(s)) { meldAan(knop, true); toast('Meldingen staan aan!', 'hart'); info('Meldingen staan aan. Je krijgt een melding op het moment dat een taak gepland is.'); }
    } catch (e) { info('Meldingen aanzetten lukte niet.'); }
  };
}
async function bewaarAbo(s) {
  const j = s.toJSON();
  if (!j.keys) return false;
  return doe(sb.from('push_abonnementen').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_id: user.id }, { onConflict: 'endpoint' }));
}


/* ---------- poses ---------- */
const POSE = n => 'poses/' + n + '.png';
function zetTourPose(n) { $('tourpopimg').src = n ? POSE(n) : 'poppetje.png'; $('tourknip').hidden = !!n; }
function toast(tekst, pose) { const t = $('toast'); $('toasttekst').textContent = tekst; $('toastimg').src = POSE(pose); t.hidden = true; void t.offsetWidth; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 1900); }
const PRIJS = ['Goed gedaan!', 'Top!', 'Super!', 'Lekker bezig!', 'Yes, klaar!'];

/* ---------- uitleg door het poppetje: pas als je ergens voor het eerst op tikt ---------- */
const meta = () => (user && user.user_metadata) || {};
const maatje = () => meta().maatje || 'je maatje';
let demoMeta = { tips: [] };
const gezienTips = () => DEMO ? demoMeta.tips : (meta().tips || []);
async function bewaarMeta(data) {
  if (DEMO) { Object.assign(demoMeta, data); if (data.maatje) user.user_metadata.maatje = data.maatje; return; }
  const r = await sb.auth.updateUser({ data }); if (!r.error && r.data && r.data.user) user = r.data.user;
}
const TIPS = [
  { k: 'pop', sel: '#pop', t: () => 'Dat ben ik, ' + maatje() + '!', z: () => 'Ik help je met je taken. Als je op me klikt, zwaai ik naar je.' },
  { k: 'nieuw', sel: '#nieuwthuis, #nieuw', t: () => 'Nieuwe taak', z: () => 'Hier maak je een nieuwe taak. Geef hem een naam. Kies je ook een datum en een tijd? Dan krijg je precies op dat moment een melding.' },
  { k: 'vink', sel: '.vinkknop', t: () => 'Afvinken', z: () => 'Heb je iets gedaan? Tik op het rondje. Dan komt er een vinkje en gaat de taak naar Klaar. Per ongeluk? Bij Klaar tik je hem weer terug.' },
  { k: 'open', sel: '[data-open]', t: () => 'Taak bekijken', z: () => 'Hier zie je alles van een taak. Je kunt de naam, de datum, de tijd, de lijst en een notitie veranderen, of de taak verwijderen.' },
  { k: 'chip', sel: '.chip', t: () => 'Knopjes om te kiezen', z: () => 'Vandaag: wat vandaag moet. Gepland: alles met een datum. Alles: al je taken. Klaar: wat je al gedaan hebt.' },
  { k: 'lijst', sel: '.lijsten button', t: () => 'Je lijsten', z: () => 'Tik op een lijst om alleen de taken van die lijst te zien. Bovenaan kun je de lijst bewerken.' },
  { k: 'nieuwelijst', sel: '#nieuwelijst', t: () => 'Nieuwe lijst', z: () => 'Maak een eigen lijst, bijvoorbeeld School of Thuis. Geef hem een naam, een kleur en als je wilt een emoji.' },
  { k: 'bewerk', sel: '#lijstbewerk', t: () => 'Lijst bewerken', z: () => 'Hier verander je de naam, de kleur of de emoji van deze lijst.' },
  { k: 'sorteer', sel: '#sorteer', t: () => 'Sorteren', z: () => 'Kies hoe je taken op volgorde staan: op datum (wat het eerst moet bovenaan), op naam, nieuwste eerst, of per lijst.' },
  { k: 'meld', sel: '#meldknop', t: () => 'Meldingen', z: () => 'Tik hierna op Sta toe. Dan geef ik je een seintje op het moment dat een taak gepland staat.' },
  { k: 'sync', sel: '#syncinfo', t: () => 'Wat betekent dit?', z: () => 'Staat er "Laatst gesynchroniseerd met je iPhone om 19:21"? Dan waren om 19:21 je taken op je iPhone en hier precies hetzelfde. Dat gebeurt alleen als je internet hebt, via wifi of mobiele data. Zonder internet zie je je taken van de laatste keer, maar veranderen kan pas weer met internet.' },
];
let tipBezig = null, tipVerder = null;
function plaatsKaart(el) {
  const gat = $('gat'), kaart = $('tourkaart');
  if (!el || !el.getClientRects().length) { gat.className = 'gat leeg'; gat.removeAttribute('style'); kaart.style.top = ''; kaart.style.bottom = 'calc(24px + env(safe-area-inset-bottom))'; return; }
  const r = el.getBoundingClientRect(), m = 6;
  gat.className = 'gat'; gat.style.left = (r.left - m) + 'px'; gat.style.top = (r.top - m) + 'px'; gat.style.width = (r.width + 2 * m) + 'px'; gat.style.height = (r.height + 2 * m) + 'px';
  if (r.top + r.height / 2 > innerHeight / 2) { kaart.style.bottom = ''; kaart.style.top = 'calc(16px + env(safe-area-inset-top))'; }
  else { kaart.style.top = ''; kaart.style.bottom = 'calc(24px + env(safe-area-inset-bottom))'; }
}
function toonKaart(titel, zin, el, knop, naVerder, pose) {
  zetTourPose(pose || null); // de zwaaiende is altijd de uitlegger
  $('tourtitel').textContent = titel; $('tourzin').textContent = zin; $('tourvolg').textContent = knop || 'Oké';
  $('maatjeform').hidden = true; $('tourvolg').disabled = false; $('tourskip').hidden = true;
  $('tour').hidden = false; tipVerder = naVerder; $('tourvolg').focus();
  if (el && el.getClientRects().length) { plaatsKaart(null); el.scrollIntoView({ block: 'center' }); setTimeout(() => plaatsKaart(el), 120); } else plaatsKaart(null);
}
$('tourvolg').onclick = () => { const f = tipVerder; tipVerder = null; $('tour').hidden = true; tipBezig = null; if (f) f(); };
$('tourskip').onclick = () => { $('maatjeinput').value = ''; $('tourvolg').disabled = false; $('tourvolg').click(); };
addEventListener('resize', () => { if (!$('tour').hidden && tipBezig) plaatsKaart(tipBezig); });
document.addEventListener('click', e => {
  if (!user || !$('tour').hidden || !$('login').hidden) return;
  for (const tip of TIPS) {
    const el = e.target.closest(tip.sel);
    if (!el || gezienTips().includes(tip.k)) continue;
    e.preventDefault(); e.stopPropagation();
    tipBezig = el;
    toonKaart(tip.t(), tip.z(), el, 'Oké', async () => {
      await bewaarMeta({ tips: [...gezienTips(), tip.k] });
      if (tip.k === 'sorteer') { el.focus(); try { el.showPicker && el.showPicker(); } catch (x) {} }
      else if (tip.k !== 'sync') el.click();
    });
    return;
  }
}, true);
// eerste keer: naam voor het poppetje, en uitleggen hoe de uitleg werkt
function welkom() {
  if (!$('pukpagina').hidden) { setTimeout(welkom, 800); return; }
  if (meta().maatje && !DEMO) return;
  $('tourtitel').textContent = 'Hoi' + (meta().naam ? ' ' + meta().naam : '') + '! Ik ben je nieuwe takenmaatje.';
  $('tourzin').textContent = 'Ik heb nog geen naam. Hoe wil je mij noemen?';
  zetTourPose(null); $('maatjeform').hidden = false; $('maatjeinput').value = ''; $('tourvolg').textContent = 'Verder'; $('tourvolg').disabled = true;
  $('tour').hidden = false; plaatsKaart(null); setTimeout(() => $('maatjeinput').focus(), 100);
  tipVerder = async () => {
    const n = $('maatjeinput').value.trim().slice(0, 20) || 'Maatje';
    await bewaarMeta({ maatje: n }); toonMaatje();
    // Stap 2: hoe mag ik jou noemen? (overslaan mag)
    $('tourtitel').textContent = 'Leuk, vanaf nu heet ik ' + n + '!';
    $('tourzin').textContent = 'Ik noem jou nu ' + (meta().naam || 'nog niks') + '. Wil je dat ik je anders noem? Typ het hieronder. Anders kun je dit overslaan.';
    $('maatjeinput').value = ''; $('maatjeinput').placeholder = 'Hoe mag ik je noemen?'; $('maatjeform').hidden = false;
    $('tourvolg').textContent = 'Opslaan'; $('tourvolg').disabled = true; $('tourskip').hidden = false;
    $('tour').hidden = false; plaatsKaart(null); setTimeout(() => $('maatjeinput').focus(), 100);
    tipVerder = async () => {
      const nieuw = $('maatjeinput').value.trim().slice(0, 30);
      $('maatjeinput').placeholder = 'Typ een naam voor mij';
      await bewaarMeta(nieuw ? { naam: nieuw, tips: [...(meta().tips || []), 'pop'] } : { tips: [...(meta().tips || []), 'pop'] });
      // Stap 3: dat ben ik
      toonKaart('Dat ben ik!', 'Hier zie je mij altijd. Als je op me klikt, zwaai ik naar je.', $('pop'), 'Leuk!', () =>
        toonKaart((nieuw ? 'Oké ' + nieuw + '! ' : '') + 'Ik leg niet alles in één keer uit', 'Tik je voor het eerst op iets, bijvoorbeeld op de knop Nieuwe taak? Dan vertel ik je eerst wat het doet. Daarna werkt het knopje gewoon.', null, 'Oké, begrijp ik'));
    };
  };
}
$('maatjeinput').addEventListener('input', () => { $('tourvolg').disabled = !$('maatjeinput').value.trim(); });
$('maatjeform').addEventListener('submit', e => { e.preventDefault(); if ($('maatjeinput').value.trim()) $('tourvolg').click(); });
function toonMaatje() { $('maatjenaam').textContent = meta().maatje || ''; }
$('uitlegknop').onclick = async () => { await bewaarMeta({ tips: [] }); toonKaart('Ik leg alles opnieuw uit', 'Tik ergens op, dan vertel ik je eerst wat het doet.', null, 'Oké'); };
$('nieuwthuis').onclick = () => { if (huidige in sets) huidige = 'vandaag'; openBlad(null); };

/* ---------- inloggen ---------- */
function toonLogin() { $('login').hidden = false; $('app').hidden = true; }
// Modi: 'in' inloggen, 'nieuw' account maken, 'herstel' nieuw wachtwoord kiezen na een goede PUK-code.
let modus = 'in', pukVan = null; // pukVan = { email, puk } zolang je een nieuw wachtwoord kiest
const lijktPuk = w => /^\s*\d{4}[\s-]?\d{4}[\s-]?\d{4}\s*$/.test(w);
async function pukServer(body) {
  const r = await fetch(cfg.supabaseUrl + '/functions/v1/puk-herstel', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseKey }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
}
function toonPuk(code, uitleg) {
  $('pukcode').textContent = code; $('pukuitleg').textContent = uitleg; $('pukblad').showModal();
}
let pukNieuw = '', pukWacht = false; // pukWacht: na aanmelden eerst de PUK-pagina, pas daarna de app
function toonPukPagina(code) {
  pukNieuw = code; $('pukcodenieuw').textContent = code; $('pukkopienieuw').textContent = 'Kopieer de code';
  $('login').hidden = true; $('app').hidden = true; $('pukpagina').hidden = false;
  // pas na 10 seconden verder, zodat je echt tijd hebt om de code te bewaren
  const k = $('pukverder'); let n = 10; k.disabled = true;
  const tik = () => { if (n > 0) { k.textContent = 'Bewaar je code… nog ' + n + ' seconden'; n--; setTimeout(tik, 1000); } else { k.disabled = false; k.textContent = 'Ik heb hem bewaard, ga verder'; k.focus(); } };
  tik();
}
$('pukverder').onclick = async () => { pukWacht = false; $('pukpagina').hidden = true; if (DEMO) { $('app').hidden = false; return; } start((await sb.auth.getSession()).data.session); };
function zetModus(m) {
  modus = m; aanmelden = m === 'nieuw';
  const f = $('loginform'), T = {
    in: ['Inloggen', 'Log in met je e-mailadres en wachtwoord.'],
    nieuw: ['Account maken', 'Kies een gebruikersnaam, vul je e-mailadres in en kies een wachtwoord. Alleen jij ziet je taken.'],
    herstel: ['Wachtwoord opslaan', 'Je PUK-code klopt! Kies een nieuw wachtwoord. Al je taken blijven gewoon bewaard.'],
  }[m];
  $('loginknop').textContent = T[0]; $('loginsub').textContent = T[1];
  $('veldnaam').hidden = $('hint1').hidden = m !== 'nieuw'; f.gebruiker.required = m === 'nieuw';
  $('veldmail').hidden = m === 'herstel'; f.email.required = m !== 'herstel';
  $('veldww').firstChild.textContent = m === 'herstel' ? 'Nieuw wachtwoord' : 'Wachtwoord';
  f.ww.autocomplete = m === 'in' ? 'current-password' : 'new-password'; if (m === 'herstel') f.ww.value = '';
  $('hintww').hidden = m !== 'nieuw';
  $('hint2').hidden = m === 'herstel';
  $('vergeten').hidden = m !== 'in';
  $('wissel').textContent = m === 'in' ? 'Nog geen account? Maak er een' : m === 'nieuw' ? 'Heb je al een account? Log in' : 'Terug naar inloggen';
  $('loginfout').textContent = ''; $('logingoed').textContent = '';
}
$('wissel').onclick = () => { pukVan = null; zetModus(modus === 'in' ? 'nieuw' : 'in'); };
$('vergeten').onclick = () => { $('logingoed').textContent = 'Typ je e-mailadres en daarna je PUK-code (zoals 1234-5678-9012) in het vak Wachtwoord. Klik dan op Inloggen.'; $('loginform').ww.focus(); };
$('pukok').onclick = () => $('pukblad').close();
$('pukkopienieuw').onclick = async () => { try { await navigator.clipboard.writeText(pukNieuw); $('pukkopienieuw').textContent = 'Gekopieerd ✓'; } catch (e) { $('pukkopienieuw').textContent = 'Kopiëren lukte niet, schrijf hem op'; } };
$('pukkopie').onclick = async () => { try { await navigator.clipboard.writeText($('pukcode').textContent); $('pukkopie').textContent = 'Gekopieerd ✓'; } catch (e) {} };
$('nieuwepuk').onclick = async () => {
  if (!confirm('Een nieuwe PUK-code maken? Je oude PUK-code werkt dan niet meer.')) return;
  const r = await sb.rpc('maak_puk'); if (r.error) return info('Dat lukte niet: ' + r.error.message);
  toonPuk(r.data, 'Dit is je nieuwe PUK-code. Je oude werkt niet meer.');
};
$('loginform').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target; $('loginfout').textContent = ''; $('logingoed').textContent = '';
  const email = f.email.value.trim().toLowerCase(), password = f.ww.value, naam = f.gebruiker.value.trim();
  const fout = t => { $('loginfout').textContent = t; };
  if (modus === 'herstel') {
    if (password.length < 6) return fout('Kies een wachtwoord van minstens 6 tekens.');
    const r = await pukServer({ ...pukVan, wachtwoord: password });
    if (!r.ok) return fout(r.status === 429 ? 'Te vaak geprobeerd. Wacht een uur en probeer het opnieuw.' : 'Dat lukte niet. Probeer het opnieuw.');
    const mail = pukVan.email; pukVan = null; zetModus('in');
    const s2 = await sb.auth.signInWithPassword({ email: mail, password });
    if (s2.error) return fout('Je wachtwoord is veranderd. Log nu in met je nieuwe wachtwoord.');
    if (r.puk) toonPuk(r.puk, 'Je oude PUK-code is gebruikt. Dit is je nieuwe: bewaar hem goed.');
    return;
  }
  if (modus === 'nieuw' && naam.length < 2) return fout('Kies een gebruikersnaam van minstens 2 tekens.');
  if (modus === 'nieuw') pukWacht = true;
  const r = modus === 'nieuw'
    ? await sb.auth.signUp({ email, password, options: { data: { naam } } })
    : await sb.auth.signInWithPassword({ email, password });
  if (r.error) {
    pukWacht = false;
    const m = r.error.message || '';
    if (modus === 'in' && lijktPuk(password) && /invalid login|credentials/i.test(m)) {
      const c = await pukServer({ email, puk: password });
      if (c.ok) { pukVan = { email, puk: password }; zetModus('herstel'); f.ww.focus(); return; }
      if (c.status === 429) return fout('Te vaak geprobeerd. Wacht een uur en probeer het opnieuw.');
    }
    return fout(/already|registered|exists/i.test(m) ? 'Er is al een account met dit e-mailadres. Log in.'
      : /invalid login|credentials/i.test(m) ? 'E-mailadres, wachtwoord of PUK-code klopt niet.'
      : /invalid/i.test(m) && /email/i.test(m) ? 'Dit e-mailadres klopt niet. Kijk of je het goed hebt getypt.'
      : /password/i.test(m) ? 'Kies een wachtwoord van minstens 6 tekens.' : m);
  }
  if (!r.data.session) { pukWacht = false; return fout('Account gemaakt, maar inloggen lukte nog niet. Probeer in te loggen.'); }
  if (modus === 'nieuw') {
    const p = await sb.rpc('maak_puk'); // de server maakt voor elke gebruiker een eigen, willekeurige code
    if (p.error) { pukWacht = false; info('Je PUK-code maken lukte niet. Maak er een via Instellingen → Nieuwe PUK-code maken.'); start(r.data.session); return; }
    toonPukPagina(p.data);
  }
});
$('uitlog').onclick = async () => { await sb.auth.signOut(); };

let gestart = '';
async function start(sessie) {
  const id = sessie ? sessie.user.id : '';
  if (id === gestart && id) return; gestart = id;
  user = sessie ? sessie.user : null;
  if (pukWacht && user) { gestart = ''; return; } // eerst de PUK-pagina
  if (!user) { toonLogin(); return; }
  $('login').hidden = true; $('app').hidden = false;
  if (matchMedia('(min-width:760px)').matches) $('app').classList.add('lijst-open');
  await laad();
  toonMaatje(); setTimeout(welkom, 600);
  if (DEMO) { info('Dit is een voorbeeld. Niks wordt opgeslagen.'); if (/[?&]puk\b/.test(location.search)) toonPukPagina('4821-9930-1275'); return; } luister(); startSW();
}
if (!sb) { toonLogin(); $('loginfout').textContent = 'De app kan de server niet bereiken.'; return; }
sb.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') start(s); });
sb.auth.getSession().then(({ data }) => start(data.session));
})();
