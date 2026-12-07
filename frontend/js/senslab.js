/* SensLab : trouve la sensibilité qui te convient physiquement, en environ 60 secondes.
 *
 * Principe :
 *  - la sensibilité est mesurée en cm/360 (distance de souris pour un tour complet), une valeur
 *    qui ne dépend d'aucun jeu ;
 *  - 4 rounds ; à chaque round on teste une sensibilité « haute » (moins de cm) puis « basse »
 *    (plus de cm) prises dans l'intervalle en cours, 7 secondes chacune :
 *      * 4,5 s de suivi d'une cible qui fait des allers-retours,
 *      * 2,5 s de micro-ajustements (la cible saute de quelques degrés) ;
 *  - on mesure si tu dépasses la cible (overshoot, trop rapide) ou si tu restes derrière
 *    (undershoot, trop lent), plus un score de précision ;
 *  - l'intervalle est réduit à chaque round (recherche par élimination) ; le résultat est
 *    converti pour CS2, Valorant, Apex, Overwatch 2 et Fortnite par l'API.
 */
const SensLab = (() => {
  const TRIAL = 7000, TRACK = 4500, GAP = 1200, ROUNDS = 4, HFOV = 103, RADIUS = 1.4, JUMP = 620;
  const GAMES = [['', 'Je ne sais pas'], ['cs2', 'Counter-Strike 2'], ['valorant', 'Valorant'], ['apex', 'Apex Legends'], ['overwatch', 'Overwatch 2'], ['fortnite', 'Fortnite (%)']];
  let ctx = null, st = null, raf = 0;

  const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const round1 = v => Math.round(v * 10) / 10;
  const fr = v => String(v).replace('.', ',');

  /* ---------- Écran d'accueil ---------- */
  function intro(){
    const saved = JSON.parse(localStorage.getItem('ludex_sens_cfg') || '{}');
    return `<div class="lab">
      <h1>Sens<span>Lab</span></h1>
      <p class="lead">Les convertisseurs classiques font une règle de trois entre deux jeux. Ils ne disent pas si ta sensibilité <b>te convient</b>. Ici, tu suis une cible pendant une minute : la SensLab repère quand tu la dépasses ou quand tu restes derrière, et resserre la sensibilité round après round.</p>
      <div class="steps"><div><b>1</b>Suis la cible pendant 4,5 s, puis corrige ses petits sauts.</div><div><b>2</b>Même exercice avec une sensibilité haute, puis basse.</div><div><b>3</b>4 rounds pour resserrer l'intervalle.</div><div><b>4</b>Ta valeur à copier dans tes jeux.</div></div>
      <form class="form" id="senscfg">
        <div class="row">
          <label>DPI de ta souris<input name="dpi" type="number" min="100" max="32000" step="50" required value="${saved.dpi || 800}"></label>
          <label>Ton jeu actuel (facultatif)<select name="game">${GAMES.map(([k,n]) => `<option value="${k}" ${saved.game === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label>Ta sensibilité actuelle<input name="sens" type="number" min="0" step="any" value="${saved.sens || ''}" placeholder="ex. 0.35"></label>
        </div>
        <p class="note" style="margin:0">Avant de commencer : désactive « Améliorer la précision du pointeur » dans Windows, joue sur un écran à fréquence élevée si possible et installe-toi comme en partie. Si tu indiques ta sensibilité actuelle, le test cherche autour d'elle (de −40 % à +60 %) ; sinon entre 20 et 60 cm/360.</p>
        <div><button class="btn acc" type="submit">Lancer le test (≈ 60 s)</button> <span class="err" id="serr"></span></div>
      </form>
      <h2 style="font-size:22px;margin-top:28px">Convertir un cm/360 connu</h2>
      <form class="form" id="quickconv"><div class="row"><label>cm/360<input name="cm" type="number" min="5" max="200" step="0.1" value="${saved.cm || 40}"></label><label>DPI<input name="dpi" type="number" min="100" max="32000" step="50" value="${saved.dpi || 800}"></label></div><div><button class="btn soft" type="submit">Convertir</button></div><div id="quickout"></div></form>
      <h2 style="font-size:22px;margin-top:28px">Mes calibrages enregistrés</h2><div id="sensHistory"><p class="note">Chargement…</p></div>
    </div>`;
  }

  async function loadHistory(){
    const el = document.getElementById('sensHistory'); if (!el) return;
    const pseudo = ctx.pseudo();
    if (!pseudo) { el.innerHTML = '<p class="note">Choisis un pseudo (en haut à droite) pour retrouver tes calibrages.</p>'; return; }
    try {
      const L = await api.sensResults(pseudo);
      el.innerHTML = L.length ? `<table><thead><tr><th>Date</th><th>DPI</th><th>cm/360</th><th></th></tr></thead><tbody>${L.map(r => `<tr><td>${new Date(r.created_at).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</td><td class="num">${r.dpi}</td><td class="num">${String(r.cm360).replace('.',',')}</td><td><button class="btn soft small" data-sensview="${r.cm360}|${r.dpi}">Voir</button> <button class="btn soft small" data-sensdel="${r.id}">Supprimer</button></td></tr>`).join('')}</tbody></table>` : '<p class="note">Aucun calibrage enregistré pour le moment.</p>';
    } catch (e) { el.innerHTML = `<p class="err">${ctx.esc(e.message)}</p>`; }
  }

  function convTable(data){
    return `<div class="conv">${data.games.map(g => `<div class="cv"><span><b>${ctx.esc(g.game)}</b><small>${ctx.esc(g.where)}${g.file_value != null ? ` · dans le fichier de config : ${g.file_value}` : ''}</small></span><code>${ctx.esc(g.copy)}</code><button class="btn soft small" data-copy="${ctx.esc(g.copy)}">Copier</button></div>`).join('')}</div>`;
  }

  /* ---------- Déroulement du test ---------- */
  function begin(dpi, lo, hi){
    st = {dpi, lo, hi, round: 0, which: 'A', rounds: [], state: 'ready', raw: null, view: {yaw: 0, pitch: 0}, cur: null, elapsed: 0, last: 0};
    ctx.main().innerHTML = `<div class="lab"><h1>Sens<span>Lab</span></h1>
      <div class="arena" id="arena"><canvas id="cv"></canvas>
        <div class="hud"><div class="row"><span class="chipx" id="hRound"></span><span class="chipx" id="hPhase"></span><span class="chipx" id="hCm"></span></div><div class="prog"><i id="hProg" style="width:0"></i></div></div>
        <div class="veil" id="veil"></div></div>
      <p class="note" id="rawNote">Appuie sur Échap pour mettre en pause.</p>
      <div style="margin-top:10px"><button class="btn soft" data-act="sens-abort">Abandonner le test</button></div></div>`;
    const arena = document.getElementById('arena');
    arena.addEventListener('click', () => { if (document.pointerLockElement !== arena) lock(arena); });
    nextTrial();
    showVeil(`<div><h2>Round 1 / ${ROUNDS}</h2><p>Garde le viseur sur la cible orange. Clique dans l'arène pour commencer.</p></div>`);
    resize(); loop();
  }

  function lock(el){
    try {
      const p = el.requestPointerLock({unadjustedMovement: true});   // mouvements bruts, sans l'accélération du système
      if (p && p.then) p.then(() => { st.raw = true; rawNote(); }).catch(() => { st.raw = false; el.requestPointerLock(); rawNote(); });
      else { st.raw = false; rawNote(); }
    } catch (e) { st.raw = false; el.requestPointerLock(); rawNote(); }
  }
  function rawNote(){
    const n = document.getElementById('rawNote'); if (!n) return;
    n.textContent = st.raw ? 'Mouvements bruts de la souris activés (mesure fiable). Appuie sur Échap pour mettre en pause.' : 'Ton navigateur ne donne pas les mouvements bruts : vérifie que l\'accélération Windows est désactivée (vitesse du pointeur 6/11). Échap pour mettre en pause.';
  }

  function candidates(){ const {lo, hi} = st; return {A: lo + (hi - lo) * .3, B: lo + (hi - lo) * .7}; }

  function nextTrial(){
    const c = candidates(), cm = st.which === 'A' ? c.A : c.B;
    st.cur = {cm, seed: 1000 + st.round * 7, rnd: rng(1000 + st.round * 7), t: 0, target: {yaw: 0, pitch: 0, vy: 0, vp: 0, until: 0},
      on: 0, over: 0, under: 0, trackTime: 0, jumps: [], jump: null};
    st.view = {yaw: 0, pitch: 0}; st.elapsed = 0;
    const lbl = st.which === 'A' ? 'Sensibilité haute' : 'Sensibilité basse';
    hud(`Round ${st.round + 1} / ${ROUNDS} · ${lbl}`, 'Prêt', `${round1(cm).toString().replace('.',',')} cm/360`, 0);
  }

  function hud(r, p, cm, prog){
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('hRound', r); set('hPhase', p); set('hCm', cm);
    const g = document.getElementById('hProg'); if (g) g.style.width = (prog * 100).toFixed(1) + '%';
  }
  function showVeil(html){ const v = document.getElementById('veil'); if (v) { v.innerHTML = html; v.style.display = html ? 'grid' : 'none'; } }

  /* Mouvement de la cible : allers-retours (suivi) puis petits sauts (micro-ajustements) */
  function updateTarget(c, dt){
    const T = c.target, r = c.rnd, t = c.t;
    if (t < TRACK) {
      if (t >= T.until) {
        let dir = r() < .5 ? -1 : 1;
        if (T.yaw > 18) dir = -1; if (T.yaw < -18) dir = 1;
        T.vy = dir * (16 + r() * 34); T.until = t + 350 + r() * 800;
      }
      T.yaw += T.vy * dt / 1000;
      const np = 2.5 * Math.sin(t / 1000 * 1.4 + c.seed);
      T.vp = (np - T.pitch) / (dt / 1000 || 1); T.pitch = np;
    } else {
      const k = Math.floor((t - TRACK) / JUMP);
      if (!c.jump || c.jump.k !== k) {
        if (c.jump) closeJump(c);
        const dy = (r() < .5 ? -1 : 1) * (2 + r() * 5.5), dp = (r() < .5 ? -1 : 1) * (.8 + r() * 2.4);
        T.yaw = Math.max(-25, Math.min(25, T.yaw + dy)); T.pitch = Math.max(-9, Math.min(9, T.pitch + dp)); T.vy = T.vp = 0;
        const ex = T.yaw - st.view.yaw, ey = T.pitch - st.view.pitch, d = Math.hypot(ex, ey) || 1;
        c.jump = {k, start: t, dir: [ex / d, ey / d], inside: 0, acq: null, over: false, p: d};
      }
    }
  }
  function closeJump(c){ const j = c.jump; c.jumps.push({acq: j.acq, over: j.over, under: j.acq == null && j.p > RADIUS}); }

  function measure(c, dt){
    const T = c.target, ex = st.view.yaw - T.yaw, ey = st.view.pitch - T.pitch, dist = Math.hypot(ex, ey);
    if (c.t < TRACK) {
      c.trackTime += dt;
      if (dist < RADIUS) c.on += dt;
      else {
        const vn = Math.hypot(T.vy, T.vp) || 1, s = (ex * T.vy + ey * T.vp) / vn;   // > 0 : devant la cible
        if (s > RADIUS * .5) c.over += dt; else if (s < -RADIUS * .5) c.under += dt;
      }
    } else if (c.jump) {
      const j = c.jump; j.p = -(ex * j.dir[0] + ey * j.dir[1]);                       // < 0 : la cible a été dépassée
      if (j.p < -RADIUS) j.over = true;
      if (dist < RADIUS) { j.inside += dt; if (j.inside >= 120 && j.acq == null) j.acq = c.t - j.start; } else j.inside = 0;
    }
    return dist < RADIUS;
  }

  function finishTrial(){
    const c = st.cur; if (c.jump) closeJump(c);
    const track = c.on / Math.max(1, c.trackTime);
    const micro = c.jumps.reduce((s, j) => s + (j.acq != null ? Math.max(0, 1 - j.acq / JUMP) : 0), 0) / Math.max(1, c.jumps.length);
    const off = c.over + c.under, tb = off ? (c.over - c.under) / off * Math.min(1, off / c.trackTime * 2) : 0;
    const mb = (c.jumps.filter(j => j.over).length - c.jumps.filter(j => j.under).length) / Math.max(1, c.jumps.length);
    const bias = .6 * tb + .4 * mb;
    return {cm: Math.round(c.cm * 10) / 10, score: Math.round(100 * (.6 * track + .4 * micro)), track: Math.round(track * 100), bias: Math.round(bias * 100) / 100};
  }

  /* Réduction de l'intervalle après les deux essais d'un round */
  function decide(A, B){
    let {lo, hi} = st, why;
    if (A.bias > .2 && B.bias < -.2) { lo = A.cm; hi = B.cm; why = 'Haute : tu dépasses. Basse : tu restes derrière. On garde l\'entre-deux.'; }
    else {
      // à score presque égal, on départage avec la tendance : trop lent partout -> on garde les plus hautes, etc.
      let keepHigh = A.score >= B.score;
      if (Math.abs(A.score - B.score) < 4) keepHigh = A.bias < -.2 && B.bias < -.2 ? true : A.bias > .2 && B.bias > .2 ? false : Math.abs(A.bias) <= Math.abs(B.bias);
      if (keepHigh) { hi = B.cm; why = 'La sensibilité haute convient mieux : on élimine les plus basses.'; }
      else { lo = A.cm; why = 'La sensibilité basse convient mieux : on élimine les plus hautes.'; }
    }
    if (A.bias > .35) lo = Math.max(lo, A.cm);
    if (B.bias < -.35) hi = Math.min(hi, B.cm);
    if (hi - lo < 1.5) { const m = (lo + hi) / 2; lo = m - .75; hi = m + .75; }
    st.lo = lo; st.hi = hi;
    return why;
  }

  function verdict(b){ return b > .2 ? ['o', 'Dépasse (trop rapide)'] : b < -.2 ? ['u', 'Reste derrière (trop lent)'] : ['k', 'Équilibré']; }

  function step(now){
    const dt = Math.min(50, now - (st.last || now)); st.last = now;
    const locked = document.pointerLockElement === document.getElementById('arena');
    if (st.state === 'run' || st.state === 'gap') {
      if (!locked) { st.state = 'pause:' + st.state; showVeil('<div><h2>Pause</h2><p>Clique dans l\'arène pour reprendre.</p></div>'); }
    } else if (st.state.startsWith('pause:') && locked) { st.state = st.state.slice(6); showVeil(''); }
    else if (st.state === 'ready' && locked) { st.state = 'gap'; st.elapsed = 0; showVeil(''); }

    if (st.state === 'gap') {
      st.elapsed += dt;
      const lbl = st.which === 'A' ? 'Sensibilité haute' : 'Sensibilité basse';
      showVeil(`<div><p>Round ${st.round + 1} / ${ROUNDS}</p><h2>${lbl}</h2><p>Départ dans ${Math.max(0, Math.ceil((GAP - st.elapsed) / 1000 * 10) / 10).toFixed(1)} s</p></div>`);
      if (st.elapsed >= GAP) { st.state = 'run'; st.elapsed = 0; showVeil(''); }
    } else if (st.state === 'run') {
      const c = st.cur; c.t += dt;
      updateTarget(c, dt);
      const on = measure(c, dt);
      hud(`Round ${st.round + 1} / ${ROUNDS} · ${st.which === 'A' ? 'Sensibilité haute' : 'Sensibilité basse'}`, c.t < TRACK ? 'Suivi' : 'Micro-ajustements', `${round1(c.cm).toString().replace('.',',')} cm/360`, c.t / TRIAL);
      draw(on);
      if (c.t >= TRIAL) {
        const res = finishTrial();
        if (st.which === 'A') { st.rounds.push({A: res}); st.which = 'B'; }
        else {
          const R = st.rounds[st.round]; R.B = res; R.why = decide(R.A, R.B); R.range = [round1(st.lo), round1(st.hi)];
          st.round++; st.which = 'A';
        }
        if (st.round >= ROUNDS) return finish();
        nextTrial(); st.state = 'gap'; st.elapsed = 0;
      }
      return;
    }
    draw(false);
  }

  function loop(){ cancelAnimationFrame(raf); const f = now => { if (!st) return; step(now); if (st && st.state !== 'done') raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); }

  /* ---------- Dessin de l'arène ---------- */
  let cv, g, W = 0, H = 0;
  function resize(){
    cv = document.getElementById('cv'); if (!cv) return;
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); W = cv.width; H = cv.height; g = cv.getContext('2d');
  }
  const tanH = Math.tan(HFOV / 2 * Math.PI / 180);
  function proj(dy, dp){ const k = W / 2 / tanH; return [W / 2 + Math.tan(dy * Math.PI / 180) * k, H / 2 - Math.tan(dp * Math.PI / 180) * k]; }
  function draw(on){
    if (!g) return;
    const v = st.view;
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#141826'); bg.addColorStop(.55, '#0d1018'); bg.addColorStop(1, '#07080c');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.lineWidth = Math.max(1, W / 900);
    for (let a = -90; a <= 90; a += 6) { const [x] = proj(a - v.yaw, 0); if (x < -5 || x > W + 5) continue; g.strokeStyle = a % 30 === 0 ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.05)'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let p = -30; p <= 30; p += 6) { const [, y] = proj(0, p - v.pitch); g.strokeStyle = p === 0 ? 'rgba(255,75,31,.25)' : 'rgba(255,255,255,.05)'; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    if (st.state === 'run' || st.state.startsWith('pause')) {
      const T = st.cur.target, [x, y] = proj(T.yaw - v.yaw, T.pitch - v.pitch), r = Math.tan(RADIUS * Math.PI / 180) * (W / 2 / tanH);
      const gl = g.createRadialGradient(x, y, 0, x, y, r * 3.2); gl.addColorStop(0, 'rgba(255,90,40,.45)'); gl.addColorStop(1, 'rgba(255,90,40,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(x, y, r * 3.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ff4b1f'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffd0c0'; g.beginPath(); g.arc(x - r * .3, y - r * .3, r * .3, 0, Math.PI * 2); g.fill();
    }
    const c = W / 2, m = H / 2, s = W / 120;
    g.strokeStyle = on ? '#2fd38a' : '#ffffff'; g.lineWidth = Math.max(2, W / 600);
    g.beginPath(); g.moveTo(c - s, m); g.lineTo(c - s * .35, m); g.moveTo(c + s * .35, m); g.lineTo(c + s, m); g.moveTo(c, m - s); g.lineTo(c, m - s * .35); g.moveTo(c, m + s * .35); g.lineTo(c, m + s); g.stroke();
  }

  function onMove(e){
    if (!st || st.state !== 'run' || document.pointerLockElement !== document.getElementById('arena')) return;
    const deg = 360 / (st.cur.cm / 2.54 * st.dpi);                 // degrés par « count » de souris
    st.view.yaw += e.movementX * deg;
    st.view.pitch = Math.max(-60, Math.min(60, st.view.pitch - e.movementY * deg));
  }

  /* ---------- Résultat ---------- */
  async function finish(){
    st.state = 'done'; cancelAnimationFrame(raf);
    if (document.pointerLockElement) document.exitPointerLock();
    const tested = st.rounds.flatMap(r => [r.A, r.B]).filter(t => t.cm >= st.lo - .01 && t.cm <= st.hi + .01);
    const best = tested.sort((a, b) => b.score - a.score)[0];
    const mid = (st.lo + st.hi) / 2, final = round1(best ? (mid + best.cm) / 2 : mid);
    st.final = final;
    let conv = null; try { conv = await api.sensConvert(final, st.dpi); } catch (e) {}
    ctx.main().innerHTML = `<div class="lab"><h1>Ton résultat <span>SensLab</span></h1>
      <div class="res"><div><p class="note" style="margin:0">Sensibilité recommandée</p><div class="big">${String(final).replace('.',',')}</div><p style="margin:6px 0 0;font-weight:600">cm/360 à ${st.dpi} DPI</p>
        <p class="note">Intervalle retenu : ${String(round1(st.lo)).replace('.',',')} à ${String(round1(st.hi)).replace('.',',')} cm. Plus le chiffre est grand, plus il faut bouger la souris pour tourner.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px"><button class="btn acc" data-act="sens-save">Enregistrer ce résultat</button><button class="btn soft" data-act="sens-restart">Refaire le test</button></div><p class="err" id="saveErr"></p></div>
      <div>${conv ? convTable(conv) : '<p class="err">Conversion indisponible : le serveur ne répond pas.</p>'}</div></div>
      <h2 style="font-size:22px;margin-top:28px">Détail des 4 rounds</h2>
      <div style="overflow-x:auto"><table><thead><tr><th>Round</th><th>Haute (cm)</th><th>Score</th><th>Tendance</th><th>Basse (cm)</th><th>Score</th><th>Tendance</th><th>Nouvel intervalle</th></tr></thead><tbody>
      ${st.rounds.map((r, i) => { const a = verdict(r.A.bias), b = verdict(r.B.bias); return `<tr><td>${i + 1}</td><td class="num">${fr(r.A.cm)}</td><td class="num">${r.A.score}</td><td><span class="verd ${a[0]}">${a[1]}</span></td><td class="num">${fr(r.B.cm)}</td><td class="num">${r.B.score}</td><td><span class="verd ${b[0]}">${b[1]}</span></td><td class="num">${fr(r.range[0])} – ${fr(r.range[1])}</td></tr>`; }).join('')}
      </tbody></table></div>
      <p class="note" style="margin-top:12px">Le score combine le temps passé sur la cible pendant le suivi (60 %) et la vitesse pour reprendre la cible après chaque saut (40 %). À ajuster ensuite en jeu de quelques pourcents si besoin.</p></div>`;
  }

  /* ---------- Interactions ---------- */
  document.addEventListener('mousemove', onMove);
  addEventListener('resize', () => { if (st && st.state !== 'done') resize(); });
  document.addEventListener('submit', async e => {
    if (e.target.id === 'senscfg') {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target)), dpi = parseInt(f.dpi, 10), sens = parseFloat(f.sens);
      localStorage.setItem('ludex_sens_cfg', JSON.stringify({...JSON.parse(localStorage.getItem('ludex_sens_cfg') || '{}'), dpi, game: f.game, sens: f.sens}));
      if (!(dpi >= 100 && dpi <= 32000)) { document.getElementById('serr').textContent = 'Indique un DPI entre 100 et 32 000.'; return; }
      let lo = 20, hi = 60;
      if (f.game && sens > 0) {
        try { const c = (await api.sensCurrent(f.game, sens, dpi)).cm360; lo = Math.max(5, c * .6); hi = Math.min(200, c * 1.6); }
        catch (err) { document.getElementById('serr').textContent = err.message; return; }
      }
      begin(dpi, lo, hi);
    }
    if (e.target.id === 'quickconv') {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target)), out = document.getElementById('quickout');
      try { out.innerHTML = convTable(await api.sensConvert(parseFloat(f.cm), parseInt(f.dpi, 10))); localStorage.setItem('ludex_sens_cfg', JSON.stringify({...JSON.parse(localStorage.getItem('ludex_sens_cfg') || '{}'), cm: f.cm})); }
      catch (err) { out.innerHTML = `<p class="err">${ctx.esc(err.message)}</p>`; }
    }
  });
  document.addEventListener('click', async e => {
    const cp = e.target.closest('[data-copy]');
    if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); ctx.toast('Copié : ' + cp.dataset.copy); } catch (err) { ctx.toast('Copie impossible, sélectionne le texte à la main.'); } return; }
    const vw = e.target.closest('[data-sensview]');
    if (vw) { const [cm, dpi] = vw.dataset.sensview.split('|'); const out = document.getElementById('quickout'); try { out.innerHTML = convTable(await api.sensConvert(cm, dpi)); out.scrollIntoView({behavior: 'smooth', block: 'center'}); } catch (err) {} return; }
    const dl = e.target.closest('[data-sensdel]');
    if (dl) { try { await api.deleteSens(dl.dataset.sensdel, ctx.pseudo()); ctx.toast('Résultat supprimé.'); loadHistory(); } catch (err) { ctx.toast(err.message); } return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'sens-abort' || act === 'sens-restart') { stop(); render(); }
    if (act === 'sens-save') {
      const pseudo = ctx.pseudo() || await ctx.askPseudo(); if (!pseudo) return;
      try { await api.saveSens({pseudo, dpi: st.dpi, cm360: st.final, rounds: st.rounds}); ctx.toast('Calibrage enregistré.'); e.target.disabled = true; }
      catch (err) { document.getElementById('saveErr').textContent = err.message; }
    }
  });

  function stop(){ cancelAnimationFrame(raf); if (document.pointerLockElement) document.exitPointerLock(); st = null; }
  function render(){ ctx.main().innerHTML = intro(); loadHistory(); }
  return {init: c => { ctx = c; }, render, stop, active: () => !!st && st.state !== 'done'};
})();
