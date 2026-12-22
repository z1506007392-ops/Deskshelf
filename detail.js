/* deskshelf 详情页：渲染一张桌搭（setups/<slug>.html 和 detail.html?slug= 共用），
   处理图集切换和收藏（收藏存在浏览器 localStorage 里）。 */
(function () {
  'use strict';

  var D = window.Deskshelf;
  var Sketch = window.DeskSketch;

  function $(id) {
    return document.getElementById(id);
  }

  // 桌搭自己的页面（setups/<slug>.html）把 slug 写在页面里；detail.html 从地址里读
  var slug = D.pageSlug || new URLSearchParams(window.location.search).get('slug');
  // 不带 slug 时显示第一张
  var setup = slug == null ? D.SETUPS[0] : D.find(slug);

  if (!setup) {
    $('crumb-slug').textContent = slug;
    $('content').hidden = true;
    $('missing').hidden = false;
    $('missing-path').textContent = '/setups/' + slug + ' · 404';
    document.title = '没有找到这张桌搭 · deskshelf';
    return;
  }

  document.title = setup.title + ' · deskshelf';
  // 从老地址 detail.html?slug= 进来的，告诉搜索引擎正式地址是哪个
  if (!D.pageSlug) {
    var canonical = D.el('link');
    canonical.rel = 'canonical';
    canonical.href = new URL(D.detailUrl(setup), window.location.href).href;
    document.head.appendChild(canonical);
  }
  $('crumb-slug').textContent = setup.slug;
  $('setup-path').textContent = '/setups/' + setup.slug;
  $('setup-title').textContent = setup.title;
  $('setup-desc').textContent = setup.desc;
  $('creator-avatar').textContent = setup.by.charAt(0);
  $('creator-name').textContent = setup.by;
  // 博主那一栏的说明：示例要写明是示例，收录了真实照片的才写「经授权收录」
  document.querySelector('.creator__note').textContent = setup.sample
    ? (setup.demoRender ? '示例桌搭 · 图片是 3D 渲染，不是实拍；昵称、清单和价格都是示例' : '示例桌搭 · 昵称、清单和价格都是示例')
    : '经授权收录' + (/^https:\/\/([\w-]+\.)*(xiaohongshu\.com|xhslink\.com)\//.test(setup.post) ? ' · 来自小红书' : '');
  if (setup.rendered) {
    document.querySelector('.creator__note').textContent = 'Blender 建模与渲染 · 尺寸为估算值';
    document.querySelector('.items-section__intro > p').textContent = '点全景图上的编号查看对应物品，点「淘宝」「京东」搜同款。显示器、挂灯和悬臂在 3D 中可以一起移动。';
  }
  // photos.js 里写了原帖链接时才有「查看原帖」
  if (/^https:\/\//.test(setup.post)) {
    var post = $('post-link');
    post.href = setup.post;
    post.target = '_blank';
    post.rel = 'noopener noreferrer';
  } else {
    $('post-link').remove();
  }

  // ---------- 图集 ----------
  // 有真实照片（写在 photos.js）时图集就是这些照片，大图的比例跟着第一张照片走，
  // 后面几张比例不一样时完整放进去、两边留底色，换图时页面不跳。
  // 没有照片时，三张图是同一张桌子的三种线稿：正视、俯视、局部放大；大图 3:2，缩略图 4:3
  var PHOTOS = setup.photos;
  var MAIN_RATIO = PHOTOS ? D.photoRatio(PHOTOS[0]) : 3 / 2;
  var THUMB_RATIO = 4 / 3;
  var VIEWS = PHOTOS
    ? PHOTOS.map(function (photo, i) {
      return { label: photo.label || (i === 0 ? '全景' : '图 ' + (i + 1)), photo: photo };
    })
    : [
      { label: '全景', art: function (ratio) { return Sketch.front(setup, { ratio: ratio }); } },
      { label: '桌面俯拍', art: function (ratio) { return Sketch.top(setup, { ratio: ratio }); } },
      { label: '细节', art: function (ratio) { return Sketch.front(setup, { ratio: ratio, zoom: true }); } }
    ];

  var main = $('main-shot');
  var mainArt = $('main-art');
  var mainLabel = $('main-shot-label');
  var current = -1;
  var onView = null; // 换图时通知标注那边（小卡收起来，切换按钮只在全景图上出现）

  D.paintShot(main, setup, null);
  if (PHOTOS) {
    main.classList.remove('shot--dark');
    main.classList.add('shot--photo');
    main.style.aspectRatio = String(MAIN_RATIO);
  }
  // 和首页那张卡片同名，两页之间切换时浏览器会把卡片放大成这张大图
  main.style.viewTransitionName = 'shot-' + setup.slug;
  $('main-3d').hidden = !setup.d3;

  var thumbs = VIEWS.map(function (view, i) {
    var thumb = D.el('button', 'thumb shot');
    thumb.type = 'button';
    thumb.setAttribute('aria-label', '查看图片：' + view.label);
    if (view.photo) D.paintShot(thumb, setup, null, view.photo);
    else D.paintShot(thumb, setup, view.art(THUMB_RATIO));
    delete thumb.dataset.shot; // 缩略图不参与页面转场
    thumb.appendChild(D.el('span', 'shot__label', view.label));
    thumb.addEventListener('click', function () {
      show(i, true);
    });
    $('thumbs').appendChild(thumb);
    return thumb;
  });
  // 只有一张照片时不用缩略图
  if (thumbs.length < 2) $('thumbs').hidden = true;

  // 大图里的一张照片：完整放进去，不裁
  function mainPhoto(photo) {
    var img = document.createElement('img');
    img.className = 'shot__photo shot__photo--fit';
    img.src = photo.src;
    img.alt = setup.title + (setup.demoRender ? '（3D 渲染示例，不是实拍）' : '');
    if (photo.w && photo.h) {
      img.width = photo.w;
      img.height = photo.h;
    }
    img.decoding = 'async';
    return img;
  }

  function show(index, animate) {
    if (index === current) return;
    current = index;
    thumbs.forEach(function (thumb, i) {
      thumb.setAttribute('aria-pressed', String(i === index));
    });
    var view = VIEWS[index];
    if (view.photo) {
      mainArt.textContent = '';
      mainArt.appendChild(mainPhoto(view.photo));
    } else {
      mainArt.innerHTML = view.art(MAIN_RATIO);
    }
    $('spots').hidden = index !== 0; // 热点的位置只对全景图有效
    if (onView) onView(index);
    mainLabel.textContent = view.photo ? view.label : '占位图 · ' + view.label;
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

  setup.tags.forEach(function (tag) {
    var chip = D.el('a', 'chip', tag);
    chip.href = D.tagUrl(tag);
    $('setup-tags').appendChild(chip);
  });

  // ---------- 同款清单 ----------
  // 清单按类别分组；组内保持数据里的顺序。编号按分好组之后的顺序重排，图上的热点用同一个编号。
  // 清单里的物品在全景图上有对应位置时，图上放一个带编号的热点，和清单里那一行互相联动。
  // 有照片时位置来自 photos.js 里的 spots（每件物品单独标，用 mark.html 点出来）；
  // 没有照片时来自线稿，每个品类只标第一件
  var grouped = D.groupItems(setup.items);

  // 参考价：示例数据里的价格区间，不是实时售价
  var range = D.priceRange;
  var priceText = D.priceText;
  function sum(items) {
    var total = { low: 0, high: 0 };
    items.forEach(function (item) {
      total.low += item.low;
      total.high += item.high;
    });
    return total;
  }

  var total = sum(setup.items);
  $('items-count').textContent = setup.items.length + ' 件';
  if (total.high) {
    $('items-total').textContent = '整套参考价约 ' + range(total.low, total.high) + '，价格只作参考，以购买页为准。';
  }

  var spotAt = PHOTOS ? {} : Sketch.spots(setup, MAIN_RATIO);
  var usedKinds = {};

  // 热点那一层要和第一张照片实际占的地方重合：照片比大图窄就左右留边，比大图扁就上下留边。
  // 宽屏上大图有最大高度，实际比例可能和 MAIN_RATIO 不同，所以按大图真实的宽高算，窗口变了再算一次。
  // box 是这一层在大图里的位置（百分比），弹出小卡时按它把照片上的坐标换算成大图上的坐标
  var box = { left: 0, top: 0, width: 100, height: 100 };
  function fitLayer() {
    if (!PHOTOS || !PHOTOS[0].w || !PHOTOS[0].h) return;
    var real = PHOTOS[0].w / PHOTOS[0].h;
    var shown = main.clientWidth && main.clientHeight ? main.clientWidth / main.clientHeight : MAIN_RATIO;
    box = { left: 0, top: 0, width: 100, height: 100 };
    if (real < shown - 0.001) {
      box.width = real / shown * 100;
      box.left = (100 - box.width) / 2;
    } else if (real > shown + 0.001) {
      box.height = shown / real * 100;
      box.top = (100 - box.height) / 2;
    }
    var layer = $('spots').style;
    layer.left = box.left + '%';
    layer.top = box.top + '%';
    layer.width = box.width + '%';
    layer.height = box.height + '%';
    layer.right = 'auto';
    layer.bottom = 'auto';
  }
  fitLayer();
  if (PHOTOS) window.addEventListener('resize', fitLayer);

  function photoSpot(item) {
    var at = setup.spots && setup.spots[item.name];
    if (!at || !(at[0] >= 0 && at[0] <= 100 && at[1] >= 0 && at[1] <= 100)) return null;
    return { x: at[0], y: at[1] };
  }
  var hotRow = null;
  var number = 0;

  function numText(n) {
    return (n < 10 ? '0' : '') + n;
  }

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
  }

  // 滚到清单里对应的那一行，并让它亮一下
  function jumpTo(row) {
    row.scrollIntoView({ block: 'center' });
    if (hotRow) hotRow.classList.remove('is-flash');
    void row.offsetWidth;
    row.classList.add('is-flash');
    hotRow = row;
  }

  function altTag() {
    return D.el('span', 'tag-alt', '平替');
  }

  grouped.forEach(function (group, gi) {
    var section = D.el('section', 'item-group');
    var head = D.el('h3', 'item-group__head');
    head.id = 'item-group-' + gi;
    section.setAttribute('aria-labelledby', head.id);
    head.appendChild(D.el('span', 'item-group__name', group.name));
    var groupSum = sum(group.items);
    head.appendChild(D.el('span', 'item-group__sum',
      group.items.length + ' 件' + (groupSum.high ? ' · 约 ' + range(groupSum.low, groupSum.high) : '')));
    section.appendChild(head);
    var list = D.el('ul', 'item-group__list');

    group.items.forEach(function (item) {
      number += 1;
      var n = number;
      var li = D.el('li', 'item');
      var num = D.el('span', 'item__num', numText(n));
      num.setAttribute('aria-hidden', 'true');
      li.appendChild(num);

      var bg = D.LIGHT[(setup.idx + n - 1) % D.LIGHT.length];
      var thumb = D.el('span', 'item__thumb');
      thumb.style.background = bg;
      thumb.setAttribute('aria-hidden', 'true');
      thumb.innerHTML = Sketch.icon(item.kind);
      var text = D.el('div', 'item__text');
      var name = D.el('p', 'item__name', item.name);
      if (item.alt) name.appendChild(altTag());
      text.appendChild(name);
      text.appendChild(D.el('p', 'item__meta', setup.rendered ? item.kind : item.kind + ' · ' + priceText(item.low, item.high)));
      if (item.alt) {
        text.appendChild(D.el('p', 'item__alt', '平替：' + item.alt.name + ' · ' + priceText(item.alt.low, item.alt.high)));
      }
      li.appendChild(thumb);
      li.appendChild(text);
      var shops = D.el('div', 'item__shops');
      D.shopAnchors(item, 'item__go').forEach(function (link) {
        shops.appendChild(link);
      });
      li.appendChild(shops);
      list.appendChild(li);

      var where;
      if (PHOTOS) {
        where = photoSpot(item);
      } else {
        where = usedKinds[item.kind] ? null : spotAt[item.kind];
        usedKinds[item.kind] = true;
      }
      if (where) {
        var spot = D.el('button', 'spot');
        spot.type = 'button';
        spot.style.left = where.x + '%';
        spot.style.top = where.y + '%';
        spot.style.setProperty('--i', $('spots').children.length);
        spot.setAttribute('aria-label', '清单第 ' + n + ' 件：' + item.name);
        spot.setAttribute('aria-haspopup', 'dialog');
        spot.setAttribute('aria-expanded', 'false');
        spot.appendChild(D.el('span', 'spot__num', String(n)));
        var tip = D.el('span', 'spot__tip', item.name);
        if (where.x < 20) tip.classList.add('spot__tip--left');
        if (where.x > 80) tip.classList.add('spot__tip--right');
        if (where.y < 22) tip.classList.add('spot__tip--below');
        spot.appendChild(tip);
        $('spots').appendChild(spot);
        pair(spot, li);
        var entry = { item: item, n: n, bg: bg, row: li, spot: spot, x: where.x, y: where.y };
        spot.addEventListener('click', openPick.bind(null, entry));
      }
    });

    section.appendChild(list);
    $('items').appendChild(section);
  });

  // ---------- 单品小卡：点图上的编号弹出。宽屏贴在编号旁边，手机从底部弹出 ----------
  var phone = window.matchMedia('(max-width: 640px)');
  var card = $('spot-card');
  var sheet = $('spot-sheet');
  var openEntry = null;

  // 小卡和底部弹层共用一份内容：图标、编号和品类、名字、参考价、平替，下面是去淘宝、京东搜和「在清单里看」
  function fillPick(holder, entry, nameId) {
    var item = entry.item;
    holder.textContent = '';
    var top = D.el('div', 'pick');
    var thumb = D.el('span', 'pick__thumb');
    thumb.style.background = entry.bg;
    thumb.setAttribute('aria-hidden', 'true');
    thumb.innerHTML = Sketch.icon(item.kind);
    var text = D.el('div', 'pick__text');
    text.appendChild(D.el('p', 'pick__meta', numText(entry.n) + ' · ' + item.kind));
    var name = D.el('p', 'pick__name', item.name);
    name.id = nameId;
    text.appendChild(name);
    if (!setup.rendered) text.appendChild(D.el('p', 'pick__price', priceText(item.low, item.high)));
    if (item.alt) {
      var alt = D.el('p', 'pick__alt');
      alt.appendChild(altTag());
      alt.appendChild(document.createTextNode(item.alt.name + ' · ' + priceText(item.alt.low, item.alt.high)));
      text.appendChild(alt);
    }
    top.appendChild(thumb);
    top.appendChild(text);
    holder.appendChild(top);

    var actions = D.el('div', 'pick__actions');
    var shops = D.shopAnchors(item, 'btn btn--sm', function (shop) { return shop + '搜同款'; });
    shops[0].classList.add('btn--dark');
    var jump = D.el('button', 'btn btn--sm pick__jump', '在清单里看');
    jump.type = 'button';
    jump.addEventListener('click', function () {
      closePick(false);
      jumpTo(entry.row);
    });
    shops.forEach(function (link) {
      actions.appendChild(link);
    });
    actions.appendChild(jump);
    holder.appendChild(actions);

    var close = D.el('button', 'pick__close');
    close.type = 'button';
    close.setAttribute('aria-label', '关闭');
    close.innerHTML = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8"></path></svg>';
    close.addEventListener('click', function () {
      closePick(true);
    });
    holder.appendChild(close);
    return shops[0];
  }

  // 小卡放在编号的左边或右边（哪边地方大放哪边），上下以编号为中心，不超出大图
  function placeCard(entry) {
    var W = main.clientWidth;
    var H = main.clientHeight;
    var w = card.offsetWidth;
    var h = card.offsetHeight;
    // entry.x / y 是热点那一层里的百分比，有照片时这一层不一定铺满大图
    var px = box.left + entry.x * box.width / 100;
    var py = box.top + entry.y * box.height / 100;
    var x = px / 100 * W;
    var y = py / 100 * H;
    var gap = 22;
    var left = px < 55 ? x + gap : x - gap - w;
    left = Math.max(12, Math.min(left, W - w - 12));
    var top = Math.max(12, Math.min(y - h / 2, H - h - 12));
    card.style.left = left + 'px';
    card.style.top = top + 'px';
    card.style.transformOrigin = (px < 55 ? '0' : '100%') + ' 50%';
  }

  function openPick(entry, event) {
    if (openEntry === entry) {
      closePick(false);
      return;
    }
    closePick(false);
    openEntry = entry;
    entry.spot.setAttribute('aria-expanded', 'true');
    entry.spot.classList.add('is-open');
    // 键盘按开的（click 事件没有坐标次数）把焦点挪进卡片；鼠标和手指点开的焦点不动
    var byKey = event && event.detail === 0;
    if (phone.matches) {
      fillPick($('spot-sheet-body'), entry, 'spot-sheet-name');
      if (typeof sheet.showModal === 'function') {
        sheet.showModal();
      } else {
        // 很老的浏览器没有 dialog，直接滚到清单那一行
        closePick(false);
        jumpTo(entry.row);
      }
    } else {
      var go = fillPick(card, entry, 'spot-card-name');
      card.hidden = false;
      placeCard(entry);
      if (byKey) go.focus();
    }
  }

  function closePick(restoreFocus) {
    if (!openEntry) return;
    var entry = openEntry;
    openEntry = null;
    entry.spot.setAttribute('aria-expanded', 'false');
    entry.spot.classList.remove('is-open');
    card.hidden = true;
    if (sheet.open) sheet.close();
    if (restoreFocus) entry.spot.focus();
  }

  // 底部弹层：点遮罩关；按 Esc 或其他方式关掉后同步状态
  sheet.addEventListener('click', function (event) {
    if (event.target === sheet) closePick(false);
  });
  sheet.addEventListener('close', function () {
    closePick(false);
  });

  // 宽屏小卡：Esc 关并回到编号；点小卡和编号以外的地方关
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && openEntry && !card.hidden) closePick(true);
  });
  document.addEventListener('pointerdown', function (event) {
    if (!openEntry || card.hidden) return;
    if (card.contains(event.target) || event.target.closest('.spot')) return;
    closePick(false);
  });
  window.addEventListener('resize', function () {
    if (openEntry && !card.hidden) closePick(false);
  });

  // ---------- 显示 / 隐藏标注：想看干净的照片时把编号点收起来 ----------
  var toggle = $('spots-toggle');
  var dotsOn = true;
  toggle.addEventListener('click', function () {
    dotsOn = !dotsOn;
    closePick(false);
    main.classList.toggle('is-dots-off', !dotsOn);
    $('spots-toggle-label').textContent = dotsOn ? '隐藏标注' : '显示标注';
  });
  if (!$('spots').children.length) toggle.hidden = true;
  onView = function (index) {
    closePick(false);
    toggle.hidden = index !== 0 || !$('spots').children.length;
  };

  // ---------- 3D 复刻：没有复刻的桌搭不显示这一块和对应入口 ----------
  var replica = $('replica');
  replica.hidden = !setup.d3;
  $('to-replica').hidden = !setup.d3;
  // 手机底部浮条：清单件数，以及和上面两个按钮同一个 3D 去处
  $('dock-count').textContent = setup.items.length;
  $('dock-3d').hidden = !setup.d3;
  if (setup.d3) {
    // 两个入口都打开 3D 小工具，并带上这张桌搭
    var buildUrl = D.local('build.html?slug=') + encodeURIComponent(setup.slug);
    $('to-replica').href = buildUrl;
    $('open-3d').href = buildUrl;
    $('dock-3d').href = buildUrl;
    $('replica-desc').textContent =
      '已经按 ' + setup.width + ' × ' + setup.depth + ' cm 的桌面和同款清单摆好了大概的样子。' +
      '拖一拖、换一换、量一量，看看放到你家合不合适。';
    $('replica-w').textContent = setup.width + ' cm';
    $('replica-d').textContent = setup.depth + ' cm';
    $('replica-svg').setAttribute(
      'aria-label',
      '等距视角的桌面线稿示意：桌上有显示器、键盘、鼠标、桌垫、台灯和杯子，标注 ' +
        setup.width + ' cm 宽、' + setup.depth + ' cm 深'
    );

    if (setup.rendered && PHOTOS) {
      var preview = mainPhoto(PHOTOS[1] || PHOTOS[0]);
      preview.style.cssText = 'display:block;width:100%;height:auto;position:static;border-radius:12px';
      preview.loading = 'lazy';
      $('replica-svg').replaceWith(preview);
      $('replica-desc').textContent = '按 152 × 75 cm 桌面重建。打开 3D 后可以挪动设备、调整桌子尺寸，检查摆放空间。';
    }
    // 滚到这里时把线稿一笔一笔画出来，只画一次
    if ($('replica-svg') && D.motionOK() && 'IntersectionObserver' in window) {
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

  // ---------- 博主的其他桌搭：同一个博主收录的其他几张，只有这一张时整块不显示 ----------
  var sameBy = D.SETUPS.filter(function (other) {
    return other !== setup && other.by === setup.by;
  });
  $('more-by').hidden = !sameBy.length;
  if (sameBy.length) {
    $('more-by-title').textContent = setup.by + ' 的其他桌搭';
    sameBy.slice(0, 4).forEach(function (other) {
      $('more-by-grid').appendChild(D.card(other, 4 / 5));
    });
    // 还没有博主主页，先用首页的搜索（搜索会匹配博主昵称）
    var byLink = $('more-by-link');
    byLink.href = D.local('index.html?q=') + encodeURIComponent(setup.by);
    byLink.textContent = '/setups?q=' + setup.by;
    byLink.insertAdjacentHTML('beforeend', D.ARROW_ICON);
  }

  // ---------- 相似桌搭：同分类优先，其次看共同标签，最后按收录顺序补齐 ----------
  // 上面「博主的其他桌搭」已经列出来的不再重复
  function score(other) {
    var shared = other.tags.filter(function (tag) {
      return setup.tags.indexOf(tag) >= 0;
    }).length;
    return (other.cat === setup.cat ? 10 : 0) + shared;
  }

  D.SETUPS.filter(function (other) {
    return other !== setup && sameBy.indexOf(other) < 0;
  }).sort(function (a, b) {
    return (score(b) - score(a)) || (a.idx - b.idx);
  }).slice(0, 4).forEach(function (other) {
    $('similar').appendChild(D.card(other, 4 / 5));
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

  // ---------- 分享：手机和支持的浏览器调起系统分享，其他情况复制链接 ----------
  // 分享的是桌搭自己的那一页，发到微信、iMessage 这些地方能带出标题和图
  var shareUrl = new URL(D.detailUrl(setup), window.location.href).href;

  function copied(ok) {
    D.toast(ok ? '链接已复制，可以发给朋友了' : '没能自动复制，地址栏里的链接可以直接分享');
  }

  // 剪贴板接口不能用时（比如不是 https 打开的），退回到老办法：选中一段隐藏文字再复制
  function copyOld() {
    var field = D.el('textarea');
    field.value = shareUrl;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (err) {
      ok = false;
    }
    field.remove();
    copied(ok);
  }

  function copyLink() {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl).then(function () {
        copied(true);
      }, copyOld);
    } else {
      copyOld();
    }
  }

  $('share').addEventListener('click', function () {
    var data = { title: setup.title + ' · deskshelf', text: setup.by + ' 的桌搭：' + setup.title, url: shareUrl };
    if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
      navigator.share(data).catch(function (err) {
        // 用户自己关掉分享面板不算失败
        if (!err || err.name !== 'AbortError') copyLink();
      });
    } else {
      copyLink();
    }
  });

  // 内容是脚本填进去的，带 #replica 进来时浏览器的锚点定位可能偏早，这里再对齐一次
  if (window.location.hash) {
    var target = document.getElementById(window.location.hash.slice(1));
    if (target && !target.hidden) target.scrollIntoView({ behavior: 'instant' });
  }
})();
