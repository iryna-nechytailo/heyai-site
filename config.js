// Настройки сайта. Пустая строка значит «пока нет»: такая кнопка на сайте не показывается.
// После правки увеличьте число ?v= рядом с config.js в index.html, чтобы браузеры взяли новую версию.
window.SITE = {
  // Полные ссылки, например "https://t.me/имя", "https://wa.me/373XXXXXXXX", "https://instagram.com/имя"
  telegram: "https://t.me/iraspacecadet",
  whatsapp: "https://wa.me/37367280768",
  instagram: "",

  // Адрес, который принимает заявки методом POST в формате JSON и отвечает кодом 2xx.
  // Пока пусто, форма открывает Telegram с готовым текстом заявки.
  formEndpoint: "",

  // Портреты, например "assets/people/irina.jpg". Лучше вертикальные, 4:5, от 800 px по ширине
  photos: {
    irina: "",
    dmitry: ""
  }
};
