// «Повтори картинку»: рушій уроків-рівнів для світлової панелі 64 × 64.
// Сторінка викликає Efekty.start({lesson, levels, next, nextTitle}).
(function () {
  const N = 64;

  // ---------- кольори та помічники, що доступні в програмі дитини ----------
  const clamp = c => Math.max(0, Math.min(255, Math.round(+c || 0)));
  function hsv(h) {
    h = ((+h || 0) % 360 + 360) % 360;
    const f = k => { const kk = (k + h / 60) % 6; return 1 - Math.max(0, Math.min(kk, 4 - kk, 1)); };
    return [f(5), f(3), f(1)].map(c => Math.round(c * 255));
  }
  const H = {
    rgb: (r, g, b) => [clamp(r), clamp(g), clamp(b)],
    rainbow: n => hsv((((+n || 0) % N) + N) % N * 360 / N),
    blink: (t, p) => Math.floor(t / Math.max(0.1, +p || 1)) % 2 === 0,
    stripe: (x, t, s) => x === Math.round(t * (+s || 0)) % N,
    pong: (t, a, b, v) => { const d = b - a, p = (t * v) % (2 * d); return Math.round(b - Math.abs(p - d)); },
    glide: (t, a, b, n) => Math.round(a + (b - a) * Math.min(t, n) / n),
    loop: (t, a, b, v) => Math.round(a + (t * v) % (b - a)),
    mix: (a, b, v, p, q) => { const u = Math.max(0, Math.min(1, (v - p) / (q - p))); return a.map((c, i) => Math.round(c + (b[i] - c) * u)); },
    fold: (v, n) => Math.min(v, n - 1 - v),
    disk: (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= (r + 0.5) ** 2,
    wave: (x, t, h, l, v) => Math.round(32 + h * Math.sin(((x - t * v) % l) / l * 2 * Math.PI))
  };

  // ---------- блоки ----------
  Object.assign(Blockly.Msg, {LOGIC_OPERATION_AND: 'і', LOGIC_OPERATION_OR: 'або', MATH_RANDOM_INT_TITLE: 'випадкове число від %1 до %2'});   // на блоці те саме слово, що й в уроці
  const PAL = ['#ff0000', '#ff8000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#8000ff', '#ff00ff', '#ffffff', '#000000'];
  const PALT = ['червоний', 'помаранчевий', 'жовтий', 'зелений', 'блакитний', 'синій', 'фіолетовий', 'рожевий', 'білий', 'чорний'];
  const MINE = ['квітка', 'дерево', 'рибка', 'будинок', 'ракета'].map(n => [n, n]);
  const NAMES = ['розмір', 'погляд', 'місце', 'швидкість', 'число'].map(n => [n, n]);
  // Фарби для малюнків по клітинках: у рядку малюнка знак 1…E — номер фарби, 0 — прозоро.
  const ART = [['#ff0000', 'червоний'], ['#ff8000', 'помаранчевий'], ['#ffff00', 'жовтий'], ['#00ff00', 'зелений'], ['#00ffff', 'блакитний'], ['#0000ff', 'синій'], ['#8000ff', 'фіолетовий'],
    ['#ff00ff', 'рожевий'], ['#ffffff', 'білий'], ['#000000', 'чорний'], ['#ffb060', 'тілесний'], ['#803000', 'коричневий'], ['#505050', 'сірий'], ['#006000', 'темно-зелений']];
  const ARTP = ART.map(c => c[0].slice(1).toUpperCase()), CELLS = 16, EMPTY = '0'.repeat(CELLS * CELLS);
  let artNames = ['герой'];                    // які малюнки є на цьому рівні
  // Датчики картини: назва в програмі → як це звуть на блоці. Які з них є на рівні — каже рівень (sensors).
  const SEN = {loud: 'гучність', clapAgo: 'секунд після оплеску', claps: 'скільки оплесків', move: 'останній помах', moveAgo: 'секунд після помаху',
    steps: 'кроки', floors: 'поверхи', here: 'хтось є', dist: 'відстань', cameAgo: 'секунд відколи прийшов',
    clapNow: 'щойно плеснули', moveNow: 'щойно махнули', key: 'кнопка', keyNow: 'щойно натиснули кнопку', said: 'сказане число', saidNow: 'щойно сказали число'};
  const EVENTS = ['clapNow', 'moveNow', 'keyNow', 'saidNow'];   // «щойно…» — умова, що справджується лише в одному кадрі
  let memNames = ['рахунок', 'рекорд'];       // які комірки пам'яті є на рівні (lv.mems)
  const SEN_TIP = {loud: 'Від 0 (тиша) до 100 (дуже гучно).', clapAgo: 'Щойно плеснули — 0, далі росте. Ще не плескали — 999.', claps: 'Скільки разів плеснули, відколи ввімкнувся ефект.',
    move: 'Куди востаннє махнули рукою.', moveAgo: 'Щойно махнули — 0, далі росте.', steps: 'Помах праворуч додає 1, ліворуч — забирає 1.', floors: 'Помах угору додає 1, униз — забирає 1.',
    here: 'Радар бачить людину — так (1), нікого — ні (0).', dist: 'До людини, у сантиметрах. Нікого — 0.', cameAgo: 'Людина щойно прийшла — 0, далі росте. Нікого — 999.',
    clapNow: 'Так — лише в ту мить, коли плеснули.', moveNow: 'Так — лише в ту мить, коли махнули.', key: 'Яку кнопку пульта натиснули востаннє.', keyNow: 'Так — лише в ту мить, коли натиснули кнопку.',
    said: 'Яке число сказали востаннє.', saidNow: 'Так — лише в ту мить, коли сказали число.'};
  let senNames = Object.keys(SEN);
  H.rgbOf = d => { const k = parseInt(d, 16); return k ? [0, 2, 4].map(i => parseInt(ARTP[k - 1].substr(i, 2), 16)) : null; };
  // колір малюнка в пікселі (x, y), якщо він стоїть у (px, py); null — прозоро
  H.art = (str, x, y, px, py, s, flip) => { let u = Math.floor((x - px) / s); const v = Math.floor((y - py) / s); if (u < 0 || v < 0 || u >= CELLS || v >= CELLS) return null; if (flip) u = CELLS - 1 - u; return H.rgbOf(str[v * CELLS + u]); };
  const SLIM = document.documentElement.clientWidth <= 560;
  const MEMC = '#f08c1a', SNAKEC = '#2e9e44';                     // пам'ять — помаранчева, як змінні у Scratch      // телефон: блоки вузькі й високі; ноутбук: широкі й низькі
  const END = {type: 'input_end_row'}, NUMI = n => ({type: 'input_value', name: n, check: 'Number'});
  for (const type of ['k_hero', 'k_hero_f']) Blockly.Blocks[type] = {init() {      // k_hero_f — те саме, ще й з номером кадру
    const f = type === 'k_hero_f', size = {type: 'field_dropdown', name: 'S', options: [['×1', '1'], ['×2', '2'], ['×4', '4']]}, dir = {type: 'field_dropdown', name: 'D', options: [['як намальовано', 'R'], ['навпаки', 'L']]};
    this.jsonInit({message0: SLIM ? 'покажи малюнок %1 %2 розмір %3 %4 %5 праворуч на %6 %7 вниз на %8' : 'покажи малюнок %1 розмір %2 %3 %4 праворуч на %5 вниз на %6',
      args0: SLIM ? [{type: 'input_dummy', name: 'TOP'}, END, size, dir, END, NUMI('X'), END, NUMI('Y')] : [{type: 'input_dummy', name: 'TOP'}, size, dir, END, NUMI('X'), NUMI('Y')],
      ...(f ? {message1: 'кадр %1', args1: [NUMI('K')]} : {}),
      inputsInline: true, previousStatement: null, nextStatement: null, colour: 260, tooltip: 'Ставить твій малюнок на картину. Крізь прозорі клітинки видно те, що намальовано раніше.'});
    this.getInput('TOP').appendField(new Blockly.FieldDropdown(() => artNames.map(n => [n, n])), 'V');
  }};
  Blockly.Blocks.k_sen = {init() {
    this.appendDummyInput().appendField('📡').appendField(new Blockly.FieldDropdown(function () { const v = this.getValue && this.getValue(), l = senNames.slice(); if (v && SEN[v] && !l.includes(v)) l.push(v); return l.map(n => [SEN[n], n]); }), 'S');
    this.setOutput(true, 'Number'); this.setColour(170); this.setTooltip(() => SEN_TIP[this.getFieldValue('S')] || '');
  }};
  Blockly.Blocks.k_mem = {init() {
    this.appendDummyInput().appendField(new Blockly.FieldDropdown(function () { const v = this.getValue && this.getValue(), l = memNames.slice(); if (v && !l.includes(v)) l.push(v); return l.map(n => [n, n]); }), 'V');
    this.setOutput(true, 'Number'); this.setColour(MEMC); this.setTooltip('Число, яке картина запам\'ятала.');
  }};
  for (const [type, words, tip] of [['k_store', ['запам\'ятай', '='], 'Записує число в пам\'ять. Старе число забувається.'], ['k_change', ['зміни', 'на'], 'Додає число до того, що в пам\'яті. Мінус — віднімає.']])
    Blockly.Blocks[type] = {init() {
      this.appendValueInput('N').setCheck('Number').appendField(words[0]).appendField(new Blockly.FieldDropdown(function () { const v = this.getValue && this.getValue(), l = memNames.slice(); if (v && !l.includes(v)) l.push(v); return l.map(n => [n, n]); }), 'V').appendField(words[1]);
      this.setInputsInline(true); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour(MEMC); this.setTooltip(tip);
    }};
  Blockly.Blocks.k_event = {init() {
    this.appendDummyInput().appendField('📡').appendField(new Blockly.FieldDropdown(function () { const v = this.getValue && this.getValue(), l = EVENTS.filter(n => senNames.includes(n)); if (v && !l.includes(v)) l.push(v); return (l.length ? l : ['clapNow']).map(n => [SEN[n], n]); }), 'E');
    this.setOutput(true, 'Boolean'); this.setColour(170); this.setTooltip(() => SEN_TIP[this.getFieldValue('E')] || '');
  }};
  Blockly.common.defineBlocksWithJsonArray([
    {type: 'k_frame', message0: 'Кожен кадр: %1 %2', args0: [{type: 'input_dummy'}, {type: 'input_statement', name: 'DO'}], colour: '#d9822b', tooltip: 'Картина робить це 30 разів за секунду, перед тим як малювати. Тут вона запам\'ятовує й вирішує.'},
    {type: 'k_snake_start', message0: '🐍 змійка: почни', previousStatement: null, nextStatement: null, colour: SNAKEC, tooltip: 'Нова змійка: 3 клітинки посередині поля, повзе праворуч.'},
    {type: 'k_snake_step', message0: '🐍 змійка: крок у бік %1', args0: [NUMI('D')], inputsInline: true, previousStatement: null, nextStatement: null, colour: SNAKEC, tooltip: '1 — угору, 2 — униз, 3 — ліворуч, 4 — праворуч. Інше число — повзе, куди й повзла. Назад, у себе, повернути не можна. Через край — виходить з іншого боку.'},
    {type: 'k_snake_grow', message0: '🐍 змійка: рости', previousStatement: null, nextStatement: null, colour: SNAKEC, tooltip: 'На наступному кроці змійка стане на 1 клітинку довшою.'},
    {type: 'k_snake_val', message0: '🐍 %1', args0: [{type: 'field_dropdown', name: 'W', options: [['голова x', 'x'], ['голова y', 'y'], ['довжина', 'len'], ['врізалась', 'hit']]}], output: 'Number', colour: SNAKEC, tooltip: 'Голова — номер клітинки від 0 до 15. «Врізалась» — 1, якщо змійка наповзла сама на себе, інакше 0.'},
    {type: 'k_snake_here', message0: '🐍 змійка тут', output: 'Number', colour: SNAKEC, tooltip: 'Що в клітинці цього пікселя: 2 — голова, 1 — тіло, 0 — нічого. Клітинка — 4 × 4 пікселі.'},
    {type: 'k_side', message0: 'засвіти бік %1', args0: [NUMI('D')], inputsInline: true, previousStatement: null, nextStatement: null, colour: 330, tooltip: '1 — верх жовтий, 2 — низ синій, 3 — ліво зелене, 4 — право червоне. Як кнопки ▲ ▼ ◀ ▶.'},
    {type: 'k_seq', message0: 'напрямок № %1', args0: [NUMI('N')], inputsInline: true, output: 'Number', colour: MEMC, tooltip: 'Секретна послідовність: напрямок 1…4 під цим номером. Вона своя для кожного «загадане».'},
    {type: 'k_key', message0: '🎮 щойно натиснули %1', args0: [{type: 'field_dropdown', name: 'K', options: [['▲', 'up'], ['▼', 'down'], ['◀', 'left'], ['▶', 'right'], ['ОК', 'ok']]}], output: 'Boolean', colour: 170, tooltip: 'Так — лише в ту мить, коли натиснули цю кнопку на пульті.'},
    {type: 'k_digits', message0: SLIM ? 'напиши число %1 %2 розмір %3 %4 праворуч на %5 %6 вниз на %7 %8 колір %9' : 'напиши число %1 розмір %2 %3 праворуч на %4 вниз на %5 %6 колір %7',
      args0: SLIM ? [NUMI('N'), END, {type: 'field_dropdown', name: 'S', options: [['×1', '1'], ['×2', '2'], ['×3', '3'], ['×4', '4']]}, END, NUMI('X'), END, NUMI('Y'), END, {type: 'input_value', name: 'COLOR', check: 'Colour'}]
        : [NUMI('N'), {type: 'field_dropdown', name: 'S', options: [['×1', '1'], ['×2', '2'], ['×3', '3'], ['×4', '4']]}, END, NUMI('X'), NUMI('Y'), END, {type: 'input_value', name: 'COLOR', check: 'Colour'}],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: 330, tooltip: 'Цифри 3 × 5 клітинок. Розмір ×4 — кожна клітинка 4 × 4 пікселі. «Праворуч» і «вниз» — де лівий верхній кут числа.'},
    {type: 'k_dir', message0: '%1', args0: [{type: 'field_dropdown', name: 'D', options: [['праворуч', 'right'], ['ліворуч', 'left'], ['угору', 'up'], ['униз', 'down']]}], output: 'Number', colour: 170, tooltip: 'Напрямок помаху — порівнюй його з «останній помах».'},
    {type: 'k_root', message0: 'Кожен піксель: %1 %2', args0: [{type: 'input_dummy'}, {type: 'input_statement', name: 'DO'}], colour: 45, tooltip: 'Тут живе твоє правило. Його виконує кожен піксель.'},
    {type: 'k_set', message0: 'фарбуй у %1', args0: [{type: 'input_value', name: 'COLOR', check: 'Colour'}], previousStatement: null, nextStatement: null, colour: 330},
    {type: 'k_pick', message0: '%1', args0: [{type: 'field_colour', name: 'C', colour: '#ff0000', colourOptions: PAL, colourTitles: PALT, columns: 5}], output: 'Colour', colour: 330},
    {type: 'k_rgb', message0: 'червоний %1 зелений %2 синій %3', args0: [{type: 'input_value', name: 'R', check: 'Number', align: 'RIGHT'}, {type: 'input_value', name: 'G', check: 'Number', align: 'RIGHT'}, {type: 'input_value', name: 'B', check: 'Number', align: 'RIGHT'}], inputsInline: false, output: 'Colour', colour: 330, tooltip: 'Кожна лампочка: від 0 (вимкнена) до 255 (на повну).'},
    {type: 'k_rainbow', message0: 'колір веселки № %1', args0: [{type: 'input_value', name: 'N', check: 'Number'}], inputsInline: true, output: 'Colour', colour: 330, tooltip: 'Номери від 0 до 63 — уся веселка по колу.'},
    {type: 'k_mix', message0: 'плавно з %1 у %2 %3 де %4 %5 іде від %6 до %7', args0: [{type: 'field_colour', name: 'A', colour: '#ff0000', colourOptions: PAL, colourTitles: PALT, columns: 5}, {type: 'field_colour', name: 'B', colour: '#ffff00', colourOptions: PAL, colourTitles: PALT, columns: 5}, {type: 'input_end_row'},
      {type: 'input_value', name: 'V', check: 'Number'}, {type: 'input_end_row'}, {type: 'field_number', name: 'P', value: 0, precision: 1}, {type: 'field_number', name: 'Q', value: 63, precision: 1}], inputsInline: true, output: 'Colour', colour: 330, tooltip: 'На першому числі — чистий перший колір, на другому — чистий другий. А між ними вони змішуються.'},
    {type: 'k_tile', message0: 'повтори плиткою %1 розмір %2 %3 %4', args0: [{type: 'input_dummy'}, {type: 'field_number', name: 'N', value: 32, min: 2, max: 64, precision: 1}, {type: 'input_dummy'}, {type: 'input_statement', name: 'DO'}], previousStatement: null, nextStatement: null, colour: 120, tooltip: 'Намалюй одну плитку — і вона повториться по всій панелі. У кожній плитці x та y починаються з 0.'},
    {type: 'k_mirror', message0: 'дзеркало %1 %2 %3', args0: [{type: 'field_dropdown', name: 'M', options: [['зліва направо', 'X'], ['згори вниз', 'Y'], ['на всі 4 боки', 'XY']]}, {type: 'input_dummy'}, {type: 'input_statement', name: 'DO'}], previousStatement: null, nextStatement: null, colour: 120, tooltip: 'Малюй зліва (або згори) — дзеркало домалює другу половину.'},
    {type: 'k_def', message0: 'мій блок %1 %2 %3', args0: [{type: 'field_dropdown', name: 'V', options: MINE}, {type: 'input_dummy'}, {type: 'input_statement', name: 'DO'}], colour: 290, tooltip: 'Намалюй тут фігуру один раз. Як у плитці, x та y починаються з 0.'},
    {type: 'k_call', message0: '%1 %2 праворуч на %3 %4 вниз на %5', args0: [{type: 'field_dropdown', name: 'V', options: MINE}, {type: 'input_end_row'}, {type: 'input_value', name: 'X', check: 'Number'}, {type: 'input_end_row'}, {type: 'input_value', name: 'Y', check: 'Number'}], inputsInline: true, previousStatement: null, nextStatement: null, colour: 290, tooltip: 'Малює твій блок, зсунутий праворуч і вниз'},
    {type: 'k_let', message0: 'чарівне число %1 = %2', args0: [{type: 'field_dropdown', name: 'V', options: NAMES}, {type: 'input_value', name: 'N', check: 'Number'}], inputsInline: true, previousStatement: null, nextStatement: null, colour: 25, tooltip: 'Запам\'ятовує число під цією назвою. Далі в програмі замість числа став назву.'},
    {type: 'k_var', message0: '%1', args0: [{type: 'field_dropdown', name: 'V', options: NAMES}], output: 'Number', colour: 25, tooltip: 'Тут стоїть те число, яке записано нагорі в «чарівне число»'},
    {type: 'k_x', message0: 'x', output: 'Number', colour: 200, tooltip: 'Стовпчик: 0 зліва … 63 справа'},
    {type: 'k_y', message0: 'y', output: 'Number', colour: 200, tooltip: 'Рядок: 0 згори … 63 знизу'},
    {type: 'k_t', message0: 'час', output: 'Number', colour: 200, tooltip: 'Скільки секунд іде ефект'},
    {type: 'k_blink', message0: 'світло ввімкнене (блимає раз на %1 с)', args0: [{type: 'input_value', name: 'P', check: 'Number'}], inputsInline: true, output: 'Boolean', colour: 160},
    {type: 'k_stripe', message0: 'піксель на бігучій смужці (швидкість %1)', args0: [{type: 'input_value', name: 'S', check: 'Number'}], inputsInline: true, output: 'Boolean', colour: 160},
    {type: 'k_star', message0: 'зірка (один піксель із %1)', args0: [{type: 'input_value', name: 'N', check: 'Number'}], inputsInline: true, output: 'Boolean', colour: 160, tooltip: 'Піксель один раз кинув кубик і запам\'ятав, чи він зірка. Більше число — менше зірок.'},
    {type: 'k_wave', message0: 'хвиля %1 висота %2 %3 довжина %4 %5 швидкість %6', args0: [{type: 'input_end_row'}, {type: 'input_value', name: 'H', check: 'Number'}, {type: 'input_end_row'},
      {type: 'input_value', name: 'L', check: 'Number'}, {type: 'input_end_row'}, {type: 'input_value', name: 'V', check: 'Number'}], inputsInline: true, output: 'Number', colour: 200, tooltip: 'Називає рядок, де верх води в цьому стовпчику. Посередині — рядок 32.'},
    {type: 'k_pong', message0: 'туди-сюди %1 від %2 до %3 %4 швидкість %5', args0: [{type: 'input_end_row'}, {type: 'input_value', name: 'A', check: 'Number'}, {type: 'input_value', name: 'B', check: 'Number'}, {type: 'input_end_row'}, {type: 'input_value', name: 'V', check: 'Number'}], inputsInline: true, output: 'Number', colour: 200, tooltip: 'Число росте від першого до другого, а тоді повертається назад. І так без кінця.'},
    {type: 'k_loop', message0: 'знову й знову %1 від %2 до %3 %4 швидкість %5', args0: [{type: 'input_end_row'}, {type: 'input_value', name: 'A', check: 'Number'}, {type: 'input_value', name: 'B', check: 'Number'}, {type: 'input_end_row'}, {type: 'input_value', name: 'V', check: 'Number'}], inputsInline: true, output: 'Number', colour: 200, tooltip: 'Число росте від першого до другого, а тоді одразу починає спочатку.'},
    {type: 'k_glide', message0: SLIM ? 'ковзни %1 від %2 до %3 %4 за %5 с' : 'ковзни від %1 до %2 за %3 с', args0: [...(SLIM ? [END] : []), NUMI('A'), NUMI('B'), ...(SLIM ? [END] : []), {type: 'field_number', name: 'N', value: 2, min: 0.5, max: 60, precision: 0.5}], inputsInline: true, output: 'Number', colour: 200, tooltip: 'Доїжджає від першого числа до другого за стільки секунд — і зупиняється. Як «ковзати» у Scratch.'},
    {type: 'k_scene', message0: 'сцена %1 секунд %2 %3', args0: [{type: 'field_number', name: 'N', value: 3, min: 1, max: 60, precision: 1}, {type: 'input_dummy'}, {type: 'input_statement', name: 'DO'}], previousStatement: null, nextStatement: null, colour: 20, tooltip: 'Показує те, що всередині, стільки секунд. Тоді починається сцена, яка стоїть нижче. Після останньої — знову перша.'},
    {type: 'k_frames', message0: 'кадри по черзі %1 швидкість %2', args0: [{type: 'input_end_row'}, {type: 'input_value', name: 'V', check: 'Number'}], inputsInline: true, output: 'Number', colour: 200, tooltip: 'Показує кадр 1, 2, 3 … і знову 1. Швидкість — скільки кадрів за секунду.'},
    {type: 'k_circle', message0: 'намалюй круг %1 середина x %2 %3 середина y %4 %5 радіус %6 %7 колір %8', args0: [{type: 'input_end_row'},
      {type: 'input_value', name: 'X', check: 'Number'}, {type: 'input_end_row'}, {type: 'input_value', name: 'Y', check: 'Number'}, {type: 'input_end_row'},
      {type: 'input_value', name: 'R', check: 'Number'}, {type: 'input_end_row'}, {type: 'input_value', name: 'COLOR', check: 'Colour'}], inputsInline: true, previousStatement: null, nextStatement: null, colour: 330, tooltip: 'Радіус — скільки пікселів від середини до краю'},
    {type: 'k_x_btw', message0: 'x від %1 до %2', args0: [{type: 'input_value', name: 'A', check: 'Number'}, {type: 'input_value', name: 'B', check: 'Number'}], inputsInline: true, output: 'Boolean', colour: 200, tooltip: 'Стовпчики від першого числа до другого'},
    {type: 'k_y_btw', message0: 'y від %1 до %2', args0: [{type: 'input_value', name: 'A', check: 'Number'}, {type: 'input_value', name: 'B', check: 'Number'}], inputsInline: true, output: 'Boolean', colour: 200, tooltip: 'Рядки від першого числа до другого'},
    {type: 'k_rect', message0: 'намалюй квадрат %1 x від %2 до %3 %4 y від %5 до %6 %7 колір %8', args0: [{type: 'input_end_row'},
      {type: 'input_value', name: 'X1', check: 'Number'}, {type: 'input_value', name: 'X2', check: 'Number'}, {type: 'input_end_row'},
      {type: 'input_value', name: 'Y1', check: 'Number'}, {type: 'input_value', name: 'Y2', check: 'Number'}, {type: 'input_end_row'},
      {type: 'input_value', name: 'COLOR', check: 'Colour'}], inputsInline: true, previousStatement: null, nextStatement: null, colour: 330, tooltip: 'Те саме, що «якщо x від … до … і y від … до … — фарбуй»'}
  ]);
  // У лівій смузі (flyout) поля не редагуються: де б не схопив блок — він тягнеться.
  const showEd = Blockly.Field.prototype.showEditor;
  Blockly.Field.prototype.showEditor = function (e) {
    const b = this.getSourceBlock();
    if (b && b.isInFlyout) return;
    return showEd.call(this, e);
  };
  // Блоки «примагнічуються» здалеку: дитині не треба цілитися в піксель.
  Blockly.config.snapRadius = 56;
  Blockly.config.connectingSnapRadius = 64;
  const gen = javascript.javascriptGenerator, O = javascript.Order;
  gen.forBlock.k_root = (b, g) => g.statementToCode(b, 'DO');
  gen.forBlock.k_set = (b, g) => 'c = ' + (g.valueToCode(b, 'COLOR', O.ASSIGNMENT) || '[0,0,0]') + ';\n';
  gen.forBlock.k_pick = b => { const h = b.getFieldValue('C'); return ['[' + [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)).join(',') + ']', O.ATOMIC]; };
  gen.forBlock.k_rgb = (b, g) => ['H.rgb(' + ['R', 'G', 'B'].map(n => g.valueToCode(b, n, O.COMMA) || '0').join(', ') + ')', O.FUNCTION_CALL];
  gen.forBlock.k_rainbow = (b, g) => ['H.rainbow(' + (g.valueToCode(b, 'N', O.COMMA) || '0') + ')', O.FUNCTION_CALL];
  gen.forBlock.k_x = () => ['x', O.ATOMIC];
  gen.forBlock.k_y = () => ['y', O.ATOMIC];
  gen.forBlock.k_t = () => ['t', O.ATOMIC];
  gen.forBlock.k_blink = (b, g) => ['H.blink(t, ' + (g.valueToCode(b, 'P', O.COMMA) || '1') + ')', O.FUNCTION_CALL];
  gen.forBlock.k_stripe = (b, g) => ['H.stripe(x, t, ' + (g.valueToCode(b, 'S', O.COMMA) || '20') + ')', O.FUNCTION_CALL];
  gen.forBlock.k_rect = (b, g) => { const v = (n, d) => '(' + (g.valueToCode(b, n, O.NONE) || d) + ')';
    return 'if (x >= ' + v('X1', 0) + ' && x <= ' + v('X2', 63) + ' && y >= ' + v('Y1', 0) + ' && y <= ' + v('Y2', 63) + ') { c = ' + v('COLOR', '[0,0,0]') + '; }\n'; };
  for (const v of ['x', 'y']) gen.forBlock['k_' + v + '_btw'] = (b, g) => ['(' + v + ' >= (' + (g.valueToCode(b, 'A', O.NONE) || '0') + ') && ' + v + ' <= (' + (g.valueToCode(b, 'B', O.NONE) || '63') + '))', O.ATOMIC];

  // ---------- конструктор блоків для розв'язків ----------
  const B = (type, extra) => Object.assign({type}, extra || {});
  const blk = b => ({block: b});
  const S = {
    n: v => blk(B('math_number', {fields: {NUM: v}})),
    x: () => blk(B('k_x')), y: () => blk(B('k_y')), t: () => blk(B('k_t')),
    pick: hex => blk(B('k_pick', {fields: {C: hex}})),
    rgb: (r, g, b) => blk(B('k_rgb', {inputs: {R: S.n(r), G: S.n(g), B: S.n(b)}})),
    rainbow: n => blk(B('k_rainbow', {inputs: {N: n}})),
    mix: (a, b, v, p, q) => blk(B('k_mix', {fields: {A: a, B: b, P: p, Q: q}, inputs: {V: v}})),
    set: c => B('k_set', {inputs: {COLOR: c}}),
    cmp: (op, a, b) => blk(B('logic_compare', {fields: {OP: op}, inputs: {A: a, B: b}})),
    and: (a, b) => blk(B('logic_operation', {fields: {OP: 'AND'}, inputs: {A: a, B: b}})),
    ar: (op, a, b) => blk(B('math_arithmetic', {fields: {OP: op}, inputs: {A: a, B: b}})),
    blink: p => blk(B('k_blink', {inputs: {P: S.n(p)}})),
    stripe: s => blk(B('k_stripe', {inputs: {S: S.n(s)}})),
    call: (name, x, y) => B('k_call', {fields: {V: name}, inputs: {X: typeof x === 'number' ? S.n(x) : x, Y: typeof y === 'number' ? S.n(y) : y}}),
    def: (name, body) => B('k_def', {fields: {V: name}, inputs: body ? {DO: {block: body}} : {}}),
    hero: (name, x, y, s, d) => B('k_hero', {fields: {V: name, S: String(s || 1), D: d || 'R'}, inputs: {X: typeof x === 'number' ? S.n(x) : x, Y: typeof y === 'number' ? S.n(y) : y}}),
    heroF: (name, x, y, s, k, d) => { const h = S.hero(name, x, y, s, d); h.type = 'k_hero_f'; h.inputs.K = typeof k === 'number' ? {shadow: {type: 'math_number', fields: {NUM: k}}} : k; return h; },
    scene: (n, body) => B('k_scene', {fields: {N: n}, inputs: body ? {DO: {block: body}} : {}}), glide: (a, b, n) => blk(B('k_glide', {fields: {N: n}, inputs: {A: S.n(a), B: S.n(b)}})),
    frames: v => blk(B('k_frames', {inputs: {V: S.n(v)}})), loop: (a, b, v) => blk(B('k_loop', {inputs: {A: S.n(a), B: S.n(b), V: S.n(v)}})),
    prog: (body, ...defs) => ({body, defs}),   // програма разом зі своїми блоками
    let: (name, v) => B('k_let', {fields: {V: name}, inputs: {N: typeof v === 'number' ? S.n(v) : v}}),
    v: name => blk(B('k_var', {fields: {V: name}})),
    add: (a, b) => S.ar('ADD', typeof a === 'number' ? S.n(a) : a, typeof b === 'number' ? S.n(b) : b),
    tile: (n, body) => B('k_tile', {fields: {N: n}, inputs: body ? {DO: {block: body}} : {}}),
    mirror: (m, body) => B('k_mirror', {fields: {M: m}, inputs: body ? {DO: {block: body}} : {}}),
    ifelse: (c, a, b) => B('controls_if', {extraState: {hasElse: true}, inputs: {IF0: c, DO0: {block: a}, ELSE: {block: b}}}),
    rnd: (a, b) => blk(B('math_random_int', {inputs: {FROM: S.n(a), TO: S.n(b)}})),
    star: n => blk(B('k_star', {inputs: {N: S.n(n)}})),
    wave: (h, l, v) => blk(B('k_wave', {inputs: {H: S.n(h), L: S.n(l), V: S.n(v)}})),
    pong: (a, b, v) => blk(B('k_pong', {inputs: {A: S.n(a), B: S.n(b), V: S.n(v)}})),
    circle: (x, y, r, c) => B('k_circle', {inputs: {X: typeof x === 'number' ? S.n(x) : x, Y: typeof y === 'number' ? S.n(y) : y, R: typeof r === 'number' ? S.n(r) : r, COLOR: typeof c === 'string' ? S.pick(c) : c}}),
    or: (a, b) => blk(B('logic_operation', {fields: {OP: 'OR'}, inputs: {A: a, B: b}})),
    sen: name => blk(B('k_sen', {fields: {S: name}})),
    dir: d => blk(B('k_dir', {fields: {D: d}})),
    xb: (a, b) => blk(B('k_x_btw', {inputs: {A: S.n(a), B: S.n(b)}})),
    yb: (a, b) => blk(B('k_y_btw', {inputs: {A: S.n(a), B: S.n(b)}})),
    rect: (x1, x2, y1, y2, hex) => { const v = a => typeof a === 'number' ? S.n(a) : a; return B('k_rect', {inputs: {X1: v(x1), X2: v(x2), Y1: v(y1), Y2: v(y2), COLOR: S.pick(hex)}}); },
    when: (c, a) => B('controls_if', {inputs: {IF0: c, DO0: {block: a}}}),
    // ігри: «Кожен кадр» + «Кожен піксель»
    game: (frame, body) => ({body, frame}),
    mem: name => blk(B('k_mem', {fields: {V: name}})),
    change: (name, v) => B('k_change', {fields: {V: name}, inputs: {N: typeof v === 'number' ? S.n(v) : v}}),
    store: (name, v) => B('k_store', {fields: {V: name}, inputs: {N: typeof v === 'number' ? S.n(v) : v}}),
    ev: name => blk(B('k_event', {fields: {E: name}})),
    snakeStart: () => B('k_snake_start'), snakeGrow: () => B('k_snake_grow'),
    snakeStep: d => B('k_snake_step', {inputs: {D: d}}), snakeVal: w => blk(B('k_snake_val', {fields: {W: w}})), snakeHere: () => blk(B('k_snake_here')),
    side: d => B('k_side', {inputs: {D: typeof d === 'number' ? S.n(d) : d}}),
    seq: n => blk(B('k_seq', {inputs: {N: n}})),
    mod: (a, b) => blk(B('math_modulo', {inputs: {DIVIDEND: a, DIVISOR: typeof b === 'number' ? S.n(b) : b}})),
    key: k => blk(B('k_key', {fields: {K: k}})),
    digits: (n, x, y, size, hex) => B('k_digits', {fields: {S: String(size || 1)}, inputs: {N: typeof n === 'number' ? S.n(n) : n, X: S.n(x), Y: S.n(y), COLOR: S.pick(hex)}}),
    sub: (a, b) => S.ar('MINUS', typeof a === 'number' ? S.n(a) : a, typeof b === 'number' ? S.n(b) : b),
    mul: (a, b) => S.ar('MULTIPLY', typeof a === 'number' ? S.n(a) : a, typeof b === 'number' ? S.n(b) : b),
    // шари: кожна наступна команда малює поверх попередньої
    layers: list => { const flat = [];                // елемент може бути вже готовою стопкою — розгортаємо її, щоб нічого не загубити
      for (let b of list) while (b) { const {next, ...one} = b; flat.push(one); b = next && next.block; }
      return flat.reduceRight((next, b) => next ? Object.assign({}, b, {next: {block: next}}) : b, null); }
  };
  // withFrame — на рівні є «Кожен кадр» (ігри): він стоїть праворуч від «Кожен піксель»
  const state = (p, withFrame) => { const wrap = p && (p.defs || 'frame' in p), body = wrap ? p.body : p, defs = wrap && p.defs || [], fr = wrap && p.frame;
    const hat = withFrame ? [B('k_frame', {x: 24, y: 24, deletable: false, inputs: fr ? {DO: {block: fr}} : {}})] : [];
    return {blocks: {languageVersion: 0, blocks: hat.concat([B('k_root', {x: 24, y: withFrame ? 264 : 24, deletable: false, inputs: body ? {DO: {block: body}} : {}})]).concat(defs.map((d, i) => Object.assign({x: 264, y: 24 + i * 320, deletable: false}, d)))}}; };

  const num = v => ({shadow: {type: 'math_number', fields: {NUM: v}}});
  const TB = {
    k_set: {kind: 'block', type: 'k_set', inputs: {COLOR: {shadow: {type: 'k_pick'}}}},
    k_pick: {kind: 'block', type: 'k_pick'},
    k_rgb: {kind: 'block', type: 'k_rgb', inputs: {R: num(255), G: num(0), B: num(0)}},
    k_set_rgb: {kind: 'block', type: 'k_set', inputs: {COLOR: {block: {type: 'k_rgb', inputs: {R: num(255), G: num(0), B: num(0)}}}}},
    k_set_rainbow: {kind: 'block', type: 'k_set', inputs: {COLOR: {block: {type: 'k_rainbow', inputs: {N: num(0)}}}}},
    x_plus_t: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'ADD'}, inputs: {A: {block: {type: 'k_x'}}, B: {block: {type: 'math_arithmetic', fields: {OP: 'MULTIPLY'}, inputs: {A: {block: {type: 'k_t'}}, B: num(20)}}}}},
    k_def: {kind: 'block', type: 'k_def'}, k_call: {kind: 'block', type: 'k_call', inputs: {X: num(0), Y: num(0)}},
    call_tree: {kind: 'block', type: 'k_call', fields: {V: 'дерево'}, inputs: {X: num(0), Y: num(0)}}, call_fish: {kind: 'block', type: 'k_call', fields: {V: 'рибка'}, inputs: {X: num(0), Y: num(0)}}, call_house: {kind: 'block', type: 'k_call', fields: {V: 'будинок'}, inputs: {X: num(0), Y: num(0)}},
    let_size: {kind: 'block', type: 'k_let', fields: {V: 'розмір'}, inputs: {N: num(5)}}, size: {kind: 'block', type: 'k_var', fields: {V: 'розмір'}},
    let_place: {kind: 'block', type: 'k_let', fields: {V: 'місце'}, inputs: {N: num(0)}}, place: {kind: 'block', type: 'k_var', fields: {V: 'місце'}},
    plus_look: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'ADD'}, inputs: {A: num(18), B: {block: {type: 'k_var', fields: {V: 'погляд'}}}}},
    plus_place: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'ADD'}, inputs: {A: num(10), B: {block: {type: 'k_var', fields: {V: 'місце'}}}}},
    k_hero: {kind: 'block', type: 'k_hero', inputs: {X: num(0), Y: num(0)}},
    k_hero_f: {kind: 'block', type: 'k_hero_f', inputs: {X: num(0), Y: num(0), K: num(1)}}, k_frames: {kind: 'block', type: 'k_frames', inputs: {V: num(4)}}, k_loop: {kind: 'block', type: 'k_loop', inputs: {A: num(0), B: num(64), V: num(20)}},
    k_scene: {kind: 'block', type: 'k_scene'}, k_glide: {kind: 'block', type: 'k_glide', inputs: {A: num(0), B: num(32)}},
    k_tile: {kind: 'block', type: 'k_tile'}, k_mirror: {kind: 'block', type: 'k_mirror'},
    x_plus_y: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'ADD'}, inputs: {A: {block: {type: 'k_x'}}, B: {block: {type: 'k_y'}}}},
    plus_t: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'ADD'}, inputs: {A: num(0), B: {block: {type: 'math_arithmetic', fields: {OP: 'MULTIPLY'}, inputs: {A: {block: {type: 'k_t'}}, B: num(20)}}}}},
    k_mix: {kind: 'block', type: 'k_mix', fields: {P: 0, Q: 63}, inputs: {V: {shadow: {type: 'k_y'}}}},
    k_set_mix: {kind: 'block', type: 'k_set', inputs: {COLOR: {block: {type: 'k_mix', fields: {P: 0, Q: 63}, inputs: {V: {shadow: {type: 'k_y'}}}}}}},
    k_rainbow: {kind: 'block', type: 'k_rainbow', inputs: {N: num(0)}},
    k_x: {kind: 'block', type: 'k_x'}, k_y: {kind: 'block', type: 'k_y'}, k_t: {kind: 'block', type: 'k_t'},
    num: {kind: 'block', type: 'math_number', fields: {NUM: 32}},
    ifelse: {kind: 'block', type: 'controls_if', extraState: {hasElse: true}},
    ifelse_set: {kind: 'block', type: 'controls_if', extraState: {hasElse: true}, inputs: {
      DO0: {block: {type: 'k_set', inputs: {COLOR: {shadow: {type: 'k_pick', fields: {C: '#ff0000'}}}}}},
      ELSE: {block: {type: 'k_set', inputs: {COLOR: {shadow: {type: 'k_pick', fields: {C: '#000000'}}}}}}}},
    x_lt: {kind: 'block', type: 'logic_compare', fields: {OP: 'LT'}, inputs: {A: {block: {type: 'k_x'}}, B: num(32)}},
    y_lt: {kind: 'block', type: 'logic_compare', fields: {OP: 'LT'}, inputs: {A: {block: {type: 'k_y'}}, B: num(32)}},
    x_gt: {kind: 'block', type: 'logic_compare', fields: {OP: 'GT'}, inputs: {A: {block: {type: 'k_x'}}, B: num(27)}},
    x_eq_y: {kind: 'block', type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: {block: {type: 'k_x'}}, B: {block: {type: 'k_y'}}}},
    lt: {kind: 'block', type: 'logic_compare', fields: {OP: 'LT'}},
    gt: {kind: 'block', type: 'logic_compare', fields: {OP: 'GT'}},
    eq: {kind: 'block', type: 'logic_compare', fields: {OP: 'EQ'}},
    and: {kind: 'block', type: 'logic_operation', fields: {OP: 'AND'}},
    or: {kind: 'block', type: 'logic_operation', fields: {OP: 'OR'}},
    rnd: {kind: 'block', type: 'math_random_int', inputs: {FROM: num(0), TO: num(63)}},
    rnd_eq: {kind: 'block', type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: {block: {type: 'math_random_int', inputs: {FROM: num(1), TO: num(100)}}}, B: num(1)}},
    rnd_lt: {kind: 'block', type: 'logic_compare', fields: {OP: 'LT'}, inputs: {A: {block: {type: 'math_random_int', inputs: {FROM: num(1), TO: num(10)}}}, B: num(4)}},
    k_star: {kind: 'block', type: 'k_star', inputs: {N: num(50)}},
    x_btw: {kind: 'block', type: 'k_x_btw', inputs: {A: num(0), B: num(63)}},
    y_btw: {kind: 'block', type: 'k_y_btw', inputs: {A: num(0), B: num(63)}},
    when_set: {kind: 'block', type: 'controls_if', inputs: {DO0: {block: {type: 'k_set', inputs: {COLOR: {shadow: {type: 'k_pick', fields: {C: '#ff0000'}}}}}}}},
    when_blink: {kind: 'block', type: 'controls_if', inputs: {IF0: {block: {type: 'k_blink', inputs: {P: num(1)}}}}},
    k_rect: {kind: 'block', type: 'k_rect', inputs: {X1: num(0), X2: num(63), Y1: num(0), Y2: num(63), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffff00'}}}}},
    y_gt_wave: {kind: 'block', type: 'logic_compare', fields: {OP: 'GT'}, inputs: {A: {block: {type: 'k_y'}}, B: {block: {type: 'k_wave', inputs: {H: num(4), L: num(64), V: num(0)}}}}},
    k_wave: {kind: 'block', type: 'k_wave', inputs: {H: num(8), L: num(64), V: num(20)}},
    k_set_wavy: {kind: 'block', type: 'k_set', inputs: {COLOR: {block: {type: 'k_rainbow', inputs: {N: {block: {type: 'math_arithmetic', fields: {OP: 'ADD'}, inputs: {A: {block: {type: 'k_y'}}, B: {block: {type: 'k_wave', inputs: {H: num(8), L: num(64), V: num(20)}}}}}}}}}}},
    k_pong: {kind: 'block', type: 'k_pong', inputs: {A: num(0), B: num(63), V: num(20)}},
    k_circle: {kind: 'block', type: 'k_circle', inputs: {X: num(32), Y: num(32), R: num(5), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ff0000'}}}}},
    add: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'ADD'}, inputs: {A: num(1), B: num(1)}},
    mul: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'MULTIPLY'}, inputs: {A: num(1), B: num(20)}},
    k_blink: {kind: 'block', type: 'k_blink', inputs: {P: num(1)}},
    k_stripe: {kind: 'block', type: 'k_stripe', inputs: {S: num(20)}},
    sub: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'MINUS'}, inputs: {A: num(255), B: num(0)}},
    clap_lt: {kind: 'block', type: 'logic_compare', fields: {OP: 'LT'}, inputs: {A: {block: {type: 'k_sen', fields: {S: 'clapAgo'}}}, B: num(0.5)}},
    claps_mul: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'MULTIPLY'}, inputs: {A: {block: {type: 'k_sen', fields: {S: 'claps'}}}, B: num(8)}},
    x_lt_claps: {kind: 'block', type: 'logic_compare', fields: {OP: 'LT'}, inputs: {A: {block: {type: 'k_x'}}, B: {block: {type: 'math_arithmetic', fields: {OP: 'MULTIPLY'}, inputs: {A: {block: {type: 'k_sen', fields: {S: 'claps'}}}, B: num(8)}}}}}
  };
  const SB = n => ({block: {type: 'k_sen', fields: {S: n}}});
  Object.assign(TB, {
    loud_mul: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'MULTIPLY'}, inputs: {A: SB('loud'), B: num(2)}},
    sub_loud: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'MINUS'}, inputs: {A: num(63), B: SB('loud')}},
    y_gt_loud: {kind: 'block', type: 'logic_compare', fields: {OP: 'GT'}, inputs: {A: {block: {type: 'k_y'}}, B: {block: {type: 'math_arithmetic', fields: {OP: 'MINUS'}, inputs: {A: num(63), B: SB('loud')}}}}},
    k_set_mix_loud: {kind: 'block', type: 'k_set', inputs: {COLOR: {block: {type: 'k_mix', fields: {A: '#00ff00', B: '#ff0000', P: 0, Q: 100}, inputs: {V: SB('loud')}}}}},
    div: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'DIVIDE'}, inputs: {A: num(1), B: num(3)}},
    here_eq: {kind: 'block', type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: SB('here'), B: num(1)}},
    came_lt: {kind: 'block', type: 'logic_compare', fields: {OP: 'LT'}, inputs: {A: SB('cameAgo'), B: num(5)}},
    sub_dist: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'MINUS'}, inputs: {A: num(255), B: {block: {type: 'math_arithmetic', fields: {OP: 'DIVIDE'}, inputs: {A: SB('dist'), B: num(2)}}}}},
    k_dir: {kind: 'block', type: 'k_dir'},
    move_eq: {kind: 'block', type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: SB('move'), B: {block: {type: 'k_dir', fields: {D: 'right'}}}}},
    plus_steps: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'ADD'}, inputs: {A: num(28), B: {block: {type: 'math_arithmetic', fields: {OP: 'MULTIPLY'}, inputs: {A: SB('steps'), B: num(8)}}}}},
    minus_floors: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'MINUS'}, inputs: {A: num(28), B: {block: {type: 'math_arithmetic', fields: {OP: 'MULTIPLY'}, inputs: {A: SB('floors'), B: num(8)}}}}},
    k_rect_n: {kind: 'block', type: 'k_rect', inputs: {X1: num(28), X2: num(35), Y1: num(28), Y2: num(35), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffff00'}}}}},
    circle_loud: {kind: 'block', type: 'k_circle', inputs: {X: num(32), Y: num(32), R: {block: {type: 'math_arithmetic', fields: {OP: 'DIVIDE'}, inputs: {A: SB('loud'), B: num(3)}}}, COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffff00'}}}}}
  });
  for (const n of Object.keys(SEN)) TB['sen_' + n] = {kind: 'block', type: 'k_sen', fields: {S: n}};
  const MB = n => ({block: {type: 'k_mem', fields: {V: n}}});
  Object.assign(TB, {
    k_digits: {kind: 'block', type: 'k_digits', fields: {S: '1'}, inputs: {N: num(7), X: num(0), Y: num(0), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffff00'}}}}},
    digits_score: {kind: 'block', type: 'k_digits', fields: {S: '4'}, inputs: {N: MB('рахунок'), X: num(0), Y: num(0), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffffff'}}}}},
    digits_rec: {kind: 'block', type: 'k_digits', fields: {S: '2'}, inputs: {N: MB('рекорд'), X: num(0), Y: num(0), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffff00'}}}}},
    mem_score: {kind: 'block', type: 'k_mem', fields: {V: 'рахунок'}}, mem_rec: {kind: 'block', type: 'k_mem', fields: {V: 'рекорд'}},
    change_score: {kind: 'block', type: 'k_change', fields: {V: 'рахунок'}, inputs: {N: num(1)}},
    store_score: {kind: 'block', type: 'k_store', fields: {V: 'рахунок'}, inputs: {N: num(0)}},
    store_rec: {kind: 'block', type: 'k_store', fields: {V: 'рекорд'}, inputs: {N: MB('рахунок')}},
    when: {kind: 'block', type: 'controls_if'},
    when_clap: {kind: 'block', type: 'controls_if', inputs: {IF0: {block: {type: 'k_event', fields: {E: 'clapNow'}}}}},
    ev_clap: {kind: 'block', type: 'k_event', fields: {E: 'clapNow'}}, ev_key: {kind: 'block', type: 'k_event', fields: {E: 'keyNow'}},
    k_key: {kind: 'block', type: 'k_key'}, k_key_ok: {kind: 'block', type: 'k_key', fields: {K: 'ok'}},
    when_key: {kind: 'block', type: 'controls_if', inputs: {IF0: {block: {type: 'k_key', fields: {K: 'up'}}}}},
    score_gt_rec: {kind: 'block', type: 'logic_compare', fields: {OP: 'GT'}, inputs: {A: MB('рахунок'), B: MB('рекорд')}},
    sub1: {kind: 'block', type: 'math_arithmetic', fields: {OP: 'MINUS'}, inputs: {A: num(0), B: num(1)}}
  });
  // час і пам'ять: «старт» — мить, коли почали; «час − старт» — скільки секунд минуло
  const T_START = () => ({block: {type: 'math_arithmetic', fields: {OP: 'MINUS'}, inputs: {A: {block: {type: 'k_t'}}, B: MB('старт')}}});
  Object.assign(TB, {
    mem_start: {kind: 'block', type: 'k_mem', fields: {V: 'старт'}},
    store_start_t: {kind: 'block', type: 'k_store', fields: {V: 'старт'}, inputs: {N: {block: {type: 'k_t'}}}},
    start_eq0: {kind: 'block', type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: MB('старт'), B: num(0)}},
    t_minus_start: Object.assign({kind: 'block'}, T_START().block),
    digits_elapsed: {kind: 'block', type: 'k_digits', fields: {S: '4'}, inputs: {N: T_START(), X: num(0), Y: num(0), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffffff'}}}}},
    when_ok: {kind: 'block', type: 'controls_if', inputs: {IF0: {block: {type: 'k_key', fields: {K: 'ok'}}}}},
    y_gt_sand: {kind: 'block', type: 'logic_compare', fields: {OP: 'GT'}, inputs: {A: {block: {type: 'k_y'}}, B: {block: {type: 'math_arithmetic', fields: {OP: 'MINUS'}, inputs: {A: num(63),
      B: {block: {type: 'math_arithmetic', fields: {OP: 'MULTIPLY'}, inputs: {A: T_START(), B: num(6)}}}}}}}},
    elapsed_gt: {kind: 'block', type: 'logic_compare', fields: {OP: 'GT'}, inputs: {A: T_START(), B: num(10)}}
  });
  // «Змійка»: поле 16 × 16 клітинок, клітинка — 4 × 4 пікселі
  const CELL = v => ({block: {type: 'math_round', fields: {OP: 'ROUNDDOWN'}, inputs: {NUM: {block: {type: 'math_arithmetic', fields: {OP: 'DIVIDE'}, inputs: {A: {block: {type: v}}, B: num(4)}}}}}});
  const SV = w => ({block: {type: 'k_snake_val', fields: {W: w}}});
  const LAND = (a, b) => ({kind: 'block', type: 'logic_operation', fields: {OP: 'AND'}, inputs: {A: a, B: b}});
  const LEQ = (a, b) => ({block: {type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: a, B: b}}});
  Object.assign(TB, {
    snake_start: {kind: 'block', type: 'k_snake_start'}, snake_grow: {kind: 'block', type: 'k_snake_grow'},
    snake_step: {kind: 'block', type: 'k_snake_step', inputs: {D: {block: {type: 'k_dir', fields: {D: 'right'}}}}},
    snake_step_key: {kind: 'block', type: 'k_snake_step', inputs: {D: SB('key')}},
    k_snake_val: {kind: 'block', type: 'k_snake_val'}, k_snake_here: {kind: 'block', type: 'k_snake_here'},
    here_head: {kind: 'block', type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: {block: {type: 'k_snake_here'}}, B: num(2)}},
    here_body: {kind: 'block', type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: {block: {type: 'k_snake_here'}}, B: num(1)}},
    step_time: {kind: 'block', type: 'logic_compare', fields: {OP: 'GT'}, inputs: {A: {block: {type: 'k_t'}}, B: MB('крок')}},
    store_step_next: {kind: 'block', type: 'k_store', fields: {V: 'крок'}, inputs: {N: {block: {type: 'math_arithmetic', fields: {OP: 'ADD'}, inputs: {A: {block: {type: 'k_t'}}, B: num(0.2)}}}}},
    apple_x_rnd: {kind: 'block', type: 'k_store', fields: {V: 'яблуко x'}, inputs: {N: {block: {type: 'math_random_int', inputs: {FROM: num(0), TO: num(15)}}}}},
    apple_y_rnd: {kind: 'block', type: 'k_store', fields: {V: 'яблуко y'}, inputs: {N: {block: {type: 'math_random_int', inputs: {FROM: num(0), TO: num(15)}}}}},
    apple_here: LAND(LEQ(CELL('k_x'), MB('яблуко x')), LEQ(CELL('k_y'), MB('яблуко y'))),
    eat_cond: LAND(LEQ(SV('x'), MB('яблуко x')), LEQ(SV('y'), MB('яблуко y'))),
    hit_cond: {kind: 'block', type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: SV('hit'), B: num(1)}},
    change_score_1: {kind: 'block', type: 'k_change', fields: {V: 'рахунок'}, inputs: {N: num(1)}},
    store_score0: {kind: 'block', type: 'k_store', fields: {V: 'рахунок'}, inputs: {N: num(0)}},
    digits_score2: {kind: 'block', type: 'k_digits', fields: {S: '2'}, inputs: {N: MB('рахунок'), X: num(0), Y: num(0), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffffff'}}}}}
  });
  // «Запам'ятай послідовність»
  const MAND = (a, b) => ({block: {type: 'logic_operation', fields: {OP: 'AND'}, inputs: {A: a, B: b}}});
  const MEQ = (n, v) => ({block: {type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: MB(n), B: num(v)}}});
  const SEQ = n => ({block: {type: 'k_seq', inputs: {N: n}}});
  Object.assign(TB, {
    k_side: {kind: 'block', type: 'k_side', inputs: {D: num(1)}},
    side_key: {kind: 'block', type: 'k_side', inputs: {D: SB('key')}},
    side_seq: {kind: 'block', type: 'k_side', inputs: {D: SEQ(T_START())}},
    seq_move: Object.assign({kind: 'block'}, SEQ(MB('хід')).block),
    show_cond: Object.assign({kind: 'block'}, MAND({block: {type: 'logic_compare', fields: {OP: 'LT'}, inputs: {A: T_START(), B: MB('число')}}},
      {block: {type: 'logic_compare', fields: {OP: 'LT'}, inputs: {A: {block: {type: 'math_modulo', inputs: {DIVIDEND: T_START(), DIVISOR: num(1)}}}, B: num(0.7)}}}).block),
    key_eq_seq: {kind: 'block', type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: SB('key'), B: SEQ(MB('хід'))}},
    show_over: Object.assign({kind: 'block'}, MAND(MEQ('крок', 0), {block: {type: 'logic_compare', fields: {OP: 'GT'}, inputs: {A: T_START(), B: MB('число')}}}).block),
    turn_press: Object.assign({kind: 'block'}, MAND(MEQ('крок', 1), {block: {type: 'k_event', fields: {E: 'keyNow'}}}).block),
    turn_done: Object.assign({kind: 'block'}, MAND(MEQ('крок', 1), {block: {type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: MB('хід'), B: MB('число')}}}).block),
    oops_over: Object.assign({kind: 'block'}, MAND(MEQ('крок', 2), {block: {type: 'logic_compare', fields: {OP: 'GT'}, inputs: {A: T_START(), B: num(2)}}}).block),
    mode_eq: {kind: 'block', type: 'logic_compare', fields: {OP: 'EQ'}, inputs: {A: MB('крок'), B: num(1)}},
    store_mode: {kind: 'block', type: 'k_store', fields: {V: 'крок'}, inputs: {N: num(1)}},
    store_move0: {kind: 'block', type: 'k_store', fields: {V: 'хід'}, inputs: {N: num(0)}},
    change_move: {kind: 'block', type: 'k_change', fields: {V: 'хід'}, inputs: {N: num(1)}},
    change_len: {kind: 'block', type: 'k_change', fields: {V: 'число'}, inputs: {N: num(1)}},
    store_secret0: {kind: 'block', type: 'k_store', fields: {V: 'загадане'}, inputs: {N: num(0)}},
    digits_len: {kind: 'block', type: 'k_digits', fields: {S: '2'}, inputs: {N: MB('число'), X: num(0), Y: num(0), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffffff'}}}}},
    mem_len: {kind: 'block', type: 'k_mem', fields: {V: 'число'}}, mem_mode: {kind: 'block', type: 'k_mem', fields: {V: 'крок'}}
  });
  // «Вгадай число»
  const CMP = (op, a, b) => ({kind: 'block', type: 'logic_compare', fields: {OP: op}, inputs: {A: MB(a), B: MB(b)}});
  Object.assign(TB, {
    digits_said: {kind: 'block', type: 'k_digits', fields: {S: '4'}, inputs: {N: SB('said'), X: num(0), Y: num(0), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffffff'}}}}},
    digits_secret: {kind: 'block', type: 'k_digits', fields: {S: '4'}, inputs: {N: MB('загадане'), X: num(0), Y: num(0), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffffff'}}}}},
    digits_guess: {kind: 'block', type: 'k_digits', fields: {S: '4'}, inputs: {N: MB('догадка'), X: num(0), Y: num(0), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffffff'}}}}},
    digits_moves: {kind: 'block', type: 'k_digits', fields: {S: '2'}, inputs: {N: MB('хід'), X: num(0), Y: num(0), COLOR: {shadow: {type: 'k_pick', fields: {C: '#ffff00'}}}}},
    store_secret_rnd: {kind: 'block', type: 'k_store', fields: {V: 'загадане'}, inputs: {N: {block: {type: 'math_random_int', inputs: {FROM: num(1), TO: num(100)}}}}},
    store_start1: {kind: 'block', type: 'k_store', fields: {V: 'старт'}, inputs: {N: num(1)}},
    store_start0: {kind: 'block', type: 'k_store', fields: {V: 'старт'}, inputs: {N: num(0)}},
    store_guess_said: {kind: 'block', type: 'k_store', fields: {V: 'догадка'}, inputs: {N: SB('said')}},
    store_zero: {kind: 'block', type: 'k_store', fields: {V: 'хід'}, inputs: {N: num(0)}},
    change_moves: {kind: 'block', type: 'k_change', fields: {V: 'хід'}, inputs: {N: num(1)}},
    when_said: {kind: 'block', type: 'controls_if', inputs: {IF0: {block: {type: 'k_event', fields: {E: 'saidNow'}}}}},
    ev_said: {kind: 'block', type: 'k_event', fields: {E: 'saidNow'}},
    mem_secret: {kind: 'block', type: 'k_mem', fields: {V: 'загадане'}}, mem_guess: {kind: 'block', type: 'k_mem', fields: {V: 'догадка'}}, mem_moves: {kind: 'block', type: 'k_mem', fields: {V: 'хід'}},
    guess_lt: CMP('LT', 'догадка', 'загадане'), guess_gt: CMP('GT', 'догадка', 'загадане'), guess_eq: CMP('EQ', 'догадка', 'загадане'),
    rect_bar: {kind: 'block', type: 'k_rect', inputs: {X1: num(0), X2: num(63), Y1: num(48), Y2: num(63), COLOR: {shadow: {type: 'k_pick', fields: {C: '#0000ff'}}}}}
  });

  // ---------- малювання панелі ----------
  function drawPanel(ctx, size, f, t) {
    const s = size / N;
    ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let c; try { c = f(x, y, t); } catch (e) { c = null; }
      if (!Array.isArray(c)) c = [0, 0, 0];
      ctx.fillStyle = (c[0] + c[1] + c[2] === 0) ? '#161616' : 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
      ctx.beginPath(); ctx.arc(x * s + s / 2, y * s + s / 2, s * 0.4, 0, 6.2832); ctx.fill();
    }
  }

  function drawFlat(ctx, f, t) {
    const img = ctx.createImageData(N, N), d = img.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let c; try { c = f(x, y, t); } catch (e) { c = null; }
      if (!Array.isArray(c)) c = [0, 0, 0];
      const i = (y * N + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  // ---------- перевірка ----------
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  function compare(user, target, times, tol) {
    let bad = 0, all = 0;
    const groups = {};   // кожен колір картинки має збігтися окремо: тонка лінія теж важлива
    for (const t of times) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let c; try { c = user(x, y, t); } catch (e) { return false; }
      if (!Array.isArray(c)) return false;
      const want = target(x, y, t), k = want.join(','), g = groups[k] || (groups[k] = [0, 0]);
      const miss = dist(c, want) > tol;
      all++; g[0]++; if (miss) { bad++; g[1]++; }
    }
    const kinds = Object.keys(groups).length;
    // дозволяємо помилку на один стовпчик чи рядок; для веселки (багато кольорів) — лише загальна частка
    return bad / all <= 0.04 && (kinds > 8 || Object.values(groups).every(g => g[1] / g[0] <= 0.25));
  }

  function esc(s) { return String(s).replace(/[&<>]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[ch])); }
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  // Яка «Веселка» потрібна програмі: 3 — блоки датчиків, 2 — малюнки й довгі програми
  const needFw = prog => prog.v > 3 ? '0.1.30' : prog.v > 2 ? '0.1.29' : '0.1.15';
  const OLD_FW = prog => 'Картині потрібна новіша «Веселка» — ' + needFw(prog) + '. Попроси дорослих оновити її: твої ефекти не зникнуть.';
  // Ефект по кабелю USB: Chrome або Edge на комп'ютері, правий роз'єм плати, «Веселка» від 0.1.11.
  // Запит — рядок «@VES <сума байтів> <JSON>», відповідь — «@VES <JSON>».
  const Kabel = (() => {
    let port = null, q = 0; const waits = new Map(), fail = t => Object.assign(new Error(t), {kid: true});
    const can = () => 'serial' in navigator;
    async function read(p) {
      const dec = new TextDecoder(); let buf = '';
      try {
        const r = p.readable.getReader();
        for (;;) {
          const {value, done} = await r.read(); if (done) break;
          buf += dec.decode(value, {stream: true});
          let i; while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i), k = line.indexOf('@VES '); buf = buf.slice(i + 1);
            if (k < 0) continue;
            try { const a = JSON.parse(line.slice(k + 5)), w = waits.get(a.q); if (w) w(a); } catch (e) {}
          }
          if (buf.length > 20000) buf = '';
        }
      } catch (e) {}
      if (port === p) port = null;   // кабель висмикнули
    }
    async function send(o) {
      const json = JSON.stringify(o), bytes = new TextEncoder().encode(json), sum = bytes.reduce((a, b) => a + b, 0) & 0xFFFF;
      const w = port.writable.getWriter();
      try { await w.write(new TextEncoder().encode(`\n@VES ${sum} ${json}\n`)); } finally { w.releaseLock(); }
    }
    async function ask(o, ms) {
      const id = ++q; let timer;
      const got = new Promise(ok => { waits.set(id, ok); timer = setTimeout(() => ok(null), ms); });
      try { await send(Object.assign({q: id}, o)); return await got; } finally { clearTimeout(timer); waits.delete(id); }
    }
    async function drop(forget) {
      const p = port; port = null; if (!p) return;
      try { if (forget && p.forget) await p.forget(); else await p.close(); } catch (e) {}
    }
    // Відкрити порт і дочекатися відповіді. Плата може саме запускатися й шукати Wi-Fi, тому питаємо до 25 с.
    async function connect() {
      if (port) return;
      const known = await navigator.serial.getPorts(); let p;
      try { p = known.length === 1 ? known[0] : await navigator.serial.requestPort(); }
      catch (e) { throw fail('Порт не вибрано. Натисни кнопку ще раз і вибери «USB Serial».'); }
      try { await p.open({baudRate: 115200, bufferSize: 16384}); }
      catch (e) { throw fail('Порт зайнятий. Закрий інші вкладки з уроками та сторінку прошивки, перевір кабель і спробуй ще раз.'); }
      port = p; read(p);
    }
    async function hello() {
      for (let i = 0; i < 25 && port; i++) if (await ask({}, 1000)) return;
      await drop(true);
      throw fail('Картина не відповідає по кабелю. Поклич дорослих: кабель — у правий роз\'єм плати, прошивка — 0.1.11 або новіша.');
    }
    async function effect(prog, name) {
      const a = await ask({n: name, c: prog.code, s: prog.s, f: prog.f}, 20000);
      if (!a) throw fail('Картина не відповіла. Подивись на панель: якщо ефекту немає, надішли ще раз.');
      if (!a.ok && prog.v > 1 && /невідома команда|задовга|датчика|комірки/.test(a.error || '')) throw fail(OLD_FW(prog));
      if (!a.ok) throw fail('Не вийшло: ' + (a.error || 'невідома помилка') + '.');
    }
    return {can, connect, hello, effect};
  })();

  function start(cfg) {
    const L = cfg.levels, KEY = 'efekty-' + cfg.lesson;
    const stars = store.get(KEY + '-stars', L.map(() => false));
    let cur = Math.min(store.get(KEY + '-cur', 0), L.length - 1);
    const root = document.getElementById('lab');
    root.innerHTML = `
      <nav class="lv" aria-label="Рівні"></nav>
      <section class="card task">
        <div class="tgt"><canvas width="64" height="64" aria-label="Картинка, яку треба повторити"></canvas><span class="tcap">Повтори</span></div>
        <div class="ttext"><h2></h2><p class="tdesc"></p><div class="newwords"></div>
          <div class="tbtns"><button class="btn go" type="button" data-a="check">Перевірити</button><button class="btn ghost" type="button" data-a="hint">Підказка</button><button class="btn ghost" type="button" data-a="reset">Почати заново</button><button class="btn ghost" type="button" data-a="send">🖼 Надіслати на картину</button><button class="btn ghost" type="button" data-a="cable" hidden>🔌 Надіслати кабелем</button></div>
          <p class="hintbox" role="status"></p><p class="verdict" role="status"></p></div>
      </section>
      <section class="work">
        <div class="left"><div class="art card" hidden></div><div class="ws" aria-label="Робоче поле з блоками"></div></div>
        <div class="mine">
          <div class="mine-title">Твоя панель — тут видно, що виходить</div>
          <div class="axis-x">x → (0 … 63)</div>
          <div class="pwrap"><div class="axis-y">y<br>↓</div><canvas width="448" height="448" aria-label="Твоя панель"></canvas></div>
          <div class="film" hidden><button type="button" class="btn ghost" data-a="rewind">⏮ З початку</button><span class="film-now"></span></div>
          <div class="sim" hidden aria-label="Датчики картини — тут їх можна спробувати"></div>
          <div class="coords"></div><div class="err" role="status"></div>
        </div>
      </section>`;
    const lvNav = root.querySelector('.lv'), tgtCv = root.querySelector('.tgt canvas'), tctx = tgtCv.getContext('2d');
    const myCv = root.querySelector('.mine canvas'), mctx = myCv.getContext('2d');
    const h2 = root.querySelector('.ttext h2'), desc = root.querySelector('.tdesc');
    const hintEl = root.querySelector('.hintbox'), verdict = root.querySelector('.verdict'), errEl = root.querySelector('.err');
    const tgtWrap = root.querySelector('.tgt');

    const ws = Blockly.inject(root.querySelector('.ws'), {
      toolbox: {kind: 'flyoutToolbox', contents: []}, media: 'https://unpkg.com/blockly@10.4.3/media/',
      horizontalLayout: root.clientWidth <= 560, toolboxPosition: 'start',   // телефон: блоки смужкою згори, поле на всю ширину
      renderer: 'zelos', trashcan: true, zoom: {controls: true, startScale: root.clientWidth <= 560 && cfg.phoneScale || 0.8, pinch: true},
      move: {scrollbars: true, drag: true, wheel: false}, grid: {spacing: 24, length: 2, colour: '#e4e8ee', snap: true}
    });
    // ---------- малюнок по клітинках ----------
    let arts = {};                             // назва → кадри, кожен — рядок із 256 знаків
    const artEl = root.querySelector('.art');
    const artKey = i => L[i].art.share ? 'efekty-geroi' : KEY + '-art-' + i;      // герої вільного рівня живуть і в наступних уроках
    const artProg = () => { const o = {}; for (const n of artNames) o[n] = {p: ARTP, f: arts[n] || [EMPTY]}; return o; };
    const mini = (m, q) => { const z = m.getContext('2d'); for (let k = 0; k < 256; k++) { const d = parseInt(q[k], 16); if (d) { z.fillStyle = ART[d - 1][0]; z.fillRect(k % 16, k >> 4, 1, 1); } } };
    function artEditor(lv) {
      artEl.hidden = !lv.art; if (!lv.art) return;
      artEl.classList.toggle('view', !!lv.art.view);
      if (lv.art.view) {                       // лише подивитися, які є малюнки й кадри
        artEl.innerHTML = '<div class="art-title">Малюнки цього рівня</div>' + artNames.map(n => `<div class="art-set"><b>${esc(n)}</b>${arts[n].map((q, i) => `<span class="art-mini"><canvas width="16" height="16"></canvas>${arts[n].length > 1 ? 'кадр ' + (i + 1) : ''}</span>`).join('')}</div>`).join('');
        const all = artNames.flatMap(n => arts[n]); artEl.querySelectorAll('canvas').forEach((m, i) => mini(m, all[i])); return;
      }
      const max = lv.art.frames || 1; let name = artNames[0], fr = 0, ink = 1, bucket = false, undo = [], down = false, cx = 0, cy = 0, focus = false;
      const inkName = k => k ? ART[k - 1][1] : 'прозоро';
      artEl.innerHTML = `<div class="art-grid"><canvas width="384" height="384" tabindex="0" aria-label="Малюнок: 16 на 16 клітинок. Стрілки — рух, пробіл — зафарбувати."></canvas></div>
        <div class="art-side"><div class="art-title">Малюнок <span class="art-tabs">${artNames.map(n => `<button type="button" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</span></div>
        ${max > 1 ? '<div class="art-frames" role="group" aria-label="Кадри"></div>' : ''}
        <div class="art-inks" role="group" aria-label="Фарби"><button type="button" class="clear" data-k="0" title="прозоро" aria-label="прозоро"></button>${ART.map((c, i) => `<button type="button" data-k="${i + 1}" style="background:${c[0]}" title="${c[1]}" aria-label="${c[1]}"></button>`).join('')}</div>
        <div class="art-now" role="status"></div>
        <div class="art-tools"><button type="button" class="btn ghost" data-t="pen">✏️ Олівець</button><button type="button" class="btn ghost" data-t="fill">🪣 Відерце</button><button type="button" class="btn ghost" data-t="undo">↶ Назад</button>${lv.art.share ? '<button type="button" class="btn ghost" data-t="wipe">🗑 Стерти все</button>' : ''}</div></div>`;
      const cv = artEl.querySelector('canvas'), c = cv.getContext('2d'), Z = 24;
      const paint = () => {
        fr = Math.min(fr, arts[name].length - 1); const a = arts[name][fr], old = max > 1 && fr ? arts[name][fr - 1] : null;
        for (let i = 0; i < CELLS * CELLS; i++) {
          const x = i % CELLS * Z, y = (i / CELLS | 0) * Z, k = parseInt(a[i], 16);
          if (k) { c.fillStyle = ART[k - 1][0]; c.fillRect(x, y, Z, Z); }
          else { c.fillStyle = '#e9edf2'; c.fillRect(x, y, Z, Z); c.fillStyle = '#cfd6df'; c.fillRect(x, y, Z / 2, Z / 2); c.fillRect(x + Z / 2, y + Z / 2, Z / 2, Z / 2);   // шахівниця — прозоро
            const g = old ? parseInt(old[i], 16) : 0; if (g) { c.globalAlpha = .28; c.fillStyle = ART[g - 1][0]; c.fillRect(x, y, Z, Z); c.globalAlpha = 1; } }   // калька: блідий попередній кадр
        }
        c.strokeStyle = 'rgba(120,130,145,.55)'; c.lineWidth = 1; c.beginPath();
        for (let i = 0; i <= CELLS; i++) { c.moveTo(i * Z + .5, 0); c.lineTo(i * Z + .5, 384); c.moveTo(0, i * Z + .5); c.lineTo(384, i * Z + .5); } c.stroke();
        c.strokeStyle = 'rgba(60,70,90,.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(192, 0); c.lineTo(192, 384); c.moveTo(0, 192); c.lineTo(384, 192); c.stroke();      // середина
        if (focus) { c.strokeStyle = '#d63c8a'; c.lineWidth = 4; c.strokeRect(cx * Z + 2, cy * Z + 2, Z - 4, Z - 4); }
        const strip = artEl.querySelector('.art-frames');
        if (strip) {
          const n = arts[name].length, few = lv.art.grow;
          strip.innerHTML = arts[name].map((q, i) => `<button type="button" data-f="${i}" class="${i === fr ? 'on' : ''}" aria-label="Кадр ${i + 1}"><canvas width="16" height="16"></canvas><span>${i + 1}</span></button>`).join('')
            + (few && n < max ? '<button type="button" class="add" data-t="add">+ кадр</button>' : '') + (few && n > 1 ? '<button type="button" class="add" data-t="drop" aria-label="Прибрати цей кадр">🗑 кадр</button>' : '');
          strip.querySelectorAll('canvas').forEach((m, i) => mini(m, arts[name][i]));
        }
        artEl.querySelectorAll('[data-n]').forEach(b => b.classList.toggle('on', b.dataset.n === name));
        artEl.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.k === ink));
        artEl.querySelector('[data-t="pen"]').setAttribute('aria-pressed', !bucket); artEl.querySelector('[data-t="fill"]').setAttribute('aria-pressed', bucket);
        artEl.querySelector('[data-t="undo"]').disabled = !undo.length;
        artEl.querySelector('.art-now').textContent = 'Фарба: ' + inkName(ink);
      };
      const save = () => { store.set(artKey(cur), arts); paint(); compile(); };
      const keep = () => { undo.push([name, arts[name].slice(), fr]); if (undo.length > 60) undo.shift(); };
      const put = (x, y) => {
        const a = arts[name][fr].split(''), i = y * CELLS + x, d = ink.toString(16).toUpperCase(), was = a[i]; if (was === d) return;
        if (bucket) { const todo = [[x, y]]; while (todo.length) { const [u, v] = todo.pop(); if (u < 0 || v < 0 || u >= CELLS || v >= CELLS || a[v * CELLS + u] !== was) continue; a[v * CELLS + u] = d; todo.push([u + 1, v], [u - 1, v], [u, v + 1], [u, v - 1]); } }
        else a[i] = d;
        arts[name][fr] = a.join(''); save();
      };
      const cell = e => { const q = cv.getBoundingClientRect(), k = v => Math.max(0, Math.min(CELLS - 1, Math.floor(v * CELLS))); return [k((e.clientX - q.left) / q.width), k((e.clientY - q.top) / q.height)]; };
      cv.onpointerdown = e => { if (e.button) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} down = true; focus = false; keep(); [cx, cy] = cell(e); put(cx, cy); paint(); };
      cv.onpointermove = e => {                // швидкий рух пропускає клітинки — домальовуємо відрізок
        if (!down || bucket) return; const [x, y] = cell(e), n = Math.max(Math.abs(x - cx), Math.abs(y - cy));
        for (let i = 1; i <= n; i++) put(Math.round(cx + (x - cx) * i / n), Math.round(cy + (y - cy) * i / n)); cx = x; cy = y; };
      cv.onpointerup = cv.onpointercancel = () => { if (!down) return; down = false; const u = undo[undo.length - 1]; if (u && arts[u[0]].join() === u[1].join()) undo.pop(); paint(); };
      cv.onkeydown = e => { const m = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key];
        if (m) { cx = Math.max(0, Math.min(15, cx + m[0])); cy = Math.max(0, Math.min(15, cy + m[1])); } else if (e.key === ' ' || e.key === 'Enter') { keep(); put(cx, cy); } else return; e.preventDefault(); focus = true; paint(); };
      cv.onblur = () => { focus = false; paint(); };
      artEl.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.n) { name = b.dataset.n; fr = 0; } else if (b.dataset.f) fr = +b.dataset.f; else if (b.dataset.k) ink = +b.dataset.k;
        else if (b.dataset.t === 'pen') bucket = false; else if (b.dataset.t === 'fill') bucket = true;
        else if (b.dataset.t === 'undo') { const u = undo.pop(); if (u) { [name, , fr] = u; arts[name] = u[1]; save(); } }
        else if (b.dataset.t === 'add') { keep(); arts[name].splice(fr + 1, 0, arts[name][fr]); fr++; save(); }      // новий кадр — копія цього
        else if (b.dataset.t === 'drop') { keep(); arts[name].splice(fr, 1); fr = Math.max(0, fr - 1); save(); }
        else if (b.dataset.t === 'wipe' && arts[name][fr] !== EMPTY) { keep(); arts[name][fr] = EMPTY; save(); }
        paint();
      };
      paint();
    }
    function artLoad(lv, from) {               // from: null — збережене або початкове
      artNames = lv.art ? lv.art.names : ['герой']; arts = {}; if (!lv.art) return;
      const old = from || store.get(artKey(cur), null) || {}, first = lv.art.start || {};
      for (const n of artNames) { const v = old[n] || first[n], l = (Array.isArray(v) ? v : [v]).filter(q => typeof q === 'string' && /^[0-9A-E]{256}$/.test(q)).slice(0, 8); arts[n] = l.length ? l : [EMPTY]; }
      if (from) store.set(artKey(cur), arts);
    }

    let fn = () => [0, 0, 0], hintStep = 0, loading = false, wordCanvases = [];
    const HATS = ['k_root', 'k_def', 'k_frame'];
    // Зразок гри теж має пам'ять: lv.model(m, датчики) міняє її кожен кадр, lv.target(x, y, t, датчики, m) малює. Рекорд не губиться.
    let tm = {};
    // гра спочатку: пам'ять картини й зразок — з одного зерна випадковості
    const tmReset = () => { const lv = L[cur], seed = (Math.random() * 4294967296) >>> 0;
      if (window.EfektVM && EfektVM.resetState) EfektVM.resetState(H.xs(seed));
      tm = Object.assign(lv.model0 ? lv.model0(H.xs(seed)) : {}, tm.rec !== undefined ? {rec: tm.rec} : {}); };

    // ---------- датчики на сторінці: кнопки й повзунки замість справжніх ----------
    const DEF = {loud: 0, clapAgo: 999, claps: 0, move: 0, moveAgo: 999, steps: 0, floors: 0, here: 0, dist: 0, cameAgo: 999, clapNow: 0, moveNow: 0, key: 0, keyNow: 0, said: 0, saidNow: 0};
    const sim = {clapAt: 0, claps: 0, loud: 0, moveAt: 0, move: 0, steps: 0, floors: 0, here: false, dist: 80, cameAt: 0, key: 0, said: 0};
    const evN = {clap: 0, move: 0, key: 0, said: 0}, evSeen = Object.assign({}, evN);   // скільки подій було; «щойно…» — якщо з минулого кадру додалась нова
    const simEl = root.querySelector('.sim');
    const ago = at => at ? Math.min(999, Math.round((performance.now() - at) / 100) / 10) : 999;   // десяті частки секунди, як видно в табличці
    const simNow = () => ({loud: sim.loud, clapAgo: ago(sim.clapAt), claps: sim.claps, move: sim.move, moveAgo: ago(sim.moveAt), steps: sim.steps, floors: sim.floors,
      here: sim.here ? 1 : 0, dist: sim.here ? sim.dist : 0, cameAgo: sim.here ? ago(sim.cameAt) : 999});
    const full = o => Object.assign({}, DEF, o || {});
    const setSen = o => { if (window.EfektVM && EfektVM.sensor) for (const [k, v] of Object.entries(full(o))) EfektVM.sensor.set(k, v); };
    // раз на кадр: датчики разом із «щойно…»
    const simFrame = () => { const v = simNow(); v.key = sim.key; v.said = sim.said;
      for (const [k, n] of [['clap', 'clapNow'], ['move', 'moveNow'], ['key', 'keyNow'], ['said', 'saidNow']]) { v[n] = evN[k] !== evSeen[k] ? 1 : 0; evSeen[k] = evN[k]; }
      return v; };
    const simReset = () => { Object.assign(sim, {clapAt: 0, claps: 0, loud: 0, moveAt: 0, move: 0, steps: 0, floors: 0, key: 0, said: 0}); Object.assign(evSeen, evN); };
    const clap = () => { sim.clapAt = performance.now(); sim.claps++; evN.clap++; };
    // Сказане число: на панелі уроку — одразу, а якщо відкрито пульт картини (кнопкою «Надіслати на картину») — ще й на картину.
    let pultWin = null, pultAt = '';
    const voiceMsg = t => { const e = simEl.querySelector('.sim-voice'); if (e) e.textContent = t; };
    const say = (n, heard) => {
      n = Math.max(-9999, Math.min(9999, Math.round(n))); sim.said = n; evN.said++;
      let t = (heard && String(heard).trim() !== String(n) ? 'Почула «' + heard + '» — це ' : 'Число ') + n + '.';
      if (pultWin && !pultWin.closed) { try { pultWin.postMessage({veselka: 'say', n}, pultAt); t += ' Надсилаю на картину…'; } catch (e) {} }
      voiceMsg(t);
    };
    window.addEventListener('message', e => {
      const d = e.data; if (!pultWin || e.source !== pultWin || !d || typeof d !== 'object') return;
      if (d.veselka === 'pult') voiceMsg('Пульт картини відкрито: тепер сказані числа йдуть і на картину.');
      if (d.veselka === 'said') voiceMsg(d.ok ? 'Картина почула: ' + d.n + ' ✓' : 'Картина не почула число. Чи світиться там твоя гра?');
    });
    // Розпізнавання мови в браузері (Chrome, Edge, Android). Українською; слова на зразок «сорок два» теж розуміємо.
    const WORDS = {'нуль': 0, 'один': 1, 'одна': 1, 'одне': 1, 'два': 2, 'дві': 2, 'три': 3, 'чотири': 4, "п'ять": 5, 'шість': 6, 'сім': 7, 'вісім': 8, "дев'ять": 9, 'десять': 10,
      'одинадцять': 11, 'дванадцять': 12, 'тринадцять': 13, 'чотирнадцять': 14, "п'ятнадцять": 15, 'шістнадцять': 16, 'сімнадцять': 17, 'вісімнадцять': 18, "дев'ятнадцять": 19,
      'двадцять': 20, 'тридцять': 30, 'сорок': 40, "п'ятдесят": 50, 'шістдесят': 60, 'сімдесят': 70, 'вісімдесят': 80, "дев'яносто": 90, 'сто': 100};
    const toNumber = text => {
      const d = String(text).match(/-?\d+/); if (d) return +d[0];
      let sum = 0, any = false;
      for (const w of String(text).toLowerCase().replace(/[’ʼ`]/g, "'").split(/[^а-яіїєґ']+/)) if (w in WORDS) { sum += WORDS[w]; any = true; }
      return any ? sum : null;
    };
    let rec = null;
    function listen(btn) {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { voiceMsg('Цей браузер не вміє слухати слова. Впиши число у віконце — або відкрий урок у Chrome.'); return; }
      if (rec) { rec.abort(); return; }
      rec = new SR(); rec.lang = 'uk-UA'; rec.interimResults = false; rec.maxAlternatives = 5;
      btn.textContent = '👂 Слухаю…'; voiceMsg('Скажи число голосно й чітко.');
      let got = false;
      rec.onresult = e => { const alts = [...e.results[0]]; for (const a of alts) { const n = toNumber(a.transcript); if (n !== null) { got = true; say(n, a.transcript); return; } }
        got = true; voiceMsg('Почула «' + (alts[0] ? alts[0].transcript : '') + '», але не число. Спробуй ще раз.'); };
      rec.onerror = e => { got = true; voiceMsg(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Браузер не дозволив мікрофон. Натисни на значок біля адреси й дозволь — або впиши число.'
        : e.error === 'network' ? 'Розпізнаванню голосу потрібен інтернет. Впиши число у віконце.' : e.error === 'no-speech' ? 'Нічого не почула. Натисни й скажи ще раз.' : 'Не вийшло почути. Впиши число у віконце.'); };
      rec.onend = () => { rec = null; btn.textContent = '🎤 Скажи число'; if (!got) voiceMsg('Нічого не почула. Натисни й скажи ще раз.'); };
      try { rec.start(); } catch (e) { rec = null; btn.textContent = '🎤 Скажи число'; }
    }
    const press = k => { sim.key = k; evN.key++; const b = simEl.querySelector('[data-k="' + k + '"]'); if (b) { b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 150); } };
    const wave = d => { sim.moveAt = performance.now(); evN.move++; sim.move = {up: 1, down: 2, left: 3, right: 4}[d]; if (d === 'right') sim.steps++; if (d === 'left') sim.steps--; if (d === 'up') sim.floors++; if (d === 'down') sim.floors--; };
    function simBuild(lv) {
      const use = lv.sensors || []; simEl.hidden = !use.length && !lv.frame; if (simEl.hidden) { simEl.innerHTML = ''; return; }
      const has = (...n) => n.some(k => use.includes(k));
      simEl.innerHTML = '<div class="sim-title">📡 Датчики картини — спробуй тут</div><div class="sim-ctl">'
        + (has('clapAgo', 'claps', 'clapNow') ? '<button type="button" class="btn go" data-s="clap">👏 Плеснути</button><span class="sim-tip">або пробіл</span>' : '')
        + (has('loud') ? '<label class="sim-r">🔊 гучність <input type="range" min="0" max="100" value="0" data-s="loud"></label><button type="button" class="btn ghost" data-s="mic">🎤 Слухати мікрофон</button>' : '')
        + (has('move', 'moveAgo', 'steps', 'floors', 'moveNow') ? '<span class="sim-moves">✋ помах:' + [['left', '←'], ['up', '↑'], ['down', '↓'], ['right', '→']].map(([d, a]) => `<button type="button" class="btn ghost" data-m="${d}" aria-label="помах ${({left: 'ліворуч', up: 'угору', down: 'униз', right: 'праворуч'})[d]}">${a}</button>`).join('') + '</span>' : '')
        + (has('here', 'dist', 'cameAgo') ? '<label class="sim-r"><input type="checkbox" data-s="here"> 🚶 хтось є</label><label class="sim-r">відстань <input type="range" min="30" max="500" step="10" value="80" data-s="dist"></label>' : '')
        + (has('said', 'saidNow') ? '<span class="sim-say"><button type="button" class="btn go" data-s="voice">🎤 Скажи число</button><span class="sim-tip">або впиши:</span><input type="text" inputmode="numeric" size="4" data-s="sayIn" aria-label="Число"><button type="button" class="btn ghost" data-s="sayGo">Сказати</button></span><span class="sim-voice" role="status"></span>' : '')
        + (has('key', 'keyNow') ? '<span class="sim-joy" aria-label="Кнопки пульта">🎮' + [[3, '◀', 'ліворуч'], [1, '▲', 'угору'], [2, '▼', 'униз'], [4, '▶', 'праворуч'], [5, 'ОК', 'ОК']].map(([k, a, w]) => `<button type="button" class="btn ghost" data-k="${k}" aria-label="кнопка ${w}">${a}</button>`).join('') + '<span class="sim-tip">або стрілки й Enter</span></span>' : '')
        + '</div><div class="sim-now" role="status"></div>' + (lv.frame ? '<div class="sim-mem" role="status"></div>' : '');
      simEl.querySelectorAll('[data-s]').forEach(e => {
        const k = e.dataset.s;
        if (k === 'clap') e.onclick = clap;
        else if (k === 'voice') e.onclick = () => listen(e);
        else if (k === 'sayGo') e.onclick = () => { const i = simEl.querySelector('[data-s="sayIn"]'), n = parseFloat(i.value.replace(',', '.')); if (isFinite(n)) { say(n, i.value); i.value = ''; } };
        else if (k === 'sayIn') e.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); simEl.querySelector('[data-s="sayGo"]').click(); } };
        else if (k === 'mic') { e.onclick = () => micToggle(e); e.textContent = mic.on ? '⏹ Вимкнути мікрофон' : '🎤 Слухати мікрофон'; }
        else if (k === 'here') e.onchange = () => { sim.here = e.checked; if (e.checked) sim.cameAt = performance.now(); };
        else { e.value = sim[k]; e.oninput = () => { sim[k] = +e.value; }; }
        if (k === 'here') e.checked = sim.here;
      });
      simEl.querySelectorAll('[data-m]').forEach(b => b.onclick = () => wave(b.dataset.m));
      simEl.querySelectorAll('[data-k]').forEach(b => b.onclick = () => press(+b.dataset.k));
    }
    // Мікрофон планшета чи ноутбука: гучність рахуємо так само, як картина, — над тлом кімнати, 0…100, спадає плавно.
    const mic = {on: false, stream: null, an: null, buf: null, floor: -60, raw: 0};
    async function micToggle(btn) {
      if (mic.on) { mic.stream.getTracks().forEach(t => t.stop()); mic.on = false; btn.textContent = '🎤 Слухати мікрофон'; return; }
      try {
        const st = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false}});
        const ctx = new (window.AudioContext || window.webkitAudioContext)(), an = ctx.createAnalyser(); an.fftSize = 1024;
        ctx.createMediaStreamSource(st).connect(an); if (ctx.state === 'suspended') await ctx.resume();   // iPad і iPhone вмикають звук лише після натискання
        Object.assign(mic, {on: true, stream: st, an, buf: new Float32Array(an.fftSize), floor: -60}); btn.textContent = '⏹ Вимкнути мікрофон';
      } catch (e) { hintEl.textContent = 'Мікрофон не ввімкнувся. Дозволь браузеру слухати мікрофон (значок біля адреси) — або рухай повзунок.'; }
    }
    function micTick() {
      if (!mic.on) return;
      mic.an.getFloatTimeDomainData(mic.buf); let q = 0; for (const v of mic.buf) q += v * v;
      const db = 10 * Math.log10(q / mic.buf.length + 1e-12);
      mic.floor += (db - mic.floor) * (db < mic.floor ? 0.05 : 0.002);                     // тло: тихішає швидко, гучнішає повільно
      const raw = Math.max(0, Math.min(100, (db - mic.floor - 3) * 3));
      sim.loud = Math.round(raw > sim.loud ? raw : Math.max(0, sim.loud - 5));
      const r = simEl.querySelector('[data-s="loud"]'); if (r) r.value = sim.loud;
    }
    const simShow = (lv, v) => { if (simEl.hidden) return; const fmt = (k, x) => k === 'move' ? ['—', 'угору', 'униз', 'ліворуч', 'праворуч'][x] : k === 'key' ? ['—', '▲', '▼', '◀', '▶', 'ОК'][x] : k === 'said' && !evN.said ? '—' : k === 'here' ? (x ? 'так' : 'ні') : x;
      const t = (lv.sensors || []).filter(k => !EVENTS.includes(k)).map(k => SEN[k] + ': ' + fmt(k, v[k])).join(' · '), el = simEl.querySelector('.sim-now'); if (el && el.textContent !== t) el.textContent = t;
      const me = simEl.querySelector('.sim-mem');      // пам'ять картини — як змінні на сцені у Scratch
      if (me && window.EfektVM) { const m = '🧠 Пам\'ять: ' + memNames.map(n => n + ' = ' + ((lv.hide || []).includes(n) ? '🤫' : Math.round(EfektVM.mem[EfektVM.memOf(n)] * 100) / 100)).join(' · ') + (lv.snake ? ' · 🐍 довжина = ' + EfektVM.snake.n + (EfektVM.snake.hit ? ', врізалась' : '') : ''); if (me.textContent !== m) me.textContent = m; } };
    // пробіл — оплеск (якщо зараз не пишеш у віконце)
    // стрілки й Enter — кнопки пульта
    window.addEventListener('keydown', e => {
      const k = {ArrowUp: 1, ArrowDown: 2, ArrowLeft: 3, ArrowRight: 4, Enter: 5}[e.key];
      if (!k || simEl.hidden || !(L[cur].sensors || []).some(n => n === 'key' || n === 'keyNow')) return;
      const t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT|BUTTON|CANVAS)$/.test(t.tagName) || t.isContentEditable || (t.closest && t.closest('.blocklyWidgetDiv,.blocklyDropDownDiv')))) return;
      e.preventDefault(); press(k);
    });
    window.addEventListener('keydown', e => {
      if (e.key !== ' ' || simEl.hidden || !(L[cur].sensors || []).some(k => k === 'clapAgo' || k === 'claps' || k === 'clapNow')) return;
      const t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT|BUTTON|CANVAS)$/.test(t.tagName) || t.isContentEditable || (t.closest && t.closest('.blocklyWidgetDiv,.blocklyDropDownDiv')))) return;
      e.preventDefault(); clap();
    });

    let prog = null;
    // Скасування (Ctrl+Z) після «Почати заново» повертає старий «Кожен піксель» поруч із новим, а видалити зайвий не можна.
    // Залишаємо один: порожній прибираємо, а блоки з іншого додаємо вниз, як новий шар.
    function oneRoot(home) {
      const roots = ws.getTopBlocks(false).filter(b => b.type === 'k_root');
      if (roots.length < 2 || ws.isDragging()) return;
      const keep = roots.find(r => r.getInputTargetBlock('DO')) || roots[0];
      Blockly.Events.setGroup(true);
      try {
        for (const r of roots) {
          if (r === keep) continue;
          const body = r.getInputTargetBlock('DO');
          if (body) {
            let last = keep.getInputTargetBlock('DO'); while (last.getNextBlock()) last = last.getNextBlock();
            body.unplug(false); last.nextConnection.connect(body.previousConnection);
          }
          r.dispose(false);
        }
        if (home) { const at = keep.getRelativeToSurfaceXY(); keep.moveBy(24 - at.x, 24 - at.y); }
      } finally { Blockly.Events.setGroup(false); }
    }
    // Програма виросла й залізла на «мій блок»? Відсуваємо «мій блок» праворуч, щоб усе було видно.
    function apart() {
      if (ws.isDragging()) return;
      const rootB = ws.getTopBlocks(false).find(b => b.type === 'k_root'); if (!rootB) return;
      const frameB = ws.getTopBlocks(false).find(b => b.type === 'k_frame');
      const undo = Blockly.Events.getRecordUndo();
      Blockly.Events.setRecordUndo(false);
      if (frameB) try {                        // «Кожен кадр» виріс і наліз на «Кожен піксель» — посуваємо «Кожен піксель» нижче
        const f = frameB.getBoundingRectangle(), q = rootB.getBoundingRectangle();
        if (q.left < f.right && q.right > f.left && q.top < f.bottom + 24 && q.bottom > f.top) rootB.moveBy(0, Math.ceil((f.bottom + 48 - q.top) / 24) * 24);
      } finally { Blockly.Events.setRecordUndo(undo); }
      const r = rootB.getBoundingRectangle();
      Blockly.Events.setRecordUndo(false);
      try {
        for (const d of ws.getTopBlocks(false)) {
          if (d.type !== 'k_def') continue;
          const q = d.getBoundingRectangle();
          if (q.left < r.right + 12 && q.right > r.left && q.top < r.bottom && q.bottom > r.top) d.moveBy(Math.ceil((r.right + 24 - q.left) / 24) * 24, 0);
        }
      } finally { Blockly.Events.setRecordUndo(undo); }
    }
    function compile() {
      oneRoot(false); apart();
      const rootB = ws.getTopBlocks(false).find(b => b.type === 'k_root');
      // Малюємо тим самим виконавцем, що й прошивка картини: що бачиш тут — те буде на стіні.
      try {
        prog = window.EfektVM ? EfektVM.compile(rootB, artProg()) : null;
        if (prog) fn = (x, y, t) => { const c = EfektVM.run(prog, x, y, t); return [(c >> 16) & 255, (c >> 8) & 255, c & 255]; };
        else {
          gen.init(ws); const body = rootB ? gen.blockToCode(rootB) : '';
          const f = new Function('x', 'y', 't', 'H', 'let c = [0,0,0];\n' + body + '\nreturn c;');
          fn = (x, y, t) => f(x, y, t, H);
        }
        fn(0, 0, 0); errEl.textContent = '';
        tmReset();                               // нова програма — гра спочатку (рекорд лишається, як на картині)
      } catch (e) { prog = null; fn = () => [0, 0, 0]; errEl.textContent = e.kid ? e.message : /задовга/.test(e.message) ? 'Програма вже завелика для картини. Прибери якийсь блок — і вона запрацює.' : 'Щось не складається. Перевір, чи всі віконця блоків заповнені.'; }
      if (!errEl.textContent && ws.getTopBlocks(false).some(b => !HATS.includes(b.type))) errEl.textContent = 'Деякі блоки лежать окремо. Працюють тільки ті, що всередині «Кожен піксель»' + (L[cur].frame ? ', «Кожен кадр»' : '') + ' або «мій блок».';
      if (!loading) store.set(KEY + '-ws-' + cur, Blockly.serialization.workspaces.save(ws));
    }
    let tmr = 0;
    const homes = new Map();   // хто в кому лежав перед перетягуванням
    ws.addChangeListener(e => {
      // Блок-команду відпустили поруч, а не у виїмку: самі пристібаємо його в кінець жовтого блока.
      if (e.type === Blockly.Events.BLOCK_DRAG && !e.isStart && !loading) {
        const b = ws.getBlockById(e.blockId), rootB = ws.getTopBlocks(false).find(x => x.type === 'k_root');
        if (b && rootB && !b.getParent() && b.previousConnection) {
          // найближча «шапка»: жовтий «Кожен піксель» або фіолетовий «мій блок»
          const p0 = b.getRelativeToSurfaceXY(), far = h => { const r = h.getBoundingRectangle(); return Math.hypot(Math.max(r.left - p0.x, 0, p0.x - r.right), Math.max(r.top - p0.y, 0, p0.y - r.bottom)); };
          const frameB = ws.getTopBlocks(false).find(x => x.type === 'k_frame');
          const hats = b.type === 'k_let' ? [rootB] : ['k_store', 'k_change'].includes(b.type) && frameB ? [frameB]
            : [rootB, ...ws.getTopBlocks(false).filter(x => x.type === 'k_def' || (x.type === 'k_frame' && !/^k_(set|rect|circle|hero|hero_f|call|digits|side|tile|mirror|scene)$/.test(b.type)))];
          const inp = hats.reduce((m, h) => far(h) < far(m) ? h : m).getInput('DO').connection;
          if (b.type === 'k_let') { setTimeout(() => { try { inp.connect(b.previousConnection); } catch (x) {} }, 0); return; }   // чарівне число — завжди нагору
          let last = inp.targetBlock();
          while (last && last.getNextBlock()) last = last.getNextBlock();
          const target = last ? last.nextConnection : inp;
          if (target && !target.targetBlock()) setTimeout(() => { try { target.connect(b.previousConnection); } catch (x) {} }, 0);
        }
        // Умову відпустили поруч: вставляємо її в перше порожнє віконце «якщо», а коли такого немає — в порожнє віконце «і» / «або».
        if (b && !b.getParent() && b.outputConnection && b.outputConnection.getCheck() && b.outputConnection.getCheck().includes('Boolean')) {
          const own = b.getDescendants(false), other = ws.getAllBlocks(true).filter(x => !x.isInFlyout && !own.includes(x));
          const free = (type, names) => other.filter(x => x.type === type).flatMap(x => names.map(n => x.getInput(n).connection)).find(c => !c.targetBlock());
          const slot = free('controls_if', ['IF0']) || free('logic_operation', ['A', 'B']);
          if (slot) setTimeout(() => { try { slot.connect(b.outputConnection); } catch (x) {} }, 0);
        }
        // Число (x, y, час чи вираз) відпустили поруч: ставимо в номер веселки або в «плавно», де поки стоїть сірий блок.
        if (b && !b.getParent() && b.type !== 'math_number' && b.outputConnection && b.outputConnection.getCheck() && b.outputConnection.getCheck().includes('Number')) {
          const slot = ws.getAllBlocks(true).filter(x => (b.type === 'k_frames' ? ['k_hero_f'] : ['k_rainbow', 'k_mix', 'k_let']).includes(x.type) && !x.isInFlyout && !b.getDescendants(false).includes(x))
            .map(x => x.getInput(x.type === 'k_mix' ? 'V' : x.type === 'k_hero_f' ? 'K' : 'N').connection).find(c => !c.targetBlock() || c.targetBlock().isShadow());
          if (slot) setTimeout(() => { try { slot.connect(b.outputConnection); } catch (x) {} }, 0);
        }
        // Блок став на місце числа: саме число більше не потрібне, не лишаємо його лежати на полі.
        if (b && b.getParent()) ws.getTopBlocks(false).filter(x => (x.type === 'math_number' || x.type === 'k_frames') && x !== b && homes.get(x.id) === b.getParent().id).forEach(x => setTimeout(() => { try { x.dispose(false); } catch (y) {} }, 0));
        // Блок кинули на суму «0 + …», а він її виштовхнув: повертаємо суму на місце, а блок ставимо замість нуля.
        if (b && b.getParent() && b.outputConnection && b.outputConnection.targetConnection) {
          const zero = x => { const i = x.getInput('A'), k = i && i.connection.targetBlock(); return k && k.isShadow() && k.type === 'math_number' && +k.getFieldValue('NUM') === 0 ? i.connection : null; };
          const sum = ws.getTopBlocks(false).find(x => x.type === 'math_arithmetic' && homes.get(x.id) === b.getParent().id && zero(x));
          if (sum) { const place = b.outputConnection.targetConnection; setTimeout(() => { try { b.unplug(false); place.connect(sum.outputConnection); zero(sum).connect(b.outputConnection); } catch (x) {} }, 0); }
        }
      }
      if (e.type === Blockly.Events.BLOCK_DRAG && e.isStart) { homes.clear(); ws.getAllBlocks(false).forEach(x => { if (x.getParent() && x.id !== e.blockId) homes.set(x.id, x.getParent().id); }); }
      if (e.isUiEvent) return; clearTimeout(tmr); tmr = setTimeout(compile, 120);
    });

    function renderNav() {
      lvNav.innerHTML = L.map((lv, i) => `<button type="button" class="${i === cur ? 'on' : ''}" data-i="${i}" aria-label="Рівень ${i + 1}${stars[i] ? ', пройдено' : ''}">${stars[i] ? '★' : i + 1}</button>`).join('');
      lvNav.querySelectorAll('button').forEach(b => b.onclick = () => go(+b.dataset.i));
    }
    function go(i) {
      cur = i; store.set(KEY + '-cur', cur); hintStep = 0;
      const lv = L[i];
      h2.innerHTML = 'Рівень ' + (i + 1) + '. ' + esc(lv.title) + (lv.trick ? ` <span class="trick-badge">прийом «${esc(lv.trick.name)}»</span>` : '');
      desc.innerHTML = lv.text;
      // «Нове слово»: термін → що він робить на панелі (жива міні-панель)
      const nw = root.querySelector('.newwords');
      nw.innerHTML = (lv.words || []).map((w, k) => `<div class="nword"><canvas width="64" height="64" data-w="${k}" aria-label="Що робить «${esc(w.t)}» на панелі"></canvas><div><div class="nw-top"><span class="nw-tag">Нове слово</span> <span class="nw-blk" style="background:${w.c || '#5b80a5'}">${esc(w.t)}</span></div><p>${w.d}</p></div></div>`).join('');
      wordCanvases = [...nw.querySelectorAll('canvas')].map(cv => [cv.getContext('2d'), lv.words[+cv.dataset.w].demo]);
      root.querySelector('.tcap').textContent = 'Повтори'; hintEl.textContent = ''; verdict.textContent = ''; verdict.className = 'verdict'; root.querySelectorAll('.trick-card').forEach(e => e.remove());
      tgtWrap.style.display = lv.target ? '' : 'none';
      root.querySelector('[data-a="check"]').textContent = lv.free ? 'Готово!' : 'Перевірити';
      root.querySelector('[data-a="hint"]').style.display = lv.hints && lv.hints.length ? '' : 'none';
      renderNav();
      artLoad(lv, null); artEditor(lv); senNames = lv.sensors && lv.sensors.length ? lv.sensors : Object.keys(SEN); memNames = lv.mems || ['рахунок', 'рекорд'];
      if (window.EfektVM && EfektVM.mem) EfektVM.mem[EfektVM.MEM_RECORD] = 0; tm = {}; simReset(); simBuild(lv); Blockly.svgResize(ws);
      const tb = lv.toolbox.map(k => k === 'k_hero' || k === 'k_hero_f' ? Object.assign({fields: {V: artNames[0]}}, TB[k]) : TB[k]).filter(Boolean);
      if (tb.length < lv.toolbox.length) console.warn('Немає блоків:', lv.toolbox.filter(k => !TB[k]));
      try { ws.updateToolbox({kind: 'flyoutToolbox', contents: tb}); } catch (e) { console.warn(e); }
      loading = true; Blockly.Events.disable(); ws.clear();   // без подій: Ctrl+Z не має повертати блоки з іншого рівня
      try { Blockly.serialization.workspaces.load(store.get(KEY + '-ws-' + i, null) || state(lv.start || null, lv.frame), ws); }
      catch (e) { ws.clear(); Blockly.serialization.workspaces.load(state(null, lv.frame), ws); }
      oneRoot(true); Blockly.Events.enable(); ws.clearUndo();
      loading = false; compile();
    }

    root.querySelector('[data-a="check"]').onclick = () => {
      compile(); root.querySelectorAll('.trick-card').forEach(e => e.remove());
      const lv = L[cur];
      if (ws.getTopBlocks(false).some(b => !HATS.includes(b.type))) {
        verdict.className = 'verdict no';
        verdict.textContent = 'Якийсь блок лежить окремо. Підсунь його у виїмку жовтого блока «Кожен піксель»' + (lv.frame ? ' або помаранчевого «Кожен кадр»' : '') + ' (або в кружечок рожевого блока), щоб він клацнув на місце.';
        return;
      }
      // з датчиками перевіряємо кілька випадків: «ще не плескали», «щойно плеснули», «плеснули 5 разів»…
      const ok = lv.free ? true : lv.play ? checkPlay(lv) : lv.cases ? lv.cases.every(c => { setSen(c.s); const v = full(c.s); return compare(fn, (x, y, t) => lv.target(x, y, t, v), [c.t || 0], lv.tol || 160); })
        : (lv.check ? lv.check(fn) : compare(fn, lv.target, lv.times || [0], lv.tol || 160));
      verdict.className = 'verdict ' + (ok ? 'yes' : 'no');
      if (ok) {
        stars[cur] = true; store.set(KEY + '-stars', stars); renderNav();
        if (lv.trick) { const tr = store.get('efekty-tricks', {}); tr[lv.trick.id] = true; store.set('efekty-tricks', tr); }
        const last = cur === L.length - 1;
        verdict.innerHTML = '★ Вийшло! ' + (last ? (cfg.next ? `<a href="${cfg.next}">Далі: ${esc(cfg.nextTitle)} →</a>` : 'Урок пройдено!') : '<button type="button" class="btn go" data-a="next">Наступний рівень →</button>');
        const nb = verdict.querySelector('[data-a="next"]'); if (nb) nb.onclick = () => go(cur + 1);
        if (lv.trick) verdict.insertAdjacentHTML('afterend', `<div class="trick-card" role="status"><b>★ Запам'ятай: це прийом «${esc(lv.trick.name)}»</b><span><b>Що станеться:</b> ${lv.trick.what}</span><span><b>Які блоки:</b> ${lv.trick.how}</span></div>`);
      } else verdict.textContent = (typeof lv.no === 'function' ? lv.no(fn, arts) : lv.no) || 'Поки не збігається з картинкою. Порівняй уважно — або натисни «Підказка».';
    };
    // Гру перевіряємо кадр за кадром: lv.play — що «бачать» датчики в кожному кадрі. Порівнюємо в тихих кадрах (без подій),
    // тож неважливо, у якому порядку стоять блоки в «Кожен кадр».
    function checkPlay(lv) {
      if (!prog || !window.EfektVM) return false;
      const seed = 20261216, rec = EfektVM.mem[EfektVM.MEM_RECORD], m = lv.model0 ? lv.model0(H.xs(seed)) : {};
      EfektVM.resetState(H.xs(seed)); EfektVM.mem[EfektVM.MEM_RECORD] = 0; if (lv.model0 && 'rec' in m) m.rec = 0;
      let ok = true;
      lv.play.forEach((s, i) => {
        if (!ok) return;
        const v = full(typeof s === 'function' ? s(m) : s), t = i * (lv.dt || 0.1); setSen(v); EfektVM.runFrame(prog, t); lv.model(m, v, Math.fround(t));
        if (!EVENTS.some(n => v[n])) ok = compare(fn, (x, y, tt) => lv.target(x, y, tt, v, m), [t], lv.tol || 160);
        if (!ok && window.EFEKTY_DEBUG) console.log('гра розійшлась у кадрі', i, JSON.stringify(m, (k, x) => k === 'R' ? undefined : x), Array.from(EfektVM.mem).join(','));
        if (!ok && window.EFEKTY_DEBUG) { const d = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = fn(x, y, t), b = lv.target(x, y, t, v, m); if (a.join() !== b.join()) d.push(x + ',' + y + ':' + a + '/' + b); } console.log(d.length, d.slice(0, 8).join(' ')); }
      });
      EfektVM.mem[EfektVM.MEM_RECORD] = rec; tmReset();
      return ok;
    }
    root.querySelector('[data-a="hint"]').onclick = () => {
      const lv = L[cur];
      if (hintStep < lv.hints.length) { hintEl.textContent = '💡 ' + lv.hints[hintStep++]; return; }
      if (confirm(lv.art ? 'Показати готовий розв\'язок? Твій малюнок і блоки зникнуть.' : 'Показати готові блоки? Твої блоки зникнуть.')) { if (lv.art) { artLoad(lv, lv.art.solution || lv.art.start); artEditor(lv); } loading = true; Blockly.Events.disable(); ws.clear(); Blockly.serialization.workspaces.load(state(lv.solution, lv.frame), ws); Blockly.Events.enable(); ws.clearUndo(); loading = false; compile(); verdict.textContent = ''; verdict.className = 'verdict'; hintEl.textContent = 'Ось розв\'язок. Розберися, як він працює, і натисни «Перевірити».'; }
    };
    root.querySelector('[data-a="reset"]').onclick = () => {
      if (!confirm(L[cur].start ? 'Повернути все, як було на початку рівня?' : 'Прибрати всі блоки з цього рівня?')) return;
      const lv = L[cur]; if (lv.art && !lv.art.share) { artLoad(lv, lv.art.start || {}); artEditor(lv); }     // своїх героїв вільного рівня не чіпаємо
      loading = true; ws.clear(); Blockly.serialization.workspaces.load(state(lv.start || null, lv.frame), ws); loading = false;
      hintStep = 0; hintEl.textContent = ''; verdict.textContent = ''; verdict.className = 'verdict'; compile();
    };
    // Надіслати ефект на картину: відкриваємо пульт плати з ефектом у адресі (#e=…).
    root.querySelector('[data-a="send"]').onclick = () => {
      compile();
      if (!prog || !window.EfektVM || prog.code.length <= 1) { hintEl.textContent = 'Спершу склади ефект із блоків — тоді його можна надіслати на картину.'; return; }
      let addr = store.get('efekty-adresa', '192.168.0.108');
      const name = (prompt('Як назвеш свій ефект?', L[cur].title) || '').trim();
      if (!name) return;
      const a = prompt('Адреса картини (якщо дорослі не казали іншої — залиш як є):', addr);
      if (!a) return;
      addr = a.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); store.set('efekty-adresa', addr);
      pultAt = 'http://' + addr; pultWin = window.open(pultAt + '/#e=' + EfektVM.encode(prog, name), '_blank');
      hintEl.textContent = 'Відкрився пульт картини. Натисни там «Так, показати на картині». Не відкрився? Телефон має бути в тій самій мережі, що й картина.' + (prog.v > 1 ? ' Якщо картина пише «невідома команда» або «задовга», попроси дорослих оновити «Веселку» до ' + needFw(prog) + '.' : '');
    };
    const cableBtn = root.querySelector('[data-a="cable"]');
    cableBtn.hidden = !Kabel.can();
    cableBtn.onclick = async () => {
      compile();
      if (!prog || !window.EfektVM || prog.code.length <= 1) { hintEl.textContent = 'Спершу склади ефект із блоків — тоді його можна надіслати на картину.'; return; }
      const sent = prog, title = L[cur].title;
      cableBtn.disabled = true;
      try {
        await Kabel.connect();          // спершу порт: вікно вибору браузер показує лише одразу після натискання
        const name = (prompt('Як назвеш свій ефект?', title) || '').trim();
        if (!name) return;
        hintEl.textContent = 'З\'єднуюся з картиною по кабелю…';
        await Kabel.hello(); await Kabel.effect(sent, name);
        hintEl.textContent = `Готово! «${name}» уже на картині. Подивись на панель!`;
      } catch (e) { hintEl.textContent = e.kid ? e.message : 'Зв\'язок по кабелю обірвався. Перевір кабель і спробуй ще раз.'; }
      finally { cableBtn.disabled = false; }
    };
    const coords = root.querySelector('.coords');
    // Адреса пікселя під пальцем — і на своїй панелі, і на картинці-зразку.
    const watchXY = (cv, out) => {
      const show = e => { const r = cv.getBoundingClientRect(), p = e.touches ? e.touches[0] : e;
        const x = Math.floor((p.clientX - r.left - cv.clientLeft) / cv.clientWidth * N), y = Math.floor((p.clientY - r.top - cv.clientTop) / cv.clientHeight * N);
        if (x >= 0 && x < N && y >= 0 && y < N) out.textContent = 'x = ' + x + ', y = ' + y; };
      cv.addEventListener('mousemove', show); cv.addEventListener('touchstart', show, {passive: true}); cv.addEventListener('touchmove', show, {passive: true});
    };
    watchXY(myCv, coords); watchXY(tgtCv, root.querySelector('.tcap'));

    let t0 = performance.now();
    const filmEl = root.querySelector('.film'), filmNow = root.querySelector('.film-now');
    root.querySelector('[data-a="rewind"]').onclick = () => { t0 = performance.now(); simReset(); };       // і зразок, і твоя панель — разом спочатку
    const filmTick = t => { const f = prog && prog.film; filmEl.hidden = !f; if (!f) return; let u = t % f.reduce((p, q) => p + q, 0), i = 0; while (i < f.length - 1 && u >= f[i]) u -= f[i++];
      const s = `Сцена ${i + 1} з ${f.length} · ${Math.floor(u)} с`; if (filmNow.textContent !== s) filmNow.textContent = s; };
    (function frame(now) {
      const t = Math.max(0, (now - t0) / 1000), lv = L[cur]; filmTick(t);
      micTick(); const sv = simFrame(); setSen(sv);          // і твоя панель, і зразок бачать ті самі «датчики»
      if (prog && prog.f) EfektVM.runFrame(prog, t);       // «Кожен кадр» — раз на кадр, до малювання, як на картині
      if (lv.model) lv.model(tm, sv, Math.fround(t));
      simShow(lv, sv);
      drawPanel(mctx, myCv.width, fn, t);
      if (lv.target) drawFlat(tctx, (x, y, tt) => lv.target(x, y, tt, sv, tm), t);
      wordCanvases.forEach(([c, f]) => drawFlat(c, f, t));
      requestAnimationFrame(frame);
    })(t0);
    window.addEventListener('resize', () => Blockly.svgResize(ws));
    go(cur);
  }

  // чи зірка цей піксель — тією самою програмою, що й блок «зірка»
  const starProgs = {};
  H.star = (x, y, n) => { let p = starProgs[n];
    if (!p) { const num = v => ({type: 'math_number', getFieldValue: () => v, getInputTargetBlock: () => null});
      const b = {type: 'k_star', getFieldValue: () => null, getInputTargetBlock: () => num(n)};
      const col = {type: 'k_pick', getFieldValue: () => '#ffffff'};
      const set = {type: 'k_set', getInputTargetBlock: () => col, getNextBlock: () => null};
      const iff = {type: 'controls_if', getInput: k => k === 'IF0', getInputTargetBlock: k => k === 'IF0' ? b : k === 'DO0' ? set : null, getNextBlock: () => null};
      const c = EfektVM.compile({getInputTargetBlock: () => iff}); p = starProgs[n] = new Uint8Array(N * N);
      for (let i = 0; i < N * N; i++) p[i] = EfektVM.run(c, i % N, i / N | 0, 0) ? 1 : 0; }
    return p[y * N + x] === 1; };

  // Випадкові числа «Кожен кадр»: зразок і програма дитини беруть їх з однакового генератора, тож загадують те саме число.
  H.xs = seed => { let q = seed >>> 0 || 1; return () => { q ^= q << 13; q >>>= 0; q ^= q >>> 17; q ^= q << 5; q >>>= 0; return (q >>> 8) / 16777216; }; };
  H.rnd = (R, a, b) => { const lo = Math.min(a, b), hi = Math.max(a, b); return Math.fround(Math.floor(Math.fround(R() * Math.fround(hi - lo + 1))) + lo); };   // як блок «випадкове число»
  H.digits = (n, x, y, X, Y, size) => EfektVM.digits(n, (x - X) / (size || 1), (y - Y) / (size || 1)) === 1;   // той самий шрифт, що й блок «напиши число»
  window.Efekty = {start, S, H, hsv, compare};
})();
