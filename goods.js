/* deskshelf 好物页：把所有桌搭同款清单里的物品汇总成一张表，按出现次数排序，
   每件物品都能点回它出现的桌搭。数据来自 shared.js 的 SETUPS。 */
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
        entry = byName[item.name] = { name: item.name, kind: item.kind, setups: [], first: goods.length };
        goods.push(entry);
      }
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
    text.appendChild(D.el('p', 'item__meta', entry.kind + ' · ' + entry.setups.length + ' 张桌搭在用'));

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
    list.appendChild(li);
  });

  document.getElementById('goods-count').textContent =
    goods.length + ' 件好物 · 来自 ' + D.SETUPS.length + ' 张桌搭';
})();
