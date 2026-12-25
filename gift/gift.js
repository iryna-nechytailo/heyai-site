/* Страница подарка: собираем открытку, отправляем заявку и сохраняем файлы.
   Текст поздравления никуда не отправляем: ни в заявке, ни в аналитике. */
(() => {
  const { site, $, $$, track, showToast, reduceMotion, validateForm, watchForm, setError, draft } = window.HeyAI;
  const card = window.GiftCard;
  const form = $('#gift-form');
  const field = (name) => form.elements[name];
  const canvas = $('[data-canvas]');
  const preview = $('[data-preview]');
  const mini = $('[data-mini]');
  const miniCanvas = $('[data-mini-canvas]');
  const LIMIT = 280;
  const oneColumn = window.matchMedia('(max-width: 960px)');
  const WORKSHOP = 'на воркшоп heyai.run';

  /* ---------- Состояние ---------- */
  // Без похожих знаков: нет 0 и O, 1, I и L, 2 и Z, 5 и S, 8 и B
  function makeNumber() {
    const signs = '34679ACDEFGHJKMNPQRTUVWXY';
    let result = '';
    while (result.length < 4) {
      const [byte] = crypto.getRandomValues(new Uint8Array(1));
      // Хвост диапазона отбрасываем, чтобы все знаки выпадали одинаково часто
      if (byte < 256 - (256 % signs.length)) result += signs[byte % signs.length];
    }
    return `HAI-${result}`;
  }
  const saved = draft.load('gift') || {};
  const state = {
    design: card.designs.some((item) => item.id === saved.design) ? saved.design : card.designs[0].id,
    type: card.texts.some((item) => item.id === saved.type) ? saved.type : card.texts[0].id,
    // Правки храним отдельно для каждого варианта, чтобы переключение ничего не стирало
    texts: { ...Object.fromEntries(card.texts.map(({ id, text }) => [id, text])), ...saved.texts },
    to: saved.to || '', from: saved.from || '', name: saved.name || '', contact: saved.contact || '',
    number: saved.number || makeNumber(),
    // new: заявки ещё нет, sent: сервер принял, chat: человек перешёл в чат с готовым сообщением
    lead: ['sent', 'chat'].includes(saved.lead) ? saved.lead : 'new'
  };
  const save = () => draft.save('gift', state);
  const cardState = () => ({ design: state.design, to: state.to, from: state.from, text: state.texts[state.type], number: state.number });

  /* ---------- Просмотр ---------- */
  let assembling = false;
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 3);
  function draw(progress = 1) {
    const width = canvas.clientWidth;
    if (width) card.draw(canvas, { ...cardState(), width: width * pixelRatio(), progress });
  }
  /* Много коротких строк могут не поместиться. Говорим об этом сразу и не даём сохранить обрезанный текст */
  const TOO_LONG = 'Весь текст не помещается на открытку. Уберите несколько строк или выберите другое оформление.';
  let tooLong = false;
  function checkFit() {
    const fits = card.fits(cardState());
    if (!fits) setError($('#g-text'), TOO_LONG);
    else if (tooLong) setError($('#g-text'), '');
    tooLong = !fits;
    return fits;
  }
  const ready = () => {
    if (!validateForm(form)) return false;
    if (checkFit()) return true;
    $('#g-text').focus();
    return false;
  };
  let frame = 0;
  function refresh() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!assembling) draw();
      checkFit();
      card.draw(miniCanvas, { ...cardState(), width: 68 * pixelRatio() });
      const { name } = card.designs.find((item) => item.id === state.design);
      canvas.setAttribute('aria-label', `Открытка-сертификат ${WORKSHOP}, оформление «${name}». Кому: ${state.to || 'не указано'}. ${state.texts[state.type]} От кого: ${state.from || 'не указано'}. Номер ${state.number}.`);
    });
  }
  /* Сначала рисуем сразу, потом ещё раз, когда придут буквы, которых раньше не было (например, румынские) */
  let loadTurn = 0;
  function update() {
    refresh();
    checkFit();
    files.clear();
    const turn = ++loadTurn;
    card.load(cardState()).then(() => { if (turn === loadTurn) { refresh(); prepareFiles(); } });
  }
  new ResizeObserver(refresh).observe(canvas);

  /* Маленькая открытка сверху появляется, когда крупная ушла вверх за край */
  new IntersectionObserver(([entry]) => {
    mini.classList.toggle('is-visible', !entry.isIntersecting && entry.boundingClientRect.top < 0);
  }).observe(canvas);
  const scrollToCard = () => canvas.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  $('[data-mini-open]').addEventListener('click', scrollToCard);

  /* ---------- Шаг 1: оформление ---------- */
  const designBox = $('[data-designs]');
  const thumbs = card.designs.map(({ id, name, description }) => {
    const label = document.createElement('label');
    label.className = 'design';
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'design', value: id, checked: id === state.design });
    input.setAttribute('aria-label', `${name}, ${description}`);
    const thumb = document.createElement('canvas');
    thumb.setAttribute('aria-hidden', 'true');
    label.append(input, thumb, Object.assign(document.createElement('span'), { textContent: name }));
    input.addEventListener('change', () => {
      state.design = id;
      save();
      update();
      if (!reduceMotion.matches) canvas.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 200, easing: 'ease' });
    });
    designBox.append(label);
    return { id, thumb };
  });
  const drawThumbs = () => thumbs.forEach(({ id, thumb }) => card.draw(thumb, { design: id, to: 'Маме', from: 'Аня', text: card.texts[0].text, number: 'HAI-7K4M', width: Math.max(160, thumb.clientWidth * pixelRatio()) }));

  /* ---------- Шаг 2: имена и текст ---------- */
  const textField = $('#g-text');
  const count = $('[data-count]');
  const textLabel = $('[data-text-label]');
  function showText() {
    textField.value = state.texts[state.type];
    textLabel.textContent = state.type === 'own' ? 'Ваш текст' : 'Любое слово здесь можно поменять';
    showCount();
  }
  function showCount() { count.textContent = `${textField.value.length} из ${LIMIT} знаков`; }

  card.texts.forEach(({ id, name }) => {
    const label = document.createElement('label');
    label.className = 'option';
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'text-type', value: id, checked: id === state.type });
    label.append(input, Object.assign(document.createElement('span'), { textContent: name }));
    input.addEventListener('change', () => {
      state.type = id;
      setError(textField, '');
      showText();
      save();
      update();
    });
    $('[data-texts]').append(label);
  });
  textField.addEventListener('input', () => {
    state.texts[state.type] = textField.value;
    showCount();
    save();
    update();
  });
  ['to', 'from', 'name', 'contact'].forEach((name) => {
    field(name).value = state[name];
    field(name).addEventListener('input', () => {
      state[name] = field(name).value;
      save();
      if (name === 'to' || name === 'from') update();
    });
  });
  watchForm(form);

  /* ---------- Шаг 3: заявка ---------- */
  const { validity = '', refund = '' } = site.gift || {};
  const terms = [validity, refund].map((text) => text.trim()).filter(Boolean).join(' ');
  if (terms) $('[data-terms]').textContent = terms;

  const submit = $('[data-submit]');
  const submitText = $('[data-submit-label]', submit) || submit;
  const submitLabel = window.HeyAI.endpoint ? 'Отправить заявку' : 'Отправить заявку в\u00A0Telegram';
  submitText.textContent = submitLabel;
  $('[data-submit-note]').textContent = window.HeyAI.endpoint
    ? 'Ответит живой человек.'
    : 'Откроется чат с готовым сообщением, его нужно отправить. Ответит живой человек.';

  const failBox = $('[data-fail]');
  const readyBox = $('[data-ready]');
  const leadMessage = () => [
    'Здравствуйте! Хочу подарить воркшоп.',
    `Номер открытки: ${state.number}`,
    `Меня зовут: ${state.name.trim()}`,
    `Мой телефон: ${state.contact.trim()}`,
    `Получатель: ${state.to.trim()}`
  ].join('\n');

  function showReadyStatus(quiet = false) {
    if (state.lead === 'sent') window.HeyAI.showStatus(readyBox, 'Заявка у нас. Напишем вам, чтобы договориться об оплате до занятия.', { kind: 'ok', quiet });
    else {
      window.HeyAI.showStatus(readyBox, 'Проверьте, что вы отправили готовое сообщение в чате: без него мы не узнаем о подарке. Если чат не открылся, вот ссылки.', {
        actions: window.HeyAI.chatActions(leadMessage(), { place: 'gift' }),
        quiet
      });
    }
  }
  /* Открывает кнопки сохранения. Заявка оформлена, поэтому форму контакта убираем и второй раз не отправляем */
  function unlock() {
    form.classList.add('is-ready');
    $('[data-done-sent]').hidden = state.lead !== 'sent';
    $('[data-done-chat]').hidden = state.lead !== 'chat';
    $$('[data-number]').forEach((el) => { el.textContent = state.number; });
    $('[data-contact-step]').hidden = true;
    $('[data-contact-done]').hidden = false;
    $('[data-locked]').hidden = true;
    $('[data-save]').hidden = false;
    failBox.hidden = true;
    prepareFiles();
  }
  function finish(lead, method) {
    if (state.lead !== 'new') return;
    state.lead = lead;
    save();
    track('gift_create', { design: state.design, text_type: state.type, method });
    track('generate_lead', { method, topic: 'gift' });
    unlock();
    showReadyStatus();
    // Второе нажатие из двойного не должно попасть в ссылку, которая встала на место кнопки
    form.style.pointerEvents = 'none';
    setTimeout(() => { form.style.pointerEvents = ''; }, 600);
    // На телефоне показываем открытку целиком, на компьютере она и так рядом, поэтому ведём к кнопкам сохранения
    if (oneColumn.matches) scrollToCard();
    else $('.step--save').scrollIntoView({ block: 'nearest', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    assemble();
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (state.lead !== 'new' || submit.disabled || !ready()) return;
    const message = leadMessage();
    if (!window.HeyAI.endpoint) {
      window.HeyAI.openChat(message);
      finish('chat', 'telegram');
      return;
    }
    submit.disabled = true;
    submitText.textContent = 'Отправляем заявку';
    failBox.hidden = true;
    const result = await window.HeyAI.sendLead({
      topic: 'gift', number: state.number, name: state.name.trim(), contact: state.contact.trim(),
      recipient: state.to.trim(), hp_note: field('hp_note').value
    });
    submit.disabled = false;
    submitText.textContent = submitLabel;
    if (result === 'ok') { finish('sent', 'form'); return; }
    window.HeyAI.showStatus(failBox, `${result === 'refused' ? 'Заявка не дошла до нас.' : 'Не получилось подтвердить, что заявка дошла до нас.'} Всё, что вы ввели, на месте. Откройте чат и отправьте готовое сообщение, после этого появятся кнопки сохранения.`, {
      actions: window.HeyAI.chatActions(message, { place: 'gift', onOpen: (channel) => finish('chat', channel) })
    });
  });

  /* ---------- Готовая открытка собирается из фигур ----------
     Единственный раз на странице. Если человек ушёл в Telegram, ждём, пока он вернётся. */
  function assemble() {
    if (reduceMotion.matches) return;
    assembling = true;
    draw(0);
    const start = () => {
      const TIME = 2200;
      const startedAt = performance.now() + 350;
      const tick = (now) => {
        const progress = Math.min(1, Math.max(0, (now - startedAt) / TIME));
        if (progress === 1) { assembling = false; draw(); return; }
        draw(progress);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    // Небольшая пауза: за это время новое окно с чатом успевает закрыть страницу
    setTimeout(() => {
      if (!document.hidden) { start(); return; }
      const back = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', back); start(); } };
      document.addEventListener('visibilitychange', back);
    }, 300);
  }

  /* ---------- Шаг 4: файлы ----------
     Готовим их заранее: системное меню «Поделиться» открывается только сразу после нажатия. */
  const files = new Map();
  const fileName = (format) => `heyai-podarok-${state.number}.${format}`;
  let prepareTimer;
  function prepareFiles() {
    clearTimeout(prepareTimer);
    if (state.lead === 'new') return;
    prepareTimer = setTimeout(() => { getFile('jpg').catch(() => {}); getFile('pdf').catch(() => {}); }, 400);
  }
  /* files хранит обещание, а после готовности и сам файл в поле ready */
  function getFile(format) {
    if (!files.has(format)) {
      const entry = { ready: null };
      entry.promise = (format === 'jpg' ? makeJpeg() : getFile('jpg').then(makePdf)).then((file) => { entry.ready = file; return file; });
      entry.promise.catch(() => { if (files.get(format) === entry) files.delete(format); });
      files.set(format, entry);
    }
    return files.get(format).promise;
  }
  async function makeJpeg() {
    const current = cardState();
    await card.load(current);
    const page = document.createElement('canvas');
    card.draw(page, { ...current, width: 1800 });
    const blob = await new Promise((resolve) => page.toBlob(resolve, 'image/jpeg', 0.93));
    if (!blob) throw new Error('canvas');
    return new File([blob], fileName('jpg'), { type: 'image/jpeg' });
  }
  /* PDF из одной страницы A5 (419,53 × 595,28 пункта), внутри тот же JPEG */
  async function makePdf(jpeg) {
    const image = new Uint8Array(await jpeg.arrayBuffer());
    const width = 419.53;
    const height = 595.28;
    const content = `q ${width} 0 0 ${height} 0 0 cm /Im0 Do Q`;
    const title = [...`Подарок ${WORKSHOP}, ${state.number}`].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
    const objects = [
      ['<< /Type /Catalog /Pages 2 0 R /Lang (ru) /ViewerPreferences << /DisplayDocTitle true >> >>'],
      ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
      [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`],
      [`<< /Type /XObject /Subtype /Image /Width 1800 /Height 2546 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`, image, '\nendstream'],
      [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`],
      [`<< /Title <FEFF${title}> /Producer (heyai.run) >>`]
    ];
    const encoder = new TextEncoder();
    const chunks = [];
    let size = 0;
    const push = (part) => { const bytes = typeof part === 'string' ? encoder.encode(part) : part; chunks.push(bytes); size += bytes.length; };
    push('%PDF-1.4\n');
    push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    const offsets = objects.map((parts, i) => {
      const offset = size;
      push(`${i + 1} 0 obj\n`);
      parts.forEach(push);
      push('\nendobj\n');
      return offset;
    });
    const xref = size;
    push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`);
    push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new File(chunks, fileName('pdf'), { type: 'application/pdf' });
  }

  function download(file) {
    const url = URL.createObjectURL(file);
    const link = Object.assign(document.createElement('a'), { href: url, download: file.name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const onPhone = window.matchMedia('(pointer: coarse)');
  $$('[data-format]').forEach((button) => button.addEventListener('click', async () => {
    // Имена и текст могли опустеть после заявки: пустую открытку не сохраняем
    if (!ready()) return;
    const { format } = button.dataset;
    try {
      const file = files.get(format)?.ready || await getFile(format);
      if (onPhone.matches && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
        } catch (error) {
          // Человек закрыл меню сам: это не ошибка и не скачивание
          if (error.name === 'AbortError') return;
          download(file);
        }
      } else download(file);
      track('gift_download', { format: format === 'jpg' ? 'jpeg' : 'pdf', design: state.design });
    } catch {
      showToast('Файл не собрался. Нажмите ещё раз или сделайте снимок экрана с открыткой.');
    }
  }));

  /* Вторая открытка: новый номер и новая заявка, контакт и оформление остаются */
  $('[data-again]').addEventListener('click', () => {
    Object.assign(state, { to: '', from: state.from, number: makeNumber(), lead: 'new' });
    save();
    field('to').value = '';
    form.classList.remove('is-ready');
    $('[data-contact-step]').hidden = false;
    $('[data-contact-done]').hidden = true;
    $('[data-locked]').hidden = false;
    $('[data-save]').hidden = true;
    readyBox.hidden = true;
    update();
    field('to').focus({ preventScroll: true });
    $('#step-words').scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  });

  /* ---------- Старт ---------- */
  showText();
  save();
  if (state.lead !== 'new') { unlock(); showReadyStatus(true); }
  update();
  drawThumbs();
  card.load({ to: 'Маме', from: 'Аня', text: card.texts[0].text }).then(drawThumbs);
})();
