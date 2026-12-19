/* Version en ligne (GitHub Pages) de l'API Ludex.
 *
 * GitHub Pages ne fait pas tourner Flask : une GitHub Action lance le vrai backend toutes les
 * 30 minutes, récupère les chiffres Steam et enregistre les réponses de l'API dans des fichiers
 * JSON (backend/export_static.py). Ce fichier remplace les fonctions de api.js pour lire ces
 * fichiers. Ce que le visiteur écrit (avis, forum, guides, jeux, calibrages) est gardé dans son
 * navigateur (localStorage), par-dessus les données publiées.
 *
 * Ce script n'est chargé que sur le site en ligne : en local, l'application utilise l'API Flask.
 */
(() => {
  const KEY = 'ludex_online_v1';
  const TABLES = ['games', 'reviews', 'threads', 'posts', 'guides', 'sens'];
  const empty = () => ({seq: 1, add: {}, edit: {}, del: {}});
  let local;
  try { local = JSON.parse(localStorage.getItem(KEY) || 'null') || empty(); } catch (e) { local = empty(); }
  for (const k of ['add', 'edit', 'del']) for (const t of TABLES) local[k][t] = local[k][t] || (k === 'edit' ? {} : []);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(local)); } catch (e) {} };

  const cache = {};
  const load = (path, fresh) => {
    if (fresh || !cache[path]) cache[path] = fetch(`api/${path}${fresh ? `?t=${Date.now()}` : ''}`).then(r => {
      if (!r.ok) throw new Error(`Données introuvables (${r.status})`);
      return r.json();
    });
    return cache[path];
  };

  const now = () => Date.now();
  const fail = m => { throw new Error(m); };
  const len = (v, label, lo, hi) => { v = String(v ?? '').trim(); if (v.length < lo || v.length > hi) fail(`${label} : entre ${lo} et ${hi} caractères`); return v; };
  const own = (row, author, field = 'author') => { if (String(author || '').trim().toLowerCase() !== String(row[field]).toLowerCase()) fail('Seul l\'auteur peut modifier ou supprimer ce contenu'); };

  /* Les tables = données publiées + ajouts du visiteur, avec ses modifications et suppressions. */
  async function db(){
    const [content, games] = await Promise.all([load('content.json'), load('games.json')]);
    const base = {...content, games, sens: []};
    const out = {};
    for (const t of TABLES) {
      const del = new Set(local.del[t]);
      out[t] = [...base[t], ...local.add[t]].filter(r => !del.has(r.id)).map(r => ({...r, ...(local.edit[t][r.id] || {})}));
    }
    const gids = new Set(out.games.map(g => g.id));
    for (const t of ['reviews', 'threads', 'guides']) out[t] = out[t].filter(r => gids.has(r.game_id));
    const tids = new Set(out.threads.map(t => t.id));
    out.posts = out.posts.filter(p => tids.has(p.thread_id));
    return out;
  }
  const add = (t, row) => { row = {id: 1e6 + local.seq++, ...row}; local.add[t].push(row); save(); return row; };
  const edit = (t, row, fields) => {
    const added = local.add[t].find(r => r.id === row.id);
    if (added) Object.assign(added, fields); else local.edit[t][row.id] = {...(local.edit[t][row.id] || {}), ...fields};
    save(); return {...row, ...fields};
  };
  const remove = (t, id) => { local.add[t] = local.add[t].filter(r => r.id !== id); local.del[t].push(id); save(); return null; };

  const find = (rows, id, label) => rows.find(r => r.id === +id) || fail(`${label} introuvable`);
  const counts = (D, g) => {
    const R = D.reviews.filter(r => r.game_id === g.id);
    return {rating: R.length ? Math.round(R.reduce((s, r) => s + r.rating, 0) / R.length * 100) / 100 : null,
            reviews: R.length, guides: D.guides.filter(x => x.game_id === g.id).length};
  };
  const ranked = D => {
    const L = D.games.map(g => ({...g, stats: g.stats ?? null, ...counts(D, g)}));
    L.sort((a, b) => (b.stats?.players ?? -1) - (a.stats?.players ?? -1));
    L.forEach((g, i) => g.rank = g.stats ? i + 1 : null);
    return L;
  };
  const thread = (D, id) => { const t = find(D.threads, id, 'Sujet'); return {...t, posts: D.posts.filter(p => p.thread_id === t.id).sort((a, b) => a.created_at - b.created_at || a.id - b.id)}; };
  const gameFields = d => ({name: len(d.name, 'Nom du jeu', 1, 80), steam_appid: d.steam_appid ? +d.steam_appid : null,
    genres: (Array.isArray(d.genres) ? d.genres : String(d.genres || '').split(',')).map(s => String(s).trim()).filter(Boolean),
    studio: String(d.studio || '').trim(), year: d.year ? +d.year : null, description: String(d.description || '').trim()});
  const reviewFields = d => { const rating = +d.rating; if (!(rating >= 1 && rating <= 5)) fail('La note doit être comprise entre 1 et 5'); return {rating, title: len(d.title, 'Titre', 2, 100), body: len(d.body, 'Avis', 10, 3000)}; };
  const guideFields = d => { if (!['debuter', 'quetes', 'astuces', 'builds'].includes(d.category)) fail('Catégorie : debuter, quetes, astuces ou builds'); return {category: d.category, title: len(d.title, 'Titre', 4, 140), content: len(d.content, 'Contenu', 20, 20000)}; };

  const online = {
    status: () => load('status.json'),
    sync: async () => { for (const p of Object.keys(cache)) delete cache[p]; const g = await load('games.json', true); await load('stats.json', true); return {mode: 'steam', games_updated: g.filter(x => x.stats).length}; },
    stats: () => load('stats.json'),
    games: async () => ranked(await db()),
    game: async id => {
      const D = await db(), g = ranked(D).find(x => x.id === +id) || fail('Jeu introuvable');
      if (id < 1e6 && g.stats) { const full = await load(`games/${id}.json`); g.stats = {...full.stats}; g.rank = full.rank; }
      return g;
    },
    history: (id, range) => id >= 1e6 ? Promise.resolve([]) : load(`history/${id}-${range}.json`).catch(() => []),
    createGame: async d => { const D = await db(), f = gameFields(d); if (D.games.some(g => g.name.toLowerCase() === f.name.toLowerCase())) fail('Ce jeu existe déjà'); return add('games', {...f, stats: null, created_at: now()}); },
    updateGame: async (id, d) => { const D = await db(); return edit('games', find(D.games, id, 'Jeu'), gameFields(d)); },
    deleteGame: async id => { const D = await db(); find(D.games, id, 'Jeu'); return remove('games', +id); },

    reviews: async id => (await db()).reviews.filter(r => r.game_id === +id).sort((a, b) => b.created_at - a.created_at),
    createReview: async (id, d) => { const D = await db(); find(D.games, id, 'Jeu'); return add('reviews', {game_id: +id, author: len(d.author, 'Pseudo', 2, 30), ...reviewFields(d), created_at: now(), updated_at: null}); },
    updateReview: async (rid, d) => { const r = find((await db()).reviews, rid, 'Avis'); own(r, d.author); return edit('reviews', r, {...reviewFields(d), updated_at: now()}); },
    deleteReview: async (rid, author) => { const r = find((await db()).reviews, rid, 'Avis'); own(r, author); return remove('reviews', r.id); },

    threads: async id => { const D = await db(); return D.threads.filter(t => t.game_id === +id).map(t => { const P = D.posts.filter(p => p.thread_id === t.id); return {...t, posts: P.length, last_post: Math.max(t.created_at, ...P.map(p => p.created_at))}; }).sort((a, b) => b.last_post - a.last_post); },
    thread: async tid => thread(await db(), tid),
    createThread: async (id, d) => {
      const D = await db(); find(D.games, id, 'Jeu');
      const author = len(d.author, 'Pseudo', 2, 30), title = len(d.title, 'Titre', 4, 120), body = len(d.body, 'Message', 2, 5000), t = now();
      const th = add('threads', {game_id: +id, author, title, created_at: t});
      add('posts', {thread_id: th.id, author, body, created_at: t, updated_at: null});
      return thread(await db(), th.id);
    },
    deleteThread: async (tid, author) => { const t = find((await db()).threads, tid, 'Sujet'); own(t, author); return remove('threads', t.id); },
    reply: async (tid, d) => { const D = await db(); find(D.threads, tid, 'Sujet'); add('posts', {thread_id: +tid, author: len(d.author, 'Pseudo', 2, 30), body: len(d.body, 'Message', 2, 5000), created_at: now(), updated_at: null}); return thread(await db(), tid); },
    updatePost: async (pid, d) => { const p = find((await db()).posts, pid, 'Message'); own(p, d.author); edit('posts', p, {body: len(d.body, 'Message', 2, 5000), updated_at: now()}); return thread(await db(), p.thread_id); },
    deletePost: async (pid, author) => { const p = find((await db()).posts, pid, 'Message'); own(p, author); return remove('posts', p.id); },

    guides: async id => (await db()).guides.filter(x => x.game_id === +id).map(({content, ...x}) => ({...x, length: content.length})).sort((a, b) => a.category.localeCompare(b.category) || a.created_at - b.created_at),
    guide: async gid => find((await db()).guides, gid, 'Guide'),
    createGuide: async (id, d) => { const D = await db(); find(D.games, id, 'Jeu'); return add('guides', {game_id: +id, author: len(d.author, 'Pseudo', 2, 30), ...guideFields(d), created_at: now(), updated_at: null}); },
    updateGuide: async (gid, d) => { const x = find((await db()).guides, gid, 'Guide'); own(x, d.author); return edit('guides', x, {...guideFields(d), updated_at: now()}); },
    deleteGuide: async (gid, author) => { const x = find((await db()).guides, gid, 'Guide'); own(x, author); return remove('guides', x.id); },

    /* SensLab : mêmes formules que backend/sensitivity.py, avec les réglages exportés. */
    sensConvert: async (cm360, dpi) => {
      cm360 = +cm360; dpi = +dpi;
      if (!(cm360 >= 5 && cm360 <= 200 && dpi >= 100 && dpi <= 32000)) fail('Valeurs hors limites (cm360 entre 5 et 200, dpi entre 100 et 32000)');
      const counts = cm360 / 2.54 * dpi;
      return {cm360, dpi, games: (await load('content.json')).senslab.map(g => {
        const value = Math.round(360 / (g.yaw * counts) * 10 ** g.decimals) / 10 ** g.decimals, text = value.toFixed(g.decimals);
        return {key: g.key, game: g.game, value, text, where: g.where, copy: g.line.replace('{v}', text), edpi: Math.round(value * dpi * 10) / 10,
                ...(g.key === 'fortnite' ? {file_value: Math.round(value / 100 * 1e4) / 1e4} : {})};
      })};
    },
    sensCurrent: async (game, sens, dpi) => {
      const g = (await load('content.json')).senslab.find(x => x.key === game);
      if (!g || !(+sens > 0) || !(+dpi > 0)) fail('Paramètres attendus : game, sens (> 0) et dpi');
      return {cm360: Math.round(360 / (g.yaw * sens) / dpi * 2.54 * 100) / 100};
    },
    sensResults: async pseudo => (await db()).sens.filter(r => !pseudo || r.pseudo.toLowerCase() === pseudo.toLowerCase()).sort((a, b) => b.created_at - a.created_at),
    saveSens: async d => add('sens', {pseudo: len(d.pseudo, 'Pseudo', 2, 30), dpi: +d.dpi, cm360: Math.round(d.cm360 * 100) / 100, rounds: (d.rounds || []).slice(0, 8), created_at: now()}),
    deleteSens: async (id, pseudo) => { const r = find((await db()).sens, id, 'Résultat'); if (String(pseudo || '').toLowerCase() !== r.pseudo.toLowerCase()) fail('Seul l\'auteur peut supprimer ce résultat'); return remove('sens', r.id); },
  };

  Object.assign(api, online);
})();
