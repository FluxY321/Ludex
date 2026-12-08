/* Interface de Ludex : navigation, classement, fiche jeu (guides, avis, forum) et gestion des jeux.
 * Toutes les données viennent de l'API (voir api.js). Le navigateur ne garde que le pseudo
 * choisi par l'utilisateur, pour pré-remplir les formulaires.
 */
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf = new Intl.NumberFormat('fr-FR');
const pct = v => v == null ? '—' : (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(1).replace('.', ',') + ' %';
const cls = v => v == null ? '' : v >= 0 ? 'up' : 'down';
const CATS = {debuter: 'Débuter', quetes: 'Quêtes', astuces: 'Astuces', builds: 'Builds'};
const S = {games: [], stats: null, status: null, q: '', genre: '', sort: 'players', game: null, tab: 'guides', range: '24H', view: null, edit: null, rating: 0};

/* ---------- Utilitaires ---------- */
const pseudo = () => localStorage.getItem('ludex_pseudo') || '';
const mine = author => pseudo() && author.toLowerCase() === pseudo().toLowerCase();
let tt; function toast(m){ document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.textContent = m; document.body.append(d); clearTimeout(tt); tt = setTimeout(() => d.remove(), 2600); }
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'à l\'instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
const hashStr = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const initials = n => n.replace(/[^A-Za-z0-9À-ÿ ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const tile = (g, big) => { const h = hashStr(g.name) % 360; return `<span class="tile${big ? ' big' : ''}" style="background:linear-gradient(135deg,hsl(${h} 70% 48%),hsl(${(h + 40) % 360} 65% 28%))">${esc(initials(g.name))}</span>`; };
const stars = r => '★'.repeat(Math.round(r)) + '☆'.repeat(5 - Math.round(r));
function spark(vals, w = 120, h = 34){
  if (!vals || vals.length < 2) return '';
  const mn = Math.min(...vals), mx = Math.max(...vals), r = mx - mn || 1, up = vals[vals.length - 1] >= vals[0];
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${vals.map((v, i) => `${(i / (vals.length - 1) * w).toFixed(1)},${(h - 2 - (v - mn) / r * (h - 4)).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--${up ? 'up' : 'down'})" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
}
/* Texte d'un guide : "## Titre" devient une section, "1. " ou "- " une liste */
function richText(src){
  const out = []; let list = null;
  const flush = () => { if (list) { out.push(`<${list.t}>${list.items.map(i => `<li>${esc(i)}</li>`).join('')}</${list.t}>`); list = null; } };
  for (const raw of src.split('\n')) {
    const l = raw.trim();
    if (!l) { flush(); continue; }
    if (l.startsWith('## ')) { flush(); out.push(`<h3>${esc(l.slice(3))}</h3>`); continue; }
    const m = l.match(/^(\d+\.|-)\s+(.*)$/);
    if (m) { const t = m[1] === '-' ? 'ul' : 'ol'; if (!list || list.t !== t) { flush(); list = {t, items: []}; } list.items.push(m[2]); continue; }
    flush(); out.push(`<p>${esc(l)}</p>`);
  }
  flush(); return out.join('');
}

/* ---------- Pseudo ---------- */
function renderMe(){ $('#me').textContent = pseudo() ? `Pseudo : ${pseudo()}` : 'Choisir un pseudo'; }
function askPseudo(){
  return new Promise(resolve => {
    $('#layer').innerHTML = `<div class="ov" data-close="1"><form class="panel" id="pform"><h2 style="font-size:24px">Ton pseudo</h2><p class="note">Il signe tes avis, messages, guides et calibrages. Seul l'auteur peut ensuite modifier ou supprimer son contenu.</p><input name="p" maxlength="30" value="${esc(pseudo())}" required minlength="2" autocomplete="nickname"><div style="display:flex;gap:10px;margin-top:14px"><button class="btn acc" type="submit">Valider</button><button class="btn soft" type="button" data-close="1">Annuler</button></div></form></div>`;
    $('#pform input').focus();
    $('#pform').onsubmit = e => { e.preventDefault(); const v = e.target.p.value.trim(); if (v.length < 2) return; localStorage.setItem('ludex_pseudo', v); $('#layer').innerHTML = ''; renderMe(); resolve(v); };
    $('#layer').onclick = e => { const c = e.target.closest('[data-close]'); if (c && (e.target === c || e.target.matches('button[data-close]'))) { $('#layer').innerHTML = ''; resolve(null); } };
  });
}
const needPseudo = async () => pseudo() || await askPseudo();

/* ---------- Navigation (#classement, #jeu-12, #senslab, #gestion) ---------- */
function route(){
  const h = location.hash.slice(1) || 'classement';
  const m = h.match(/^jeu-(\d+)$/);
  return m ? {page: 'jeu', id: +m[1]} : {page: ['classement', 'senslab', 'gestion'].includes(h) ? h : 'classement'};
}
async function navigate(){
  const r = route();
  if (r.page !== 'senslab') SensLab.stop();
  document.querySelectorAll('#tabs a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + (r.page === 'jeu' ? 'classement' : r.page) ? 'page' : 'false'));
  try {
    if (r.page === 'classement') await showRanking();
    if (r.page === 'jeu') await showGame(r.id);
    if (r.page === 'senslab') SensLab.render();
    if (r.page === 'gestion') await showAdmin();
  } catch (e) { $('#main').innerHTML = `<div class="empty"><b>Le serveur ne répond pas.</b> Vérifie que le backend est lancé (<code>python app.py</code>).<p class="err">${esc(e.message)}</p></div>`; }
}

/* ---------- Classement ---------- */
async function loadRanking(){ [S.games, S.stats, S.status] = await Promise.all([api.games(), api.stats(), api.status()]); }
async function showRanking(){ await loadRanking(); renderRanking(); }
function demoBanner(){
  return S.stats?.source === 'demo' ? `<div class="banner"><b>Données de démonstration.</b> Steam ne répond pas depuis ce serveur : les chiffres affichés sont simulés. Les vrais nombres de joueurs s'afficheront dès que Steam sera joignable (synchronisation toutes les 10 minutes).</div>` : '';
}
function renderRanking(){
  const st = S.stats, maxG = st.genres[0]?.players || 1;
  const genres = [...new Set(S.games.flatMap(g => g.genres))].sort((a, b) => a.localeCompare(b, 'fr'));
  const q = S.q.trim().toLowerCase();
  let L = S.games.filter(g => (!q || g.name.toLowerCase().includes(q) || g.studio.toLowerCase().includes(q)) && (!S.genre || g.genres.includes(S.genre)));
  const key = {players: g => -(g.stats?.players ?? -1), peak: g => -(g.stats?.peak_24h ?? -1), trend: g => -(g.stats?.change_24h ?? -9), rating: g => -(g.rating ?? -1), low: g => (g.stats?.players ?? 1e12)}[S.sort];
  L.sort((a, b) => key(a) - key(b));
  const updated = S.status?.data_time ? ago(S.status.data_time) : 'jamais';
  $('#main').innerHTML = demoBanner() + `
  <div class="kpis"><div class="kpi"><div class="l">Joueurs connectés sur les ${st.games_tracked} jeux suivis</div><div class="v">${nf.format(st.total_players)}</div><p class="note" style="margin:6px 0 0">Dernier relevé ${updated} · source : ${S.stats.source === 'steam' ? 'Steam' : 'démonstration'} <button class="btn acc small" data-act="sync" style="margin-inline-start:8px">Actualiser</button></p></div>
    <div class="kpi"><div class="l">N° 1 du moment</div><div class="v" style="font-size:clamp(20px,2.6vw,28px);font-family:Sora,Inter,sans-serif">${esc(S.games[0]?.name || '—')}</div><p class="note" style="margin:6px 0 0">${S.games[0]?.stats ? nf.format(S.games[0].stats.players) + ' joueurs' : ''}</p></div>
    <div class="kpi"><div class="l">Plus forte hausse sur 24 h</div><div class="v" style="font-size:clamp(20px,2.6vw,28px);font-family:Sora,Inter,sans-serif">${esc(st.risers[0]?.name || '—')}</div><p class="note up" style="margin:6px 0 0">${st.risers[0] ? pct(st.risers[0].change_24h) : ''}</p></div></div>
  <div class="two"><div><div class="sec"><h2>Où sont les joueurs</h2><p>Joueurs connectés par genre (un jeu compte dans chacun de ses genres)</p></div><div class="genres">${st.genres.map(g => `<div class="gbar"><span>${esc(g.genre)}</span><div class="track"><i style="width:${(g.players / maxG * 100).toFixed(1)}%"></i></div><span class="num" style="text-align:end">${nf.format(g.players)}</span></div>`).join('')}</div></div>
    <div><div class="sec"><h2>Tendances 24 h</h2></div>${[...st.risers, ...st.fallers].map(m => `<a class="mv" href="#jeu-${m.id}"><span>${esc(m.name)}</span><span class="num ${cls(m.change_24h)}">${pct(m.change_24h)}</span></a>`).join('')}</div></div>
  <div class="sec"><h2>Classement des jeux</h2><p>Du plus joué au moins joué, selon les joueurs connectés en ce moment</p></div>
  <div class="filters"><input id="q" type="search" placeholder="Rechercher un jeu ou un studio" value="${esc(S.q)}" aria-label="Rechercher">
    <select id="genre" aria-label="Genre"><option value="">Tous les genres</option>${genres.map(g => `<option ${S.genre === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
    <select id="sort" aria-label="Trier">${[['players', 'Plus joués'], ['low', 'Moins joués'], ['peak', 'Pic sur 24 h'], ['trend', 'Plus forte hausse'], ['rating', 'Mieux notés']].map(([k, n]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <div class="rank" style="border-bottom:2px solid var(--line)"><span class="hd" style="text-align:center">Rang</span><span></span><span class="hd">Jeu</span><span class="hd r">Joueurs</span><span class="hd r c5">Pic 24 h</span><span class="hd r c6">24 h</span><span class="hd c7">Courbe 24 h</span><span class="hd r c8">Note</span></div>
  ${L.map(g => { const s = g.stats; return `<a class="rank" href="#jeu-${g.id}"><span class="pos ${g.rank && g.rank <= 3 ? 'podium' : ''}">${g.rank ?? '–'}</span>${tile(g)}<span class="nm"><b>${esc(g.name)}</b><span class="note">${esc(g.genres.slice(0, 3).join(' · '))}</span></span><span class="r num" style="font-weight:700">${s ? nf.format(s.players) : '—'}</span><span class="r num c5">${s?.peak_24h != null ? nf.format(s.peak_24h) : '—'}</span><span class="r num c6 ${cls(s?.change_24h)}">${pct(s?.change_24h)}</span><span class="c7">${spark(s?.spark)}</span><span class="r c8">${g.rating ? `<span class="stars">★</span> ${g.rating.toFixed(1).replace('.', ',')}` : '<span class="note">—</span>'}</span></a>`; }).join('') || '<div class="empty">Aucun jeu ne correspond.</div>'}
  <p class="note" style="margin-top:14px">Source : API publique de Steam (joueurs connectés à Steam uniquement). Les jeux hors Steam (Valorant, Fortnite…) n'ont pas de chiffres.</p>`;
  if (S._fq) { const i = $('#q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); S._fq = false; }
}

/* ---------- Fiche jeu ---------- */
async function showGame(id){
  if (S.game?.id !== id) { S.tab = 'guides'; S.view = null; S.edit = null; }
  const [g, h] = await Promise.all([api.game(id), api.history(id, S.range)]);
  S.game = g; S.hist = h;
  const s = g.stats;
  $('#main').innerHTML = demoBanner() + `<p class="note"><a href="#classement">← Retour au classement</a></p>
  <div class="ghead">${tile(g, true)}<div><h1>${esc(g.name)}</h1><p class="note" style="margin:6px 0 4px">${esc([g.studio, g.year].filter(Boolean).join(' · '))}${g.steam_appid ? ` · Steam ${g.steam_appid}` : ' · hors Steam'}</p>${g.genres.map(x => `<span class="pill">${esc(x)}</span>`).join('')}</div><div class="rk">${g.rank ? '#' + g.rank : '–'}<small>au classement</small></div></div>
  ${g.description ? `<p style="max-width:70ch;margin:14px 0 0">${esc(g.description)}</p>` : ''}
  <div class="cards"><div class="card">Joueurs connectés<b>${s ? nf.format(s.players) : '—'}</b></div><div class="card">Pic 24 h<b>${s?.peak_24h != null ? nf.format(s.peak_24h) : '—'}</b></div><div class="card">Moyenne 24 h<b>${s?.avg_24h != null ? nf.format(s.avg_24h) : '—'}</b></div><div class="card">Pic 7 jours<b>${s?.peak_7d != null ? nf.format(s.peak_7d) : '—'}</b></div><div class="card">Variation 24 h<b class="${cls(s?.change_24h)}">${pct(s?.change_24h)}</b></div><div class="card">Note des joueurs<b>${g.rating ? g.rating.toFixed(1).replace('.', ',') + ' / 5' : '—'}</b></div></div>
  <div style="display:flex;justify-content:space-between;align-items:end;gap:10px;flex-wrap:wrap;margin-top:22px"><h2 style="font-size:22px">Joueurs connectés</h2><div class="seg" role="group">${['24H', '7J', '30J'].map(r => `<button data-range="${r}" aria-pressed="${S.range === r}">${r}</button>`).join('')}</div></div>
  <div class="fig" id="gfig"><svg></svg><div class="tip"></div></div>
  <div class="subtabs" role="tablist">${[['guides', 'Guides'], ['avis', `Avis (${g.reviews})`], ['forum', 'Forum']].map(([k, n]) => `<button data-tab="${k}" aria-pressed="${S.tab === k}">${n}</button>`).join('')}</div>
  <div id="tabc"><p class="note">Chargement…</p></div>`;
  drawChart();
  await renderTab();
}

function drawChart(){
  const box = $('#gfig'); if (!box) return;
  const pts = S.hist, svg = box.querySelector('svg'), tip = box.querySelector('.tip'), W = box.clientWidth, H = box.clientHeight;
  if (!pts || pts.length < 2) { svg.innerHTML = `<text x="0" y="40" fill="var(--mute)" font-size="14">Pas encore assez de relevés pour tracer une courbe.</text>`; return; }
  const vals = pts.flatMap(p => [p[1], p[2]]), mx = Math.max(...vals) * 1.08, mn = Math.min(...vals) * .9;
  const X = i => i / (pts.length - 1) * (W - 70), Y = v => 8 + (mx - v) / (mx - mn || 1) * (H - 34);
  const line = k => pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p[k]).toFixed(1)}`).join('');
  const long = S.range !== '24H', tl = t => new Date(t).toLocaleString('fr-FR', long ? {day: 'numeric', month: 'short'} : {hour: '2-digit', minute: '2-digit'});
  svg.innerHTML = `<defs><linearGradient id="gf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acc)" stop-opacity=".28"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs>
  ${[0, 1, 2, 3].map(k => mn + (mx - mn) * (k + .5) / 4).map(v => `<line x1="0" x2="${W - 70}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--line)"/><text x="${W - 64}" y="${(Y(v) + 4).toFixed(1)}" fill="var(--mute)" font-size="11" font-family="JetBrains Mono,monospace">${nf.format(Math.round(v))}</text>`).join('')}
  <path d="${line(1)}L${X(pts.length - 1).toFixed(1)} ${H - 26}L0 ${H - 26}Z" fill="url(#gf)"/><path d="${line(2)}" fill="none" stroke="var(--mute)" stroke-width="1.2" stroke-dasharray="4 4"/><path d="${line(1)}" fill="none" stroke="var(--acc)" stroke-width="2.4" stroke-linejoin="round"/>
  ${W > 420 ? (pts.length > 2 ? [0, .5, 1] : [0, 1]).map(f => { const i = Math.round(f * (pts.length - 1)); return `<text x="${X(i).toFixed(1)}" y="${H - 6}" fill="var(--mute)" font-size="11" text-anchor="${f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}">${tl(pts[i][0])}</text>`; }).join('') : ''}
  <circle id="cd" r="4.5" fill="var(--acc)" stroke="var(--bg)" stroke-width="2" cx="${X(pts.length - 1)}" cy="${Y(pts[pts.length - 1][1])}"/>`;
  box.onpointermove = e => { const r = box.getBoundingClientRect(), i = Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - r.left) / (W - 70) * (pts.length - 1)))); const c = svg.querySelector('#cd'); c.setAttribute('cx', X(i)); c.setAttribute('cy', Y(pts[i][1])); tip.style.display = 'block'; tip.style.left = X(i) + 'px'; tip.textContent = `${nf.format(pts[i][1])} en moyenne · pic ${nf.format(pts[i][2])} · ${new Date(pts[i][0]).toLocaleString('fr-FR', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})}`; };
  box.onpointerleave = () => { tip.style.display = 'none'; };
}

async function renderTab(){
  const el = $('#tabc'), g = S.game; if (!el) return;
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab));
  if (S.tab === 'guides') el.innerHTML = await tabGuides(g);
  if (S.tab === 'avis') el.innerHTML = await tabReviews(g);
  if (S.tab === 'forum') el.innerHTML = await tabForum(g);
}

/* Guides */
async function tabGuides(g){
  if (S.view?.type === 'guide') {
    const x = await api.guide(S.view.id);
    return `<div class="guide"><p class="note"><button class="link" data-back="1">← Tous les guides</button></p><span class="cat">${CATS[x.category]}</span><h2 style="font-size:30px;margin-top:6px">${esc(x.title)}</h2><p class="meta">Par ${esc(x.author)} · ${new Date(x.updated_at || x.created_at).toLocaleDateString('fr-FR')}${x.updated_at ? ' (modifié)' : ''}</p>${mine(x.author) ? `<div class="acts"><button class="btn soft small" data-gedit="${x.id}">Modifier</button><button class="btn soft small" data-gdel="${x.id}">Supprimer</button></div>` : ''}${richText(x.content)}</div>`;
  }
  if (S.view?.type === 'guide-form') return guideForm(S.view.guide);
  const L = await api.guides(g.id);
  const by = Object.keys(CATS).map(k => [k, L.filter(x => x.category === k)]).filter(([, l]) => l.length);
  return `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:16px"><p class="note" style="margin:0">Comment y jouer, les quêtes, les astuces et les builds, écrits par la communauté.</p><button class="btn acc" data-act="new-guide">Écrire un guide</button></div>
  ${by.length ? by.map(([k, l]) => `<h3 style="font-size:18px;margin:22px 0 0">${CATS[k]}</h3><div class="list">${l.map(x => `<button class="item" data-guide="${x.id}"><h3>${esc(x.title)}</h3><span class="meta">Par ${esc(x.author)} · ${Math.max(1, Math.round(x.length / 1000))} min de lecture</span></button>`).join('')}</div>`).join('') : '<div class="empty" style="margin-top:16px"><b>Aucun guide pour ce jeu.</b> Sois le premier à en écrire un : comment débuter, une quête difficile, un build…</div>'}`;
}
function guideForm(x){
  return `<form class="form" id="gform" data-id="${x?.id || ''}"><h3 style="font-size:20px">${x ? 'Modifier le guide' : 'Nouveau guide'}</h3>
  <div class="row"><label>Titre<input name="title" required minlength="4" maxlength="140" value="${esc(x?.title || '')}" placeholder="ex. Battre le premier boss"></label><label>Catégorie<select name="category">${Object.entries(CATS).map(([k, n]) => `<option value="${k}" ${x?.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
  <label>Contenu<textarea name="content" required minlength="20" style="min-height:260px" placeholder="## Une section&#10;Un paragraphe…&#10;&#10;## Étapes&#10;1. Première étape&#10;2. Deuxième étape">${esc(x?.content || '')}</textarea></label>
  <p class="note" style="margin:0">Astuce : « ## Titre » crée une section, « 1. » une liste numérotée, « - » une liste à puces.</p>
  <div class="acts"><button class="btn acc" type="submit">${x ? 'Enregistrer' : 'Publier le guide'}</button><button class="btn soft" type="button" data-back="1">Annuler</button></div><p class="err" id="ferr"></p></form>`;
}

/* Avis */
async function tabReviews(g){
  const L = await api.reviews(g.id);
  const me = L.find(r => mine(r.author)), edit = S.edit && L.find(r => r.id === S.edit);
  const dist = [5, 4, 3, 2, 1].map(n => [n, L.filter(r => r.rating === n).length]);
  const form = (r) => { S.rating = S.rating || r?.rating || 0; return `<form class="form" id="rform" data-id="${r?.id || ''}"><h3 style="font-size:20px">${r ? 'Modifier mon avis' : 'Donner mon avis'}</h3><div class="rate" role="group" aria-label="Note">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-star="${n}" class="${S.rating >= n ? 'on' : ''}" aria-label="${n} sur 5">★</button>`).join('')}</div>
    <label>Titre<input name="title" required minlength="2" maxlength="100" value="${esc(r?.title || '')}"></label><label>Ton avis<textarea name="body" required minlength="10" maxlength="3000">${esc(r?.body || '')}</textarea></label>
    <div class="acts"><button class="btn acc" type="submit">${r ? 'Enregistrer' : 'Publier'}</button>${r ? '<button class="btn soft" type="button" data-cancel="1">Annuler</button>' : ''}</div><p class="err" id="ferr"></p></form>`; };
  return `<div class="two" style="margin-top:16px"><div>${L.length ? `<div style="display:flex;align-items:center;gap:16px"><span style="font:800 46px Sora,Inter,sans-serif">${g.rating.toFixed(1).replace('.', ',')}</span><span><span class="stars" style="font-size:20px">${stars(g.rating)}</span><br><span class="note">${L.length} avis</span></span></div><div class="dist" style="margin-top:10px">${dist.map(([n, c]) => `<div><span>${n} ★</span><span class="track"><i style="width:${(c / L.length * 100).toFixed(0)}%"></i></span><span class="num">${c}</span></div>`).join('')}</div>` : '<div class="empty"><b>Pas encore d\'avis.</b> Donne le tien !</div>'}</div>
  <div>${edit ? form(edit) : me ? `<div class="empty">Tu as déjà donné ton avis sur ce jeu. Tu peux le modifier ci-dessous.</div>` : form(null)}</div></div>
  <div class="list">${L.map(r => `<div class="item"><span class="stars">${stars(r.rating)}</span><h3>${esc(r.title)}</h3><p style="margin:4px 0 6px;white-space:pre-wrap">${esc(r.body)}</p><span class="meta">${esc(r.author)} · ${ago(r.created_at)}${r.updated_at ? ' · modifié' : ''}</span>${mine(r.author) ? `<div class="acts"><button class="link" data-redit="${r.id}">Modifier</button><button class="link" data-rdel="${r.id}">Supprimer</button></div>` : ''}</div>`).join('')}</div>`;
}

/* Forum */
async function tabForum(g){
  if (S.view?.type === 'thread') {
    const t = await api.thread(S.view.id);
    return `<p class="note" style="margin-top:16px"><button class="link" data-back="1">← Tous les sujets</button></p><h2 style="font-size:26px">${esc(t.title)}</h2><p class="meta">Ouvert par ${esc(t.author)} · ${ago(t.created_at)}${mine(t.author) ? ` · <button class="link" data-tdel="${t.id}">Supprimer le sujet</button>` : ''}</p>
    ${t.posts.map(p => `<div class="post"><span class="who">${esc(p.author)}</span> <span class="meta">· ${ago(p.created_at)}${p.updated_at ? ' · modifié' : ''}</span>${S.edit === p.id ? `<form class="form" id="pedit" data-id="${p.id}"><textarea name="body" required minlength="2">${esc(p.body)}</textarea><div class="acts"><button class="btn acc small" type="submit">Enregistrer</button><button class="btn soft small" type="button" data-cancel="1">Annuler</button></div><p class="err" id="ferr"></p></form>` : `<p>${esc(p.body)}</p>${mine(p.author) ? `<div class="acts"><button class="link" data-pedit="${p.id}">Modifier</button><button class="link" data-pdel="${p.id}">Supprimer</button></div>` : ''}`}</div>`).join('')}
    <form class="form" id="replyf" data-id="${t.id}"><label>Répondre<textarea name="body" required minlength="2" placeholder="Ton message…"></textarea></label><div><button class="btn acc" type="submit">Envoyer</button></div><p class="err" id="ferr"></p></form>`;
  }
  const L = await api.threads(g.id);
  return `<form class="form" id="tform"><h3 style="font-size:20px">Nouveau sujet</h3><label>Titre<input name="title" required minlength="4" maxlength="120" placeholder="ex. Quelle classe pour débuter ?"></label><label>Message<textarea name="body" required minlength="2"></textarea></label><div><button class="btn acc" type="submit">Publier le sujet</button></div><p class="err" id="ferr"></p></form>
  <div class="list">${L.map(t => `<button class="item" data-thread="${t.id}"><h3>${esc(t.title)}</h3><span class="meta">${esc(t.author)} · ${t.posts} message${t.posts > 1 ? 's' : ''} · dernière activité ${ago(t.last_post || t.created_at)}</span></button>`).join('')}</div>`;
}

/* ---------- Gestion des jeux (CRUD) ---------- */
async function showAdmin(){
  S.games = await api.games();
  const e = S.edit && typeof S.edit === 'object' ? S.edit : null;
  const q = S.q.trim().toLowerCase();
  const L = S.games.filter(g => !q || g.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  $('#main').innerHTML = `<div class="sec" style="margin-top:6px"><h2>${e ? 'Modifier ' + esc(e.name) : 'Ajouter un jeu à suivre'}</h2><p>L'identifiant Steam (appid) est le nombre dans l'adresse de la page Steam du jeu : store.steampowered.com/app/<b>730</b>/</p></div>
  <form class="form" id="aform" data-id="${e?.id || ''}"><div class="row">
    <label>Nom<input name="name" required maxlength="80" value="${esc(e?.name || '')}"></label>
    <label>Identifiant Steam (facultatif)<input name="steam_appid" type="number" min="1" value="${e?.steam_appid || ''}" placeholder="ex. 990080"></label>
    <label>Studio<input name="studio" maxlength="60" value="${esc(e?.studio || '')}"></label>
    <label>Année<input name="year" type="number" min="1970" max="2100" value="${e?.year || ''}"></label></div>
    <label>Genres (séparés par des virgules)<input name="genres" value="${esc(e?.genres.join(', ') || '')}" placeholder="ex. RPG, Monde ouvert"></label>
    <label>Description<textarea name="description" maxlength="500" style="min-height:80px">${esc(e?.description || '')}</textarea></label>
    <div class="acts"><button class="btn acc" type="submit">${e ? 'Enregistrer les modifications' : 'Ajouter le jeu'}</button>${e ? '<button class="btn soft" type="button" data-cancel="1">Annuler</button>' : ''}</div><p class="err" id="ferr"></p></form>
  <div class="sec"><h2>Jeux suivis</h2><p>${S.games.length} au total · supprimer un jeu efface aussi ses relevés, avis, sujets et guides</p></div>
  <div class="filters"><input id="q" type="search" placeholder="Rechercher" value="${esc(S.q)}" aria-label="Rechercher"></div>
  ${L.map(g => `<div class="crud">${tile(g)}<span><b>${esc(g.name)}</b><br><span class="note">${g.steam_appid ? 'Steam ' + g.steam_appid : 'hors Steam'} · ${esc(g.genres.join(', '))}</span></span><span class="num hide">${g.stats ? nf.format(g.stats.players) : '—'}</span><span class="acts" style="margin:0"><button class="btn soft small" data-aedit="${g.id}">Modifier</button><button class="btn soft small" data-adel="${g.id}">Supprimer</button></span></div>`).join('')}`;
  if (S._fq) { const i = $('#q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); S._fq = false; }
}

/* ---------- Événements ---------- */
const armed = {};
const confirm2 = (k, btn) => { if (Date.now() - (armed[k] || 0) < 4000) { armed[k] = 0; return true; } armed[k] = Date.now(); btn.textContent = 'Confirmer ?'; return false; };
const err = m => { const e = $('#ferr'); if (e) e.textContent = m; else toast(m); };

document.addEventListener('click', async e => {
  const t = e.target, d = sel => t.closest(sel);
  try {
    if (d('[data-act=pseudo]')) return askPseudo();
    if (d('[data-act=sync]')) { const b = d('[data-act=sync]'); b.disabled = true; b.textContent = 'Synchronisation…'; const r = await api.sync(); toast(r.mode === 'steam' ? `${r.games_updated} jeux mis à jour depuis Steam` : 'Steam ne répond pas : données de démonstration'); return showRanking(); }
    if (d('[data-range]')) { S.range = d('[data-range]').dataset.range; S.hist = await api.history(S.game.id, S.range); document.querySelectorAll('[data-range]').forEach(b => b.setAttribute('aria-pressed', b.dataset.range === S.range)); return drawChart(); }
    if (d('[data-tab]')) { S.tab = d('[data-tab]').dataset.tab; S.view = null; S.edit = null; S.rating = 0; return renderTab(); }
    if (d('[data-back]')) { S.view = null; return renderTab(); }
    if (d('[data-cancel]')) { S.edit = null; S.rating = 0; return route().page === 'gestion' ? showAdmin() : renderTab(); }
    if (d('[data-guide]')) { S.view = {type: 'guide', id: +d('[data-guide]').dataset.guide}; await renderTab(); return scrollTo({top: $('.subtabs').offsetTop - 10, behavior: 'smooth'}); }
    if (d('[data-act=new-guide]')) { if (!await needPseudo()) return; S.view = {type: 'guide-form'}; return renderTab(); }
    if (d('[data-gedit]')) { S.view = {type: 'guide-form', guide: await api.guide(d('[data-gedit]').dataset.gedit)}; return renderTab(); }
    if (d('[data-gdel]')) { if (!confirm2('g', d('[data-gdel]'))) return; await api.deleteGuide(d('[data-gdel]').dataset.gdel, pseudo()); toast('Guide supprimé.'); S.view = null; return renderTab(); }
    if (d('[data-star]')) { S.rating = +d('[data-star]').dataset.star; document.querySelectorAll('[data-star]').forEach(b => b.classList.toggle('on', +b.dataset.star <= S.rating)); return; }
    if (d('[data-redit]')) { S.edit = +d('[data-redit]').dataset.redit; S.rating = 0; return renderTab(); }
    if (d('[data-rdel]')) { if (!confirm2('r', d('[data-rdel]'))) return; await api.deleteReview(d('[data-rdel]').dataset.rdel, pseudo()); toast('Avis supprimé.'); return showGame(S.game.id); }
    if (d('[data-thread]')) { S.view = {type: 'thread', id: +d('[data-thread]').dataset.thread}; S.edit = null; return renderTab(); }
    if (d('[data-tdel]')) { if (!confirm2('t', d('[data-tdel]'))) return; await api.deleteThread(d('[data-tdel]').dataset.tdel, pseudo()); toast('Sujet supprimé.'); S.view = null; return renderTab(); }
    if (d('[data-pedit]')) { S.edit = +d('[data-pedit]').dataset.pedit; return renderTab(); }
    if (d('[data-pdel]')) { if (!confirm2('p', d('[data-pdel]'))) return; await api.deletePost(d('[data-pdel]').dataset.pdel, pseudo()); toast('Message supprimé.'); return renderTab(); }
    if (d('[data-aedit]')) { S.edit = S.games.find(g => g.id === +d('[data-aedit]').dataset.aedit); await showAdmin(); return scrollTo(0, 0); }
    if (d('[data-adel]')) { if (!confirm2('a' + d('[data-adel]').dataset.adel, d('[data-adel]'))) return; await api.deleteGame(d('[data-adel]').dataset.adel); toast('Jeu supprimé.'); S.edit = null; return showAdmin(); }
  } catch (x) { toast(x.message); }
});

document.addEventListener('submit', async e => {
  const f = e.target, data = Object.fromEntries(new FormData(f));
  if (!['gform', 'rform', 'tform', 'replyf', 'pedit', 'aform'].includes(f.id)) return;
  e.preventDefault();
  try {
    if (f.id === 'aform') {
      data.genres = data.genres.split(',').map(s => s.trim()).filter(Boolean);
      const g = f.dataset.id ? await api.updateGame(f.dataset.id, data) : await api.createGame(data);
      toast(f.dataset.id ? `${g.name} modifié.` : `${g.name} ajouté. Ses joueurs apparaîtront à la prochaine synchronisation.`);
      S.edit = null; return showAdmin();
    }
    const author = await needPseudo(); if (!author) return;
    if (f.id === 'gform') { const x = f.dataset.id ? await api.updateGuide(f.dataset.id, {...data, author}) : await api.createGuide(S.game.id, {...data, author}); S.view = {type: 'guide', id: x.id}; toast('Guide enregistré.'); return renderTab(); }
    if (f.id === 'rform') {
      if (!S.rating) return err('Choisis une note de 1 à 5 étoiles.');
      const body = {...data, rating: S.rating, author};
      if (f.dataset.id) await api.updateReview(f.dataset.id, body); else await api.createReview(S.game.id, body);
      S.edit = null; S.rating = 0; toast('Avis enregistré, merci !'); S.tab = 'avis'; return showGame(S.game.id);
    }
    if (f.id === 'tform') { const t = await api.createThread(S.game.id, {...data, author}); S.view = {type: 'thread', id: t.id}; return renderTab(); }
    if (f.id === 'replyf') { await api.reply(f.dataset.id, {...data, author}); return renderTab(); }
    if (f.id === 'pedit') { await api.updatePost(f.dataset.id, {...data, author}); S.edit = null; return renderTab(); }
  } catch (x) { err(x.message); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { S.q = e.target.value; S._fq = true; route().page === 'gestion' ? showAdmin() : renderRanking(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'genre') { S.genre = e.target.value; renderRanking(); }
  if (e.target.id === 'sort') { S.sort = e.target.value; renderRanking(); }
});
addEventListener('hashchange', () => { S.q = ''; if (route().page !== 'jeu') S.game = null; S.edit = null; navigate(); scrollTo(0, 0); });
new ResizeObserver(() => drawChart()).observe(document.body);
setInterval(async () => { if (route().page === 'classement' && !document.activeElement?.matches('input,select')) { try { await loadRanking(); renderRanking(); } catch (x) {} } }, 60000);

SensLab.init({main: () => $('#main'), esc, toast, pseudo, askPseudo});
renderMe(); navigate();
}
