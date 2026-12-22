/* deskshelf 好物页：把所有桌搭同款清单里的物品汇总成一张表，按出现次数排序，
   每件物品都能点回它出现的桌搭，也能去淘宝、京东搜同款。可以按分类看，也可以搜名字；
   筛选状态写在地址栏里（?group=灯光&q=台灯），刷新和分享都能还原。数据来自 shared.js 的 SETUPS。 */
(function () {
  'use strict';

  var D = window.Deskshelf;
  var Sketch = window.DeskSketch;

  // 同名物品合并成一条，记下它出现在哪些桌搭里
  var byName = {};
  var goods = [];
  D.SETUPS.forEach(function (setup) {
    setup.items.forEach(function (item) {
      var entry = byName[item.name];
      if (!entry) {
        entry = byName[item.name] = { name: item.name, kind: item.kind, low: 0, high: 0, setups: [], first: goods.length };
        goods.push(entry);
      }
      // 同名物品在不同桌搭里参考价可能不一样，取整个范围；没写价格的不算
      if (item.high) {
        entry.low = entry.low ? Math.min(entry.low, item.low) : item.low;
        entry.high = Math.max(entry.high, item.high);
      }
      entry.links = entry.links || item.links;
      if (entry.setups.indexOf(setup) < 0) entry.setups.push(setup);
    });
  });

  // 出现次数多的在前；次数一样时保持数据里的先后
  goods.sort(function (a, b) {
    return b.setups.length - a.setups.length || a.first - b.first;
  });

  var list = document.getElementById('goods');
  goods.forEach(function (entry, i) {
    var li = D.el('li', 'item goods__item');

    var thumb = D.el('span', 'item__thumb');
    thumb.style.background = D.LIGHT[i % D.LIGHT.length];
    thumb.setAttribute('aria-hidden', 'true');
    thumb.innerHTML = Sketch.icon(entry.kind);

    var text = D.el('div', 'item__text');
    text.appendChild(D.el('p', 'item__name', entry.name));
    text.appendChild(D.el('p', 'item__meta', entry.kind + (entry.high ? ' · ' + D.priceText(entry.low, entry.high) : '') + ' · ' + entry.setups.length + ' 张桌搭在用'));

    var where = D.el('p', 'goods__where');
    where.appendChild(D.el('span', 'sr-only', '出现在：'));
    entry.setups.forEach(function (setup) {
      var a = D.el('a', 'goods__setup', setup.title);
      a.href = D.detailUrl(setup);
      where.appendChild(a);
    });
    text.appendChild(where);

    li.appendChild(thumb);
    li.appendChild(text);
    var shops = D.el('div', 'item__shops');
    D.shopAnchors(entry, 'item__go').forEach(function (link) {
      shops.appendChild(link);
    });
    li.appendChild(shops);
    list.appendChild(li);
    entry.row = li;
    entry.group = D.groupName(entry.kind);
  });

  // ---------- 分类和搜索 ----------
  var ALL = '全部';
  var params = new URLSearchParams(window.location.search);
  var groups = [ALL].concat(D.GROUP_NAMES, '其他').filter(function (name) {
    return name === ALL || goods.some(function (entry) { return entry.group === name; });
  });
  var state = {
    group: groups.indexOf(params.get('group')) >= 0 ? params.get('group') : ALL,
    q: params.get('q') || ''
  };
  var chips = document.getElementById('goods-chips');
  var search = document.getElementById('goods-search');
  var count = document.getElementById('goods-count');
  var empty = document.getElementById('goods-empty');

  function apply() {
    var terms = D.searchTerms(state.q);
    var shown = 0;
    goods.forEach(function (entry) {
      var ok = (state.group === ALL || entry.group === state.group) &&
        (!terms.length || D.searchHit(terms, [entry.name, entry.kind]));
      entry.row.hidden = !ok;
      if (ok) shown += 1;
    });
    Array.prototype.forEach.call(chips.children, function (chip) {
      chip.setAttribute('aria-pressed', String(chip.dataset.group === state.group));
    });
    count.textContent = shown === goods.length
      ? goods.length + ' 件好物 · 来自 ' + D.SETUPS.length + ' 张桌搭'
      : shown + ' / ' + goods.length + ' 件好物';
    empty.hidden = shown > 0;
    list.hidden = shown === 0;

    var next = new URLSearchParams();
    if (state.group !== ALL) next.set('group', state.group);
    if (state.q.trim()) next.set('q', state.q.trim());
    var query = next.toString();
    try {
      window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : ''));
    } catch (err) {
      // 个别环境不允许改地址栏，筛选本身不受影响
    }
  }

  groups.forEach(function (name) {
    var n = goods.filter(function (entry) { return name === ALL || entry.group === name; }).length;
    var chip = D.el('button', 'chip goods__chip', name);
    chip.type = 'button';
    chip.dataset.group = name;
    chip.appendChild(D.el('span', 'goods__n', String(n)));
    chip.addEventListener('click', function () {
      state.group = name;
      apply();
    });
    chips.appendChild(chip);
  });

  search.value = state.q;
  search.addEventListener('input', function () {
    state.q = search.value;
    apply();
  });
  document.getElementById('goods-reset').addEventListener('click', function () {
    state.group = ALL;
    state.q = '';
    search.value = '';
    apply();
    search.focus();
  });
  apply();
  // 窄屏上分类是横着滑的，带着分类进来时把选中的那个露出来
  chips.scrollLeft = chips.querySelector('[aria-pressed="true"]').offsetLeft - 16;
})();
