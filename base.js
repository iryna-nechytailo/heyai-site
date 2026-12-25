/* heyai.run, общая основа для всех страниц: аналитика, контакты из config.js, меню, логотип, поля формы, отправка заявок.
   Подключается после config.js и до скрипта страницы. Страницы берут отсюда функции через window.HeyAI. */
window.HeyAI = (() => {
  const site = window.SITE || {};
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isLive = /(^|\.)heyai\.run$/.test(location.hostname);
  // Служебные пометки видны только на своём компьютере. ?live=1 показывает страницу так, как она выглядит на heyai.run
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && !new URLSearchParams(location.search).has('live');

  /* Короткое сообщение внизу экрана */
  const toast = $('[data-toast]');
  let toastTimer;
  function showToast(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 4500);
  }

  /* Google Analytics 4. Загружаем, только если в config.js есть идентификатор и сайт открыт на heyai.run.
     На локальной копии события пишем в консоль. Имена, контакты и тексты не отправляем никогда. */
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

  /* Контакты из config.js: telegram, whatsapp, instagram, phone, email. Ссылку без значения не показываем */
  const contactUrl = {
    phone: (value) => `tel:${value.replace(/[^\d+]/g, '')}`,
    email: (value) => `mailto:${value}`
  };
  $$('[data-contact]').forEach((el) => {
    const channel = el.dataset.contact;
    const value = (site[channel] || '').trim();
    el.hidden = !value;
    if (!value) return;
    el.href = contactUrl[channel] ? contactUrl[channel](value) : value;
    if (!contactUrl[channel]) { el.target = '_blank'; el.rel = 'noopener'; }
    const label = $('[data-contact-value]', el);
    if (label) label.textContent = value;
    el.addEventListener('click', () => track('contact_click', {
      channel, place: el.dataset.place || (el.closest('header') ? 'menu' : el.closest('footer') ? 'footer' : 'signup')
    }));
  });
  $$('[data-local-only]').forEach((el) => { el.hidden = !isLocal; });

  /* Меню на телефоне */
  const nav = $('.nav');
  const toggle = $('.nav__toggle');
  function setMenu(open) {
    if (!toggle) return;
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  }
  if (toggle) {
    toggle.addEventListener('click', (event) => {
      const open = !nav.classList.contains('is-open');
      setMenu(open);
      // detail равен 0, когда кнопку нажали с клавиатуры: ведём сразу к первому пункту
      if (open && event.detail === 0) $('.nav__links a').focus();
    });
    $('.nav__links').addEventListener('click', (event) => { if (event.target.closest('a')) setMenu(false); });
    document.addEventListener('click', (event) => { if (!nav.contains(event.target)) setMenu(false); });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
    });
    nav.addEventListener('focusout', (event) => { if (event.relatedTarget && !nav.contains(event.relatedTarget)) setMenu(false); });
  }

  /* Логотип. Фигуры, цвета и движение из слоя Figma 75:4320. Состояние общее: логотипы и точки в заголовках
     всегда показывают один и тот же вариант. */
  const modes = [
    { label: 'for business', color: '#AF39FD', points: [[12, 2], [19, 5], [22, 12], [19, 19], [12, 22], [5, 19], [2, 12], [5, 5]] },
    { label: 'for work', color: '#F96800', points: [[3, 3], [12, 3], [21, 3], [21, 12], [21, 21], [12, 21], [3, 21], [3, 12]] },
    { label: 'for life', color: '#1F87FC', points: [[4, 3], [12, 7], [20, 11], [20, 13], [12, 17], [4, 21], [4, 12], [4, 8]] }
  ];
  const REPEAT_DELAY = 2600;
  const MORPH_TIME = 400;
  const PHRASE_TIME = 440;
  // В исходнике фигура подпрыгивает на 8px при логотипе 556px. Здесь прыжок в процентах от её размера
  const LIFT_PERCENT = (-8 / (556 * 0.0428)) * 100;

  const logos = $$('[data-logo]').map((el) => ({ el, phrases: $('.phrase-window', el) }));
  const modeShapes = $$('.mode-shape, [data-follow-mode]').map((svg) => ({ svg, path: $('path', svg) }));

  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const toPath = (points) => `${points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ')} Z`;
  const hexToRgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const mixColor = (from, to, progress) => {
    const end = hexToRgb(to);
    return `rgb(${hexToRgb(from).map((c, i) => Math.round(c + (end[i] - c) * progress)).join(' ')})`;
  };
  const mixPoints = (from, to, progress) => from.map(([x, y], i) => [x + (to[i][0] - x) * progress, y + (to[i][1] - y) * progress]);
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
    logos.forEach(({ el }) => {
      if ('logoLabel' in el.dataset) el.setAttribute('aria-label', `heyai.run, AI School ${next.label}. Показать следующий вариант`);
    });

    if (reduceMotion.matches) {
      setLogoShape(toPath(next.points), next.color, 0);
      logos.forEach(({ phrases }) => phrases.replaceChildren(makePhrase(next, 'phrase')));
      return;
    }
    logos.forEach(({ phrases }) => phrases.replaceChildren(makePhrase(from, 'phrase phrase-out'), makePhrase(next, 'phrase phrase-in')));

    const startedAt = performance.now();
    const animate = (now) => {
      // Время кадра бывает чуть раньше startedAt, поэтому прогресс не опускаем ниже нуля
      const raw = clamp((now - startedAt) / MORPH_TIME);
      const progress = easeInOut(raw);
      setLogoShape(toPath(mixPoints(from.points, next.points, progress)), mixColor(from.color, next.color, progress), Math.sin(raw * Math.PI));
      if (raw < 1) morphFrame = requestAnimationFrame(animate);
    };
    morphFrame = requestAnimationFrame(animate);
    phraseTimer = setTimeout(() => logos.forEach(({ phrases }) => phrases.replaceChildren(makePhrase(next, 'phrase'))), PHRASE_TIME);
  }
  function startLogoCycle() {
    clearInterval(repeatingCycle);
    repeatingCycle = setInterval(() => { if (!document.hidden) advanceLogo(); }, REPEAT_DELAY);
  }
  // В шапке логотип это ссылка на главную, он не должен менять вид под пальцем. Кнопка в подвале показывает следующий вариант
  logos.forEach(({ el }) => { if (el.tagName === 'BUTTON') el.addEventListener('click', () => { startLogoCycle(); advanceLogo(); }); });
  if (logos.length) startLogoCycle();

  /* ---------- Поля формы ----------
     Обязательное поле: атрибут required и data-error с подсказкой, рядом элемент с id «<id поля>-err».
     Группа вариантов: <fieldset class="field" id="..." data-required data-error="...">, рядом «<id>-err». */
  function setError(field, text) {
    const error = document.getElementById(`${field.id}-err`);
    if (error) { error.hidden = !text; error.textContent = text; }
    if (field.tagName === 'FIELDSET') {
      field.setAttribute('role', 'radiogroup');
      field.toggleAttribute('data-invalid', Boolean(text));
      field.setAttribute('aria-invalid', String(Boolean(text)));
      if (text) field.setAttribute('aria-describedby', `${field.id}-err`);
      else field.removeAttribute('aria-describedby');
    } else if (text) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  }
  function validate(field) {
    const ok = field.tagName === 'FIELDSET' ? Boolean($('input:checked', field)) : field.value.trim() !== '';
    // В номере только цифры и знаки + ( ) - . и от 8 до 15 цифр, как в международных номерах
    if (ok && field.type === 'tel') {
      const digits = field.value.replace(/\D/g, '').length;
      const good = /^[+\d\s().-]+$/.test(field.value.trim()) && digits >= 8 && digits <= 15;
      setError(field, good ? '' : 'Проверьте номер: нужны только цифры, вместе с кодом страны.');
      return good;
    }
    setError(field, ok ? '' : field.dataset.error);
    return ok;
  }
  /* Проверяет видимые обязательные поля, ставит фокус на первое пустое. Возвращает true, если всё заполнено */
  function validateForm(form) {
    const fields = $$('[required], fieldset[data-required]', form).filter((el) => el.offsetParent !== null);
    const invalid = fields.filter((field) => !validate(field));
    if (invalid[0]) (invalid[0].tagName === 'FIELDSET' ? $('input', invalid[0]) : invalid[0])?.focus();
    return invalid.length === 0;
  }
  /* Ошибка исчезает, как только человек исправил поле */
  function watchForm(form) {
    const recheck = (event) => {
      const field = event.target;
      if (field.hasAttribute?.('aria-invalid')) validate(field);
      const group = field.closest?.('fieldset[data-invalid]');
      if (group) validate(group);
    };
    form.addEventListener('input', recheck);
    form.addEventListener('change', recheck);
  }

  /* Черновик: введённое переживает переход в Telegram и случайное обновление страницы.
     Хранится только в этой вкладке браузера и пропадает, когда её закрыли. */
  const draft = {
    save(key, data) { try { sessionStorage.setItem(`heyai:${key}`, JSON.stringify(data)); } catch { /* хранилище закрыто, это не мешает */ } },
    load(key) { try { return JSON.parse(sessionStorage.getItem(`heyai:${key}`)) || null; } catch { return null; } },
    clear(key) { try { sessionStorage.removeItem(`heyai:${key}`); } catch { /* не страшно */ } }
  };

  /* ---------- Заявки ----------
     С адресом в formEndpoint заявка уходит на сервер. Без адреса или при сбое человек сам отправляет
     готовое сообщение в Telegram или WhatsApp, поэтому никогда не пишем «отправлено», пока сервер не ответил. */
  const endpoint = (site.formEndpoint || '').trim();
  const chatUrl = (channel, message) => `${site[channel]}?text=${encodeURIComponent(message)}`;

  /* onReply получает ответ сервера, если заявка принята. */
  /* Отправляет заявку. 'ok': сервер принял, 'refused': точно не принял, 'unknown': ответа нет, заявка могла и дойти */
  async function sendLead(data, onReply) {
    if (!endpoint) return 'refused';
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 12000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
        signal: abort.signal
      });
      if (response.ok && onReply) onReply(await response.json().catch(() => ({})));
      return response.ok ? 'ok' : 'refused';
    } catch {
      return 'unknown';
    } finally {
      clearTimeout(timer);
    }
  }
  /* Открывает чат с готовым текстом. Вызывать прямо в обработчике нажатия, иначе браузер заблокирует окно.
     Текст не пишем в href ссылок: Google Analytics сам записывает адреса внешних ссылок, на которые нажали */
  function openChat(message, channel = 'telegram') { window.open(chatUrl(channel, message), '_blank', 'noopener'); }

  /* Ссылки «Открыть Telegram», «Открыть WhatsApp» и «Скопировать текст». onOpen вызывается при переходе в любой чат */
  function chatActions(message, { place = 'form_fallback', onOpen } = {}) {
    const box = document.createElement('span');
    box.className = 'chat-actions';
    [['telegram', 'Открыть Telegram'], ['whatsapp', 'Открыть WhatsApp']].forEach(([channel, label]) => {
      if (!site[channel]) return;
      const link = Object.assign(document.createElement('a'), { className: 'link link--strong', href: site[channel], target: '_blank', rel: 'noopener', textContent: label });
      link.addEventListener('click', (event) => { event.preventDefault(); openChat(message, channel); track('contact_click', { channel, place }); onOpen?.(channel); });
      box.append(link);
    });
    const copy = Object.assign(document.createElement('button'), { className: 'link link--strong', type: 'button', textContent: 'Скопировать текст' });
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(message);
        showToast('Текст скопирован. Вставьте его в чат с нами.');
      } catch {
        showToast('Не получилось скопировать. Откройте чат и напишите нам своими словами.');
      }
    });
    box.append(copy);
    return box;
  }
  /* Показывает результат под формой и переводит на него фокус. kind: '' или 'ok' */
  function showStatus(box, text, { actions, kind = '', quiet = false } = {}) {
    box.className = `form__status${kind ? ` form__status--${kind}` : ''}`;
    box.replaceChildren(text, ...(actions ? [actions] : []));
    box.hidden = false;
    if (quiet) return;
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'nearest', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  }

  return {
    site, $, $$, isLive, isLocal, reduceMotion, track, showToast, setMenu,
    modes, clamp, toPath, mixPoints, mixColor, easeInOut,
    setError, validate, validateForm, watchForm, draft,
    endpoint, sendLead, openChat, chatUrl, chatActions, showStatus
  };
})();
