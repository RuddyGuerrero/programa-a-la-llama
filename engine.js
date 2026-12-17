// Llama bot engine: parser, interpreter and levels. Pure logic, no DOM.
(function (root) {
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N E S W

  const CMDS = {
    avanza: 'avanza', avanzar: 'avanza', adelante: 'avanza',
    gira_izq: 'izq', gira_izquierda: 'izq', izquierda: 'izq',
    gira_der: 'der', gira_derecha: 'der', derecha: 'der',
    coge: 'coge', coger: 'coge',
    salta: 'salta', saltar: 'salta',
    espera: 'espera', esperar: 'espera'
  };
  const TAKES_N = { avanza: 10, espera: 10 };
  const MAX_TICKS = 400;

  class CodeError extends Error {
    constructor(line, msg) { super(msg); this.line = line; }
  }

  function tokenize(src) {
    const toks = [];
    const lines = src.split('\n');
    lines.forEach((raw, i) => {
      const line = raw.replace(/(\/\/|#).*$/, '');
      const re = /\s*([A-Za-z_\u00C0-\u017F][\w\u00C0-\u017F]*|\d+|[(){};,]|\S)/gy;
      let m;
      while ((m = re.exec(line))) toks.push({ v: m[1], line: i + 1 });
    });
    return toks;
  }

  function parse(src) {
    const toks = tokenize(src);
    let p = 0;
    const peek = () => toks[p];
    const lastLine = () => (toks.length ? toks[toks.length - 1].line : 1);
    const take = (v, what) => {
      const t = toks[p];
      if (!t) throw new CodeError(lastLine(), `Falta "${v}" al final del código`);
      if (v && t.v !== v) throw new CodeError(t.line, `Esperaba "${v}"${what ? ' ' + what : ''} y encontré "${t.v}"`);
      p++;
      return t;
    };
    const fns = {};
    const calls = [];
    let count = 0;

    function block() {
      take('{', 'para abrir el bloque');
      const body = [];
      while (peek() && peek().v !== '}') {
        const s = stmt();
        if (s) body.push(s);
      }
      take('}', 'para cerrar el bloque');
      return body;
    }

    function num(t, min, max, name) {
      const n = Number(t.v);
      if (!/^\d+$/.test(t.v)) throw new CodeError(t.line, `${name} necesita un número, no "${t.v}"`);
      if (n < min || n > max) throw new CodeError(t.line, `${name}(${n}): usa un número entre ${min} y ${max}`);
      return n;
    }

    function stmt() {
      const t = take();
      if (t.v === ';' || t.v === ',') return null;
      const name = t.v.toLowerCase();
      if (name === 'funcion' || name === 'función') {
        throw new CodeError(t.line, 'Las funciones se definen fuera de otros bloques');
      }
      if (name === 'repite' || name === 'repetir') {
        take('(', 'después de repite');
        const n = num(take(), 1, 20, 'repite');
        take(')');
        count++;
        return { op: 'repite', n, body: block(), line: t.line };
      }
      if (!/^[A-Za-z_\u00C0-\u017F]/.test(t.v)) throw new CodeError(t.line, `No entiendo "${t.v}"`);
      take('(', `después de ${t.v}`);
      let n = 1;
      if (peek() && peek().v !== ')') {
        const nt = take();
        const op = CMDS[name];
        if (!op || !TAKES_N[op]) throw new CodeError(nt.line, `${t.v}() no lleva número`);
        n = num(nt, 1, TAKES_N[op], t.v);
      }
      take(')', `para cerrar ${t.v}(`);
      count++;
      if (CMDS[name]) return { op: CMDS[name], n, line: t.line };
      calls.push(t);
      return { op: 'call', name: t.v, line: t.line };
    }

    const main = [];
    while (peek()) {
      const t = peek();
      const low = t.v.toLowerCase();
      if (low === 'funcion' || low === 'función') {
        p++;
        const nt = take();
        if (!/^[A-Za-z_]\w*$/.test(nt.v) || CMDS[nt.v.toLowerCase()] || nt.v === 'repite') {
          throw new CodeError(nt.line, `"${nt.v}" no vale como nombre de función`);
        }
        if (fns[nt.v]) throw new CodeError(nt.line, `La función ${nt.v} ya existe`);
        take('(');
        take(')');
        fns[nt.v] = block();
      } else {
        const s = stmt();
        if (s) main.push(s);
      }
    }
    for (const c of calls) {
      if (!fns[c.v]) throw new CodeError(c.line, `No conozco "${c.v}()". ¿Lo escribiste bien?`);
    }
    return { main, fns, count };
  }

  // Flattens the program into one action per tick.
  function expand(prog) {
    const out = [];
    function walk(list, depth) {
      if (depth > 30) throw new CodeError(list[0] ? list[0].line : 1, 'Demasiadas llamadas dentro de llamadas');
      for (const s of list) {
        if (out.length > MAX_TICKS) throw new CodeError(s.line, `Tu programa no termina nunca (más de ${MAX_TICKS} pasos)`);
        if (s.op === 'repite') for (let i = 0; i < s.n; i++) walk(s.body, depth + 1);
        else if (s.op === 'call') walk(prog.fns[s.name], depth + 1);
        else if (s.op === 'avanza' || s.op === 'espera') for (let i = 0; i < s.n; i++) out.push({ op: s.op, line: s.line });
        else out.push({ op: s.op, line: s.line });
      }
    }
    walk(prog.main, 0);
    return out;
  }

  const key = (x, y) => x + ',' + y;

  function init(level) {
    const rows = level.map;
    const h = rows.length;
    const w = rows[0].length;
    const s = { w, h, walls: new Set(), choc: new Set(), llama: null, pink: null, goal: null, ball: null, cars: [], t: 0, got: 0, total: 0 };
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '#') s.walls.add(key(x, y));
      if (ch === 'C') s.choc.add(key(x, y));
      if (ch === 'L') s.llama = { x, y, d: level.dir };
      if (ch === 'P') s.pink = { x, y };
      if (ch === 'G') s.goal = { x, y };
      if (ch === 'B') s.ball = { x, y };
    }));
    s.total = s.choc.size;
    s.cars = (level.cars || []).map(c => ({ path: c.path, i: c.start || 0 }));
    return s;
  }

  const carPos = c => ({ x: c.path[c.i][0], y: c.path[c.i][1] });
  const inside = (s, x, y) => x >= 0 && y >= 0 && x < s.w && y < s.h;
  const blocked = (s, x, y) => !inside(s, x, y) || s.walls.has(key(x, y));

  // Runs one tick. Returns null if fine, or a failure message.
  function tick(s, op) {
    const L = s.llama;
    const [dx, dy] = DIRS[L.d];
    const from = { x: L.x, y: L.y };
    if (op === 'izq') L.d = (L.d + 3) % 4;
    else if (op === 'der') L.d = (L.d + 1) % 4;
    else if (op === 'coge') {
      const k = key(L.x, L.y);
      if (!s.choc.has(k)) return 'Aquí no hay ningún chocolate';
      s.choc.delete(k);
      s.got++;
    } else if (op === 'avanza') {
      const nx = L.x + dx, ny = L.y + dy;
      if (!inside(s, nx, ny)) return 'La llama se ha salido del campo';
      if (s.walls.has(key(nx, ny))) return '¡Choque contra un arbusto!';
      if (s.ball && s.ball.x === nx && s.ball.y === ny) {
        const bx = nx + dx, by = ny + dy;
        const onPink = s.pink && s.pink.x === bx && s.pink.y === by;
        if (blocked(s, bx, by) || s.choc.has(key(bx, by)) || onPink) return 'El balón no se puede mover hacia allí';
        s.ball = { x: bx, y: by };
      }
      L.x = nx; L.y = ny;
    } else if (op === 'salta') {
      const nx = L.x + 2 * dx, ny = L.y + 2 * dy;
      if (!inside(s, nx, ny)) return 'La llama ha saltado fuera del campo';
      if (s.walls.has(key(nx, ny))) return 'Ha caído encima de un arbusto';
      if (s.ball && s.ball.x === nx && s.ball.y === ny) return 'Ha caído encima del balón';
      L.x = nx; L.y = ny;
    }
    // op 'espera' does nothing
    s.t++;
    for (const c of s.cars) {
      const before = carPos(c);
      c.i = (c.i + 1) % c.path.length;
      const now = carPos(c);
      const hit = now.x === L.x && now.y === L.y;
      const swap = before.x === L.x && before.y === L.y && now.x === from.x && now.y === from.y;
      if (hit || swap) return '¡Atropello! El coche se llevó a la llama';
    }
    return null;
  }

  function won(s) {
    if (s.choc.size) return false;
    if (s.pink && !(s.llama.x === s.pink.x && s.llama.y === s.pink.y)) return false;
    if (s.goal && !(s.ball && s.ball.x === s.goal.x && s.ball.y === s.goal.y)) return false;
    return true;
  }

  function missing(s) {
    const out = [];
    if (s.choc.size) out.push(s.choc.size === 1 ? 'queda 1 chocolate' : `quedan ${s.choc.size} chocolates`);
    if (s.goal && !(s.ball && s.ball.x === s.goal.x && s.ball.y === s.goal.y)) out.push('el balón no está en la portería');
    if (s.pink && !(s.llama.x === s.pink.x && s.llama.y === s.pink.y)) out.push('no llegaste a la llama rosa');
    return out;
  }

  const LABEL = { avanza: 'avanza()', izq: 'gira_izq()', der: 'gira_der()', coge: 'coge()', salta: 'salta()', espera: 'espera()', repite: 'repite', funcion: 'funcion' };

  // Returns {line,msg} for the first command this level does not allow, or null.
  function forbidden(prog, level) {
    const allow = level.allow;
    if (!allow) return null;
    if (Object.keys(prog.fns).length && !allow.includes('funcion')) return { line: 1, msg: 'En este nivel todavía no hay funciones' };
    let found = null;
    const walk = list => list.forEach(st => {
      if (found) return;
      if (st.op !== 'call' && !allow.includes(st.op)) found = { line: st.line, msg: `En este nivel no se puede usar ${LABEL[st.op]}` };
      if (st.body) walk(st.body);
    });
    walk(prog.main);
    Object.values(prog.fns).forEach(walk);
    return found;
  }

  // Runs a whole program without animation.
  function run(level, src) {
    let prog;
    try { prog = parse(src); } catch (e) { return { result: 'error', msg: e.message, line: e.line }; }
    const bad = forbidden(prog, level);
    if (bad) return { result: 'error', msg: bad.msg, line: bad.line };
    if (prog.count > level.max) return { result: 'error', msg: `Usas ${prog.count} instrucciones y el máximo es ${level.max}`, count: prog.count };
    let acts;
    try { acts = expand(prog); } catch (e) { return { result: 'error', msg: e.message, line: e.line }; }
    const s = init(level);
    for (const a of acts) {
      const f = tick(s, a.op);
      if (f) return { result: 'fail', msg: f, line: a.line, count: prog.count, state: s };
      if (won(s)) return { result: 'win', count: prog.count, state: s };
    }
    return { result: 'short', msg: missing(s).join(' y '), count: prog.count, state: s };
  }

  const bounce = (x, y1, y2) => {
    const p = [];
    for (let y = y1; y <= y2; y++) p.push([x, y]);
    for (let y = y2 - 1; y > y1; y--) p.push([x, y]);
    return p;
  };
  const bounceX = (y, x1, x2) => bounce(0, x1, x2).map(([, v]) => [v, y]);

  const LEVELS = [
    {
      name: 'Primeros pasos', allow: ['avanza','coge'], pts: 50, dir: 1, max: 4,
      tip: 'avanza(n) camina n casillas. coge() recoge el chocolate de la casilla donde estás.',
      map: [
        '#######',
        '#.....#',
        '#L.C.P#',
        '#.....#',
        '#######'
      ]
    },
    {
      name: 'Curvas', allow: ['avanza','coge','izq','der'], pts: 80, dir: 1, max: 8,
      tip: 'gira_der() y gira_izq() giran sin moverse. Piensa hacia dónde mira la llama, no hacia dónde miras tú.',
      map: [
        '#######',
        '#L..###',
        '###.###',
        '###C..#',
        '#####P#',
        '#######'
      ]
    },
    {
      name: 'La escalera', allow: ['avanza','coge','izq','der','repite'], pts: 120, dir: 2, max: 7,
      tip: 'Si algo se repite, usa repite(n) { ... }. Un repite cuenta como 1 instrucción más las de dentro.',
      map: [
        '########',
        '#L######',
        '#C.#####',
        '##C.####',
        '###C.###',
        '####C.##',
        '#####P##',
        '########'
      ]
    },
    {
      name: 'Hora punta', allow: ['avanza','coge','izq','der','repite','espera'], pts: 150, dir: 1, max: 7,
      tip: 'Los coches se mueven una casilla cada vez que la llama hace algo. espera() se queda quieta un turno.',
      map: [
        '#########',
        '###.#.###',
        '###.#.###',
        '#LC.C.CP#',
        '###.#.###',
        '###.#.###',
        '#########'
      ],
      cars: [{ path: bounce(3, 1, 5), start: 3 }, { path: bounce(5, 1, 5), start: 3 }]
    },
    {
      name: 'Salto de arbustos', allow: ['avanza','coge','izq','der','repite','espera','salta'], pts: 150, dir: 1, max: 5,
      tip: 'salta() avanza 2 casillas por encima de lo que haya en medio. No puede caer en un arbusto.',
      map: [
        '###########',
        '#L.#C#.#C#P',
        '###########'
      ]
    },
    {
      name: '¡Gol!', allow: ['avanza','coge','izq','der','repite','espera','salta'], pts: 200, dir: 1, max: 7,
      tip: 'Empuja el balón caminando contra él. Si detrás hay un arbusto, no se mueve. Ah, y no se olvida ningún chocolate.',
      map: [
        '#########',
        '#L....C.#',
        '#.##.##.#',
        '#...B...#',
        '#.##.##.#',
        '#...G...#',
        '#########'
      ]
    },
    {
      name: 'Serpiente', pts: 250, dir: 1, max: 13,
      tip: 'Crea tu propio comando: funcion F() { ... } y luego úsalo con F(). Con funciones cabe justo en 13.',
      map: [
        '#########',
        '#LCCCCC.#',
        '#######.#',
        '#.CCCCC.#',
        '#.#######',
        '#.CCCCCP#',
        '#########'
      ]
    },
    {
      name: 'Jefe final', pts: 400, dir: 1, max: 10,
      tip: 'Todo junto: saltos, coche, chocolates y balón. Sin ni una instrucción de sobra.',
      map: [
        '#########',
        '#L#C#C#C#',
        '#######.#',
        '####....#',
        '#######C#',
        '##G..B..#',
        '#########'
      ],
      cars: [{ path: bounceX(3, 4, 7), start: 0 }]
    },
    {
      name: 'La vuelta al campo', pts: 300, dir: 1, max: 5,
      tip: 'Nivel extra. Cada lado del campo es igual que los demás: si encuentras el trozo que se repite, cabe en 5.',
      map: [
        '#######',
        '#L.C..#',
        '#.###.#',
        '#C###C#',
        '#.###.#',
        '#..C..#',
        '#######'
      ]
    },
    {
      name: 'Bucles dentro de bucles', pts: 350, dir: 1, max: 7,
      tip: 'Nivel extra. Un repite puede ir dentro de otro repite. Primero piensa cómo bajar un escalón entero.',
      map: [
        '############',
        '#LCCC#######',
        '####.CCC####',
        '#######.CCC#',
        '############'
      ]
    },
    {
      name: 'La fábrica de chocolate', pts: 500, dir: 1, max: 12,
      tip: 'Nivel extra. Dentro de una función también puedes usar repite. Y al final, ¡gol!',
      map: [
        '###########',
        '#L.C#C.C#C#',
        '#G#######.#',
        '#.#######.#',
        '#B#######.#',
        '#C#C.C#C..#',
        '###########'
      ]
    },
    {
      name: 'Paso de cebra', pts: 350, dir: 1, max: 4,
      tip: 'Nivel extra. Tres carreteras y tres chocolates. Fíjate en cuándo pasan los coches: con un buen espera() cabe en 4.',
      map: [
        '############',
        '###.##.##.##',
        '###.##.##.##',
        '#L..C..C..C#',
        '###.##.##.##',
        '###.##.##.##',
        '############'
      ],
      cars: [{ path: bounce(3, 1, 5), start: 0 }, { path: bounce(6, 1, 5), start: 3 }, { path: bounce(9, 1, 5), start: 6 }]
    },
    {
      name: 'Saque de esquina', pts: 400, dir: 1, max: 9,
      tip: 'Nivel extra. El balón solo se mueve hacia donde lo empujas. Para cambiarlo de dirección tendrás que dar la vuelta y empujarlo desde otro lado.',
      map: [
        '########',
        '#...C..#',
        '#LB....#',
        '#......#',
        '#....G.#',
        '########'
      ]
    },
    {
      name: 'La gran vuelta', pts: 600, dir: 1, max: 7,
      tip: 'Nivel extra, el último. Bucles dentro de bucles y un coche que cruza el campo. Si te atropella, piensa dónde poner un espera().',
      map: [
        '#########',
        '#L.C.C..#',
        '#.#####.#',
        '#C#####C#',
        '#.......#',
        '#C#####C#',
        '#.#####.#',
        '#..C.C..#',
        '#########'
      ],
      cars: [{ path: bounceX(4, 1, 7), start: 5 }]
    }
  ];

  root.LlamaEngine = { parse, expand, init, tick, won, missing, run, forbidden, LEVELS, LABEL, DIRS, key, carPos, CodeError, MAX_TICKS };
})(typeof window !== 'undefined' ? window : globalThis);
