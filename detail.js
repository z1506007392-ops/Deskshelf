/* deskshelf 详情页：按地址里的 ?slug= 渲染对应桌搭，
   处理图集切换和收藏（收藏存在浏览器 localStorage 里）。 */
(function () {
  'use strict';

  var D = window.Deskshelf;
  var Sketch = window.DeskSketch;

  function $(id) {
    return document.getElementById(id);
  }

  var slug = new URLSearchParams(window.location.search).get('slug');
  // 不带 slug 时显示第一张，导航里的「3D 摆一摆」就是这样进来的
  var setup = slug == null ? D.SETUPS[0] : D.find(slug);

  if (!setup) {
    $('crumb-slug').textContent = slug;
    $('content').hidden = true;
    $('missing').hidden = false;
    $('missing-path').textContent = '/setups/' + slug + ' · 404';
    $('missing-art').innerHTML = Sketch.blank('missing');
    document.title = '没有找到这张桌搭 · deskshelf';
    return;
  }

  document.title = setup.title + ' · deskshelf';
  $('crumb-slug').textContent = setup.slug;
  $('setup-path').textContent = '/setups/' + setup.slug;
  $('setup-title').textContent = setup.title;
  $('setup-desc').textContent = setup.desc;
  $('creator-avatar').textContent = setup.by.charAt(0);
  $('creator-name').textContent = setup.by;

  // ---------- 图集 ----------
  // 真实照片到位之前，三张图是同一张桌子的三种线稿：正视、俯视、局部放大
  // 大图是 3:2，缩略图是 4:3，线稿各按各的比例画
  var MAIN_RATIO = 3 / 2;
  var THUMB_RATIO = 4 / 3;
  var VIEWS = [
    { label: '全景', art: function (ratio) { return Sketch.front(setup, { ratio: ratio }); } },
    { label: '桌面俯拍', art: function (ratio) { return Sketch.top(setup, { ratio: ratio }); } },
    { label: '细节', art: function (ratio) { return Sketch.front(setup, { ratio: ratio, zoom: true }); } }
  ];

  var main = $('main-shot');
  var mainArt = $('main-art');
  var mainLabel = $('main-shot-label');
  var current = -1;

  D.paintShot(main, setup, null);
  // 和首页那张卡片同名，两页之间切换时浏览器会把卡片放大成这张大图
  main.style.viewTransitionName = 'shot-' + setup.slug;
  $('main-3d').hidden = !setup.d3;

  var thumbs = VIEWS.map(function (view, i) {
    var thumb = D.el('button', 'thumb shot');
    thumb.type = 'button';
    thumb.setAttribute('aria-label', '查看图片：' + view.label);
    D.paintShot(thumb, setup, view.art(THUMB_RATIO));
    delete thumb.dataset.shot; // 缩略图不参与页面转场
    thumb.appendChild(D.el('span', 'shot__label', view.label));
    thumb.addEventListener('click', function () {
      show(i, true);
    });
    $('thumbs').appendChild(thumb);
    return thumb;
  });

  function show(index, animate) {
    if (index === current) return;
    current = index;
    thumbs.forEach(function (thumb, i) {
      thumb.setAttribute('aria-pressed', String(i === index));
    });
    mainArt.innerHTML = VIEWS[index].art(MAIN_RATIO);
    $('spots').hidden = index !== 0; // 热点的位置只对全景图有效
    mainLabel.textContent = '占位图 · ' + VIEWS[index].label;
    if (animate && mainArt.animate) {
      // 轻微的模糊把前后两张线稿接成一次变化，而不是两张图硬切
      mainArt.animate(
        D.motionOK()
          ? [{ opacity: 0, filter: 'blur(4px)', transform: 'scale(0.985)' }, { opacity: 1, filter: 'blur(0)', transform: 'scale(1)' }]
          : [{ opacity: 0 }, { opacity: 1 }],
        { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
      );
    }
  }

  // 焦点在缩略图上时，左右方向键换图。键盘操作不加动画
  $('thumbs').addEventListener('keydown', function (event) {
    var step = event.key === 'ArrowRight' ? 1 : (event.key === 'ArrowLeft' ? -1 : 0);
    if (!step) return;
    event.preventDefault();
    var next = (current + step + thumbs.length) % thumbs.length;
    show(next, false);
    thumbs[next].focus();
  });

  show(0, false);

  // ---------- 放大查看 ----------
  // 点大图（热点以外的地方）或右上角的按钮打开。放大后的画面和大图一样是 3:2，
  // 打开时从大图的位置放大过去，关上时缩回原位；整页铺一层白，和站点的白底一致
  var zoom = D.el('button', 'zoom-btn');
  zoom.type = 'button';
  zoom.setAttribute('aria-label', '放大查看');
  zoom.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9"></path></svg>';
  main.appendChild(zoom);
  main.addEventListener('click', function (event) {
    if (event.target.closest('.spot')) return;
    openViewer();
  });

  var viewer = null;
  var vShot;
  var vArt;
  var vCount;
  var vIndex = 0;
  var closing = null;
  var EASE_MOVE = 'cubic-bezier(0.32, 0.72, 0, 1)';
  var ARROW_PATH = { prev: 'M11 3.5L6.5 8l4.5 4.5', next: 'M5 3.5L9.5 8 5 12.5' };

  function iconButton(className, label, d) {
    var button = D.el('button', 'viewer__btn ' + className);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"></path></svg>';
    return button;
  }

  function buildViewer() {
    viewer = D.el('dialog', 'viewer');
    viewer.setAttribute('aria-label', setup.title + '：放大查看');

    var bar = D.el('div', 'viewer__bar');
    vCount = D.el('p', 'path viewer__count');
    vCount.setAttribute('aria-live', 'polite');
    var close = iconButton('viewer__close', '关闭', 'M4 4l8 8M12 4l-8 8');
    close.autofocus = true;
    bar.appendChild(vCount);
    bar.appendChild(close);

    var stage = D.el('div', 'viewer__stage');
    var prev = iconButton('viewer__nav viewer__nav--prev', '上一张', ARROW_PATH.prev);
    var next = iconButton('viewer__nav viewer__nav--next', '下一张', ARROW_PATH.next);
    vShot = D.el('div', 'shot viewer__shot');
    D.paintShot(vShot, setup, null);
    delete vShot.dataset.shot; // 不参与页面转场
    vArt = D.el('span', 'shot__art');
    vShot.appendChild(vArt);
    stage.appendChild(prev);
    stage.appendChild(vShot);
    stage.appendChild(next);

    viewer.appendChild(bar);
    viewer.appendChild(stage);
    document.body.appendChild(viewer);

    close.addEventListener('click', closeViewer);
    prev.addEventListener('click', function () { go(-1, true); });
    next.addEventListener('click', function () { go(1, true); });
    // 点画面以外的空白处也能关
    viewer.addEventListener('click', function (event) {
      if (event.target === viewer || event.target === stage || event.target === bar) closeViewer();
    });
    // Esc 交给自己的关闭动画处理
    viewer.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeViewer();
    });
    // 方向键换图；键盘操作不加动画
    viewer.addEventListener('keydown', function (event) {
      var step = event.key === 'ArrowRight' ? 1 : (event.key === 'ArrowLeft' ? -1 : 0);
      if (!step) return;
      event.preventDefault();
      go(step, false);
    });
    // 触屏上左右滑动换图
    var startX = null;
    vShot.addEventListener('pointerdown', function (event) {
      startX = event.clientX;
    });
    vShot.addEventListener('pointerup', function (event) {
      if (startX == null) return;
      var dx = event.clientX - startX;
      startX = null;
      if (Math.abs(dx) > 48) go(dx < 0 ? 1 : -1, true);
    });
    vShot.addEventListener('pointercancel', function () {
      startX = null;
    });
  }

  function paintViewer(animate, step) {
    vArt.innerHTML = VIEWS[vIndex].art(MAIN_RATIO);
    vCount.textContent = (vIndex + 1) + ' / ' + VIEWS.length + ' · ' + VIEWS[vIndex].label;
    if (animate && vArt.animate) {
      // 新的一张从切换的方向轻轻滑进来
      vArt.animate(
        D.motionOK()
          ? [{ opacity: 0, transform: 'translateX(' + (step * 24) + 'px)', filter: 'blur(3px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }]
          : [{ opacity: 0 }, { opacity: 1 }],
        { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
      );
    }
  }

  function go(step, animate) {
    vIndex = (vIndex + step + VIEWS.length) % VIEWS.length;
    paintViewer(animate, step);
  }

  // 让放大后的画面看起来正好叠在大图上：两者比例相同，只需要平移加缩放
  function overMain() {
    var a = main.getBoundingClientRect();
    var b = vShot.getBoundingClientRect();
    return 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + (a.width / b.width) + ')';
  }

  function openViewer() {
    if (!viewer) buildViewer();
    if (viewer.open || typeof viewer.showModal !== 'function') return;
    vIndex = current;
    paintViewer(false, 0);
    viewer.showModal();
    document.documentElement.classList.add('menu-open'); // 和菜单一样锁住背后的滚动
    if (D.motionOK() && vShot.animate) {
      vShot.animate([{ transform: overMain() }, { transform: 'none' }], { duration: 440, easing: EASE_MOVE });
    }
  }

  function closeViewer() {
    if (!viewer || !viewer.open || closing) return;
    // 先把页面上的大图换成正在看的那张，缩回去时才对得上
    show(vIndex, false);
    var done = function () {
      closing = null;
      viewer.classList.remove('is-closing');
      viewer.close();
      document.documentElement.classList.remove('menu-open');
    };
    if (!D.motionOK() || !vShot.animate) {
      done();
      return;
    }
    viewer.classList.add('is-closing');
    closing = vShot.animate([{ transform: 'none' }, { transform: overMain() }], { duration: 340, easing: EASE_MOVE, fill: 'forwards' });
    closing.finished.then(function () {
      var anim = closing;
      done();
      anim.cancel();
    }, done);
  }

  setup.tags.forEach(function (tag) {
    var chip = D.el('a', 'chip', tag);
    chip.href = D.tagUrl(tag);
    $('setup-tags').appendChild(chip);
  });

  // ---------- 同款清单 ----------
  // 清单里的物品在全景图上有对应位置时，图上放一个带编号的热点，和清单里那一行互相联动。
  // 位置现在来自线稿；换成真实照片后，改成每件物品在照片上的坐标即可
  var spotAt = Sketch.spots(setup, MAIN_RATIO);
  var usedKinds = {};
  var hotRow = null;

  function pair(spot, row) {
    function hot(on) {
      spot.classList.toggle('is-hot', on);
      row.classList.toggle('is-hot', on);
    }
    [spot, row].forEach(function (node) {
      node.addEventListener('pointerenter', function (event) {
        if (event.pointerType === 'mouse') hot(true);
      });
      node.addEventListener('pointerleave', function () { hot(false); });
      node.addEventListener('focusin', function () { hot(true); });
      node.addEventListener('focusout', function () { hot(false); });
    });
    // 点热点：滚到清单里对应的那一行，并让它亮一下
    spot.addEventListener('click', function () {
      row.scrollIntoView({ block: 'center' });
      if (hotRow) hotRow.classList.remove('is-flash');
      void row.offsetWidth;
      row.classList.add('is-flash');
      hotRow = row;
    });
  }

  $('items-count').textContent = '/items · ' + setup.items.length + ' 件';
  setup.items.forEach(function (item, i) {
    var li = D.el('li', 'item');
    var num = D.el('span', 'item__num', (i < 9 ? '0' : '') + (i + 1));
    num.setAttribute('aria-hidden', 'true');
    li.appendChild(num);
    var where = usedKinds[item.kind] ? null : spotAt[item.kind];
    usedKinds[item.kind] = true;
    if (where) {
      var spot = D.el('button', 'spot');
      spot.type = 'button';
      spot.style.left = where.x + '%';
      spot.style.top = where.y + '%';
      spot.style.setProperty('--i', $('spots').children.length);
      spot.setAttribute('aria-label', '清单第 ' + (i + 1) + ' 件：' + item.name);
      spot.appendChild(D.el('span', 'spot__num', String(i + 1)));
      var tip = D.el('span', 'spot__tip', item.name);
      if (where.x < 20) tip.classList.add('spot__tip--left');
      if (where.x > 80) tip.classList.add('spot__tip--right');
      if (where.y < 22) tip.classList.add('spot__tip--below');
      spot.appendChild(tip);
      $('spots').appendChild(spot);
      pair(spot, li);
    }
    var thumb = D.el('span', 'item__thumb');
    thumb.style.background = D.LIGHT[(setup.idx + i) % D.LIGHT.length];
    thumb.setAttribute('aria-hidden', 'true');
    thumb.innerHTML = Sketch.icon(item.kind);
    var text = D.el('div', 'item__text');
    text.appendChild(D.el('p', 'item__name', item.name));
    text.appendChild(D.el('p', 'item__meta', item.kind + ' · [价格]'));
    var link = D.el('a', 'btn', '去看看');
    link.insertAdjacentHTML('beforeend', D.ARROW_ICON);
    link.href = '#';
    link.dataset.soon = '购买链接还没接上';
    link.setAttribute('aria-label', '去看看：' + item.name);
    li.appendChild(thumb);
    li.appendChild(text);
    li.appendChild(link);
    $('items').appendChild(li);
  });

  // ---------- 3D 复刻：没有复刻的桌搭不显示这一块和对应入口 ----------
  var replica = $('replica');
  replica.hidden = !setup.d3;
  $('to-replica').hidden = !setup.d3;
  if (setup.d3) {
    $('replica-desc').textContent =
      '这套桌搭的布局已经复刻好：' + setup.width + ' × ' + setup.depth + ' cm 桌面，' +
      setup.items.length + ' 件物品各就各位。拖一拖、换一换、量一量，看看放到你家合不合适。';
    $('replica-w').textContent = setup.width + ' cm';
    $('replica-d').textContent = setup.depth + ' cm';
    $('replica-svg').setAttribute(
      'aria-label',
      '等距视角的桌面线稿示意：桌上有显示器、键盘、鼠标、桌垫、台灯和杯子，标注 ' +
        setup.width + ' cm 宽、' + setup.depth + ' cm 深'
    );

    // 滚到这里时把线稿一笔一笔画出来，只画一次
    if (D.motionOK() && 'IntersectionObserver' in window) {
      Array.prototype.forEach.call(replica.querySelectorAll('svg path, svg ellipse'), function (stroke, i) {
        stroke.setAttribute('pathLength', '1');
        // 两个值分别对应描边和填充：先描完线，再把面填上
        stroke.style.transitionDelay = (i * 55) + 'ms, ' + (i * 55 + 600) + 'ms';
      });
      replica.classList.add('will-draw');
      new IntersectionObserver(function (entries, observer) {
        if (!entries[0].isIntersecting) return;
        replica.classList.add('is-drawn');
        observer.disconnect();
      }, { threshold: 0.35 }).observe($('replica-svg'));
    }
  }

  // ---------- 相似桌搭：同分类优先，其次看共同标签，最后按收录顺序补齐 ----------
  function score(other) {
    var shared = other.tags.filter(function (tag) {
      return setup.tags.indexOf(tag) >= 0;
    }).length;
    return (other.cat === setup.cat ? 10 : 0) + shared;
  }

  D.SETUPS.filter(function (other) {
    return other !== setup;
  }).sort(function (a, b) {
    return (score(b) - score(a)) || (a.idx - b.idx);
  }).slice(0, 4).forEach(function (other) {
    $('similar').appendChild(D.card(other, 4 / 5));
  });

  // ---------- 上一张、下一张：按收录顺序，首尾相接 ----------
  [[-1, 'prev', '上一张'], [1, 'next', '下一张']].forEach(function (dir) {
    var other = D.SETUPS[(setup.idx + dir[0] + D.SETUPS.length) % D.SETUPS.length];
    var link = D.el('a', 'pager__link pager__link--' + dir[1]);
    link.href = D.detailUrl(other);
    var hint = D.el('span', 'path pager__hint', dir[2]);
    var title = D.el('span', 'pager__title', other.title);
    var arrow = D.ARROW_ICON;
    link.appendChild(hint);
    link.appendChild(title);
    link.insertAdjacentHTML(dir[0] < 0 ? 'afterbegin' : 'beforeend', arrow);
    $('pager').appendChild(link);
  });

  var similarLink = $('similar-link');
  similarLink.href = D.tagUrl(setup.cat);
  similarLink.textContent = '/setups?cat=' + setup.cat;
  similarLink.insertAdjacentHTML('beforeend', D.ARROW_ICON);

  // ---------- 收藏：和首页卡片上的收藏按钮共用一份记录 ----------
  var save = $('save');
  var saveLabel = $('save-label');

  function paintSave(saved) {
    save.setAttribute('aria-pressed', String(saved));
    saveLabel.textContent = saved ? '已收藏' : '收藏';
  }

  paintSave(D.isSaved(setup.slug));
  window.addEventListener('pageshow', function () {
    paintSave(D.isSaved(setup.slug));
  });

  save.addEventListener('click', function () {
    var saved = save.getAttribute('aria-pressed') !== 'true';
    var kept = D.setSaved(setup.slug, saved);
    paintSave(saved);
    D.saveFeedback(save, saved, kept);
  });

  // 内容是脚本填进去的，带 #replica 进来时浏览器的锚点定位可能偏早，这里再对齐一次
  if (window.location.hash) {
    var target = document.getElementById(window.location.hash.slice(1));
    if (target && !target.hidden) target.scrollIntoView({ behavior: 'instant' });
  }
})();
