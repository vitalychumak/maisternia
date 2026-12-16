// Ефект-програма «Веселки»: блоки → короткий список команд (байткод) → колір кожного пікселя.
// Один формат для уроків (симулятор), пульта і прошивки на ESP32 (kartyna/firmware/src/vm.*).
// Колір — ціле 0xRRGGBB; логічні значення — 1/0; кут для sin/cos — у градусах.
(function (root) {
  const N = 64, VERSION = 2, MAX_OPS = 1024;   // v 2 — малюнки по клітинках або понад 256 команд: потрібна прошивка 0.1.15
  // Датчики (v 3, прошивка 0.1.29): номер → що означає. Уроки підставляють сюди свої числа (кнопки, повзунки, мікрофон планшета).
  // v 4 (0.1.30): «щойно…» — 1 лише в кадрі, коли це сталося; key — кнопка пульта (1 ▲, 2 ▼, 3 ◀, 4 ▶, 5 ОК), said — сказане число.
  const SENSORS = ['loud', 'clapAgo', 'claps', 'move', 'moveAgo', 'steps', 'here', 'dist', 'cameAgo', 'floors',
    'clapNow', 'moveNow', 'key', 'keyNow', 'said', 'saidNow'];
  const sensors = [0, 999, 0, 0, 999, 0, 0, 0, 999, 0, 0, 0, 0, 0, 0, 0];
  // Пам'ять ефекту (v 4): 8 чисел між кадрами, комірка 7 — рекорд. Змійка — на полі 16 × 16 клітинок.
  const MEM = 8, MEM_RECORD = 7, SNAKE_W = 16, SNAKE_MAX = 64;
  const mem = new Array(MEM).fill(0);
  const snake = {n: 0, dir: 0, grow: 0, hit: 0, gx: [], gy: [], grid: new Uint8Array(SNAKE_W * SNAKE_W)};
  const FONT = [0b111101101101111, 0b010110010010111, 0b111001111100111, 0b111001111001111, 0b101101111001001,
    0b111100111001111, 0b111100111101111, 0b111001001001001, 0b111101111101111, 0b111101111001111];
  function digits(n, u, v) {
    if (n !== n) n = 0; if (n < 0) n = 0; if (n > 9999) n = 9999;
    const k = Math.floor(n), len = k >= 1000 ? 4 : k >= 100 ? 3 : k >= 10 ? 2 : 1;
    if (!(u >= 0 && v >= 0 && v < 5 && u < len * 4)) return 0;
    const iu = Math.floor(u), iv = Math.floor(v), col = iu & 3;
    if (col === 3) return 0;
    let d = k; for (let j = len - 1 - (iu >> 2); j > 0; j--) d = Math.trunc(d / 10);
    return (FONT[d % 10] >> (14 - (iv * 3 + col))) & 1;
  }
  function snakeGrid() { snake.grid.fill(0); for (let i = snake.n - 1; i >= 0; i--) snake.grid[snake.gy[i] * SNAKE_W + snake.gx[i]] = i ? 1 : 2; }
  function snakeStart() { Object.assign(snake, {n: 3, dir: 4, grow: 0, hit: 0, gx: [8, 7, 6], gy: [8, 8, 8]}); snakeGrid(); }
  const OPP = [0, 2, 1, 4, 3];
  function snakeMove(d) {
    if (snake.n <= 0 || snake.hit) return;
    const nd = d >= 1 && d <= 4 && d === Math.floor(d) ? d : 0;
    if (nd && !(snake.n > 1 && OPP[nd] === snake.dir)) snake.dir = nd;
    const dx = snake.dir === 3 ? -1 : snake.dir === 4 ? 1 : 0, dy = snake.dir === 1 ? -1 : snake.dir === 2 ? 1 : 0;
    const hx = (snake.gx[0] + dx + SNAKE_W) % SNAKE_W, hy = (snake.gy[0] + dy + SNAKE_W) % SNAKE_W;
    const grows = snake.grow > 0 && snake.n < SNAKE_MAX;
    for (let i = 0; i < snake.n - (grows ? 0 : 1); i++) if (snake.gx[i] === hx && snake.gy[i] === hy) { snake.hit = 1; return; }
    if (snake.grow > 0) snake.grow--;
    if (grows) snake.n++;
    for (let i = snake.n - 1; i > 0; i--) { snake.gx[i] = snake.gx[i - 1]; snake.gy[i] = snake.gy[i - 1]; }
    snake.gx[0] = hx; snake.gy[0] = hy; snake.gx.length = snake.gy.length = snake.n;
    snakeGrid();
  }
  const snakeAt = (gx, gy) => gx >= 0 && gx < SNAKE_W && gy >= 0 && gy < SNAKE_W ? snake.grid[Math.trunc(gy) * SNAKE_W + Math.trunc(gx)] : 0;
  let frameR = Math.random;
  // новий ефект: пам'ять (крім рекорду) і змійка — з нуля. rnd — генератор для «випадкового» в «Кожен кадр» (тести дають свій).
  function resetState(rnd) { for (let i = 0; i < MEM; i++) if (i !== MEM_RECORD) mem[i] = 0; Object.assign(snake, {n: 0, dir: 0, grow: 0, hit: 0, gx: [], gy: []}); snake.grid.fill(0); frameR = rnd || Math.random; }
  const CELLS = 16, MAX_FRAMES = 8, MAX_SPRITES = 4, V1_OPS = 256;

  // ---------- однакова з прошивкою математика (32-бітні float, як на ESP32) ----------
  const F = Math.fround;
  const fmod = (a, b) => F(a % b);                               // fmodf: знак як у ділимого
  const clamp = v => { v = +v; if (v !== v) return 0; v = Math.floor(F(v + 0.5)); return v < 0 ? 0 : v > 255 ? 255 : v; };
  const pack = (r, g, b) => (clamp(r) << 16) | (clamp(g) << 8) | clamp(b);
  function hsvPacked(h) {
    h = fmod(F(fmod(h, 360) + 360), 360);
    const ch = k => {
      const kk = fmod(F(k + F(h / 60)), 6);
      let m = kk; const r = F(4 - kk); if (r < m) m = r; if (1 < m) m = 1; if (m < 0) m = 0;
      return F(F(1 - m) * 255);
    };
    return pack(ch(5), ch(3), ch(1));
  }
  const rainbow = n => { n = F(+n); if (n !== n) n = 0; return hsvPacked(F(F(fmod(F(fmod(n, N) + N), N) * 360) / N)); };
  const blink = (t, p) => { p = F(+p); if (p !== p || p === 0) p = 1; if (p < F(0.1)) p = F(0.1); return Math.floor(F(t / p)) % 2 === 0 ? 1 : 0; };
  const stripe = (x, t, s) => { s = F(+s); if (s !== s) s = 0; return x === fmod(Math.floor(F(F(t * s) + 0.5)), N) ? 1 : 0; };
  const truthy = v => v !== 0 && v === v;
  // Клітинка малюнка: u, v — пікселі від лівого верхнього кута, f — кадр (по колу), k = номер × 8 + збільшення. −1 — прозоро.
  function cell(sprites, k, u, v, f) {
    const s = k & 7, size = CELLS * s; if (!(u >= 0 && u < size && v >= 0 && v < size)) return -1;
    const p = sprites[k >> 3], n = p.f.length; let fr = 0;
    if (f > -1e9 && f < 1e9) { fr = Math.floor(f) % n; if (fr < 0) fr += n; }
    const c = parseInt(p.f[fr][Math.floor(v / s) * CELLS + Math.floor(u / s)], 16);
    return c ? parseInt(p.p[c - 1], 16) : -1;
  }

  // ---------- компілятор: блоки Blockly → байткод ----------
  // arts — малюнки по клітинках: {назва: {p: ['FF8800', …до 15], f: ['256 знаків 0…F', …до 8 кадрів]}}
  // Назви комірок пам'яті в блоках «запам'ятай» (номер = комірка; рекорд — остання, вона не губиться після вимкнення)
  const MEMS = ['рахунок', 'загадане', 'догадка', 'старт', 'хід', 'крок', 'число', 'рекорд'];
  // Інші назви тих самих комірок — для ігор, де так зрозуміліше (у «Змійці» загадане й догадка не потрібні)
  const MEM_ALIAS = {'яблуко x': 1, 'яблуко y': 2};
  const memOf = name => name in MEM_ALIAS ? MEM_ALIAS[name] : MEMS.indexOf(name);
  const V4_OPS = ['ld', 'st', 'dig', 'sn0', 'snm', 'sng', 'snx', 'sny', 'snl', 'snh', 'sna'], MAX_FOPS = 512;
  const DRAW = ['k_side', 'k_set', 'k_rect', 'k_circle', 'k_scene', 'k_hero', 'k_hero_f', 'k_call', 'k_tile', 'k_mirror', 'k_digits'];
  const FRAME_ONLY = ['k_store', 'k_change', 'k_snake_start', 'k_snake_step', 'k_snake_grow'];
  const SIDES = [[1, 'y', 'le', 15, 0xFFFF00], [2, 'y', 'ge', 48, 0x0000FF], [3, 'x', 'le', 15, 0x00FF00], [4, 'x', 'ge', 48, 0xFF0000]];
  const seqDir = (s, n) => { n = Math.floor(n); return Math.floor(((s * (11 * n * n + 29 * n + 5) + 389 * n) % 997) / 250) + 1; };
  const side = (d, x, y) => { for (const [k, v, op, edge, col] of SIDES) if (d === k && (op === 'le' ? (v === 'x' ? x : y) <= edge : (v === 'x' ? x : y) >= edge)) return col; return -1; };
  function compile(rootBlock, arts) {
    const sprites = [], spriteNames = []; let code = [], film = null, usesSen = false, inFrame = false;
    const emit = (op, a) => { code.push(a === undefined ? [op] : [op, a]); return code.length - 1; };
    const num = v => { v = Number(v); return isFinite(v) ? v : 0; };
    // Що зараз означають x та y. Усередині «повтори плиткою» і «дзеркало» це адреса в одній плитці, а не на всій панелі. w, h — розмір плитки.
    // rx, ry — сама адреса; ox, oy — сталий зсув «мого блока»: фігури з числами враховують його одразу, без зайвих команд.
    const frame = f => { const g = Object.assign({rx: () => emit('x'), ry: () => emit('y'), t: () => emit('t'), film: 0, ox: 0, oy: 0, hx: 0, hy: 0, w: N, h: N}, f);
      g.x = () => { g.rx(); if (g.ox) { emit('n', g.ox); emit('-'); } }; g.y = () => { g.ry(); if (g.oy) { emit('n', g.oy); emit('-'); } }; return g; };
    let at = frame({});
    const base = o => ({t: o.t, film: o.film, rx: o.rx, ry: o.ry, ox: o.ox, oy: o.oy, hx: o.hx, hy: o.hy, w: o.w, h: o.h});
    function inside(next, body) { const old = at; at = frame(Object.assign(base(old), next)); try { stmts(body); } finally { at = old; } }
    // виконати f так, ніби ми ще зовні: у координатах і з числами того, хто викликав
    const outside = (a, v, f) => { const a0 = at, v0 = vars; at = a; vars = v; try { f(); } finally { at = a0; vars = v0; } };
    // «чарівне число»: назва → вираз. Пам'яті у виконавця немає, тому вираз просто підставляємо щоразу, коли назва трапляється.
    let vars = {};
    const defs = rootBlock && rootBlock.workspace ? rootBlock.workspace.getTopBlocks(false).filter(b => b.type === 'k_def') : [], calls = [];
    const kid = t => Object.assign(new Error(t), {kid: true});
    function withVar(name, fn) {
      const d = vars[name]; if (!d) throw kid('Число «' + name + '» ще нічого не знає. Постав «чарівне число ' + name + ' = …» на самий верх, над блоками, де воно потрібне.');
      const v0 = vars, a0 = at; vars = d.vars; at = d.at; try { return fn(d.block); } finally { vars = v0; at = a0; }
    }
    // дзеркало: c − |v − c|, c — середина. Модуль — корінь із квадрата: для половинок і цілих він точний.
    const fold = (v, size) => () => { const c = (size - 1) / 2; emit('n', c); v(); emit('n', c); emit('-'); emit('n', 2); emit('^'); emit('n', 0.5); emit('^'); emit('-'); };
    function expr(b, dflt) {
      if (!b) { emit('n', dflt || 0); return; }
      const T = b.type, F = n => b.getFieldValue(n), IN = n => b.getInputTargetBlock(n);
      switch (T) {
        case 'math_number': emit('n', num(F('NUM'))); return;
        case 'k_var': withVar(F('V'), d => expr(d)); return;
        case 'k_x': at.x(); return;
        case 'k_y': at.y(); return;
        case 'k_t': at.t(); return;
        case 'math_arithmetic': expr(IN('A')); expr(IN('B')); emit({ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/', POWER: '^'}[F('OP')]); return;
        case 'math_modulo': expr(IN('DIVIDEND')); expr(IN('DIVISOR'), 1); emit('%'); return;
        case 'math_round': expr(IN('NUM')); emit({ROUND: 'round', ROUNDUP: 'ceil', ROUNDDOWN: 'floor'}[F('OP')]); return;
        case 'math_trig': expr(IN('NUM')); emit({SIN: 'sin', COS: 'cos'}[F('OP')] || 'sin'); return;
        case 'math_random_int': expr(IN('FROM')); expr(IN('TO'), 100); emit('rnd'); return;
        case 'logic_compare': expr(IN('A')); expr(IN('B')); emit({EQ: 'eq', NEQ: 'ne', LT: 'lt', LTE: 'le', GT: 'gt', GTE: 'ge'}[F('OP')]); return;
        case 'logic_operation': expr(IN('A')); expr(IN('B')); emit(F('OP') === 'OR' ? 'or' : 'and'); return;
        case 'logic_negate': expr(IN('BOOL')); emit('not'); return;
        case 'logic_boolean': emit('n', F('BOOL') === 'TRUE' ? 1 : 0); return;
        // «x від A до B»: прошивка нічого нового не вчить — це звичайні ge, le, and
        case 'k_x_btw': case 'k_y_btw': { const v = T === 'k_x_btw' ? 'x' : 'y'; at[v](); expr(IN('A')); emit('ge'); at[v](); expr(IN('B'), 63); emit('le'); emit('and'); return; }
        // «зірка»: піксель один раз кинув кубик і запам'ятав. Число рахується з x та y лише цілими (< 2^24),
        // тому в уроці й на стіні зорі стоять на тих самих місцях.
        case 'k_star': {
          const mix = (kx, ky, k, m) => { at.x(); emit('n', kx); emit('*'); emit('+'); at.y(); emit('n', ky); emit('*'); emit('+'); emit('n', k); emit('+'); emit('n', m); emit('%'); };
          const sq = () => { emit('n', 2); emit('^'); emit('round'); };
          emit('n', 0); mix(73, 151, 17, 251); sq(); mix(57, 31, 5, 509); sq(); mix(11, 83, 3, 1009);
          expr(IN('N'), 50); emit('%'); emit('n', 1); emit('lt'); return;
        }
        // «хвиля»: рядок, де верх води в стовпчику x = round(32 + висота × sin(360° × ((x − час × швидкість) mod довжина) / довжина)).
        // Остачу беремо до множення на 360: ефект може йти добами, а float тримає лише ~7 цифр.
        case 'k_wave':
          emit('n', 32); expr(IN('H'), 8);
          at.x(); at.t(); expr(IN('V')); emit('*'); emit('-'); expr(IN('L'), 64); emit('%');
          emit('n', 360); emit('*'); expr(IN('L'), 64); emit('/'); emit('sin');
          emit('*'); emit('+'); emit('round'); return;
        // «туди-сюди» від A до B: B − |((час × швидкість) mod 2d) − d|, d = B − A. Модуль = корінь із квадрата (окремої команди немає).
        // Числа-константи рахуємо тут, щоб плата не робила цього для кожного пікселя.
        case 'k_pong': {
          const a = lit(IN('A'), 0), b2 = lit(IN('B'), 63), v = lit(IN('V'), 20), fixed = a !== null && b2 !== null;
          const lo = Math.min(a, b2), hi = Math.max(a, b2), d = hi - lo;
          if (fixed && d === 0) { emit('n', lo); return; }
          const D = () => { expr(IN('B'), 63); expr(IN('A')); emit('-'); };
          if (fixed) emit('n', hi); else expr(IN('B'), 63);
          at.t(); if (v !== null) emit('n', Math.abs(v)); else expr(IN('V'), 20); emit('*');
          if (fixed) emit('n', 2 * d); else { D(); emit('n', 2); emit('*'); } emit('%');
          if (fixed) emit('n', d); else D(); emit('-');
          emit('n', 2); emit('^'); emit('n', 0.5); emit('^'); emit('-'); emit('round'); return;
        }
        // «знову й знову» від A до B: A + ((час × швидкість) mod (B − A)) — дійшов до кінця й одразу починає спочатку
        case 'k_loop': {
          const a = lit(IN('A'), 0), b2 = lit(IN('B'), 63), v = lit(IN('V'), 20);
          const size = () => { if (a !== null && b2 !== null) emit('n', Math.max(1, Math.abs(b2 - a))); else { expr(IN('B'), 63); expr(IN('A')); emit('-'); } };
          if (a !== null && b2 !== null && v !== null) { const back = (b2 < a) !== (v < 0); emit('n', back ? Math.max(a, b2) : Math.min(a, b2)); at.t(); emit('n', Math.abs(v)); emit('*'); size(); emit('%'); emit(back ? '-' : '+'); emit('round'); return; }
          expr(IN('A')); at.t(); expr(IN('V'), 20); emit('*'); size(); emit('%'); emit('+'); emit('round'); return;
        }
        // «кадри по черзі»: номер кадру 1, 2, 3 … (по колу його замикає сам малюнок)
        case 'k_frames': at.t(); expr(IN('V'), 4); emit('*'); emit('floor'); emit('n', 1); emit('+'); return;
        // «ковзни» від A до B за N секунд — і стій: A + min(час, N) × (B − A) / N
        case 'k_glide': {
          const a = lit(IN('A'), 0), b2 = lit(IN('B'), 63), n = Math.max(0.1, num(F('N')) || 1);
          const till = () => { at.t(); at.t(); emit('n', n); emit('lt'); emit('*'); emit('n', n); at.t(); emit('n', n); emit('ge'); emit('*'); emit('+'); };
          expr(IN('A')); till(); if (a !== null && b2 !== null) emit('n', (b2 - a) / n); else { expr(IN('B'), 63); expr(IN('A')); emit('-'); emit('n', n); emit('/'); }
          emit('*'); emit('+'); emit('round'); return;
        }
        // команди blink і stripe знають лише загальний час — у сцені складаємо те саме з простих команд
        case 'k_blink': if (at.film) { at.t(); expr(IN('P'), 1); emit('/'); emit('floor'); emit('n', 2); emit('%'); emit('n', 0); emit('eq'); return; }
          expr(IN('P'), 1); emit('blink'); return;
        case 'k_stripe': if (at.film) { at.x(); at.t(); expr(IN('S'), 20); emit('*'); emit('round'); emit('n', N); emit('%'); emit('eq'); return; }
          expr(IN('S'), 20); emit('stripe'); return;
        case 'k_pick': { const h = F('C') || '#000000'; emit('col', parseInt(h.slice(1), 16)); return; }
        // «плавно з A у B, де v іде від p до q»: кожна лампочка = a + (v − p) × (b − a) / (q − p), до p — чистий A, після q — чистий B.
        // Коли край кольору 0 або 255, зайве відріже сам rgb; для 128 додаємо порівняння. Окремої команди в прошивці не треба.
        case 'k_mix': {
          let c1 = parseInt((F('A') || '#000000').slice(1), 16), c2 = parseInt((F('B') || '#000000').slice(1), 16), p = num(F('P')), q = num(F('Q'));
          if (p > q) { [p, q] = [q, p]; [c1, c2] = [c2, c1]; }
          const v = IN('V'), cut = (op, k) => { expr(v); emit('n', k); emit(op); emit('*'); };
          if (c1 === c2) { emit('col', c1); return; }
          for (const sh of [16, 8, 0]) {
            const a = (c1 >> sh) & 255, b2 = (c2 >> sh) & 255, d = b2 - a;
            emit('n', a); if (!d) continue;
            if (p === q) { emit('n', d); cut('ge', p); emit('+'); continue; }
            const lo = a === (d > 0 ? 0 : 255), hi = b2 === (d > 0 ? 255 : 0);
            expr(v); emit('n', p); emit('-'); emit('n', d); emit('*'); emit('n', q - p); emit('/');
            if (!lo) cut('gt', p);
            if (!hi) { cut('lt', q); emit('n', d); cut('ge', q); emit('+'); }
            emit('+');
          }
          emit('rgb'); return;
        }
        case 'k_rgb': expr(IN('R')); expr(IN('G')); expr(IN('B')); emit('rgb'); return;
        case 'k_rainbow': expr(IN('N')); emit('rbw'); return;
        // блоки «Датчики»: одне число на весь кадр; «останній помах» порівнюємо з назвою напрямку як із числом 1…4
        case 'k_sen': { const i = SENSORS.indexOf(F('S')); if (i < 0) throw new Error('Невідомий датчик: ' + F('S')); usesSen = true; emit('sen', i); return; }
        case 'k_dir': emit('n', {up: 1, down: 2, left: 3, right: 4}[F('D')] || 0); return;
        // «щойно натиснули ▲»: кнопку натиснули саме в цьому кадрі, і це ▲
        case 'k_key': usesSen = true; emit('sen', 13); emit('sen', 12); emit('n', {up: 1, down: 2, left: 3, right: 4, ok: 5}[F('K')] || 5); emit('eq'); emit('and'); return;
        case 'k_event': { const i = SENSORS.indexOf(F('E')); if (i < 10) throw new Error('Невідома подія: ' + F('E')); usesSen = true; emit('sen', i); return; }
        case 'k_mem': emit('ld', memIndex(F('V'))); return;
        case 'k_snake_val': emit({x: 'snx', y: 'sny', len: 'snl', hit: 'snh'}[F('W')] || 'snl'); return;
        // що в клітинці змійки, де стоїть цей піксель: 2 — голова, 1 — тіло, 0 — порожньо (клітинка — 4 × 4 пікселі)
        case 'k_snake_here': at.x(); emit('n', 4); emit('/'); emit('floor'); at.y(); emit('n', 4); emit('/'); emit('floor'); emit('sna'); return;
        case 'k_snake_cell': expr(IN('X')); expr(IN('Y')); emit('sna'); return;
        // «напрямок № n» секретної послідовності: 1…4 з числа «загадане» (як seqDir нижче). Усі проміжні числа — цілі, менші за 16 млн: на картині те саме.
        case 'k_seq': {
          const n = () => { expr(IN('N')); emit('floor'); };
          emit('ld', 1); n(); n(); emit('*'); emit('n', 11); emit('*'); n(); emit('n', 29); emit('*'); emit('+'); emit('n', 5); emit('+'); emit('*');
          n(); emit('n', 389); emit('*'); emit('+'); emit('n', 997); emit('%'); emit('n', 250); emit('/'); emit('floor'); emit('n', 1); emit('+'); return;
        }
        default: throw new Error('Невідомий блок: ' + T);
      }
    }
    // число, вписане просто в блок (або порожнє віконце); null — там стоїть інший блок
    function lit(b, dflt) { return !b ? dflt : b.type === 'math_number' ? num(b.getFieldValue('NUM')) : b.type === 'k_var' ? withVar(b.getFieldValue('V'), d => lit(d, 0)) : null; }
    function memIndex(name) { const i = memOf(name); if (i < 0) throw new Error('Невідома комірка: ' + name); return i; }
    function stmts(b, top) {
      for (; b; b = b.getNextBlock()) {
        if (inFrame && DRAW.includes(b.type)) throw kid('Малювати можна лише в «Кожен піксель». У «Кожен кадр» — тільки запам\'ятовувати й вирішувати.');
        if (!inFrame && FRAME_ONLY.includes(b.type)) throw kid('Цей блок працює лише в «Кожен кадр»: там картина запам\'ятовує, а «Кожен піксель» тільки малює.');
        if (b.type === 'k_store') { expr(b.getInputTargetBlock('N')); emit('st', memIndex(b.getFieldValue('V'))); continue; }
        if (b.type === 'k_change') { const i = memIndex(b.getFieldValue('V')); emit('ld', i); expr(b.getInputTargetBlock('N'), 1); emit('+'); emit('st', i); continue; }
        if (b.type === 'k_snake_start') { emit('sn0'); continue; }
        if (b.type === 'k_snake_step') { expr(b.getInputTargetBlock('D')); emit('snm'); continue; }
        if (b.type === 'k_snake_grow') { emit('sng'); continue; }
        // «засвіти бік»: 1 — верх жовтий, 2 — низ синій, 3 — ліво зелене, 4 — право червоне (смуги по 16 пікселів)
        if (b.type === 'k_side') {
          const D = b.getInputTargetBlock('D'); if (!D) continue;
          SIDES.forEach(([k, v, op, edge, col]) => { expr(D); emit('n', k); emit('eq'); at[v](); emit('n', edge); emit(op); emit('and'); const jz = emit('jz', 0); emit('col', col); emit('set'); code[jz][1] = code.length; });
          continue;
        }
        // «напиши число»: цифри 3 × 5 клітинок, клітинка — S × S пікселів; X, Y — лівий верхній кут
        if (b.type === 'k_digits') {
          const c = b.getInputTargetBlock('COLOR'); if (!c) continue;
          const IN = n => b.getInputTargetBlock(n), sz = Math.max(1, Math.min(4, Math.round(num(b.getFieldValue('S')) || 1)));
          expr(IN('N'));
          for (const [v, k] of [['x', 'X'], ['y', 'Y']]) { const l = lit(IN(k), 0); if (l !== null) { at['r' + v](); emit('n', l + at['o' + v]); } else { at[v](); expr(IN(k)); } emit('-'); if (sz > 1) { emit('n', sz); emit('/'); } }
          emit('dig'); const jz = emit('jz', 0); expr(c); emit('set'); code[jz][1] = code.length;
          continue;
        }
        if (b.type === 'k_let') {
          if (!top) throw kid('Блок «чарівне число» має стояти просто в жовтому «Кожен піксель», на самому верху, а не всередині іншого блока.');
          vars = Object.assign({}, vars, {[b.getFieldValue('V')]: {block: b.getInputTargetBlock('N'), vars, at}});
          continue;
        }
        if (b.type === 'k_set') { const c = b.getInputTargetBlock('COLOR'); if (c) { expr(c); emit('set'); } continue; }
        // «намалюй квадрат» = якщо (x від … до …) і (y від … до …) — фарбуй
        if (b.type === 'k_rect') {
          const c = b.getInputTargetBlock('COLOR'); if (!c) continue;
          const edge = (v, name, dflt, op) => { const k = b.getInputTargetBlock(name), l = lit(k, dflt);
            if (l !== null) { at['r' + v](); emit('n', l + at['o' + v]); } else { at[v](); expr(k); } emit(op); };
          const side = (v, lo, hi) => {
            const a = lit(b.getInputTargetBlock(lo), 0), z = lit(b.getInputTargetBlock(hi), 63);
            // Адреса рухається (довгий вираз) — беремо її один раз: від a до z — це (v − середина)² ≤ (половина)².
            if (a !== null && z !== null && a <= z && at['h' + v]) { at['r' + v](); emit('n', (a + z) / 2 + at['o' + v]); emit('-'); emit('n', 2); emit('^'); emit('n', (z - a) * (z - a) / 4); emit('le'); return; }
            edge(v, lo, 0, 'ge'); edge(v, hi, 63, 'le'); emit('and'); };
          side('x', 'X1', 'X2'); side('y', 'Y1', 'Y2'); emit('and');
          const jz = emit('jz', 0); expr(c); emit('set'); code[jz][1] = code.length;
          continue;
        }
        // «намалюй круг» = якщо (x − cx)² + (y − cy)² ≤ (радіус + 0,5)² — фарбуй. Пів пікселя — щоб край був круглий, без «носиків».
        if (b.type === 'k_circle') {
          const c = b.getInputTargetBlock('COLOR'); if (!c) continue;
          const IN = n => b.getInputTargetBlock(n), r = lit(IN('R'), 5);
          const from = (v, k) => { const l = lit(k, 32); if (l !== null) { at['r' + v](); emit('n', l + at['o' + v]); } else { at[v](); expr(k); } emit('-'); emit('n', 2); emit('^'); };
          from('x', IN('X')); from('y', IN('Y')); emit('+');
          if (r !== null) emit('n', (r + 0.5) * (r + 0.5)); else { expr(IN('R')); emit('n', 0.5); emit('+'); emit('n', 2); emit('^'); }
          emit('le'); const jz = emit('jz', 0); expr(c); emit('set'); code[jz][1] = code.length;
          continue;
        }
        // «сцена N секунд»: сцени, що стоять одна під одною, — це мультик. Він іде по колу, а в кожній сцені час починається з нуля.
        if (b.type === 'k_scene') {
          const run = [b]; while (b.getNextBlock() && b.getNextBlock().type === 'k_scene') run.push(b = b.getNextBlock());
          const len = run.map(q => Math.max(0.5, num(q.getFieldValue('N')) || 1)), all = len.reduce((p, q) => p + q, 0), o = at, ends = []; let from = 0;
          if (!film && top) film = len;
          const clock = () => { o.t(); emit('n', all); emit('%'); };
          run.forEach((q, i) => {
            const start = from; from += len[i]; let jz = -1;
            if (i < run.length - 1) { clock(); emit('n', from); emit('lt'); jz = emit('jz', 0); }
            inside({film: 1, t: () => { clock(); if (start) { emit('n', start); emit('-'); } }}, q.getInputTargetBlock('DO'));
            if (jz >= 0) { ends.push(emit('jmp', 0)); code[jz][1] = code.length; }
          });
          ends.forEach(j => { code[j][1] = code.length; });
          continue;
        }
        // «покажи малюнок»: де прозора клітинка — лишається те, що вже намальовано
        if (b.type === 'k_hero' || b.type === 'k_hero_f') {
          const name = b.getFieldValue('V'), art = arts && arts[name], IN = n => b.getInputTargetBlock(n), s = Number(b.getFieldValue('S')) || 1;
          if (!art || !art.f || !art.f.length) throw kid('Малюнка «' + name + '» ще немає. Спершу намалюй його по клітинках.');
          let i = spriteNames.indexOf(name);
          if (i < 0) { if (sprites.length >= MAX_SPRITES) throw kid('Забагато малюнків: в одному ефекті можна до ' + MAX_SPRITES + '.'); i = sprites.push({p: art.p.slice(), f: art.f.slice(0, MAX_FRAMES)}) - 1; spriteNames.push(name); }
          const from = (v, k, flip) => { const l = lit(k, 0), c = CELLS * s - 1;      // flip — герой дивиться в інший бік
            if (l !== null) { if (flip) { emit('n', c + l + at['o' + v]); at['r' + v](); } else { at['r' + v](); emit('n', l + at['o' + v]); } emit('-'); }
            else if (flip) { emit('n', c); expr(k); emit('+'); at[v](); emit('-'); } else { at[v](); expr(k); emit('-'); } };
          from('x', IN('X'), b.getFieldValue('D') === 'L'); from('y', IN('Y'), false);
          if (art.f.length > 1) { const K = IN('K'), l = lit(K, 1); if (l !== null) emit('n', l - 1); else if (K.type === 'k_frames') { at.t(); expr(K.getInputTargetBlock('V'), 4); emit('*'); } else { expr(IN('K')); emit('n', 1); emit('-'); } } else emit('n', 0);   // для дитини кадри — з першого
          emit('spr', i * 8 + s); emit('put'); continue;
        }
        // «мій блок»: вставляємо його малюнок сюди, зсунутий праворуч на X і вниз на Y
        if (b.type === 'k_call') {
          const name = b.getFieldValue('V'), d = defs.filter(x => x.getFieldValue('V') === name), o = at, v = vars, next = {};
          if (!d.length) throw kid('Програма ще не знає блока «' + name + '». Постав поруч «мій блок ' + name + '» і намалюй щось усередині.');
          if (d.length > 1) throw kid('Є два «мій блок ' + name + '». Залиш один або дай другому іншу назву.');
          if (calls.includes(name)) throw kid('Блок «' + name + '» кличе сам себе — так він малювався б без кінця. Прибери його зсередини.');
          const X = b.getInputTargetBlock('X'), Y = b.getInputTargetBlock('Y'), lx = lit(X, 0), ly = lit(Y, 0);
          if (lx !== null) next.ox = o.ox + lx; else { next.rx = () => outside(o, v, () => { at.x(); expr(X); emit('-'); }); next.ox = 0; next.hx = 1; }
          if (ly !== null) next.oy = o.oy + ly; else { next.ry = () => outside(o, v, () => { at.y(); expr(Y); emit('-'); }); next.oy = 0; next.hy = 1; }
          calls.push(name); try { inside(next, d[0].getInputTargetBlock('DO')); } finally { calls.pop(); }
          continue;
        }
        // «повтори плиткою»: x та y починаються з нуля в кожній плитці
        if (b.type === 'k_tile') {
          const n = Math.max(2, Math.round(num(b.getFieldValue('N')))), o = at;
          inside({rx: () => { o.x(); emit('n', n); emit('%'); }, ry: () => { o.y(); emit('n', n); emit('%'); }, ox: 0, oy: 0, w: n, h: n}, b.getInputTargetBlock('DO'));
          continue;
        }
        // «дзеркало»: права половина повторює ліву, нижня — верхню
        if (b.type === 'k_mirror') {
          const m = b.getFieldValue('M'), o = at, next = {};
          if (m !== 'Y') { next.rx = fold(o.x, o.w); next.ox = 0; next.w = Math.ceil(o.w / 2); }
          if (m !== 'X') { next.ry = fold(o.y, o.h); next.oy = 0; next.h = Math.ceil(o.h / 2); }
          inside(next, b.getInputTargetBlock('DO'));
          continue;
        }
        if (b.type === 'controls_if') {
          const ends = [];
          let i = 0;
          while (b.getInput('IF' + i)) {
            expr(b.getInputTargetBlock('IF' + i));
            const jz = emit('jz', 0);
            stmts(b.getInputTargetBlock('DO' + i));
            ends.push(emit('jmp', 0));
            code[jz][1] = code.length;
            i++;
          }
          if (b.getInput('ELSE')) stmts(b.getInputTargetBlock('ELSE'));
          ends.forEach(j => { code[j][1] = code.length; });
          continue;
        }
        throw new Error('Невідомий блок-команда: ' + b.type);
      }
    }
    stmts(rootBlock ? rootBlock.getInputTargetBlock('DO') : null, true);
    emit('end');
    if (code.length > MAX_OPS) throw new Error('Програма задовга: ' + code.length + ' команд (можна до ' + MAX_OPS + ')');
    // «Кожен кадр»: окрема коротка програма, яку картина виконує раз на кадр, до малювання
    const hats = rootBlock && rootBlock.workspace ? rootBlock.workspace.getTopBlocks(false).filter(b => b.type === 'k_frame') : [];
    if (hats.length > 1) throw kid('Є два «Кожен кадр». Залиш один.');
    let fcode = null;
    if (hats.length) {
      const pix = code; code = []; inFrame = true; vars = {}; at = frame({});
      try { stmts(hats[0].getInputTargetBlock('DO'), true); } finally { inFrame = false; }
      if (code.length) { emit('end'); fcode = code; }
      code = pix;
      if (fcode && fcode.length > MAX_FOPS) throw new Error('«Кожен кадр» задовгий: ' + fcode.length + ' команд (можна до ' + MAX_FOPS + ')');
    }
    const v4 = [code, fcode || []].some(c => c.some(([op, a]) => V4_OPS.includes(op) || (op === 'sen' && a >= 10)));
    const prog = {v: v4 || fcode ? 4 : usesSen ? 3 : sprites.length || code.length > V1_OPS ? VERSION : 1, code}; if (fcode) prog.f = fcode; if (sprites.length) prog.s = sprites; if (film) prog.film = film;   // film — лише для підпису в уроці, на картину не йде
    return prog;
  }

  // ---------- виконавець (точна копія логіки прошивки) ----------
  function run(prog, x, y, t, rnd) { return exec(prog, prog.code, x, y, t, rnd || Math.random); }
  // «Кожен кадр»: раз на кадр, до малювання
  function runFrame(prog, t) { if (prog.f && prog.f.length) exec(prog, prog.f, 0, 0, t, frameR); }
  function exec(prog, c, x, y, t, R) {
    const st = [];
    x = F(x); y = F(y); t = F(t);
    let col = 0, pc = 0, steps = 0;
    while (pc < c.length && steps++ < 4096) {
      const [op, a] = c[pc++];
      let p, q;
      switch (op) {
        case 'n': st.push(F(a)); break;
        case 'x': st.push(x); break;
        case 'y': st.push(y); break;
        case 't': st.push(t); break;
        case '+': q = st.pop(); p = st.pop(); st.push(F(p + q)); break;
        case '-': q = st.pop(); p = st.pop(); st.push(F(p - q)); break;
        case '*': q = st.pop(); p = st.pop(); st.push(F(p * q)); break;
        case '/': q = st.pop(); p = st.pop(); st.push(F(p / q)); break;
        case '^': q = st.pop(); p = st.pop(); st.push(F(Math.pow(p, q))); break;
        case '%': q = st.pop(); p = st.pop(); st.push(fmod(p, q)); break;
        case 'round': st.push(Math.floor(F(st.pop() + 0.5))); break;
        case 'ceil': st.push(Math.ceil(st.pop())); break;
        case 'floor': st.push(Math.floor(st.pop())); break;
        case 'sin': st.push(F(Math.sin(F(F(st.pop() * F(Math.PI)) / 180)))); break;
        case 'cos': st.push(F(Math.cos(F(F(st.pop() * F(Math.PI)) / 180)))); break;
        case 'rnd': { q = st.pop(); p = st.pop(); const lo = Math.min(p, q), hi = Math.max(p, q); st.push(F(Math.floor(F(R() * F(hi - lo + 1))) + lo)); break; }
        case 'eq': q = st.pop(); p = st.pop(); st.push(p === q ? 1 : 0); break;
        case 'ne': q = st.pop(); p = st.pop(); st.push(p !== q ? 1 : 0); break;
        case 'lt': q = st.pop(); p = st.pop(); st.push(p < q ? 1 : 0); break;
        case 'le': q = st.pop(); p = st.pop(); st.push(p <= q ? 1 : 0); break;
        case 'gt': q = st.pop(); p = st.pop(); st.push(p > q ? 1 : 0); break;
        case 'ge': q = st.pop(); p = st.pop(); st.push(p >= q ? 1 : 0); break;
        case 'and': q = st.pop(); p = st.pop(); st.push(truthy(p) && truthy(q) ? 1 : 0); break;
        case 'or': q = st.pop(); p = st.pop(); st.push(truthy(p) || truthy(q) ? 1 : 0); break;
        case 'not': st.push(truthy(st.pop()) ? 0 : 1); break;
        case 'blink': st.push(blink(t, st.pop())); break;
        case 'stripe': st.push(stripe(x, t, st.pop())); break;
        case 'col': st.push(a); break;
        case 'rgb': { const b = st.pop(), g = st.pop(), r = st.pop(); st.push(pack(r, g, b)); break; }
        case 'rbw': st.push(rainbow(st.pop())); break;
        case 'set': col = st.pop() | 0; break;
        case 'spr': { const f = st.pop(), v = st.pop(), u = st.pop(); st.push(cell(prog.s, a, u, v, f)); break; }
        case 'put': p = st.pop(); if (p >= 0) col = p | 0; break;
        case 'sen': st.push(F(sensors[a] || 0)); break;
        case 'ld': st.push(mem[a]); break;
        case 'st': mem[a] = F(st.pop()); break;
        case 'dig': { const v = st.pop(), u = st.pop(); st.push(digits(st.pop(), u, v)); break; }
        case 'sn0': snakeStart(); break;
        case 'snm': snakeMove(st.pop()); break;
        case 'sng': snake.grow++; break;
        case 'snx': st.push(snake.n ? snake.gx[0] : -1); break;
        case 'sny': st.push(snake.n ? snake.gy[0] : -1); break;
        case 'snl': st.push(snake.n); break;
        case 'snh': st.push(snake.hit); break;
        case 'sna': { const gy = st.pop(); st.push(snakeAt(st.pop(), gy)); break; }
        case 'jz': if (!truthy(st.pop())) pc = a; break;
        case 'jmp': pc = a; break;
        case 'end': return col;
        default: return col;
      }
    }
    return col;
  }

  // ---------- передача в адресі (#e=...) ----------
  function encode(prog, name) {
    const json = JSON.stringify({v: prog.v, n: (name || '').slice(0, 40), c: prog.code, s: prog.s, f: prog.f});
    const b = btoa(unescape(encodeURIComponent(json)));
    return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    const o = JSON.parse(decodeURIComponent(escape(atob(s))));
    const prog = {v: o.v, code: o.c, s: o.s}; if (o.f) prog.f = o.f;
    return {prog, name: o.n || ''};
  }

  // set('loud', 40) — уроки задають, що «бачать» датчики; get — прочитати
  const sensor = {set(name, v) { const i = SENSORS.indexOf(name); if (i >= 0) sensors[i] = F(+v || 0); }, get: name => sensors[SENSORS.indexOf(name)], names: SENSORS};
  const MAX_V = 4;   // найновіша програма, яку розуміє ця копія (пульт на платі звіряє з нею)
  const api = {VERSION, MAX_V, MAX_OPS, CELLS, MAX_FRAMES, MAX_SPRITES, compile, run, runFrame, resetState, mem, snake, MEM_RECORD, MEMS, memOf, digits, seqDir, side, encode, decode, rainbow, pack, sensor};
  if (typeof module === 'object' && module.exports) module.exports = api; else root.EfektVM = api;
})(typeof self !== 'undefined' ? self : this);
