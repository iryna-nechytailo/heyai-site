/* Открытка-сертификат heyai.run. Один рисовальщик на canvas для просмотра на странице и для файлов JPEG и PDF.
   Ни от чего не зависит: его подключают страница подарка и главная.

     await GiftCard.load({ to, from, text });          // дождаться шрифтов, нужных именно этому тексту
     GiftCard.draw(canvas, { width, design, to, from, text, number, progress });

   width     ширина картинки в пикселях, высота считается сама (A5, 1:√2)
   design    id из GiftCard.designs
   progress  0..1, сборка открытки из фигур. Без него рисуется готовая открытка
   Пустые «Кому», «От кого» и текст рисуются бледными подсказками. */
window.GiftCard = (() => {
  const W = 1000;
  const H = 1000 * 2546 / 1800;

  // Цвета из tokens.json
  const C = {
    paper: '#F1EFEF', cream: '#FFF3E8', ink: '#131517', white: '#FFFFFF',
    purple: '#AF39FD', orange: '#F96800', blue: '#1F87FC', purpleDeep: '#8E1FD8', blueText: '#0A66D6',
    lilac: '#EAD7FF', peach: '#FFDCC2', sky: '#CFE5FF', skyInk: '#07294D'
  };
  const FONT = '"Onest", "Helvetica Neue", Arial, sans-serif';

  /* Три фигуры логотипа, центр в нуле, наибольший размер равен 1 */
  const SHAPES = {
    octagon: [[0, -0.5], [0.35, -0.35], [0.5, 0], [0.35, 0.35], [0, 0.5], [-0.35, 0.35], [-0.5, 0], [-0.35, -0.35]],
    square: [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]],
    triangle: [[-0.4444, -0.5], [0.4444, -0.0556], [0.4444, 0.0556], [-0.4444, 0.5]]
  };

  /* Логотип: контуры из heyai-logo.svg, 556 × 120 */
  const LOGO = [
    [0, 0.96, 'M144.234 118.8V102.52H158.314L162.824 91.6299L134.774 26.3999H156.224L173.384 68.5299H173.824L190.654 26.3999H211.554L183.174 92.3999L178.224 104.17C176.244 108.863 173.861 112.457 171.074 114.95C168.361 117.517 164.327 118.8 158.974 118.8H144.234Z M106.86 93.7201C99.5997 93.7201 93.2931 92.3267 87.9397 89.5401C82.5864 86.6801 78.4431 82.6834 75.5097 77.5501C72.6497 72.3434 71.2197 66.2201 71.2197 59.1801C71.2197 52.1401 72.6131 46.0901 75.3997 41.0301C78.2597 35.8967 82.2931 31.9734 87.4997 29.2601C92.7797 26.4734 98.9764 25.0801 106.09 25.0801C113.13 25.0801 119.18 26.4367 124.24 29.1501C129.3 31.7901 133.15 35.6034 135.79 40.5901C138.503 45.5767 139.86 51.5534 139.86 58.5201V65.0101H90.6897C91.4964 69.2634 93.2564 72.4901 95.9697 74.6901C98.6831 76.8167 102.276 77.8801 106.75 77.8801C110.343 77.8801 113.13 77.3301 115.11 76.2301C117.163 75.0567 118.63 73.2234 119.51 70.7301H139.75C138.356 77.9167 134.763 83.5634 128.97 87.6701C123.176 91.7034 115.806 93.7201 106.86 93.7201ZM91.0197 51.8101H120.5C119.84 48.1434 118.3 45.4301 115.88 43.6701C113.533 41.8367 110.306 40.9201 106.2 40.9201C102.166 40.9201 98.8664 41.8367 96.2997 43.6701C93.7331 45.5034 91.9731 48.2167 91.0197 51.8101Z M0 92.4V0H20.24V35.42H20.68C22.8067 32.0467 25.5933 29.5167 29.04 27.83C32.56 26.07 36.7767 25.19 41.69 25.19C49.9767 25.19 56.54 27.72 61.38 32.78C66.22 37.84 68.64 44.6233 68.64 53.13V92.4H48.4V57.09C48.4 52.5433 47.19 49.0967 44.77 46.75C42.4233 44.4033 38.94 43.23 34.32 43.23C29.7 43.23 26.18 44.4033 23.76 46.75C21.4133 49.0967 20.24 52.5433 20.24 57.09V92.4H0Z'],
    [210.95, 0, 'M77.1181 93.39V27.39H97.3582V93.39H77.1181ZM87.2381 21.78C84.2315 21.78 81.6648 20.7167 79.5381 18.59C77.4115 16.4633 76.3481 13.8967 76.3481 10.89C76.3481 7.88334 77.4115 5.31667 79.5381 3.19001C81.6648 1.06334 84.2315 0 87.2381 0C90.2448 0 92.8115 1.06334 94.9381 3.19001C97.0648 5.31667 98.1281 7.88334 98.1281 10.89C98.1281 13.8967 97.0648 16.4633 94.9381 18.59C92.8115 20.7167 90.2448 21.78 87.2381 21.78Z M25.19 94.6003C17.27 94.6003 11.0733 92.7303 6.59999 88.9903C2.19999 85.177 0 80.117 0 73.8103C0 67.2836 2.30999 62.2603 6.92999 58.7403C11.6233 55.147 18.2967 53.3503 26.95 53.3503H44.66V50.9303C44.66 44.917 40.8467 41.9103 33.22 41.9103C26.4733 41.9103 22.3667 44.1836 20.9 48.7303H0.87999C2.41999 41.2503 5.90333 35.6036 11.33 31.7903C16.7567 27.977 24.0167 26.0703 33.11 26.0703C43.1567 26.0703 50.82 28.307 56.1 32.7803C61.38 37.1803 64.02 43.6336 64.02 52.1403V73.5903H73.48V93.3903H53.24V82.3903H48.62C46.3467 86.3503 43.34 89.3937 39.6 91.5203C35.86 93.5737 31.0567 94.6003 25.19 94.6003ZM28.27 79.4203C31.4967 79.4203 34.32 78.8703 36.74 77.7703C39.2333 76.6703 41.1767 75.167 42.57 73.2603C43.9633 71.3536 44.66 69.227 44.66 66.8803V66.5503H27.83C22.1833 66.5503 19.36 68.6403 19.36 72.8203C19.36 74.947 20.13 76.597 21.67 77.7703C23.2833 78.8703 25.4833 79.4203 28.27 79.4203Z'],
    [350.17, 26.18, 'M137.746 67.21V21.01H127.846V1.21H148.086V12.21H152.706C155.346 8.39667 158.573 5.42666 162.386 3.3C166.273 1.1 171.223 0 177.236 0C186.623 0 193.81 2.53 198.796 7.59C203.856 12.65 206.386 19.4333 206.386 27.94V67.21H186.146V31.9C186.146 27.3533 184.936 23.9067 182.516 21.56C180.17 19.2133 176.686 18.04 172.066 18.04C167.446 18.04 163.926 19.2133 161.506 21.56C159.16 23.9067 157.986 27.3533 157.986 31.9V67.21H137.746Z M82.6443 68.42C73.1843 68.42 65.9977 66 61.0844 61.16C56.171 56.2466 53.7144 49.5733 53.7144 41.14V1.20996H73.9543V37.18C73.9543 41.6533 75.0544 44.99 77.2544 47.19C79.5277 49.3166 82.9377 50.38 87.4843 50.38C92.251 50.38 95.881 49.2066 98.3744 46.86C100.868 44.44 102.114 40.9933 102.114 36.52V1.20996H122.354V47.41H132.254V67.21H112.014V56.21H107.394C104.681 60.17 101.454 63.2133 97.7144 65.34C93.9744 67.3933 88.951 68.42 82.6443 68.42Z M9.90002 67.2101V21.0101H0V1.21008H20.24V14.4101H24.86C26.5467 9.6434 29.2967 6.12341 33.11 3.85007C36.9233 1.50341 41.1767 0.330078 45.87 0.330078H51.48V17.9301H44.99C39.5634 17.9301 35.64 19.4334 33.22 22.4401C30.8733 25.4467 29.7 29.3701 29.7 34.2101V67.2101H9.90002Z']
  ];
  let logoPaths;

  /* Мягкая пружина с одним отскоком: те же точки, что в --spring из base.css */
  const SPRING = [[0, 0], [0.0105, 0.009], [0.021, 0.035], [0.044, 0.141], [0.129, 0.723], [0.167, 0.938], [0.186, 1.017], [0.205, 1.077], [0.224, 1.121], [0.243, 1.149], [0.257, 1.159], [0.271, 1.163], [0.285, 1.161], [0.299, 1.154], [0.328, 1.129], [0.396, 1.051], [0.431, 1.017], [0.47, 0.991], [0.51, 0.977], [0.538, 0.974], [0.571, 0.975], [0.698, 0.997], [0.769, 1.003], [1, 1]];
  function spring(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const i = SPRING.findIndex(([x]) => x >= t);
    const [x0, y0] = SPRING[i - 1];
    const [x1, y1] = SPRING[i];
    return y0 + (y1 - y0) * (t - x0) / (x1 - x0);
  }
  const clamp = (v) => Math.min(1, Math.max(0, v));

  /* Фигура: тип, центр, размер, наклон в градусах, цвет и откуда она прилетает при сборке */
  const s = (type, x, y, size, tilt, color, from = [0, -260]) => ({ type, x, y, size, tilt, color, from });

  /* Салют: фигуры разлетаются от центра к краям и не заходят на текст, логотип и подпись внизу.
     Набор всегда один и тот же, поэтому просмотр и файл совпадают. */
  function salute() {
    let seed = 20270101;
    const random = () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const keepOut = [[140, 262, 860, 1128], [330, 60, 670, 158], [170, 1196, 830, 1384]];
    const palette = [['octagon', C.purple], ['square', C.orange], ['triangle', C.blue], ['octagon', C.lilac], ['square', C.peach], ['triangle', C.sky], ['square', C.cream]];
    const placed = [];
    [[150, 9, 26], [96, 18, 18], [54, 34, 14], [26, 60, 12]].forEach(([size, count, gap]) => {
      for (let tries = 0, done = 0; tries < 1500 && done < count; tries++) {
        const x = -30 + random() * 1060;
        const y = -30 + random() * (H + 60);
        const real = size * (0.82 + random() * 0.36);
        const r = real * 0.62;
        if (keepOut.some(([x0, y0, x1, y1]) => x > x0 - r && x < x1 + r && y > y0 - r && y < y1 + r)) continue;
        if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < p.size * 0.6 + r + gap)) continue;
        const [type, color] = palette[(placed.length * 3 + Math.floor(random() * 2)) % palette.length];
        placed.push(s(type, x, y, real, random() * 70 - 35, color, [(500 - x) * 0.75, (H / 2 - y) * 0.75]));
        done++;
      }
    });
    return placed.sort((a, b) => Math.hypot(a.x - 500, a.y - H / 2) - Math.hypot(b.x - 500, b.y - H / 2));
  }

  const designs = [
    {
      id: 'poster', name: 'Афиша', description: 'фиолетовая, сверху три крупные фигуры',
      bg: C.purpleDeep, text: C.white, logo: { x: 70, y: 70, width: 262, color: C.white, dot: C.white },
      shapes: [s('triangle', 742, 316, 430, 10, C.blue), s('square', 300, 420, 400, -8, C.orange), s('octagon', 610, 508, 318, 7, C.cream)],
      box: { x: 70, y: 706, width: 860, height: 520, name: 104, body: 46, align: 'left', valign: 'top' },
      footer: { y: 1290, color: C.white, align: 'sides' }
    },
    {
      id: 'note', name: 'Записка', description: 'оранжевый квадрат с текстом на светлой бумаге',
      bg: C.paper, text: C.ink, logo: { x: 70, y: 70, width: 262, color: C.ink, dot: C.purple },
      shapes: [s('octagon', 170, 1112, 330, 10, C.purple), s('triangle', 838, 266, 330, 14, C.blue), s('square', 500, 690, 850, -4, C.orange)],
      box: { x: 138, y: 330, width: 724, height: 720, name: 100, body: 46, align: 'left', valign: 'spread', tilt: -4 },
      footer: { y: 1290, color: C.ink, align: 'sides' }
    },
    {
      id: 'dawn', name: 'Рассвет', description: 'голубая, внизу горы из треугольников и солнце',
      bg: C.sky, text: C.skyInk, logo: { x: 70, y: 70, width: 262, color: C.ink, dot: C.ink },
      shapes: [
        s('octagon', 640, 966, 300, 8, C.orange, [0, 260]),
        s('triangle', 214, 1092, 470, -90, C.blue, [0, 300]),
        s('triangle', 838, 1120, 420, -90, C.purple, [0, 300]),
        s('triangle', 540, 1156, 300, -90, C.cream, [0, 300])
      ],
      ground: { y: 1236, color: C.blueText },
      box: { x: 70, y: 200, width: 860, height: 590, name: 116, body: 48, align: 'left', valign: 'top' },
      footer: { y: 1300, color: C.white, align: 'sides' }
    },
    {
      id: 'salute', name: 'Салют', description: 'праздничная, цветные фигуры разлетаются по тёмному фону',
      bg: C.ink, text: C.white, logo: { x: 365, y: 82, width: 270, color: C.paper, dot: C.purple },
      shapes: salute(),
      box: { x: 160, y: 285, width: 680, height: 820, name: 104, body: 46, align: 'center', valign: 'middle' },
      footer: { y: 1232, color: C.white, align: 'center' }
    }
  ];

  const texts = [
    { id: 'warm', name: 'Тёплый', text: 'Дарю тебе вечер, после которого ИИ станет понятнее. Готовиться не нужно, а спрашивать можно обо всём. Пусть у тебя останется больше времени на то, что ты любишь.' },
    { id: 'funny', name: 'Весёлый', text: 'ИИ уже умеет писать стихи и рассуждать о смысле жизни, а посуду по-прежнему моешь ты. Дарю тебе вечер, где расскажут, что ему всё-таки можно поручить. За посуду не ручаюсь.' },
    { id: 'parents', name: 'Родителям', text: 'От тебя у меня первые буквы и привычка не сдаваться. Теперь моя очередь подарить тебе кое-что новое: вечер, где про ИИ расскажут с самого начала и ответят на каждый вопрос.' },
    { id: 'newyear', name: 'Новогодний', text: 'С Новым годом! Пусть в нём будет меньше рутины и больше времени с близкими. Начать можно с одного вечера, где понятно расскажут, чем тебе поможет ИИ.' },
    { id: 'own', name: 'Свой текст', text: '' }
  ];
  const HINTS = { to: 'Имя', from: 'Ваше имя', text: 'Здесь будет ваш текст.' };

  /* ---------- Текст ---------- */
  // Короткие предлоги и союзы не оставляем в конце строки
  const glue = (text) => text.replace(/(^|[ \u00A0])([а-яёa-z]{1,2}) (?=\S)/giu, '$1$2\u00A0').replace(/(^|[ \u00A0])([а-яёa-z]{1,2}) (?=\S)/giu, '$1$2\u00A0');
  function setFont(ctx, size, weight, spacing = 0) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(size * spacing).toFixed(2)}px`;
  }
  function wrap(ctx, text, width) {
    const lines = [];
    glue(text).split('\n').forEach((paragraph) => {
      let line = '';
      const put = (word) => {
        // Слово длиннее строки режем по буквам: ничего не должно выйти за край
        while (ctx.measureText(word).width > width && word.length > 1) {
          // Двойную фамилию сначала переносим по дефису
          const hyphen = word.indexOf('-') + 1;
          if (hyphen > 1 && hyphen < word.length && ctx.measureText(word.slice(0, hyphen)).width <= width) {
            lines.push(word.slice(0, hyphen));
            word = word.slice(hyphen);
            continue;
          }
          let cut = word.length - 1;
          while (cut > 1 && ctx.measureText(word.slice(0, cut)).width > width) cut--;
          lines.push(word.slice(0, cut));
          word = word.slice(cut);
        }
        line = word;
      };
      paragraph.split(' ').filter(Boolean).forEach((word) => {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width <= width) { line = next; return; }
        if (line) lines.push(line);
        put(word);
      });
      lines.push(line);
    });
    while (lines.length > 1 && !lines.at(-1)) lines.pop();
    return lines;
  }
  /* Подбирает кегль: сначала красивый крупный, потом меньше, пока всё не поместится в отведённое место */
  function compose(ctx, box, state) {
    let result;
    for (let k = 1; k >= 0.34; k -= 0.03) {
      const label = Math.max(26, 30 * k);
      let name = box.name * k;
      const block = (value, size, weight, line, spacing) => {
        setFont(ctx, size, weight, spacing);
        return { size, weight, spacing, line: size * line, lines: wrap(ctx, value, box.width) };
      };
      let to = block(state.to, name, 500, 1.04, -0.045);
      // Имя держим в двух строках и не рвём слова, пока кегль позволяет
      while (name > 38 && (to.lines.length > 2 || state.to.split(/\s+/).some((word) => ctx.measureText(word).width > box.width))) {
        name -= 4;
        to = block(state.to, name, 500, 1.04, -0.045);
      }
      const body = block(state.text, Math.max(24, box.body * k), 400, 1.4, -0.005);
      const from = block(state.from, Math.max(32, Math.min(56, box.name * 0.52) * k), 500, 1.12, -0.03);
      const gapLabel = 8 * k;
      const gap = Math.max(18, 40 * k);
      const parts = [
        { kind: 'label', size: label, value: 'Кому', height: label * 1.3 + gapLabel },
        { kind: 'to', ...to, height: to.lines.length * to.line },
        { kind: 'body', ...body, before: gap, height: gap + body.lines.length * body.line },
        { kind: 'label', size: label, value: 'От кого', before: gap, height: gap + label * 1.3 + gapLabel * 0.5 },
        { kind: 'from', ...from, height: from.lines.length * from.line }
      ];
      const height = parts.reduce((sum, part) => sum + part.height, 0);
      result = { parts, height };
      if (height <= box.height) break;
    }
    return result;
  }
  /* Если текст не помещается и мелким кеглем, лишние строки не рисуем: они не должны лечь на подпись внизу.
     Сохранить такую открытку нельзя, страница попросит сократить текст (проверка fits) */
  function trim(composed, box) {
    const body = composed.parts.find((part) => part.kind === 'body');
    const over = Math.ceil((composed.height - box.height) / body.line);
    if (over <= 0) return composed;
    const lines = body.lines.slice(0, Math.max(1, body.lines.length - over));
    lines[lines.length - 1] += '…';
    const cut = (body.lines.length - lines.length) * body.line;
    body.lines = lines;
    body.height -= cut;
    return { parts: composed.parts, height: composed.height - cut };
  }
  function drawMessage(ctx, design, state, alpha) {
    const { box } = design;
    const { parts, height } = trim(compose(ctx, box, state), box);
    const spare = Math.max(0, box.height - height);
    const x = box.align === 'center' ? box.x + box.width / 2 : box.x;
    let y = box.y + (box.valign === 'middle' ? spare / 2 : 0);
    ctx.save();
    if (box.tilt) {
      ctx.translate(box.x + box.width / 2, box.y + box.height / 2);
      ctx.rotate(box.tilt * Math.PI / 180);
      ctx.translate(-box.x - box.width / 2, -box.y - box.height / 2);
    }
    ctx.fillStyle = design.text;
    ctx.textAlign = box.align;
    ctx.textBaseline = 'alphabetic';
    parts.forEach((part, index) => {
      // В записке подпись стоит у нижнего края квадрата, как в письме
      if (box.valign === 'spread' && index === 3) y += spare;
      const top = y + (part.before || 0);
      const hint = state.hints[part.kind === 'body' ? 'text' : part.kind];
      ctx.globalAlpha = alpha * (hint ? 0.7 : 1);
      if (part.kind === 'label') {
        setFont(ctx, part.size, 500);
        ctx.fillText(part.value, x, top + part.size);
      } else {
        setFont(ctx, part.size, part.weight, part.spacing);
        part.lines.forEach((line, i) => ctx.fillText(line, x, top + part.line * i + part.size * 0.84 + (part.line - part.size) / 2));
      }
      y += part.height;
    });
    ctx.restore();
  }

  /* ---------- Рисование ---------- */
  function drawShape(ctx, shape, t) {
    if (t <= 0) return;
    const move = 1 - spring(t);
    ctx.save();
    ctx.globalAlpha = clamp(t / 0.1);
    ctx.translate(shape.x + shape.from[0] * move, shape.y + shape.from[1] * move);
    ctx.rotate(shape.tilt * (1 - move * 2.4) * Math.PI / 180);
    ctx.fillStyle = shape.color;
    ctx.beginPath();
    SHAPES[shape.type].forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px * shape.size, py * shape.size));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function drawLogo(ctx, { x, y, width, color, dot }) {
    logoPaths ||= LOGO.map(([dx, dy, d]) => [dx, dy, new Path2D(d)]);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width / 556, width / 556);
    ctx.fillStyle = color;
    logoPaths.forEach(([dx, dy, path]) => { ctx.save(); ctx.translate(dx, dy); ctx.fill(path); ctx.restore(); });
    ctx.fillStyle = dot;
    ctx.translate(330.21, 82.88);
    ctx.beginPath();
    SHAPES.octagon.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px * 19.83, py * 19.83));
    ctx.fill();
    ctx.restore();
  }
  function drawFooter(ctx, { y, color, align }, number) {
    ctx.fillStyle = color;
    ctx.textBaseline = 'alphabetic';
    const put = (text, x, line, size, weight, side) => { setFont(ctx, size, weight, -0.01); ctx.textAlign = side; ctx.fillText(text, x, line); };
    if (align === 'center') {
      put('Воркшоп heyai.run,', 500, y + 14, 30, 500, 'center');
      put('один вечер в Кишинёве', 500, y + 52, 30, 500, 'center');
      put(number, 500, y + 104, 36, 600, 'center');
      put('Дату можно выбрать на heyai.run', 500, y + 140, 26, 400, 'center');
      return;
    }
    put('Воркшоп heyai.run,', 70, y + 20, 30, 500, 'left');
    put('один вечер в Кишинёве', 70, y + 58, 30, 500, 'left');
    put(number, 930, y + 20, 36, 600, 'right');
    put('Дату можно выбрать на heyai.run', 930, y + 58, 26, 400, 'right');
  }

  // Несколько пустых строк подряд сжимаем до одной
  const tidy = (text) => text.trim().replace(/[^\S\n]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  function makeState({ to = '', from = '', text = '' }) {
    const value = (key, given) => tidy(given) || HINTS[key];
    return {
      to: value('to', to), from: value('from', from), text: value('text', text),
      hints: { to: !to.trim(), from: !from.trim(), text: !text.trim() }
    };
  }
  /* true, если весь текст помещается на открытку этого оформления */
  let ruler;
  function fits(given) {
    ruler ||= document.createElement('canvas').getContext('2d');
    const { box } = designs.find((item) => item.id === given.design) || designs[0];
    return compose(ruler, box, makeState(given)).height <= box.height;
  }

  function draw(canvas, { width = 1800, design = 'poster', to = '', from = '', text = '', number = '', progress = 1 } = {}) {
    const look = designs.find((item) => item.id === design) || designs[0];
    const pixelWidth = Math.round(width);
    const pixelHeight = Math.round(width * 2546 / 1800);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) { canvas.width = pixelWidth; canvas.height = pixelHeight; }
    const ctx = canvas.getContext('2d');
    const k = pixelWidth / W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = look.bg;
    ctx.fillRect(0, 0, W, H + 2);

    // Фигуры начинают лететь друг за другом, текст проявляется, когда они почти встали
    const count = look.shapes.length;
    look.shapes.forEach((shape, i) => drawShape(ctx, shape, progress >= 1 ? 1 : (progress - (i / count) * 0.4) / 0.6));
    if (look.ground) { ctx.fillStyle = look.ground.color; ctx.fillRect(0, look.ground.y, W, H - look.ground.y + 2); }

    drawLogo(ctx, look.logo);
    drawMessage(ctx, look, makeState({ to, from, text }), clamp((progress - 0.5) / 0.3));
    ctx.globalAlpha = 1;
    drawFooter(ctx, look.footer, number);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* Ждёт шрифты. Google Fonts отдаёт буквы частями (кириллица, латиница, румынские буквы),
     поэтому просим именно те знаки, которые есть в тексте. Если шрифт не пришёл, рисуем запасным. */
  function load({ to = '', from = '', text = '' } = {}) {
    const sample = `АяăâîșțĂÂÎȘȚHAI-0123456789 Кому От кого ${Object.values(HINTS).join(' ')} ${to} ${from} ${text}`;
    if (!document.fonts?.load) return Promise.resolve();
    const fonts = Promise.all([400, 500, 600].map((weight) => document.fonts.load(`${weight} 40px "Onest"`, sample).catch(() => [])));
    return Promise.race([fonts, new Promise((resolve) => setTimeout(resolve, 6000))]).then(() => undefined);
  }

  return { designs: designs.map(({ id, name, description }) => ({ id, name, description })), texts, load, draw, fits, ratio: 2546 / 1800 };
})();
