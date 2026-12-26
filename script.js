/* heyai.run, v5: поведение главной и лендинга воркшопа (/workshop/). Общая основа (аналитика, контакты, меню, логотип, отправка заявок) лежит в base.js. */
(() => {
  const H = window.HeyAI;
  const { site, $, $$, isLocal, reduceMotion, track, modes, clamp, toPath, mixPoints, mixColor, easeInOut } = H;
  const smooth = () => (reduceMotion.matches ? 'auto' : 'smooth');

  /* ---------- Мелочи страницы ---------- */
  const isHome = !document.querySelector('.hero--workshop');
  // Старые ссылки на разделы, которые переехали на страницу воркшопа
  if (isHome && ['#program', '#faq'].includes(location.hash)) location.replace(`/workshop/${location.search}${location.hash}`);
  // Логотип и «Главная» в меню: на главной просто поднимают наверх, с воркшопа ведут на главную
  $$('.header .logo, .nav__links > a[href="/"]').forEach((el) => el.addEventListener('click', (event) => {
    if (!isHome || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    H.setMenu(false);
    window.scrollTo({ top: 0, behavior: smooth() });
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }));
  // Первый экран главной: фигуры сдвигаются за курсором, а при прокрутке плавно расходятся к краям
  // и держат кадр, пока не появятся карточки
  const stage = $('.hero--home');
  if (stage) {
    let frame = 0;
    const pos = { mx: 0, my: 0 };
    const paint = () => {
      frame = 0;
      stage.style.setProperty('--mx', pos.mx.toFixed(3));
      stage.style.setProperty('--my', pos.my.toFixed(3));
      stage.style.setProperty('--out', clamp((window.scrollY - 8) / (window.innerHeight * 0.9)).toFixed(3));
    };
    const ask = () => { frame ||= requestAnimationFrame(paint); };
    stage.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || reduceMotion.matches) return;
      pos.mx = (event.clientX / window.innerWidth) * 2 - 1;
      pos.my = (event.clientY / window.innerHeight) * 2 - 1;
      ask();
    });
    window.addEventListener('scroll', ask, { passive: true });
    ask();
  }
  // Чёрная секция: фигуры сходятся в круг, когда он появляется на экране
  const GATHER_AT = 0.75;
  const gather = new IntersectionObserver((entries) => entries.forEach((entry) => {
    // Фигуры собираются, когда круг почти целиком на экране, и расходятся, когда он ушёл из вида: вернулись, увидели снова
    if (entry.intersectionRatio >= GATHER_AT) entry.target.classList.add('is-in');
    else if (!entry.isIntersecting) entry.target.classList.remove('is-in');
  }), { threshold: [0, GATHER_AT] });
  $$('.circle').forEach((group) => gather.observe(group));
  // Текущий раздел в строке под шапкой воркшопа
  const links = new Map($$('.subnav a').map((a) => [a.hash.slice(1), a]));
  const spy = new IntersectionObserver((entries) => entries.forEach((entry) => {
    const link = links.get(entry.target.id);
    if (entry.isIntersecting) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }), { rootMargin: '-45% 0px -54% 0px' });
  links.forEach((_, id) => spy.observe(document.getElementById(id)));
  // Портреты из config.js. Пока пути нет, остаётся фигура с буквой
  $$('[data-photo]').forEach((slot) => {
    const src = (site.photos || {})[slot.dataset.photo];
    if (!src) return;
    const img = new Image();
    img.alt = slot.dataset.alt;
    img.onload = () => slot.replaceChildren(img);
    img.src = src;
  });
  // Ответы из config.js. Вопрос без ответа не показываем
  $$('[data-faq]').forEach((el) => {
    const answer = ((site.faq || {})[el.dataset.faq] || '').trim();
    if (answer) el.textContent = answer;
    el.closest('details').hidden = !answer;
  });
  // Какая карточка аудитории привела человека дальше
  $$('[data-audience] a').forEach((a) => a.addEventListener('click', () => track('audience_select', {
    audience: a.closest('[data-audience]').dataset.audience, target: a.dataset.topic || 'workshop'
  })));

  /* ---------- Даты ----------
     У каждой даты своя карточка в index.html (data-date в виде ГГГГ-ММ-ДД). Встреча прошла, если по Кишинёву уже позже
     её окончания (eventEnd в config.js): карточка исчезает отовсюду. Выбранная дата общая для заголовка, формы и заявки. */
  const eventEnd = site.eventEnd || '21:30';
  // Сейчас по Кишинёву в виде «2026-12-10 20:15», так сравнение не зависит от часового пояса посетителя
  const nowInChisinau = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Chisinau', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
  }).format(new Date()).replace('T', ' ');
  const meetings = site.meetings || {};
  const skip = new Set(meetings.skip || []);
  const isPast = (iso) => `${iso} ${eventEnd}` <= nowInChisinau;
  const eventsBox = $('.events');

  /* Каждый вторник после последней карточки добавляем новую, пока впереди не наберётся meetings.upcoming встреч.
     Цвета идут по кругу: фиолетовая, оранжевая, синяя. */
  const COLORS = ['purple', 'orange', 'blue'];
  const colorOf = (card) => COLORS.indexOf(card.className.match(/event--(purple|orange|blue)/)?.[1]);
  const cards = $$('.event[data-date]', eventsBox);
  const sample = cards.at(-1);
  if (meetings.weekly !== false && sample) {
    const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    const WEEK = 7 * 864e5;
    const toDay = (iso) => new Date(`${iso}T00:00:00Z`);
    const last = toDay(cards.map((card) => card.dataset.date).sort().at(-1));
    // Цвет зависит только от числа недель после последней карточки, поэтому у каждой даты он постоянный
    const lastColor = Math.max(0, colorOf(sample));
    const makeCard = (day) => {
      const iso = day.toISOString().slice(0, 10);
      const label = `${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
      const card = sample.cloneNode(true);
      card.className = `event event--${COLORS[(lastColor + Math.round((day - last) / WEEK)) % COLORS.length]}`;
      card.dataset.date = iso;
      card.setAttribute('aria-label', `Воркшоп ${label}`);
      $('.event__date', card).textContent = label;
      $('[data-weekday]', card).textContent = 'вторник';
      $('[data-signup-date]', card).dataset.signupDate = iso;
      $('[data-cta-date]', card).textContent = label;
      return card;
    };
    // Если последняя карточка давно прошла, начинаем со вчерашнего дня
    const day = new Date(Math.max(last, toDay(nowInChisinau.slice(0, 10)) - 864e5));
    let ahead = cards.filter((card) => !isPast(card.dataset.date) && !skip.has(card.dataset.date)).length;
    for (let guard = 0; ahead < (meetings.upcoming || 3) && guard < 60; guard++) {
      do day.setUTCDate(day.getUTCDate() + 1); while (day.getUTCDay() !== 2);
      const iso = day.toISOString().slice(0, 10);
      if (skip.has(iso) || isPast(iso)) continue;
      eventsBox.append(makeCard(day));
      ahead++;
    }
  }
  $$('.event[data-date]', eventsBox).forEach((card) => { if (skip.has(card.dataset.date) || isPast(card.dataset.date)) card.remove(); });

  const upcoming = $$('.event[data-date]', eventsBox).map((card) => ({
    iso: card.dataset.date,
    label: $('.event__date', card).textContent.trim(),
    weekday: $('[data-weekday]', card).textContent.trim(),
    color: COLORS[Math.max(0, colorOf(card))]
  })).sort((a, b) => a.iso.localeCompare(b.iso));

  // Ближайшая дата в полосе фактов на главной. Когда дат нет, карточки прячем, а кнопки записи ведут к сообщению
  const next = upcoming[0];
  $$('[data-next-date]').forEach((el) => { el.textContent = next ? next.label : 'Скоро'; });
  if (!next) {
    $$('[data-next-note]').forEach((el) => { el.textContent = 'Напишите нам, и мы сообщим новую дату'; });
    $$('[data-topic="workshop"]').forEach((el) => { el.dataset.topic = 'question'; });
    $('#dates').hidden = true;
  }

  /* ---------- Отзывы из config.js ----------
     Показываем только записи с текстом, именем и consent: true. Если их нет, блок на heyai.run скрыт,
     а на локальной копии после них видны примеры оформления из _local/reviews-sample.js. */
  const reviewsBox = $('[data-reviews]');
  const allReviews = Array.isArray(site.reviews) ? site.reviews : [];
  const filled = (value) => typeof value === 'string' && value.trim() !== '';
  const publishable = (review) => filled(review.text) && filled(review.name) && review.consent === true;
  function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  const FACES = ['business', 'life', 'work'];
  // Карусель замкнута: последняя карточка не должна совпасть по цвету с первой
  let total = 0;
  const shapeOf = (i) => (i > 0 && i === total - 1 && total % 3 === 1 ? 'life' : FACES[i % FACES.length]);
  const shape = (name, fill = '') => `<svg aria-hidden="true"${fill}><use href="#shape-${name}"/></svg>`;
  function face(name, photo, i) {
    const box = make('div', 'review__face');
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = `${shape(shapeOf(i))}<span></span>`;
    $('span', box).textContent = name.trim().charAt(0).toUpperCase();
    if (filled(photo)) {
      const img = new Image();
      img.alt = '';
      img.onload = () => box.replaceChildren(img);
      img.src = photo;
    }
    return box;
  }
  // Слова между двойными звёздочками (**так**) выделяем маркером
  function markedText(el, text) {
    text.split('**').forEach((part, i) => { if (part) el.append(i % 2 ? make('mark', '', part) : part); });
    return el;
  }
  // Чем занимается человек. Название из link.text становится ссылкой на его сайт
  function jobLine(job, link) {
    const line = make('p', 'review__job', job);
    const at = filled(link?.text) && /^https:\/\//.test(link.url) ? job.indexOf(link.text) : -1;
    if (at < 0) return line;
    const a = make('a', 'link link--inline', link.text);
    a.href = link.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.insertAdjacentHTML('beforeend', '<svg aria-hidden="true"><use href="#icon-out"/></svg>');
    line.replaceChildren(job.slice(0, at), a, job.slice(at + link.text.length));
    return line;
  }
  function reviewCard(review, i, id) {
    const card = make('li', `review review--${shapeOf(i)}`);
    const quote = markedText(make('blockquote', 'review__text'), review.text.trim());
    quote.id = `review-${id}`;
    const person = make('div', 'review__person');
    const about = make('div');
    about.append(make('p', 'review__name', review.name));
    if (filled(review.occupation)) about.append(...review.occupation.split('\n').map((line) => jobLine(line, review.link)));
    person.append(face(review.name, review.photo, i), about);
    card.append(quote, person);
    return card;
  }
  /* Карусель. Сама листает раз в 7 секунд, пока блок виден. Останавливается под курсором и при фокусе внутри,
     а после любого действия человека или при настройке «меньше движения» больше не листает. */
  function startCarousel(cards, names) {
    const stage = $('[data-reviews-stage]');
    const n = cards.length;
    const count = names.length;
    if (n < 2) return;
    const nav = $('[data-reviews-nav]', stage);
    nav.hidden = false;
    let current = 0;
    let playing = !reduceMotion.matches;
    let visible = false;
    let held = false;
    let timer = 0;
    const dots = names.map((name, i) => {
      const dot = make('button', `reviews__dot review--${shapeOf(i)}`);
      dot.type = 'button';
      dot.setAttribute('aria-label', `Отзыв ${i + 1} из ${count}: ${name}`);
      dot.innerHTML = shape(shapeOf(i));
      dot.addEventListener('click', () => { stop(); show(i, i < current ? -1 : 1); });
      return dot;
    });
    $('[data-dots]', nav).append(...dots);
    // Место карточки относительно центра. При двух отзывах второй всегда справа
    const place = (i, centre) => { const d = (i - centre + n) % n; return d === 0 ? 0 : d === 1 ? 1 : d === n - 1 ? -1 : 2; };
    function show(index, direction) {
      const next = (index + n) % n;
      cards.forEach((card, i) => {
        const to = place(i, next);
        // Карточка из-за кулис выходит с той стороны, откуда приходит следующая
        if (to !== 2 && card.classList.contains('is-off')) {
          card.classList.add('is-placed');
          card.style.setProperty('--o', to === 0 ? direction : 2 * to);
          void card.offsetWidth;
          card.classList.remove('is-placed');
        }
        card.style.setProperty('--o', to === 2 ? -2 * direction : to);
        card.classList.toggle('is-off', to === 2);
        card.inert = to !== 0;
      });
      dots.forEach((dot, i) => { if (i === next % count) dot.setAttribute('aria-current', 'true'); else dot.removeAttribute('aria-current'); });
      current = next;
      schedule();
    }
    function schedule() {
      clearTimeout(timer);
      if (playing && visible && !held) timer = setTimeout(() => show(current + 1, 1), 7000);
    }
    const stop = () => { playing = false; schedule(); };
    const step = (direction) => { stop(); show(current + direction, direction); };
    $('[data-prev]', nav).addEventListener('click', () => step(-1));
    $('[data-next]', nav).addEventListener('click', () => step(1));
    // Любое касание блока останавливает смену отзывов насовсем
    stage.addEventListener('pointerdown', stop);
    stage.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); step(event.key === 'ArrowLeft' ? -1 : 1); }
    });
    // Нажатие на соседнюю карточку и смахивание пальцем
    let startX = null;
    let swiped = false;
    reviewsBox.addEventListener('touchstart', (event) => { startX = event.touches[0].clientX; swiped = false; }, { passive: true });
    reviewsBox.addEventListener('touchend', (event) => {
      if (startX === null) return;
      const dx = event.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 40) { swiped = true; step(dx < 0 ? 1 : -1); }
    });
    // С какой стороны от центральной карточки находится указатель
    const sideOf = (x) => {
      const box = reviewsBox.getBoundingClientRect();
      const fromCentre = x - (box.left + box.width / 2);
      return Math.abs(fromCentre) <= cards[0].offsetWidth / 2 ? '' : fromCentre < 0 ? 'prev' : 'next';
    };
    reviewsBox.addEventListener('click', (event) => {
      if (swiped) { swiped = false; return; }
      const side = sideOf(event.clientX);
      if (side) step(side === 'prev' ? -1 : 1);
    });
    reviewsBox.addEventListener('mousemove', (event) => { reviewsBox.dataset.side = sideOf(event.clientX); });
    const hold = (value) => () => { held = value; schedule(); };
    stage.addEventListener('mouseenter', hold(true));
    stage.addEventListener('mouseleave', hold(false));
    stage.addEventListener('focusin', hold(true));
    stage.addEventListener('focusout', hold(false));
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }, { threshold: 0.4 }).observe(stage);
    cards.forEach((card) => card.classList.add('is-placed'));
    show(0, 1);
    void stage.offsetWidth;
    cards.forEach((card) => card.classList.remove('is-placed'));
  }
  /* Длинный отзыв сворачиваем до восьми строк на телефоне и до десяти на широком экране. Кнопку показываем, только если текст действительно не поместился */
  function fitReview(card) {
    const quote = $('.review__text', card);
    let more = $('.review__more', card);
    if (more?.getAttribute('aria-expanded') === 'true') return;
    quote.classList.add('is-clamped');
    const long = quote.scrollHeight > quote.clientHeight + 2;
    quote.classList.toggle('is-clamped', long);
    if (!long) { more?.remove(); return; }
    if (more) return;
    more = make('button', 'link link--strong review__more', 'Читать целиком');
    more.type = 'button';
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-controls', quote.id);
    more.addEventListener('click', () => {
      const open = more.getAttribute('aria-expanded') !== 'true';
      more.setAttribute('aria-expanded', String(open));
      more.textContent = open ? 'Свернуть' : 'Читать целиком';
      quote.classList.toggle('is-clamped', !open);
    });
    quote.after(more);
  }
  function showReviews(reviews) {
    if (!reviews.length) return;
    $('#reviews').hidden = false;
    total = reviews.length;
    // Два отзыва повторяем по кругу, чтобы соседние карточки были с обеих сторон
    const deck = reviews.length === 2 ? [...reviews, ...reviews] : reviews;
    const cards = deck.map((review, i) => reviewCard(review, i % reviews.length, i));
    reviewsBox.append(...cards);
    const fitAll = () => $$('.review', reviewsBox).forEach(fitReview);
    fitAll();
    startCarousel(cards, reviews.map((review) => review.name));
    document.fonts?.ready.then(fitAll);
    let width = innerWidth;
    window.addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; fitAll(); } });
  }
  if (reviewsBox) {
    const real = allReviews.filter(publishable);
    if (!isLocal) showReviews(real);
    else {
      const sampleFile = document.createElement('script');
      sampleFile.src = '/_local/reviews-sample.js';
      const start = (samples) => {
        $('[data-sample-note]').hidden = !samples.length;
        showReviews([...real, ...samples]);
        if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
      };
      sampleFile.onload = () => start(window.SAMPLE_REVIEWS || []);
      sampleFile.onerror = () => start([]);
      document.head.append(sampleFile);
    }
  }

  /* ---------- Пример открытки ----------
     Рисует тот же gift/card.js, что и страница подарка. Загружаем, когда человек подходит к блоку */
  const giftCanvas = $('[data-gift-card]');
  if (window.GiftCard && giftCanvas) {
    const state = { design: GiftCard.designs[0].id ?? GiftCard.designs[0], to: 'Мама', from: 'Аня', text: 'Дарю тебе вечер, после которого ИИ станет понятнее. Готовиться не нужно, а спрашивать можно обо всём.', number: '', progress: 1 };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      GiftCard.load(state).then(() => GiftCard.draw(giftCanvas, { width: 600, ...state }));
    }, { rootMargin: '600px 0px' });
    observer.observe(giftCanvas);
  }

  /* ---------- Три тезиса ----------
     Большая фигура проходит те же три формы, что и в логотипе. Слова проявляются вместе с прокруткой. */
  if ($('.principles')) {
  const section = $('.principles');
  const stage = $('.principles__stage');
  const bigShape = $('.principles__shape');
  const bigPath = $('path', bigShape);
  const items = $$('.principle').map((el) => {
    const heading = $('h3', el);
    const text = heading.textContent;
    const full = make('span', 'sr-only', text);
    const visual = make('span');
    visual.setAttribute('aria-hidden', 'true');
    const words = text.split(' ').map((word, i) => {
      const span = make('span', '', word);
      if (i) visual.append(' ');
      visual.append(span);
      return span;
    });
    heading.replaceChildren(full, visual);
    return { el, words };
  });
  function drawBigShape(position) {
    const from = Math.min(Math.floor(position), modes.length - 1);
    const to = Math.min(from + 1, modes.length - 1);
    const t = position - from;
    bigPath.setAttribute('d', toPath(mixPoints(modes[from].points, modes[to].points, t)));
    bigPath.setAttribute('fill', mixColor(modes[from].color, modes[to].color, t));
    bigShape.style.transform = `translateY(${Math.sin(t * Math.PI) * -8}%)`;
  }
  function drawPrinciples() {
    const view = stage.offsetHeight;
    const scrolled = -section.getBoundingClientRect().top;
    const part = (section.offsetHeight - view) / items.length;
    const active = clamp(Math.floor(scrolled / part), 0, items.length - 1);
    stage.dataset.mode = active;
    items.forEach(({ el, words }, i) => {
      el.classList.toggle('is-active', i === active);
      el.classList.toggle('is-past', i < active);
      // Первый тезис проявляется ещё на подходе, чтобы по старой ссылке #principles он был уже читаемым
      const start = i === 0 ? -view * 0.7 : i * part;
      const end = i === 0 ? -view * 0.15 : start + part * 0.35;
      const lit = clamp((scrolled - start) / (end - start)) * words.length;
      words.forEach((word, w) => { word.style.opacity = (0.3 + 0.7 * clamp(lit - w)).toFixed(3); });
    });
    const raw = scrolled / part;
    let position = 0;
    for (let edge = 1; edge < items.length; edge++) position += easeInOut(clamp((raw - (edge - 0.2)) / 0.4));
    drawBigShape(position);
  }
  let frame = 0;
  let near = false;
  const requestDraw = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; if (section.classList.contains('is-pinned')) drawPrinciples(); });
  };
  new IntersectionObserver(([entry]) => { near = entry.isIntersecting; if (near) requestDraw(); }, { rootMargin: '20% 0px' }).observe(section);
  function setPinned() {
    const pinned = !reduceMotion.matches;
    section.classList.toggle('is-pinned', pinned);
    if (pinned) { drawPrinciples(); return; }
    stage.dataset.mode = 0;
    drawBigShape(0);
    items.forEach(({ words }) => words.forEach((word) => word.removeAttribute('style')));
  }
  const onMove = () => { if (near) requestDraw(); };
  window.addEventListener('scroll', onMove, { passive: true });
  window.addEventListener('resize', onMove);
  reduceMotion.addEventListener('change', setPinned);
  setPinned();
  }

  /* ---------- Запись и связь ----------
     Одна форма, три темы: воркшоп, офис и вопрос. Шаги: тема, дата (только у воркшопа), контакты. Поля темы отмечены в разметке data-for. Имя и контакт общие, при смене темы не пропадают. */
  const form = $('#signup-form');
  const status = $('#form-status');
  const submit = $('button[type="submit"]', form);
  const submitLabel = $('[data-submit-label]', submit);
  const note = $('[data-submit-note]', form);
  const message = $('#f-message');
  const online = Boolean(H.endpoint);
  const READY = {
    question: next ? 'Здравствуйте! У меня вопрос о ваших занятиях: ' : 'Здравствуйте! Сообщите мне, пожалуйста, когда появятся новые даты воркшопа.'
  };
  const isChat = (topic) => topic in READY;
  const saved = H.draft.load('signup') || {};
  const messages = { ...READY, ...(saved.messages || {}) };
  let topic = 'workshop';
  // Дату человек выбирает сам. Пока не выбрал, слева от формы стоит ближайшая
  let selected = null;

  /* Шаги. Выбор одним нажатием сразу ведёт дальше, назад можно вернуться кнопкой, строкой «Изменить» или кнопкой браузера */
  const HOURS = '18:30–21:30';
  const TOPIC_NAMES = { workshop: 'Запись на воркшоп', office: 'Воркшоп для команды', question: 'Вопрос' };
  const DETAILS_TITLES = { workshop: 'Как с\u00a0вами связаться?', office: 'Расскажите о\u00a0себе', question: 'Что хотите спросить?' };
  const stepBoxes = new Map($$('[data-step]', form).map((el) => [el.dataset.step, el]));
  const backButton = $('[data-step-back]', form);
  const pickedBox = $('[data-picked]', form);
  let step = 'topic';
  const route = () => (topic === 'workshop' ? ['topic', 'date', 'details'] : ['topic', 'details']);

  $('[data-choice-dates]', form).replaceChildren(...upcoming.map((event) => {
    const row = make('span');
    row.append(make('b', '', event.label), ` ${event.weekday}`);
    return row;
  }));
  $('[data-date-options]').replaceChildren(...upcoming.map((event) => {
    const button = make('button', 'choice');
    button.type = 'button';
    button.dataset.pickDate = event.iso;
    const text = make('span', 'choice__text');
    text.append(make('b', '', event.label), make('small', '', `${event.weekday}, ${HOURS}`));
    button.append(text);
    button.insertAdjacentHTML('beforeend', '<svg class="choice__go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>');
    return button;
  }));
  // Отметка на выбранном варианте: видно, что выбрано, когда человек вернулся на шаг
  function markChoice(button, chosen) {
    button.classList.toggle('is-chosen', chosen);
    let mark = $('.choice__mark', button);
    if (chosen && !mark) { mark = make('span', 'choice__mark', 'Выбрано'); $('.choice__text', button).append(mark); }
    if (!chosen) mark?.remove();
  }
  function drawSteps() {
    const path = route();
    const at = path.indexOf(step);
    stepBoxes.forEach((el, name) => { el.hidden = name !== step; });
    backButton.hidden = at === 0;
    $('[data-step-count]', form).textContent = `Шаг ${at + 1} из ${path.length}`;
    $('[data-step-bar]', form).replaceChildren(...path.map((name, i) => make('i', i <= at ? 'is-done' : '')));
    $('[data-details-title]', form).textContent = DETAILS_TITLES[topic];
    const rows = [];
    if (at > 0) rows.push(['topic', TOPIC_NAMES[topic], 'тему']);
    if (step === 'details' && topic === 'workshop' && selected) rows.push(['date', `${selected.label}, ${HOURS}`, 'дату']);
    pickedBox.hidden = rows.length === 0;
    pickedBox.replaceChildren(...rows.map(([name, text, what]) => {
      const row = make('li');
      const change = make('button', 'link link--strong', 'Изменить');
      change.type = 'button';
      change.append(make('span', 'sr-only', ` ${what}`));
      change.addEventListener('click', () => goTo(name));
      row.append(make('span', '', text), change);
      return row;
    }));
    $$('[data-pick-topic]', form).forEach((el) => markChoice(el, touched && el.dataset.pickTopic === topic));
    $$('[data-pick-date]', form).forEach((el) => markChoice(el, el.dataset.pickDate === selected?.iso));
  }
  // Тему отмечаем выбранной, только когда человек её действительно выбрал
  let touched = false;
  function showStep(name, { focus = true } = {}) {
    const path = route();
    const back = path.indexOf(name) < path.indexOf(step);
    step = name === 'details' && topic === 'workshop' && !selected ? 'date' : path.includes(name) ? name : 'topic';
    status.hidden = true;
    if (sentLead) closeSent();
    drawSteps();
    saveDraft();
    const box = stepBoxes.get(step);
    if (!focus) return;
    box.classList.remove('is-forward', 'is-back');
    void box.offsetWidth;
    box.classList.add(back ? 'is-back' : 'is-forward');
    $('.step__title', box).focus({ preventScroll: true });
    // Если начало формы ушло под шапку, возвращаем его на экран
    if (form.getBoundingClientRect().top < 0) form.scrollIntoView({ block: 'start', behavior: smooth() });
  }
  /* Каждый шаг это запись в истории браузера, поэтому «назад» в браузере и на телефоне возвращает на прошлый шаг */
  let sentLead = null; // Отправленная заявка и пропуск, с которым к ней можно дописать мессенджер
  let run = 0; // Номер заявки: после отправки прошлые шаги из истории браузера больше не открываем
  function goTo(name) {
    const trail = history.state?.signup === step && history.state.run === run ? history.state.trail : [];
    if (trail.at(-1) === name) { history.back(); return; }
    const from = step;
    history.replaceState({ signup: from, trail, run }, '');
    showStep(name);
    if (step !== from) history.pushState({ signup: step, trail: [...trail, from], run }, '');
  }
  window.addEventListener('popstate', (event) => { if (event.state?.signup && event.state.run === run && event.state.signup !== step) showStep(event.state.signup); });
  backButton.addEventListener('click', () => goTo(route()[route().indexOf(step) - 1]));
  $$('[data-pick-topic]', form).forEach((el) => el.addEventListener('click', () => {
    touched = true;
    setTopic(el.dataset.pickTopic);
    track('topic_select', { topic, place: 'form' });
    goTo(route()[1]);
  }));
  $$('[data-pick-date]', form).forEach((el) => el.addEventListener('click', () => { selectDate(el.dataset.pickDate); goTo('details'); }));

  function showDate(event) {
    $$('[data-date-label]').forEach((el) => { el.textContent = event.label; });
    $$('[data-date-weekday]').forEach((el) => { el.textContent = event.weekday; });
  }
  function selectDate(iso) {
    const event = upcoming.find((item) => item.iso === iso);
    if (!event) return;
    selected = event;
    showDate(event);
    drawSubmit();
  }
  function drawSubmit() {
    const labels = {
      workshop: selected ? `Записаться на\u00a0${selected.label.replace(' ', '\u00a0')}` : 'Записаться',
      office: 'Отправить заявку'
    };
    submitLabel.textContent = isChat(topic) ? (online ? 'Отправить сообщение' : 'Написать в Telegram') : labels[topic];
    note.hidden = online;
    note.textContent = 'Откроется Telegram с готовым текстом, останется нажать «Отправить».';
  }
  function setTopic(value) {
    topic = value;
    // Без обработчика человек пишет нам из своего аккаунта, поэтому контакт для сообщения не спрашиваем
    $$('[data-for]', form).forEach((el) => {
      const fits = el.dataset.for.split(' ').includes(value);
      el.hidden = !fits || ('contactField' in el.dataset && isChat(value) && !online);
    });
    $$('[data-info]').forEach((el) => { el.hidden = el.dataset.info !== value; });
    if (isChat(value)) message.value = messages[value];
    status.hidden = true;
    drawSubmit();
  }
  // Пока человек правит сообщение, кнопки мессенджеров рядом открывают чат с этим же текстом
  const chatLinks = ['telegram', 'whatsapp'].filter((channel) => site[channel]).map((channel) => ({ channel, el: $(`.ask__links [data-contact="${channel}"]`) }));
  chatLinks.forEach(({ channel, el }) => el.addEventListener('click', (event) => {
    const text = isChat(topic) ? message.value.trim() : '';
    if (!text) return;
    event.preventDefault();
    H.openChat(text, channel);
  }));

  const value = (name) => (new FormData(form).get(name) || '').trim();
  function saveDraft() {
    if (isChat(topic)) messages[topic] = message.value;
    const data = { topic, touched, step, messages, date: selected?.iso };
    ['name', 'contact', 'company', 'occupation', 'level'].forEach((name) => { data[name] = value(name); });
    H.draft.save('signup', data);
  }

  form.addEventListener('input', saveDraft);
  H.watchForm(form);

  /* Кнопки по всей странице открывают форму на том шаге, до которого человек уже дошёл своим выбором:
     дата на карточке ведёт сразу к контактам, «Записаться на воркшоп» к датам. «Записаться» в шапке ничего не меняет */
  $$('[data-topic]').forEach((a) => a.addEventListener('click', (event) => {
    if (!a.closest('.header') || a.dataset.topic !== 'workshop') {
      touched = true;
      setTopic(a.dataset.topic);
      if (a.dataset.signupDate) selectDate(a.dataset.signupDate);
      showStep(a.dataset.signupDate || topic !== 'workshop' ? 'details' : 'date', { focus: false });
    }
    // Форма появляется сразу, без прокрутки через всю страницу. На телефоне она ниже текста, поэтому ведём прямо к ней
    event.preventDefault();
    if (location.hash !== '#signup') history.pushState(null, '', '#signup');
    const target = window.matchMedia('(max-width: 960px)').matches ? form : $('#signup');
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
    $('.step__title', stepBoxes.get(step)).focus({ preventScroll: true });
    track('topic_select', { topic, place: a.closest('section')?.id || a.closest('header, section')?.className.split(' ')[0] || 'page' });
  }));

  // Возвращаем введённое и шаг, если вкладка обновилась
  ['name', 'contact', 'company', 'occupation', 'level'].forEach((name) => { if (saved[name]) form.elements[name].value = saved[name]; });
  touched = Boolean(saved.touched);
  setTopic(saved.topic in TOPIC_NAMES ? saved.topic : 'workshop');
  if (next) showDate(next);
  if (saved.date) selectDate(saved.date);
  if (!next) {
    // Все даты прошли: записывать некуда, зовём написать
    $('[data-info="workshop"] .signup__big').textContent = 'Скоро новые даты';
    $('.details').hidden = true;
    $('[data-pick-topic="workshop"]', form).remove();
    if (topic === 'workshop') { touched = false; setTopic('question'); }
  }
  showStep(saved.step || 'topic', { focus: false });

  /* Текст заявки для мессенджера, от лица человека */
  function chatText() {
    if (isChat(topic)) return message.value.trim();
    const lines = {
      workshop: () => [`Здравствуйте! Хочу записаться на воркшоп ${selected.label}.`],
      office: () => ['Здравствуйте! Хочу обсудить воркшоп для нашей команды.']
    }[topic]();
    const add = (label, name) => { const v = value(name); if (v) lines.push(`${label}: ${v}`); };
    add('Имя', 'name');
    add('Телефон', 'contact');
    if (topic === 'office') { add('Компания', 'company'); }
    if (topic === 'workshop') { add('Чем занимаюсь', 'occupation'); add('Опыт с ИИ', 'level'); }
    return lines.join('\n');
  }
  function payload() {
    const data = { topic, hp_note: value('hp_note') };
    if (isChat(topic)) return { ...data, contact: value('contact'), message: value('message') };
    const names = { workshop: ['occupation', 'level'], office: ['company'] }[topic];
    ['name', 'contact', ...names].forEach((name) => { data[name] = value(name); });
    if (topic === 'workshop') data.date = selected.iso;
    return data;
  }
  /* ---------- Экран после отправки ----------
     Заявка к этому моменту уже у нас. Человек видит, что именно пришло, и может выбрать, где ему ответить.
     Если он ничего не выберет, заявка всё равно остаётся в чате с пометкой «пока не выбрано». */
  const sentBox = $('[data-sent]', form);
  const sentAsk = $('[data-sent-ask]', sentBox);
  const sentErr = $('[data-sent-err]', sentBox);
  const chooseButton = $('[data-sent-choose]', sentBox);
  const CHANNELS = {
    telegram: { button: 'Жду ответа в\u00a0Telegram', done: 'Договорились, напишем вам в\u00a0Telegram.' },
    whatsapp: { button: 'Жду ответа в\u00a0WhatsApp', done: 'Договорились, напишем вам в\u00a0WhatsApp.' },
    call: { button: 'Жду звонка', done: 'Договорились, позвоним вам.' }
  };
  // Заголовок и конец фразы «Мы свяжемся с вами по номеру телефона …»
  const SENT = {
    workshop: ['заявка у\u00a0нас!', ', чтобы подтвердить запись и\u00a0договориться об\u00a0оплате.'],
    office: ['заявка у\u00a0нас!', ', чтобы договориться о\u00a0коротком разговоре.'],
    question: ['вопрос у\u00a0нас!', ' и\u00a0ответим на\u00a0него.']
  };
  const chosenChannel = () => $('input[name="reply"]:checked', sentBox).value;
  const drawChoose = () => { $('[data-sent-choose-label]', chooseButton).textContent = CHANNELS[chosenChannel()].button; };
  sentAsk.addEventListener('change', () => { sentErr.hidden = true; drawChoose(); });

  function openSent(data, meeting, ticket) {
    sentLead = { data, ticket };
    const [title, purpose] = SENT[data.topic];
    // Длинное имя с фамилией в заголовок не помещается, берём первое слово. Полностью оно есть в списке ниже
    const name = data.name && data.name.length > 16 ? data.name.split(' ')[0] : data.name;
    $('[data-sent-title]', sentBox).textContent = name ? `${name}, ${title}` : title[0].toUpperCase() + title.slice(1);
    $('[data-sent-lead]', sentBox).replaceChildren('Мы свяжемся с\u00a0вами по\u00a0номеру телефона ', make('b', 'nowrap', data.contact), purpose);
    const rows = [
      ['Встреча', meeting && `${meeting.label}, ${HOURS}`],
      ['Тема', data.topic === 'office' && TOPIC_NAMES.office],
      ['Имя', data.name], ['Компания', data.company], ['Занятие', data.occupation], ['Опыт с\u00a0ИИ', data.level], ['Вопрос', data.message]
    ].filter(([, text]) => text);
    $('[data-sent-list]', sentBox).replaceChildren(...rows.map(([label, text]) => {
      const row = make('div');
      row.append(make('dt', '', label), make('dd', '', text));
      return row;
    }));
    $('input[value="telegram"]', sentBox).checked = true;
    sentAsk.hidden = !ticket;
    sentErr.hidden = true;
    drawChoose();
    form.classList.add('is-sent');
    sentBox.hidden = false;
    $('[data-sent-title]', sentBox).focus({ preventScroll: true });
    form.scrollIntoView({ block: 'start', behavior: smooth() });
  }
  function closeSent() {
    sentLead = null;
    form.classList.remove('is-sent');
    sentBox.hidden = true;
  }
  function backToForm() {
    closeSent();
    showStep('topic');
  }
  $('[data-sent-again]', sentBox).addEventListener('click', backToForm);
  chooseButton.addEventListener('click', async () => {
    if (!sentLead || chooseButton.disabled) return;
    const current = sentLead;
    const channel = chosenChannel();
    chooseButton.disabled = true;
    sentErr.hidden = true;
    const result = await H.sendLead({ ...current.data, ticket: current.ticket, reply: channel });
    chooseButton.disabled = false;
    // Пока ждали ответа, человек мог уже начать новую заявку
    if (sentLead !== current) return;
    if (result !== 'ok') {
      sentErr.textContent = 'Не получилось передать ваш выбор. Сама заявка у нас, мы свяжемся с вами по этому номеру. Можно попробовать ещё раз.';
      sentErr.hidden = false;
      return;
    }
    track('reply_channel', { channel });
    backToForm();
    H.showToast(CHANNELS[channel].done);
  });

  /* После отправки форма пустая и снова на первом шаге, поэтому одну заявку дважды не отправить */
  function resetForm() {
    form.reset();
    $$('[aria-invalid]', form).forEach((el) => H.setError(el, ''));
    Object.assign(messages, READY);
    selected = null;
    touched = false;
    run += 1;
    setTopic(next ? 'workshop' : 'question');
    if (next) showDate(next);
    showStep('topic', { focus: false });
    history.replaceState({ signup: 'topic', trail: [], run }, '');
  }

  let sending = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending) return;
    status.hidden = true;
    if (!H.validateForm(form)) return;
    const lead = { topic, ...(topic === 'workshop' ? { meeting_date: selected.iso } : {}) };
    const text = chatText();

    if (!online) {
      H.openChat(text);
      track('generate_lead', { method: 'telegram', ...lead });
      H.showStatus(status, 'Остался один шаг: нажмите «Отправить» в Telegram. Пока вы этого не сделали, сообщение к нам не пришло. Если чат не открылся или удобнее WhatsApp:', { actions: H.chatActions(text) });
      return;
    }

    sending = true;
    submit.disabled = true;
    submitLabel.textContent = 'Отправляем';
    const data = payload();
    const meeting = topic === 'workshop' ? selected : null;
    let ticket;
    const result = await H.sendLead({ ...data, ask: true }, (reply) => { ticket = reply.ticket; });
    sending = false;
    submit.disabled = false;
    drawSubmit();
    if (result === 'ok') {
      track('generate_lead', { method: 'form', ...lead });
      resetForm();
      openSent(data, meeting, ticket);
    } else {
      H.showStatus(status, result === 'refused'
        ? 'Не получилось отправить отсюда, к нам ничего не пришло. Всё, что вы написали, сохранилось. Отправьте этот же текст в чат:'
        : 'Не получилось подтвердить, что заявка дошла до нас. Всё, что вы написали, сохранилось. Отправьте этот же текст в чат, чтобы он точно пришёл:', { actions: H.chatActions(text) });
    }
  });
})();
