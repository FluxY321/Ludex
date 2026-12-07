/* Client de l'API Ludex : toutes les requêtes HTTP vers le backend passent par ici.
 * Le frontend est servi par Flask : l'API est sur la même adresse, sous /api.
 */
const API_URL = window.LUDEX_API || '/api';

async function request(method, path, data) {
  const res = await fetch(API_URL + path, {
    method,
    headers: data ? {'Content-Type': 'application/json'} : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  if (res.status === 204) return null;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Erreur ${res.status}`);
  return json;
}

const api = {
  // Statistiques et synchronisation Steam
  status: () => request('GET', '/status'),
  sync: () => request('POST', '/sync'),
  stats: () => request('GET', '/stats'),
  // Jeux (CRUD)
  games: () => request('GET', '/games'),
  game: id => request('GET', `/games/${id}`),
  history: (id, range) => request('GET', `/games/${id}/history?range=${range}`),
  createGame: data => request('POST', '/games', data),
  updateGame: (id, data) => request('PUT', `/games/${id}`, data),
  deleteGame: id => request('DELETE', `/games/${id}`),
  // Avis (CRUD)
  reviews: id => request('GET', `/games/${id}/reviews`),
  createReview: (id, data) => request('POST', `/games/${id}/reviews`, data),
  updateReview: (rid, data) => request('PUT', `/reviews/${rid}`, data),
  deleteReview: (rid, author) => request('DELETE', `/reviews/${rid}`, {author}),
  // Forum
  threads: id => request('GET', `/games/${id}/threads`),
  thread: tid => request('GET', `/threads/${tid}`),
  createThread: (id, data) => request('POST', `/games/${id}/threads`, data),
  deleteThread: (tid, author) => request('DELETE', `/threads/${tid}`, {author}),
  reply: (tid, data) => request('POST', `/threads/${tid}/posts`, data),
  updatePost: (pid, data) => request('PUT', `/posts/${pid}`, data),
  deletePost: (pid, author) => request('DELETE', `/posts/${pid}`, {author}),
  // Guides (CRUD)
  guides: id => request('GET', `/games/${id}/guides`),
  guide: gid => request('GET', `/guides/${gid}`),
  createGuide: (id, data) => request('POST', `/games/${id}/guides`, data),
  updateGuide: (gid, data) => request('PUT', `/guides/${gid}`, data),
  deleteGuide: (gid, author) => request('DELETE', `/guides/${gid}`, {author}),
  // SensLab
  sensConvert: (cm360, dpi) => request('GET', `/senslab/convert?cm360=${cm360}&dpi=${dpi}`),
  sensCurrent: (game, sens, dpi) => request('GET', `/senslab/current?game=${game}&sens=${sens}&dpi=${dpi}`),
  sensResults: pseudo => request('GET', `/senslab/results?pseudo=${encodeURIComponent(pseudo || '')}`),
  saveSens: data => request('POST', '/senslab/results', data),
  deleteSens: (id, pseudo) => request('DELETE', `/senslab/results/${id}`, {pseudo}),
};
