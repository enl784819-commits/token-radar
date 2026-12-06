// Token Radar dashboard: the ranked board, a detail view per protocol, the live-token
// view and the model page. Static, no network: all data comes from ../data.js.
// The page's state lives in the URL query string, so a view can be linked and captured:
//   index.html                 the board
//   index.html?detail=<slug>   one protocol's detail view
//   index.html?cat=Dexs        the board filtered to a category
//   index.html?tab=live        the live-token view
//   index.html?tab=model       how the value is computed
(function () {
  'use strict';
  var DATA = window.RADAR || { rows: [], live: [], multiples: [], model_version: 'radar-2', as_of: '', floor_usd: 0, watchlist_size: 0, board_size: 0, live_size: 0, total_protocols: 0, pre_token_total: 0, global_multiple: 0, model: {} };

  var params = new URLSearchParams(window.location.search);
  var sortParam = params.get('sort') || 'rank';
  var dirParam = params.get('dir');
  var state = {
    tab: params.get('tab') || 'board',
    q: params.get('q') || '',
    cat: params.get('cat') || 'all',
    chain: params.get('chain') || 'all',
    wl: params.get('wl') === '1',
    sort: sortParam,
    // Rank and name sort ascending by default; value sorts descend by default.
    dir: dirParam ? (dirParam === '1' ? 1 : -1) : (sortParam === 'rank' || sortParam === 'name' ? 1 : -1),
    detail: params.get('detail') || null,
  };
  if (state.tab !== 'board' && state.tab !== 'live' && state.tab !== 'model') state.tab = 'board';

  function fmtUsd(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function fmtFullUsd(n) {
    if (n === null || n === undefined) return '—';
    return '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function fmtPct(n) {
    if (n === null || n === undefined) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days < 30) return days + 'd';
    if (days < 365) return Math.round(days / 30) + 'mo';
    return (days / 365).toFixed(1) + 'y';
  }
  function fmtMult(n) { return '×' + n.toFixed(2); }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined) return;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
      });
    }
    if (children !== undefined && children !== null) {
      if (!Array.isArray(children)) children = [children];
      children.forEach(function (c) { if (c !== null && c !== undefined) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    }
    return node;
  }

  /** The board rows after the current filters, before sorting. */
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.wl && !r.on_watchlist) return false;
      if (state.cat !== 'all' && (r.category || 'Other') !== state.cat) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  function sortedRows(list) {
    var key = state.sort;
    var dir = state.dir;
    return list.slice().sort(function (a, b) {
      var d = 0;
      if (key === 'rank') d = a.rank - b.rank;
      else if (key === 'implied') d = a.implied_value_usd - b.implied_value_usd;
      else if (key === 'tvl') d = a.tvl_usd - b.tvl_usd;
      else if (key === 'growth') d = (a.change_7d || 0) - (b.change_7d || 0);
      else if (key === 'age') d = (a.age_days || 0) - (b.age_days || 0);
      else if (key === 'name') d = a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
      return d * dir;
    });
  }

  function setQuery() {
    var p = new URLSearchParams();
    if (state.tab !== 'board') p.set('tab', state.tab);
    if (state.q) p.set('q', state.q);
    if (state.cat !== 'all') p.set('cat', state.cat);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.wl) p.set('wl', '1');
    if (state.sort !== 'rank') p.set('sort', state.sort);
    var dirDefault = (state.sort === 'rank' || state.sort === 'name') ? 1 : -1;
    if (state.dir !== dirDefault) p.set('dir', String(state.dir));
    if (state.detail) p.set('detail', state.detail);
    var qs = p.toString();
    history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : ''));
  }

  function rowBySlug(slug) {
    for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === slug) return DATA.rows[i];
    return null;
  }

  function header() {
    return el('header', { class: 'top' }, [
      el('div', { class: 'brand' }, [
        el('span', { class: 'mark', 'aria-hidden': 'true' }),
        el('div', null, [
          el('div', { class: 'brand-name', text: 'Token Radar · make.fun' }),
          el('h1', { text: 'Which pre-token protocol is worth farming next?' }),
        ]),
      ]),
      el('div', { class: 'top-meta' }, [
        el('span', null, [el('b', { text: 'Snapshot ' }), document.createTextNode(DATA.as_of || '—')]),
        el('span', null, [el('b', { text: 'Watchlist floor ' }), document.createTextNode(fmtUsd(DATA.floor_usd))]),
        el('span', null, [el('b', { text: 'Model ' }), document.createTextNode(DATA.model_version || 'radar-2')]),
      ]),
    ]);
  }

  function lede() {
    return el('div', { class: 'lede' }, [
      el('p', null, [
        document.createTextNode('Every protocol DefiLlama tracks at $5M of TVL or more, ranked by what its token would be worth if it launched one — '),
        el('b', { text: 'implied value, stated per protocol' }),
        document.createTextNode(', with the steps to farm it. A protocol '),
        el('b', { text: 'records no token' }),
        document.createTextNode(' when the snapshot carries none for it; that is the record, not proof it has none.'),
      ]),
    ]);
  }

  function stats() {
    var total = DATA.rows.reduce(function (n, r) { return n + r.implied_value_usd; }, 0);
    var cats = {};
    DATA.rows.forEach(function (r) { cats[r.category || 'Other'] = true; });
    var items = [
      [fmtUsd(total), 'total implied value on the board'],
      [String(DATA.total_protocols || 0), 'protocols scanned in the snapshot'],
      [String(DATA.watchlist_size || 0), 'protocols on the watchlist'],
      [String(DATA.board_size || 0), 'rows on the board'],
      [String(Object.keys(cats).length), 'categories ranked'],
      [String(DATA.live_size || 0), 'live-token protocols shown'],
    ];
    return el('div', { class: 'stats' }, items.map(function (it) {
      return el('div', { class: 'stat' }, [el('b', { class: 'num', text: it[0] }), el('span', { text: it[1] })]);
    }));
  }

  function tabs() {
    function tab(name, label) {
      return el('button', {
        type: 'button', class: 'tab', 'aria-pressed': state.tab === name ? 'true' : 'false', text: label,
        onclick: function () { state.tab = name; state.detail = null; setQuery(); render(); },
      });
    }
    return el('div', { class: 'tabs' }, [tab('board', 'Board'), tab('live', 'Live token'), tab('model', 'How the value is computed')]);
  }

  function controls(list, total) {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains); }, []))).sort();
    var search = el('input', { type: 'search', placeholder: 'Search a protocol or slug…', value: state.q, 'aria-label': 'Search protocols' });
    search.addEventListener('input', function () { state.q = search.value; setQuery(); render(); });
    var catSel = el('select', { 'aria-label': 'Category' }, [el('option', { value: 'all', text: 'All categories' })].concat(cats.map(function (c) {
      return el('option', { value: c, text: c, selected: c === state.cat ? 'selected' : null });
    })));
    catSel.addEventListener('change', function () { state.cat = catSel.value; setQuery(); render(); });
    var chainSel = el('select', { 'aria-label': 'Chain' }, [el('option', { value: 'all', text: 'All chains' })].concat(chains.map(function (c) {
      return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null });
    })));
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; setQuery(); render(); });
    var wl = el('input', { type: 'checkbox', id: 'wl', checked: state.wl ? 'checked' : null });
    wl.addEventListener('change', function () { state.wl = wl.checked; setQuery(); render(); });
    return el('div', { class: 'controls' }, [
      el('div', { class: 'field' }, [el('label', { text: 'Search' }), search]),
      el('div', { class: 'field' }, [el('label', { text: 'Category' }), catSel]),
      el('div', { class: 'field' }, [el('label', { text: 'Chain' }), chainSel]),
      el('label', { class: 'check', for: 'wl' }, [wl, document.createTextNode(' Watchlist only')]),
      el('div', { class: 'count' }, [el('b', { class: 'num', text: String(list.length) }), document.createTextNode(' of ' + total + ' rows')]),
    ]);
  }

  function sortHeader(key, label) {
    var active = state.sort === key;
    return el('th', null, [el('button', {
      type: 'button',
      onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = key === 'rank' || key === 'name' ? 1 : -1; } setQuery(); render(); },
    }, [document.createTextNode(label + ' '), active ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? '↓' : '↑' }) : null])]);
  }

  function changeCell(n) {
    if (n === null || n === undefined) return el('td', { class: 'r flat num', text: '—' });
    var cls = n > 0.5 ? 'up' : n < -0.5 ? 'down' : 'flat';
    return el('td', { class: 'r num ' + cls, text: fmtPct(n) });
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'empty' }, [
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Loosen the search or clear a filter.' }),
        el('button', {
          type: 'button', class: 'button primary', text: 'Clear filters',
          onclick: function () { state.q = ''; state.cat = 'all'; state.chain = 'all'; state.wl = false; setQuery(); render(); },
        }),
      ]);
    }
    var rows = list.map(function (r) {
      return el('tr', {
        class: 'clickable',
        onclick: function () { state.detail = r.slug; setQuery(); render(); window.scrollTo(0, 0); },
      }, [
        el('td', null, [el('span', { class: 'rank' + (r.rank <= 3 ? ' top3' : ''), text: String(r.rank) })]),
        el('td', null, [
          el('span', { class: 'name', text: r.name }),
          r.on_watchlist ? el('span', { class: 'tag', text: 'WATCHLIST' }) : null,
          el('div', { class: 'slug', text: r.slug }),
        ]),
        el('td', { class: 'cat', text: r.category || '—' }),
        el('td', { class: 'cat', text: r.chains.slice(0, 3).join(', ') + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') }),
        el('td', { class: 'r num', text: fmtUsd(r.tvl_usd) }),
        changeCell(r.change_7d),
        el('td', { class: 'r num', text: fmtAge(r.age_days) }),
        el('td', { class: 'r num', text: fmtUsd(r.implied_value_usd) }),
        el('td', { class: 'r num', text: fmtMult(r.category_multiple) }),
      ]);
    });
    return el('table', null, [
      el('thead', null, [el('tr', null, [
        sortHeader('rank', '#'),
        sortHeader('name', 'Protocol'),
        el('th', { text: 'Category' }),
        el('th', { text: 'Chains' }),
        sortHeader('tvl', 'TVL'),
        sortHeader('growth', '7d'),
        sortHeader('age', 'Age'),
        sortHeader('implied', 'Implied value'),
        el('th', { class: 'r', text: 'Cat. ×' }),
      ])]),
      el('tbody', null, rows),
    ]);
  }

  /** "Action. Cost: $x. Time: y." back into its three parts. */
  function parseStep(s) {
    var m = s.match(/^(.*?) Cost: (.*?)\. Time: (.*?)\.?$/);
    if (m) return { text: m[1], cost: m[2], time: m[3] };
    return { text: s, cost: '', time: '' };
  }

  function detailView(row) {
    var m = row;
    var back = el('button', {
      type: 'button', class: 'button back', text: '← Back to the board',
      onclick: function () { state.detail = null; setQuery(); render(); },
    });
    var facts = el('dl', { class: 'kv' }, [
      el('dt', { text: 'Rank' }), el('dd', { class: 'num', text: '#' + m.rank + ' of ' + DATA.board_size }),
      el('dt', { text: 'Category' }), el('dd', { text: m.category || '—' }),
      el('dt', { text: 'Chains' }), el('dd', { text: m.chains.join(', ') || '—' }),
      el('dt', { text: 'TVL' }), el('dd', { class: 'num', text: fmtFullUsd(m.tvl_usd) }),
      el('dt', { text: '7-day change' }), el('dd', { class: 'num', text: fmtPct(m.change_7d) }),
      el('dt', { text: 'Listed' }), el('dd', { text: (m.listed_at || 'unknown') + ' (' + fmtAge(m.age_days) + ')' }),
      el('dt', { text: 'Token' }), el('dd', { text: 'Records no token' }),
      el('dt', { text: 'Watchlist' }), el('dd', { text: m.on_watchlist ? 'Yes — on the house watchlist' : 'No — found below the floor' }),
    ]);
    var breakdown = el('dl', { class: 'kv' }, [
      el('dt', { text: 'TVL' }), el('dd', { class: 'num', text: fmtFullUsd(m.tvl_usd) }),
      el('dt', { text: 'Category multiple' }), el('dd', { class: 'num', text: fmtMult(m.category_multiple) + ' (' + (m.category || 'Other') + ')' }),
      el('dt', { text: 'Base value' }), el('dd', { class: 'num', text: fmtFullUsd(m.base_value_usd) }),
      el('dt', { text: 'Growth ×' }), el('dd', { class: 'num', text: fmtMult(m.growth_multiplier) }),
      el('dt', { text: 'Maturity ×' }), el('dd', { class: 'num', text: fmtMult(m.maturity_multiplier) }),
      el('dt', { text: 'Breadth ×' }), el('dd', { class: 'num', text: fmtMult(m.breadth_multiplier) }),
      el('dt', { text: 'Implied value' }), el('dd', { class: 'num', text: fmtFullUsd(m.implied_value_usd) }),
    ]);
    var steps = el('ol', { class: 'steps' }, m.farm_steps.map(function (s) {
      var p = parseStep(s);
      return el('li', null, [
        document.createTextNode(p.text),
        el('span', { class: 'meta', text: 'Cost: ' + p.cost + ' · Time: ' + p.time }),
      ]);
    }));
    return el('div', null, [back, el('section', { class: 'detail' }, [
      el('div', { class: 'detail-head' }, [
        el('h2', { text: m.name }),
        el('span', { class: 'sub num', text: 'Rank #' + m.rank + ' · ' + fmtUsd(m.implied_value_usd) + ' implied' }),
        m.on_watchlist ? el('span', { class: 'tag', text: 'WATCHLIST' }) : null,
      ]),
      el('div', { class: 'detail-grid' }, [
        el('div', null, [el('h3', { text: 'Protocol' }), facts]),
        el('div', null, [el('h3', { text: 'How the value is built' }), breakdown]),
      ]),
      el('h3', { text: 'How to farm it' }),
      steps,
      el('div', { class: 'note' }, [
        el('b', { text: 'Read this first. ' }),
        document.createTextNode('The snapshot records no token for ' + m.name + ' — that is the record, not proof it has none. Implied value is this radar\u2019s own claim from the snapshot\u2019s figures, never a promise a token launches or what it will be worth. Never pay to claim: claim only from the link the protocol itself publishes.'),
      ]),
    ])]);
  }

  function liveView() {
    var rows = DATA.live.map(function (r) {
      return el('tr', null, [
        el('td', { class: 'name', text: r.name }),
        el('td', { class: 'cat', text: r.category || '—' }),
        el('td', { class: 'cat', text: r.chains.slice(0, 3).join(', ') }),
        el('td', { class: 'r num', text: fmtUsd(r.tvl_usd) }),
        changeCell(r.change_7d),
        el('td', { class: 'r num', text: fmtUsd(r.mcap_usd) }),
      ]);
    });
    return el('div', null, [
      el('p', { class: 'lede' }, [document.createTextNode('These protocols already trade. The board shows the market\u2019s own value for them — market cap, not a model — so the radar never mixes a traded token into a ranking of launches still to come.')]),
      el('table', null, [
        el('thead', null, [el('tr', null, [
          el('th', { text: 'Protocol' }), el('th', { text: 'Category' }), el('th', { text: 'Chains' }),
          el('th', { class: 'r', text: 'TVL' }), el('th', { class: 'r', text: '7d' }), el('th', { class: 'r', text: 'Market cap' }),
        ])]),
        el('tbody', null, rows),
      ]),
    ]);
  }

  function modelView() {
    var multRows = DATA.multiples.map(function (x) {
      return el('tr', null, [
        el('td', { text: x.category }),
        el('td', { class: 'r num', text: String(x.samples) }),
        el('td', { class: 'r num', text: fmtMult(x.multiple) }),
        el('td', { text: x.fallback ? 'Global median — too few priced protocols in this category' : 'Median of this category\u2019s traded protocols' }),
      ]);
    });
    return el('section', { class: 'modelbox' }, [
      el('h2', { text: 'How the value is computed' }),
      el('p', null, [document.createTextNode('Implied value = TVL × category multiple × growth × maturity × breadth. Every input comes from the sealed snapshot; no protocol name is ever special-cased.')]),
      el('p', null, [el('code', { text: 'multiple(category) = median(mcap / TVL) over that category\u2019s traded protocols' }), document.createTextNode(' — the snapshot\u2019s own market prices each category. A category with fewer than 4 priced protocols falls back to the global median (') , el('code', { text: fmtMult(DATA.global_multiple) }), document.createTextNode('). Multiples are clamped to ×0.05–×1.50.')]),
      el('p', null, [el('code', { text: 'growth = 1 + clamp(7d change, −60%, +120%) × 0.5' }), document.createTextNode(' · '), el('code', { text: 'maturity = 0.6 + 0.4 × min(age, 1095d) / 1095d' }), document.createTextNode(' · '), el('code', { text: 'breadth = 1 + 0.02 × min(chains, 5)' }), document.createTextNode('. Age unknown counts as 365 days.')]),
      el('p', null, [document.createTextNode('Why this beats a flat multiple: a lending protocol and a DEX at the same TVL do not launch at the same value — the snapshot\u2019s traded protocols say so. The board separates the two groups cleanly: the ranked board holds only protocols that record no token, and no wrapped, staked or bridged product of a token that already trades — WBTC is Bitcoin on Ethereum, not a launch of its own. Traded protocols are shown separately at their market cap.')]),
      el('table', null, [
        el('thead', null, [el('tr', null, [
          el('th', { text: 'Category' }), el('th', { class: 'r', text: 'Priced' }), el('th', { class: 'r', text: 'Multiple' }), el('th', { text: 'How it was priced' }),
        ])]),
        el('tbody', null, multRows),
      ]),
      el('p', null, [document.createTextNode('What the snapshot does not say: whether or when any protocol issues a token. Implied value is this radar\u2019s own claim about what a launch would be worth if the record stayed as it is — never a prediction, and never make.fun\u2019s claim.')]),
    ]);
  }

  function footer() {
    return el('footer', { class: 'foot' }, [
      el('p', { text: 'Source: DefiLlama public API, snapshot as of ' + (DATA.as_of || '—') + ' · ' + (DATA.source || '') }),
      el('p', { text: 'The watchlist is a floor, never a ceiling: the board ranks every rankable pre-token protocol in the snapshot, not only the 40 on the watchlist. Farm steps are this radar\u2019s own plan from each protocol\u2019s record, not advice.' }),
    ]);
  }

  function render() {
    var app = document.getElementById('app');
    app.setAttribute('aria-busy', 'true');
    app.textContent = '';
    var shell = el('div', { class: 'shell' }, [header(), lede(), stats(), tabs()]);
    if (state.tab === 'board') {
      if (state.detail) {
        var row = rowBySlug(state.detail);
        shell.appendChild(row ? detailView(row) : el('div', { class: 'empty' }, [el('h2', { text: 'No such protocol on the board' })]));
      } else {
        shell.appendChild(controls(filteredRows(), DATA.board_size || 0));
        shell.appendChild(boardTable());
      }
    } else if (state.tab === 'live') {
      shell.appendChild(liveView());
    } else {
      shell.appendChild(modelView());
    }
    shell.appendChild(footer());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
  }

  render();
})();
