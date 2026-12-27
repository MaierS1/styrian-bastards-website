(() => {
  const section = document.querySelector('.stb-picdrop');
  const list = section?.querySelector('[data-picdrop-list]');
  const status = section?.querySelector('[data-picdrop-status]');
  if (!list || !status) return;
  const key = window.STB_V2_SHOP_PUBLISHABLE_KEY;
  const valid = value => {
    if (typeof value !== 'string') return false;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && ['picdrop.com','www.picdrop.com'].includes(url.hostname)
        && !url.username && !url.password && !url.port && url.pathname.length > 1
        && !url.search && !url.hash && /^\/[A-Za-z0-9][A-Za-z0-9._~%/-]*$/.test(url.pathname);
    } catch { return false; }
  };
  async function load() {
    try {
      if (!key) throw Error('Public gallery configuration unavailable');
      const url = new URL('https://yktioliukcrrccrfwxad.supabase.co/rest/v1/news_picdrop_galleries');
      url.search = new URLSearchParams({select:'title,url,event_date',published:'eq.true',order:'event_date.desc.nullslast,title.asc',limit:'100'}).toString();
      const response = await fetch(url,{headers:{apikey:key,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(10000)});
      if (!response.ok) throw Error('Gallery list unavailable');
      const rows = await response.json();
      if (!Array.isArray(rows)) throw Error('Invalid public list');
      for (const row of rows) {
        if (!row || typeof row.title !== 'string' || !row.title.trim() || !valid(row.url)) continue;
        const card = document.createElement('a');
        card.className = 'stb-picdrop-card'; card.href = row.url; card.target = '_blank'; card.rel = 'noopener noreferrer';
        const title = document.createElement('strong'); title.textContent = row.title; card.append(title);
        if (typeof row.event_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.event_date)) {
          const value = new Date(row.event_date + 'T12:00:00Z');
          if (Number.isFinite(value.getTime())) {
            const date = document.createElement('time'); date.dateTime = row.event_date;
            date.textContent = new Intl.DateTimeFormat('de-AT',{dateStyle:'long',timeZone:'UTC'}).format(value); card.append(date);
          }
        }
        const action = document.createElement('span'); action.textContent = 'Galerie auf Picdrop öffnen ↗'; card.append(action); list.append(card);
      }
      list.hidden = !list.childElementCount;
      status.textContent = list.childElementCount ? 'Öffentlich freigegebene Vereinsgalerien:' : 'Derzeit sind keine Vereinsgalerien zur Veröffentlichung freigegeben.';
    } catch {
      status.textContent = 'Die Vereinsgalerien werden hier verfügbar, sobald sie öffentlich freigegeben und angebunden sind. Bis dahin findest du das Fotografie-Profil unten.';
    }
  }
  void load();
})();
