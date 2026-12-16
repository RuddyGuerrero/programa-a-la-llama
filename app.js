{
  const E = window.LlamaEngine;
  const $ = id => document.getElementById(id);
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'llama-bot-v1';
  const CHOC = '<svg viewBox="0 0 16 12" shape-rendering="crispEdges"><rect x="0" y="0" width="16" height="12" fill="#3b1d0e"/><rect x="1" y="1" width="14" height="10" fill="#7a3f1d"/><path d="M1 1h4v4H1zM6 1h4v4H6zM11 1h4v4h-4zM1 6h4v5H1zM6 6h4v5H6zM11 6h4v5h-4z" fill="#9a5528"/><rect x="0" y="7" width="16" height="5" fill="#ff1f4b"/><rect x="0" y="7" width="16" height="1" fill="#ff8aa0"/><rect x="6" y="8" width="4" height="3" fill="#fff"/></svg>';
  const CHIPS = {
    avanza: 'avanza()', izq: 'gira_izq()', der: 'gira_der()', coge: 'coge()', espera: 'espera()', salta: 'salta()',
    repite: 'repite(2) {\n  \n}', funcion: 'funcion F() {\n  \n}\nF()'
  };
  const ALL = ['avanza', 'izq', 'der', 'coge', 'espera', 'salta', 'repite', 'funcion'];

  const fresh = () => ({
    lvl: 0,
    codes: { 0: 'avanza(2)\n' },
    teams: ['Equipo 1', 'Equipo 2', 'Equipo 3', 'Equipo 4'].map(n => ({ n, p: 0 })),
    active: 0,
    fails: {}, scored: {}, done: {}
  });
  let st = fresh();
  let sim = null, timer = null, running = false;

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage may be unavailable */ }
  }
  function load(data) {
    let d = data && data.lvl !== undefined ? data : null;
    if (!d) { try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; } }
    if (d && Array.isArray(d.teams)) st = Object.assign(fresh(), d);
    if (!(st.lvl >= 0 && st.lvl < E.LEVELS.length)) st.lvl = 0;
  }

  const lv = () => E.LEVELS[st.lvl];

  function renderLevels() {
    $('levels').innerHTML = E.LEVELS.map((l, i) =>
      `<button type="button" data-i="${i}" class="${i === st.lvl ? 'on' : ''} ${st.done[i] ? 'done' : ''}"><b>${st.done[i] ? '★' : i + 1}</b>${esc(l.name)}</button>`).join('');
  }

  function mission(l) {
    const s = E.init(l);
    const parts = [];
    if (s.total) parts.push(`coge ${s.total === 1 ? 'el chocolate' : 'los ' + s.total + ' chocolates'}`);
    if (s.goal) parts.push('mete el balón en la portería');
    if (s.pink) parts.push('llega hasta la llama rosa');
    const txt = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' y ' + parts[parts.length - 1] : parts[0];
    return txt.charAt(0).toUpperCase() + txt.slice(1) + `. Máximo ${l.max} instrucciones.` + (s.cars.length ? ' ¡Cuidado con los coches!' : '');
  }

  function renderPanel() {
    const l = lv();
    $('lvTitle').textContent = `Nivel ${st.lvl + 1} · ${l.name}`;
    $('mTitle').textContent = l.name;
    $('mText').textContent = mission(l);
    $('mTip').textContent = l.tip;
    const allow = l.allow || ALL;
    $('chips').innerHTML = allow.map(k => `<button type="button" data-k="${k}">${esc(CHIPS[k].split('\n')[0].replace('{', '{ }').replace('{ } ', '{ }'))}</button>`).join('');
    $('code').value = st.codes[st.lvl] ?? '// Escribe aquí vuestro programa\n';
    updateCount();
  }

  function buildBoard() {
    const l = lv();
    const b = $('board');
    const w = l.map[0].length, h = l.map.length;
    b.style.setProperty('--w', w);
    b.style.setProperty('--h', h);
    b.querySelectorAll('.cell,.spr').forEach(n => n.remove());
    const cells = [];
    l.map.forEach((row, y) => [...row].forEach((ch, x) => {
      cells.push(`<div class="cell ${ch === '#' ? 'wall' : (x + y) % 2 ? 'alt' : ''}"></div>`);
    }));
    b.insertAdjacentHTML('afterbegin', cells.join(''));
    sim = E.init(l);
    drawSprites(null);
    $('turn').textContent = 'Turno 0';
  }

  const at = (x, y) => `left:calc(${x} * 100% / var(--w));top:calc(${y} * 100% / var(--h))`;
  let facing = -1;

  function drawSprites(boomAt) {
    const b = $('board');
    b.querySelectorAll('.spr').forEach(n => n.remove());
    const s = sim;
    const out = [];
    if (s.goal) out.push(`<div class="spr goal" style="${at(s.goal.x, s.goal.y)}"><img src="spr/goal.png" alt="Portería"></div>`);
    for (const k of s.choc) {
      const [x, y] = k.split(',').map(Number);
      out.push(`<div class="spr choc" style="${at(x, y)}">${CHOC}</div>`);
    }
    if (s.pink) out.push(`<div class="spr pink" style="${at(s.pink.x, s.pink.y)}"><img src="spr/pink.png" alt="Llama rosa"></div>`);
    if (s.ball) out.push(`<div class="spr ball" id="sBall" style="${at(s.ball.x, s.ball.y)}"><img src="spr/ball.png" alt="Balón"></div>`);
    s.cars.forEach((c, i) => {
      const p = E.carPos(c);
      out.push(`<div class="spr car" id="sCar${i}" style="${at(p.x, p.y)}"><img src="spr/car.png" alt="Coche"></div>`);
    });
    const L = s.llama;
    if (L.d === 1) facing = -1; else if (L.d === 3) facing = 1;
    out.push(`<div class="spr llama" id="sLlama" style="${at(L.x, L.y)};--fx:${facing};--rot:${L.d * 90}deg"><img src="spr/llama.png" alt="Llama azul"><i></i></div>`);
    if (boomAt) out.push(`<div class="spr boom" style="${at(boomAt.x, boomAt.y)}"></div>`);
    b.insertAdjacentHTML('beforeend', out.join(''));
  }

  // Moves existing sprites so CSS transitions animate the step.
  function moveSprites() {
    const s = sim;
    const L = s.llama;
    if (L.d === 1) facing = -1; else if (L.d === 3) facing = 1;
    const ll = $('sLlama');
    ll.setAttribute('style', `${at(L.x, L.y)};--fx:${facing};--rot:${L.d * 90}deg`);
    if (s.ball) $('sBall').setAttribute('style', at(s.ball.x, s.ball.y));
    s.cars.forEach((c, i) => {
      const p = E.carPos(c);
      const n = $('sCar' + i);
      const prev = c.path[(c.i - 1 + c.path.length) % c.path.length];
      const fx = p.x > prev[0] ? 1 : p.x < prev[0] ? -1 : (n.style.getPropertyValue('--fx') || 1);
      n.setAttribute('style', `${at(p.x, p.y)};--fx:${fx}`);
    });
    const shown = $('board').querySelectorAll('.spr.choc').length;
    if (shown !== s.choc.size) drawSprites(null);
  }

  function gutter(cur, err) {
    const n = $('code').value.split('\n').length;
    $('gut').innerHTML = Array.from({ length: n }, (_, i) => {
      const k = i + 1;
      return k === err ? `<span class="err">${k}</span>` : k === cur ? `<span class="cur">${k}</span>` : String(k);
    }).join('\n');
    $('gut').scrollTop = $('code').scrollTop;
  }

  function updateCount() {
    const l = lv();
    let c = 0;
    try { c = E.parse($('code').value).count; } catch (e) { c = null; }
    const el = $('count');
    el.textContent = `${c ?? '?'} / ${l.max} instrucciones`;
    el.className = c !== null && c > l.max ? 'over' : '';
    gutter();
  }

  function say(text, cls) {
    $('msg').textContent = text;
    $('msg').className = cls || '';
  }

  function overlay(kind, title, text) {
    const o = $('over');
    o.className = 'show ' + kind;
    $('overT').textContent = title;
    $('overP').textContent = text;
    $('overBtn').textContent = kind === 'win' && st.lvl < E.LEVELS.length - 1 ? 'Siguiente nivel' : 'Seguir';
  }
  function hideOverlay() { $('over').className = ''; }

  function stop() {
    clearTimeout(timer);
    running = false;
    $('go').disabled = false;
    $('who').disabled = false;
  }

  function teamName(i) { return st.teams[i] ? st.teams[i].n || `Equipo ${i + 1}` : 'Equipo'; }

  function onFail(text, line, where) {
    stop();
    const k = `${st.active}-${st.lvl}`;
    st.fails[k] = (st.fails[k] || 0) + 1;
    save();
    if (where) drawSprites(where);
    $('board').classList.remove('shake');
    void $('board').offsetWidth;
    $('board').classList.add('shake');
    gutter(null, line);
    say(line ? `Línea ${line}: ${text}` : text, 'bad');
    overlay('bad', `¡Bug! · ${teamName(st.active)}`, `${text}. ${teamName(st.active)} lleva ${st.fails[k]} ${st.fails[k] === 1 ? 'fallo' : 'fallos'} en este nivel.`);
  }

  function onWin(count) {
    stop();
    const l = lv();
    const k = `${st.active}-${st.lvl}`;
    let text;
    if (st.scored[k]) {
      text = `${teamName(st.active)} ya cobró este nivel.`;
    } else {
      const pts = Math.max(Math.round(l.pts * 0.4), l.pts - 20 * (st.fails[k] || 0));
      st.teams[st.active].p += pts;
      st.scored[k] = true;
      text = `+${pts} puntos para ${teamName(st.active)} con ${count} instrucciones.`;
    }
    st.done[st.lvl] = true;
    save();
    renderLevels();
    renderTeams();
    gutter();
    say('¡Nivel superado! ' + text, 'good');
    overlay('win', `¡Nivel superado, ${teamName(st.active)}!`, text);
  }

  function run() {
    if (running) return;
    hideOverlay();
    const l = lv();
    const src = $('code').value;
    st.codes[st.lvl] = src;
    save();
    let prog, acts;
    try { prog = E.parse(src); } catch (e) { say(`Línea ${e.line}: ${e.message}`, 'bad'); gutter(null, e.line); return; }
    const bad = E.forbidden(prog, l);
    if (bad) { say(`Línea ${bad.line}: ${bad.msg}`, 'bad'); gutter(null, bad.line); return; }
    if (prog.count > l.max) { say(`Usáis ${prog.count} instrucciones y el máximo es ${l.max}. Toca usar bucles o funciones.`, 'bad'); return; }
    if (!prog.main.length) { say('El programa está vacío.', 'bad'); return; }
    try { acts = E.expand(prog); } catch (e) { say(`Línea ${e.line}: ${e.message}`, 'bad'); gutter(null, e.line); return; }
    sim = E.init(l);
    facing = -1;
    drawSprites(null);
    running = true;
    $('go').disabled = true;
    say(`Ejecutando · juega ${teamName(st.active)}`);
    $('who').disabled = true;
    let i = 0;
    const delay = Number($('speed').value) || 320;
    const stepOnce = () => {
      if (i >= acts.length) {
        const miss = E.missing(sim);
        onFail(miss.length ? `Se acabó el programa: ${miss.join(' y ')}` : 'Se acabó el programa', null, null);
        return;
      }
      const a = acts[i++];
      gutter(a.line);
      const f = E.tick(sim, a.op);
      $('turn').textContent = `Turno ${sim.t}`;
      if (f) { moveSprites(); onFail(f, a.line, { x: sim.llama.x, y: sim.llama.y }); return; }
      moveSprites();
      if (E.won(sim)) { timer = setTimeout(() => onWin(prog.count), delay); return; }
      timer = setTimeout(stepOnce, delay);
    };
    timer = setTimeout(stepOnce, 150);
  }

  function renderTeams() {
    $('teamList').innerHTML = st.teams.map((t, i) => `
      <div class="team ${i === st.active ? 'on' : ''}">
        <input id="team-${i}" data-i="${i}" value="${esc(t.n)}" aria-label="Nombre del equipo ${i + 1}">
        <div class="pts">${t.p}</div>
        <div class="row">
          <button type="button" class="pick" data-pick="${i}">${i === st.active ? 'Juega ahora' : 'Elegir'}</button>
          <button type="button" data-adj="${i}" data-v="-10" aria-label="Restar 10">−</button>
          <button type="button" data-adj="${i}" data-v="10" aria-label="Sumar 10">+</button>
        </div>
      </div>`).join('');
  }

  function renderWho() {
    $('who').innerHTML = st.teams.map((t, i) => `<option value="${i}"${i === st.active ? ' selected' : ''}>${esc(t.n || 'Equipo ' + (i + 1))}</option>`).join('');
  }

  function selectLevel(i) {
    stop();
    hideOverlay();
    st.codes[st.lvl] = $('code').value;
    st.lvl = i;
    save();
    renderLevels();
    renderPanel();
    buildBoard();
    say('');
    const btn = $('levels').querySelector(`[data-i="${i}"]`);
    if (btn) btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function insert(text) {
    const ta = $('code');
    const a = ta.selectionStart, b = ta.selectionEnd, v = ta.value;
    const before = v.slice(0, a);
    const pre = before && !before.endsWith('\n') ? '\n' : '';
    const ins = pre + text + '\n';
    ta.value = before + ins + v.slice(b);
    const caret = text.includes('{\n  \n}') ? before.length + pre.length + text.indexOf('\n  \n') + 3 : before.length + ins.length;
    ta.focus();
    ta.setSelectionRange(caret, caret);
    st.codes[st.lvl] = ta.value;
    save();
    updateCount();
  }

  function start(data) {
    load(data);
    renderLevels();
    renderPanel();
    buildBoard();
    renderTeams();
    renderWho();

    $('levels').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) selectLevel(Number(b.dataset.i));
    });
    $('levels').addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' && st.lvl < E.LEVELS.length - 1) selectLevel(st.lvl + 1);
      if (e.key === 'ArrowLeft' && st.lvl > 0) selectLevel(st.lvl - 1);
    });
    $('chips').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) insert(CHIPS[b.dataset.k]);
    });
    $('code').addEventListener('input', () => { st.codes[st.lvl] = $('code').value; save(); updateCount(); });
    $('code').addEventListener('scroll', () => { $('gut').scrollTop = $('code').scrollTop; });
    $('code').addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
      if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault();
        const ta = e.target, a = ta.selectionStart;
        ta.value = ta.value.slice(0, a) + '  ' + ta.value.slice(ta.selectionEnd);
        ta.setSelectionRange(a + 2, a + 2);
      }
    });
    $('go').addEventListener('click', run);
    $('who').addEventListener('change', e => { st.active = Number(e.target.value); save(); renderTeams(); });
    $('reset').addEventListener('click', () => { stop(); hideOverlay(); buildBoard(); gutter(); say(''); });
    $('clear').addEventListener('click', () => { $('code').value = ''; st.codes[st.lvl] = ''; save(); updateCount(); $('code').focus(); });
    $('overBtn').addEventListener('click', () => {
      const won = $('over').classList.contains('win');
      hideOverlay();
      if (won && st.lvl < E.LEVELS.length - 1) selectLevel(st.lvl + 1);
      else { buildBoard(); gutter(); }
    });
    $('teamList').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.pick !== undefined) st.active = Number(b.dataset.pick);
      if (b.dataset.adj !== undefined) st.teams[Number(b.dataset.adj)].p += Number(b.dataset.v);
      save();
      renderTeams();
      renderWho();
    });
    $('teamList').addEventListener('input', e => {
      const i = Number(e.target.dataset.i);
      if (st.teams[i]) { st.teams[i].n = e.target.value; save(); renderWho(); }
    });
    window.addEventListener('storage', e => {
      if (e.key !== KEY || running) return;
      load(null);
      renderLevels();
      renderTeams();
      renderWho();
      $('code').value = st.codes[st.lvl] ?? '// Escribe aquí vuestro programa\n';
      updateCount();
    });

    window.claude?.hot?.snapshot?.(() => ({ ...st, codes: { ...st.codes, [st.lvl]: $('code').value } }));
  }

  if (window.claude?.hot?.ready) window.claude.hot.ready(start);
  else start(window.claude?.hot?.data ?? {});
}
