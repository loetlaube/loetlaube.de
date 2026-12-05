export function mountTools() {
  const dialog = document.querySelector('#tools');
  const open = document.querySelector('[data-open-tools]');
  const close = document.querySelector('[data-close-tools]');
  const search = document.querySelector('#site-search');
  const results = document.querySelector('[data-search-results]');
  const base = document.body.dataset.base;
  const lang = document.body.dataset.lang;
  const normalize = (value) => value.toLocaleLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  let indexPromise;
  let searchVersion = 0;

  open.addEventListener('click', () => { dialog.showModal(); search.focus(); });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => open.focus());
  search.addEventListener('input', async () => {
    const version = ++searchVersion;
    const words = normalize(search.value.trim()).split(/\s+/).filter(Boolean);
    results.replaceChildren();
    if (!words.length) { const p = document.createElement('p'); p.textContent = results.dataset.hint; results.append(p); return; }
    let data;
    try {
      indexPromise ||= fetch(`${base}search-index/${lang}.json`).then((response) => { if (!response.ok) throw new Error('Search index unavailable'); return response.json(); });
      data = await indexPromise;
    } catch {
      indexPromise = undefined;
      if (version === searchVersion) { const p = document.createElement('p'); p.textContent = results.dataset.error; results.append(p); }
      return;
    }
    if (version !== searchVersion) return;
    const matches = data.map((item) => {
      const title = normalize(item.title);
      const text = normalize(`${item.title} ${item.description} ${item.text}`);
      return { ...item, score: words.every((word) => text.includes(word)) ? words.reduce((score, word) => score + (title.includes(word) ? 3 : 1), 0) : 0 };
    }).filter((item) => item.score).sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
    if (!matches.length) { const p = document.createElement('p'); p.textContent = results.dataset.empty; results.append(p); return; }
    for (const item of matches) {
      const link = document.createElement('a');
      const title = document.createElement('strong');
      const description = document.createElement('span');
      link.href = item.url; title.textContent = item.title; description.textContent = item.description;
      link.append(title, description); results.append(link);
    }
  });
  const themeButtons = dialog.querySelectorAll('[data-theme-choice]');
  function updateThemeButtons() {
    const theme = document.documentElement.dataset.theme ?? 'system';
    themeButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme)));
  }
  themeButtons.forEach((button) => button.addEventListener('click', () => {
    const value = button.dataset.themeChoice;
    const root = document.documentElement;
    if (value === 'system') delete root.dataset.theme;
    else root.dataset.theme = value;
    try {
      if (value === 'system') localStorage.removeItem('loetlaube:theme');
      else localStorage.setItem('loetlaube:theme', value);
    } catch { /* The current page still changes theme. */ }
    updateThemeButtons();
  }));
  updateThemeButtons();
  document.querySelectorAll('[data-language]').forEach((button) => button.addEventListener('click', () => {
    const target = button.dataset.language;
    try { localStorage.setItem('loetlaube:language', target); } catch { /* Navigation still works. */ }
    if (target === lang) return;
    const relative = location.pathname.startsWith(base) ? location.pathname.slice(base.length) : '';
    const path = lang === 'en' ? relative.replace(/^en\/?/, '') : relative;
    location.assign(`${base}${target === 'en' ? 'en/' : ''}${path}${location.search}${location.hash}`);
  }));
}
