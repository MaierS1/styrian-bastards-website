(() => {
  const section = document.querySelector('.stb-picdrop');
  const list = section?.querySelector('[data-picdrop-list]');
  const key = window.STB_V2_SHOP_PUBLISHABLE_KEY;
  if (!list || !key) return;
  const valid = value => typeof value === 'string' && /^https:\/\/(www\.)?picdrop\.com\/[A-Za-z0-9][A-Za-z0-9._~%/-]*$/i.test(value);
  async function load() {
    try {
      const url = new URL('https://yktioliukcrrccrfwxad.supabase.co/rest/v1/news_picdrop_galleries');
      url.search = new URLSearchParams({select:'title,url,event_date',published:'eq.true',order:'event_date.desc.nullslast,title.asc',limit:section.hasAttribute('data-picdrop-home')?'3':'100'}).toString();
      const response = await fetch(url,{headers:{apikey:key,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(10000)});
      if (!response.ok) return;
      const rows = await response.json();
      if (!Array.isArray(rows)) return;
      for (const row of rows) {
        if (!row || typeof row.title !== 'string' || !row.title.trim() || !valid(row.url)) continue;
        const card = document.createElement('a');
        card.className = 'stb-picdrop-card'; card.href = row.url; card.target = '_blank'; card.rel = 'noopener noreferrer';
        const title = document.createElement('strong'); title.textContent = row.title; card.append(title);
        if (typeof row.event_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.event_date)) {
          const date = document.createElement('time'); date.dateTime = row.event_date;
          date.textContent = new Intl.DateTimeFormat('de-AT',{dateStyle:'long',timeZone:'UTC'}).format(new Date(row.event_date + 'T12:00:00Z')); card.append(date);
        }
        const action = document.createElement('span'); action.textContent = 'Galerie auf Picdrop öffnen ↗'; card.append(action); list.append(card);
      }
      list.hidden = !list.childElementCount;
    } catch { /* The existing photo gallery and profile link remain usable. */ }
  }
  void load();
})();
