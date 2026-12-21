/* Navigasi dan preferensi tampilan Zymuno */
(function (Z) {
  'use strict';
  const { $, h, icon, clear } = Z;
  const groups = [
    ['Dashboard', ['overview', 'kontribusi']],
    ['Intelligence', ['intelligence']],
    ['Performa bisnis', ['marketplace', 'iklan', 'akuisisi', 'crm']],
    ['Analisis produk', ['tinjauan', 'varian', 'database-sku']],
    ['Perencanaan', ['estimasi', 'evaluasi', 'aktivitas']],
    ['Integrasi', ['shopee-api']]
  ];
  const drawer = $('#z-drawer'), rail = $('.rail'), mobile = matchMedia('(max-width:820px)');
  const search = $('#z-search'), input = $('input', search), results = $('#z-results');
  const fold = $('#z-fold'), account = $('#z-account'), picker = $('#z-themes');
  const menu = new Map();
  const key = 'zymuno_compact_nav';
  let compact = false;
  try { compact = localStorage.getItem(key) === '1'; } catch (_) {}

  const sections = [];
  function layout() {
    if (!mobile.matches && drawer.open) drawer.close();
    (mobile.matches ? drawer : $('.app')).prepend(rail);
    const small = !mobile.matches && compact;
    $('.app').classList.toggle('z-small', small);
    sections.forEach(section => section.sync());
    fold.title = mobile.matches ? 'Tutup menu' : small ? 'Perluas menu' : 'Ciutkan menu';
    fold.setAttribute('aria-label', fold.title);
  }
  layout();
  mobile.addEventListener('change', layout);
  fold.onclick = () => {
    if (mobile.matches) return drawer.close();
    compact = !compact;
    try { localStorage.setItem(key, compact ? '1' : '0'); } catch (_) {}
    layout();
  };
  $('#z-open').onclick = () => drawer.showModal();
  $('#hy-user-box').onclick = () => account.showModal();
  account.addEventListener('click', e => {
    if (e.target.closest('.rail-btn')) close();
  });
  const dialogs = [picker, account, search, drawer];
  function close() { dialogs.forEach(d => { if (d.open) d.close(); }); }
  dialogs.forEach(d => {
    d.onclick = e => {
      if (e.target.closest('.z-close')) d.close();
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    };
  });

  function makeSection(label, id) {
    const key = 'zymuno_nav_closed_' + id;
    let closed = false;
    try { closed = localStorage.getItem(key) === '1'; } catch (_) {}
    const list = h('div', {class:'z-items'});
    const panel = h('div', {id:'z-group-' + id, class:'z-panel'}, list);
    const toggle = h('button', {type:'button', class:'z-toggle', 'aria-controls':panel.id,
      onclick:() => setClosed(!closed)}, label, icon('<path d="m6 9 6 6 6-6"/>'));
    const el = h('div', {class:'z-group', role:'group', 'aria-label':label}, toggle, panel);
    function sync() {
      const hidden = closed && !(compact && !mobile.matches);
      toggle.setAttribute('aria-expanded', String(!hidden));
      panel.inert = hidden;
    }
    function setClosed(next) {
      if (closed === next) return;
      closed = next;
      try { localStorage.setItem(key, closed ? '1' : '0'); } catch (_) {}
      sync();
    }
    sync();
    return {el, list, sync, reveal:() => setClosed(false)};
  }

  function build(nav, pages, go) {
    sections.length = 0;
    menu.clear();
    groups.forEach(([label, ids]) => {
      const section = makeSection(label, ids[0]);
      sections.push(section);
      ids.forEach(id => {
        const p = pages.find(page => page.id === id);
        const button = h('button', {type:'button', 'data-p':id, title:p.name, 'aria-label':p.name,
          onclick:() => go(id)}, icon(p.icon), h('span', {text:p.name}));
        section.list.append(button);
        menu.set(id, {button, label, p, section});
      });
      nav.append(section.el);
    });
  }
  function active(id) {
    const item = menu.get(id);
    if (!item) return;
    close();
    $('#z-section').textContent = item.label;
    $('#z-page').textContent = item.p.name;
    document.title = item.p.name + ' · Pencapaian Zymuno';
    if (item.button.closest('[inert]')) item.section.reveal();
    item.button.scrollIntoView({block:'nearest'});
  }
  function filter() {
    clear(results);
    const q = input.value.toLowerCase().trim();
    for (const {button, label, p} of menu.values()) {
      if (!(p.name + ' ' + label).toLowerCase().includes(q)) continue;
      results.append(h('button', {onclick:() => button.click()}, icon(p.icon), p.name, h('small',{text:label})));
    }
    if (!results.childElementCount) results.append(h('p',{text:'Menu tidak ditemukan.'}));
  }
  function find() {
    if ($('#hy-user-box').hidden || $('.hy-back:not([hidden])') || picker.open || account.open) return;
    input.value = '';
    filter();
    if (!search.open) search.showModal();
    input.focus();
  }
  $('#z-find').onclick = find;
  input.oninput = filter;
  search.onkeydown = e => {
    if (e.key === 'Enter' && e.target === input) {
      e.preventDefault();
      $('button', results)?.click();
    }
    if (['ArrowDown','ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const items = [input, ...results.querySelectorAll('button')];
      items[(items.indexOf(e.target) + items.length + (e.key === 'ArrowUp' ? -1 : 1)) % items.length].focus();
    }
  };
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !$('#hy-user-box').hidden) {
      e.preventDefault();
      find();
    }
  });

  function themes(hy) {
    const options = [
      ['essential','Essential','#fff9ef','#f78318','#a52428'],
      ['men','For Men','#341019','#f3c343','#ef7524'],
      ['femme','For Femme','#ffdfef','#de3283','#981654'],
      ['auto','Otomatis','#e3e9f2','#7892b6','#1a2637'],
      ['light','Terang','#fff','#dfe7f3','#285589'],
      ['dark','Gelap','#101826','#344760','#9bbef8']
    ];
    const trigger = $('#hy-theme-btn');
    function paint() {
      const value = hy.getConfig().theme;
      for (const btn of $('#z-options').children) {
        const selected = btn.value === value;
        btn.setAttribute('aria-pressed', String(selected));
        if (selected) {
          $('#hy-theme-lbl').textContent = btn.dataset.label;
          trigger.title = 'Tema · ' + btn.dataset.label;
          trigger.setAttribute('aria-label', trigger.title);
        }
      }
      $('meta[name="theme-color"]').content = getComputedStyle(rail).getPropertyValue('--rail').trim();
    }
    options.forEach(([value,label,a,b,c],i) => {
      const swatch = h('i', {'aria-hidden':true});
      swatch.style.background = 'linear-gradient(115deg,'+a+' 45%,'+b+' 45% 75%,'+c+' 75%)';
      $('#z-options').append(h('button', {value,'data-label':label,onclick:() => {
        hy.setConfig({theme:value});
        paint();
        picker.close();
      }}, swatch, (i < 3 ? 'Zymuno ' : '') + label));
    });
    trigger.onclick = () => { picker.showModal(); $('#z-options [aria-pressed="true"]').focus(); };
    paint();
  }
  Z.workspace = { build, active, themes, close };
})(window.ZymunoApp);
