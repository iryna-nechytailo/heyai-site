(() => {
  const site = window.SITE || {};
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* Короткое сообщение внизу экрана */
  const toast = $('[data-toast]');
  let toastTimer;
  function showToast(text) {
    toast.textContent = text;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 4500);
  }

  /* Google Analytics 4. Загружаем, только если в config.js есть идентификатор и сайт открыт на heyai.run.
     На локальной копии события только пишем в консоль, чтобы не смешивать свои проверки с посетителями.
     Личные данные из формы (имя, контакт, ответы) не отправляем никогда. */
  const isLive = /(^|\.)heyai\.run$/.test(location.hostname);
  const gaId = (site.ga4 || '').trim();
  if (gaId && isLive) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', gaId);
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
    document.head.append(tag);
  }
  function track(name, params = {}) {
    if (gaId && isLive && window.gtag) window.gtag('event', name, params);
    else console.info('[analytics]', name, params);
  }

  /* Ссылки на Telegram, WhatsApp и Instagram из config.js. Кнопку без ссылки не показываем */
  $$('[data-contact]').forEach((el) => {
    const url = site[el.dataset.contact];
    el.hidden = !url;
    if (!url) return;
    el.href = url;
    el.target = '_blank';
    el.rel = 'noopener';
    el.addEventListener('click', () => track('contact_click', { channel: el.dataset.contact, place: el.closest('header') ? 'menu' : el.closest('footer') ? 'footer' : 'signup' }));
  });

  /* Портреты из config.js. Пока пути нет, остаётся фигура с буквой */
  $$('[data-photo]').forEach((slot) => {
    const src = (site.photos || {})[slot.dataset.photo];
    if (!src) return;
    const img = new Image();
    img.alt = slot.dataset.alt;
    img.onload = () => slot.replaceChildren(img);
    img.src = src;
  });

  /* Меню на телефоне */
  const toggle = $('.nav__toggle');
  const nav = $('.nav');
  function setMenu(open) {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
  $('.nav__links').addEventListener('click', (event) => { if (event.target.closest('a')) setMenu(false); });
  document.addEventListener('click', (event) => { if (!nav.contains(event.target)) setMenu(false); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
  });

  /* Логотип ведёт наверх без «#top» в адресе. Если страницу открыли по ссылке с #top, тоже убираем его */
  const cleanUrl = () => history.replaceState(null, '', location.pathname + location.search);
  if (location.hash === '#top') cleanUrl();
  $$('a[href="#top"]').forEach((a) => a.addEventListener('click', (event) => {
    event.preventDefault();
    setMenu(false);
    window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    if (location.hash) cleanUrl();
  }));

  /* Текущий раздел в меню */
  const links = new Map($$('.nav__links > a[href^="#"]').map((a) => [a.hash.slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const link = links.get(entry.target.id);
      if (entry.isIntersecting) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }, { rootMargin: '-45% 0px -54% 0px' });
  links.forEach((_, id) => spy.observe(document.getElementById(id)));

  /* Логотип. Фигуры, цвета и движение один в один из src/App.tsx (слой Figma 75:4320), изменён только ритм смены.
     Состояние общее: логотипы, фигуры в двух заголовках и кнопка формы всегда показывают один и тот же вариант.
     Эти же фигуры и цвета использует блок с тезисами. */
  const modes = [
    { label: 'for business', color: '#AF39FD', points: [[12, 2], [19, 5], [22, 12], [19, 19], [12, 22], [5, 19], [2, 12], [5, 5]] },
    { label: 'for work', color: '#F96800', points: [[3, 3], [12, 3], [21, 3], [21, 12], [21, 21], [12, 21], [3, 21], [3, 12]] },
    { label: 'for life', color: '#1F87FC', points: [[4, 3], [12, 7], [20, 11], [20, 13], [12, 17], [4, 21], [4, 12], [4, 8]] }
  ];
  const REPEAT_DELAY = 2600;
  const MORPH_TIME = 400;
  const PHRASE_TIME = 440;
  // В исходнике фигура подпрыгивает на 8px при логотипе 556px. Здесь прыжок задан в процентах от её размера
  const LIFT_PERCENT = (-8 / (556 * 0.0428)) * 100;

  const logos = $$('[data-logo]').map((el) => ({ el, phrases: $('.phrase-window', el) }));
  const modeShapes = $$('.mode-shape, [data-follow-mode]').map((svg) => ({ svg, path: $('path', svg) }));
  // Кнопка формы берёт цвет по номеру варианта, сами цвета описаны в styles.css
  const modeColored = $$('[data-mode-color]');

  const toPath = (points) => `${points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ')} Z`;
  const hexToRgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const interpolateColor = (from, to, progress) => {
    const end = hexToRgb(to);
    return `rgb(${hexToRgb(from).map((c, i) => Math.round(c + (end[i] - c) * progress)).join(' ')})`;
  };
  const interpolatePoints = (from, to, progress) => from.map(([x, y], i) => [
    x + (to[i][0] - x) * progress,
    y + (to[i][1] - y) * progress
  ]);
  const easeInOut = (v) => (v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2);

  let modeIndex = 0;
  let morphFrame = null;
  let phraseTimer = null;
  let repeatingCycle;

  function setLogoShape(d, color, lift) {
    modeShapes.forEach(({ svg, path }) => {
      path.setAttribute('d', d);
      path.setAttribute('fill', color);
      svg.style.transform = `translateY(${lift * LIFT_PERCENT}%)`;
    });
  }
  function makePhrase(mode, className) {
    const span = document.createElement('span');
    span.className = className;
    span.style.color = mode.color;
    span.textContent = mode.label;
    return span;
  }

  function advanceLogo() {
    const from = modes[modeIndex];
    modeIndex = (modeIndex + 1) % modes.length;
    const next = modes[modeIndex];

    cancelAnimationFrame(morphFrame);
    clearTimeout(phraseTimer);
    modeColored.forEach((el) => { el.dataset.mode = modeIndex; });
    logos.forEach(({ el }) => {
      if ('logoLabel' in el.dataset) el.setAttribute('aria-label', `heyai.run, AI School ${next.label}. Показать следующий вариант`);
    });

    if (reduceMotion.matches) {
      setLogoShape(toPath(next.points), next.color, 0);
      logos.forEach(({ phrases }) => phrases.replaceChildren(makePhrase(next, 'phrase')));
      return;
    }

    logos.forEach(({ phrases }) => {
      phrases.replaceChildren(makePhrase(from, 'phrase phrase-out'), makePhrase(next, 'phrase phrase-in'));
    });

    const startedAt = performance.now();
    const animate = (now) => {
      // Время кадра бывает чуть раньше startedAt, поэтому прогресс не опускаем ниже нуля
      const raw = Math.max(0, Math.min((now - startedAt) / MORPH_TIME, 1));
      const progress = easeInOut(raw);
      setLogoShape(
        toPath(interpolatePoints(from.points, next.points, progress)),
        interpolateColor(from.color, next.color, progress),
        Math.sin(raw * Math.PI)
      );
      if (raw < 1) morphFrame = requestAnimationFrame(animate);
    };
    morphFrame = requestAnimationFrame(animate);

    phraseTimer = setTimeout(() => {
      logos.forEach(({ phrases }) => phrases.replaceChildren(makePhrase(next, 'phrase')));
    }, PHRASE_TIME);
  }

  // Смена каждые 2600 мс, клик запускает отсчёт заново. В исходнике был ещё отдельный таймер на 2200 мс,
  // из-за него один вариант мелькал на 0,4 с, поэтому ритм выровнен
  function startLogoCycle() {
    clearInterval(repeatingCycle);
    repeatingCycle = setInterval(advanceLogo, REPEAT_DELAY);
  }
  logos.forEach(({ el }) => el.addEventListener('click', () => {
    startLogoCycle();
    advanceLogo();
  }));
  startLogoCycle();

  /* Три тезиса. Большая фигура проходит те же три формы, что и в логотипе, и так же подпрыгивает.
     Слова проявляются вместе с прокруткой. */
  const section = $('.principles');
  const stage = $('.principles__stage');
  const bigShape = $('.principles__shape');
  const bigPath = $('path', bigShape);
  const items = $$('.principle').map((el) => {
    const heading = $('h3', el);
    const text = heading.textContent;
    const full = document.createElement('span');
    full.className = 'sr-only';
    full.textContent = text;
    const visual = document.createElement('span');
    visual.setAttribute('aria-hidden', 'true');
    const words = text.split(' ').map((word, i) => {
      const span = document.createElement('span');
      span.textContent = word;
      if (i) visual.append(' ');
      visual.append(span);
      return span;
    });
    heading.replaceChildren(full, visual);
    return { el, words };
  });

  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

  function drawBigShape(position) {
    const from = Math.min(Math.floor(position), modes.length - 1);
    const to = Math.min(from + 1, modes.length - 1);
    const t = position - from;
    bigPath.setAttribute('d', toPath(interpolatePoints(modes[from].points, modes[to].points, t)));
    bigPath.setAttribute('fill', interpolateColor(modes[from].color, modes[to].color, t));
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
      // Первый тезис проявляется ещё на подходе, чтобы по ссылке из меню он был уже читаемым
      const start = i === 0 ? -view * 0.7 : i * part;
      const end = i === 0 ? -view * 0.15 : start + part * 0.35;
      const lit = clamp((scrolled - start) / (end - start)) * words.length;
      words.forEach((word, w) => { word.style.opacity = (0.3 + 0.7 * clamp(lit - w)).toFixed(3); });
    });

    // Фигура меняется вокруг границы между тезисами
    const raw = scrolled / part;
    let position = 0;
    for (let edge = 1; edge < items.length; edge++) position += easeInOut(clamp((raw - (edge - 0.2)) / 0.4));
    drawBigShape(position);
  }

  let frame = 0;
  const requestDraw = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (section.classList.contains('is-pinned')) drawPrinciples();
    });
  };
  let near = false;
  new IntersectionObserver(([entry]) => {
    near = entry.isIntersecting;
    if (near) requestDraw();
  }, { rootMargin: '20% 0px' }).observe(section);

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

  /* Даты встреч. У каждой даты своя карточка в index.html (data-date в виде ГГГГ-ММ-ДД).
     Встреча прошла, если по Кишинёву уже позже её окончания (eventEnd в config.js): карточка сворачивается
     в серую полосу со штампом «Прошла» и благодарностью. Из прошедших остаётся только последняя, в форме их нет.
     Выбранная дата общая для заголовка и подробностей в блоке записи, формы и сообщения в Telegram. */
  const eventEnd = site.eventEnd || '21:30';
  // Сейчас по Кишинёву в виде «2026-12-10 20:15», так сравнение не зависит от часового пояса посетителя
  const nowInChisinau = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Chisinau', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
  }).format(new Date()).replace('T', ' ');

  const meetings = site.meetings || {};
  const skip = new Set(meetings.skip || []);
  const isPast = (iso) => `${iso} ${eventEnd}` <= nowInChisinau;
  const eventsBox = $('.events');

  // Встречи, которых не будет, убираем вместе с карточкой
  $$('.event[data-date]', eventsBox).forEach((card) => { if (skip.has(card.dataset.date)) card.remove(); });

  /* Каждый вторник после последней карточки добавляем новую, пока впереди не наберётся meetings.upcoming встреч.
     Образец берём из последней будущей карточки в разметке, цвета идут по кругу: фиолетовая, оранжевая, синяя. */
  const template = $$('.event[data-date]:not(.is-past)', eventsBox).at(-1);
  if (meetings.weekly !== false && template) {
    const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    const COLORS = ['purple', 'orange', 'blue'];
    const sample = template.cloneNode(true);
    const cards = $$('.event[data-date]', eventsBox);
    const WEEK = 7 * 864e5;
    const colorOf = (card) => COLORS.indexOf(card.className.match(/event--(purple|orange|blue)/)?.[1]);
    const toDay = (iso) => new Date(`${iso}T00:00:00Z`);
    const today = toDay(nowInChisinau.slice(0, 10));
    const last = toDay(cards.map((card) => card.dataset.date).sort().at(-1));
    // Цвет зависит только от числа недель после последней карточки, поэтому у каждой даты он постоянный
    const lastColor = Math.max(0, colorOf(cards.findLast((card) => colorOf(card) >= 0) || template));
    function makeCard(day) {
      const iso = day.toISOString().slice(0, 10);
      const label = `${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
      const card = sample.cloneNode(true);
      card.className = `event event--${COLORS[(lastColor + Math.round((day - last) / WEEK)) % COLORS.length]}`;
      card.dataset.date = iso;
      card.setAttribute('aria-label', `Встреча ${label}`);
      $('.event__date', card).textContent = label;
      $('[data-weekday]', card).textContent = 'вторник';
      const cta = $('[data-signup-date]', card);
      cta.dataset.signupDate = iso;
      cta.lastChild.textContent = `Записаться на ${label}`;
      return card;
    }
    // Если последняя карточка давно прошла, начинаем с прошлой недели: так найдём и последний прошедший вторник
    const day = new Date(Math.max(last, today - 8 * 864e5));
    let ahead = cards.filter((card) => !isPast(card.dataset.date)).length;
    let lastPastDay = null;
    for (let guard = 0; ahead < (meetings.upcoming || 3) && guard < 60; guard++) {
      do day.setUTCDate(day.getUTCDate() + 1); while (day.getUTCDay() !== 2);
      const iso = day.toISOString().slice(0, 10);
      if (skip.has(iso)) continue;
      // Прошедший автоматический вторник нужен только для серой полосы, оставляем самый поздний
      if (isPast(iso)) { lastPastDay = new Date(day); continue; }
      if (lastPastDay) { eventsBox.append(makeCard(lastPastDay)); lastPastDay = null; }
      eventsBox.append(makeCard(day));
      ahead++;
    }
  }

  const events = $$('.event[data-date]').map((card) => ({
    card,
    iso: card.dataset.date,
    label: $('.event__date', card).textContent.trim(),
    weekday: $('[data-weekday]', card)?.textContent.trim() || '',
    past: isPast(card.dataset.date)
  }));

  // Прошедшая карточка сворачивается в серую полосу: дата, благодарность и штамп
  function markPast(event) {
    const { card } = event;
    if (card.classList.contains('is-past')) return;
    card.className = 'event event--past is-past';
    card.setAttribute('aria-label', `Встреча ${event.label}, прошла`);
    const done = Object.assign(document.createElement('p'), { className: 'event__done', textContent: 'Встреча прошла. Спасибо всем, кто пришёл' });
    const stamp = Object.assign(document.createElement('p'), { className: 'event__stamp', textContent: 'Прошла' });
    card.replaceChildren($('.event__date', card), done, stamp);
  }
  // Серой полосой показываем одну прошедшую встречу: выбранную в meetings.lastPast, иначе последнюю
  const pastEvents = events.filter((event) => event.past);
  const shownPast = pastEvents.find((event) => event.iso === meetings.lastPast) || pastEvents.at(-1);
  pastEvents.forEach((event) => {
    markPast(event);
    event.card.hidden = event !== shownPast;
  });

  const upcoming = events.filter((event) => !event.past);
  if (upcoming[0]) $('.event__kind', upcoming[0].card).textContent = 'Ближайшая встреча';

  // В форме только будущие даты
  const optionsBox = $('[data-date-options]');
  optionsBox.replaceChildren(...upcoming.map((event) => {
    const option = document.createElement('label');
    option.className = 'date-option';
    option.innerHTML = `<input type="radio" name="date" value="${event.iso}"><span><b>${event.label}</b> ${event.weekday}</span>`;
    $('input', option).addEventListener('change', () => selectDate(event.iso));
    return option;
  }));

  let selected = null;
  function selectDate(iso) {
    const event = upcoming.find((item) => item.iso === iso);
    if (!event) return;
    selected = event;
    $$('[data-date-label]').forEach((el) => { el.textContent = event.label; });
    $$('[data-date-weekday]').forEach((el) => { el.textContent = event.weekday; });
    $$('input[name="date"]', optionsBox).forEach((input) => { input.checked = input.value === iso; });
    $('#f-date-err').hidden = true;
  }
  // Кнопка «Записаться на…» в карточке сразу выбирает эту дату в форме
  $$('[data-signup-date]').forEach((button) => button.addEventListener('click', () => selectDate(button.dataset.signupDate)));

  if (upcoming[0]) selectDate(upcoming[0].iso);
  else {
    // Все даты прошли: зовём дождаться новых
    $('#signup-title').textContent = 'Скоро новые даты';
    $$('[data-date-label]').forEach((el) => { el.textContent = 'новые даты'; });
  }

  /* Форма записи. Поля: date, name, contact, occupation, level (опыт с ИИ) */
  const form = $('#signup-form');
  const status = $('#form-status');
  const submit = $('button[type="submit"]', form);
  // Внутри подписи кнопки есть дата, поэтому сохраняем разметку, а не только текст
  const submitLabel = submit.innerHTML;
  const required = $$('[required]', form);

  function validate(field) {
    const error = document.getElementById(`${field.id}-err`);
    const ok = field.value.trim() !== '';
    error.hidden = ok;
    error.textContent = ok ? '' : field.dataset.error;
    if (ok) field.removeAttribute('aria-invalid');
    else field.setAttribute('aria-invalid', 'true');
    return ok;
  }
  function showStatus(...content) {
    status.replaceChildren(...content);
    status.hidden = false;
    status.focus();
  }

  /* Запись через Telegram: открываем чат с готовым текстом. Отправляет его сам человек,
     поэтому не пишем, что заявка отправлена. Если чат не открылся или пришёл пустым, есть ссылка и копирование. */
  function signUpInTelegram() {
    const data = new FormData(form);
    const value = (name) => (data.get(name) || '').trim();
    const lines = [
      `Здравствуйте! Хочу записаться на встречу ${selected.label}.`,
      `Имя: ${value('name')}`,
      `Контакт: ${value('contact')}`,
      `Чем занимаюсь: ${value('occupation')}`,
      `Опыт с ИИ: ${value('level')}`
    ];
    const message = lines.join('\n');
    const chatUrl = (base) => `${base}?text=${encodeURIComponent(message)}`;
    const chatLink = (base, label) => {
      const link = document.createElement('a');
      link.className = 'link';
      link.href = chatUrl(base);
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = label;
      link.addEventListener('click', () => track('contact_click', { channel: label.includes('WhatsApp') ? 'whatsapp' : 'telegram', place: 'form_fallback' }));
      return link;
    };

    const copy = document.createElement('button');
    copy.className = 'link form__copy';
    copy.type = 'button';
    copy.textContent = 'Скопировать заявку';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(message);
        showToast('Заявка скопирована. Вставьте её в чат с нами.');
      } catch {
        showToast('Не получилось скопировать. Откройте чат и напишите нам своими словами.');
      }
    });

    const actions = document.createElement('span');
    actions.className = 'form__actions';
    actions.append(chatLink(site.telegram, 'Открыть Telegram'));
    if (site.whatsapp) actions.append(chatLink(site.whatsapp, 'Открыть WhatsApp'));
    actions.append(copy);

    window.open(chatUrl(site.telegram), '_blank', 'noopener');
    const other = site.whatsapp ? 'Если чат не открылся или вам удобнее WhatsApp:' : 'Если чат не открылся или сообщение пустое:';
    showStatus(`Остался один шаг: отправьте готовое сообщение. Мы ответим и подтвердим запись. ${other}`, actions);
  }

  required.forEach((field) => {
    field.addEventListener('input', () => { if (field.hasAttribute('aria-invalid')) validate(field); });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    status.hidden = true;
    const invalid = required.filter((field) => !validate(field));
    const dateErr = $('#f-date-err');
    const dateOk = Boolean(selected);
    dateErr.hidden = dateOk;
    dateErr.textContent = dateOk ? '' : 'Свободных дат пока нет. Напишите нам, и мы сообщим о новых встречах.';
    if (!dateOk) { $('input[name="date"]', form)?.focus(); return; }
    if (invalid.length) { invalid[0].focus(); return; }

    if (!site.formEndpoint) {
      if (site.telegram) {
        signUpInTelegram();
        track('generate_lead', { method: 'telegram', meeting_date: selected.iso });
      }
      else showStatus('Онлайн-запись пока закрыта. Заявка не отправлена.');
      return;
    }

    submit.disabled = true;
    submit.textContent = 'Отправляем заявку';
    try {
      const response = await fetch(site.formEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form)))
      });
      if (!response.ok) throw new Error(String(response.status));
      track('generate_lead', { method: 'form', meeting_date: selected.iso });
      form.reset();
      showStatus('Заявка отправлена. Мы напишем вам, чтобы подтвердить запись.');
    } catch {
      showStatus('Заявка не отправилась. Проверьте интернет и попробуйте ещё раз или напишите нам в Telegram или WhatsApp.');
    } finally {
      submit.disabled = false;
      submit.innerHTML = submitLabel;
      if (selected) $$('[data-date-label]', submit).forEach((el) => { el.textContent = selected.label; });
    }
  });
})();
