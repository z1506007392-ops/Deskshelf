/* deskshelf 照片标注小工具：选桌搭 → 放照片 → 在第一张照片上点出同款清单每件东西的位置 →
   生成一段代码粘进 photos.js。照片只在浏览器里读，不上传；压缩图用画布在本地生成再下载。
   标到一半的位置和原帖链接按桌搭存在 localStorage，刷新页面不丢（照片文件要重新选）。 */
(function () {
  'use strict';

  var D = window.Deskshelf;
  var PHOTOS = window.DESKSHELF_PHOTOS || {};
  var MAX_SIDE = 1800; // 压缩图最长边，网页上看足够清楚，文件也不大
  var QUALITY = 0.85;
  var SAVE_KEY = 'deskshelf:mark:';

  function $(id) {
    return document.getElementById(id);
  }

  // 浏览器能存 WebP 就用 WebP，不能（老的 Safari）就用 JPEG
  var EXT = (function () {
    try {
      var c = document.createElement('canvas');
      c.width = c.height = 1;
      return c.toDataURL('image/webp').indexOf('data:image/webp') === 0 ? 'webp' : 'jpg';
    } catch (e) {
      return 'jpg';
    }
  })();
  var MIME = EXT === 'webp' ? 'image/webp' : 'image/jpeg';

  var setup = null;
  var photos = []; // { src, w, h, label, file, repo }  repo: 已经在仓库里的照片，src 就是仓库里的路径
  var spots = {}; // 物品名 → [x, y]，第一张照片宽高的百分比
  var active = null; // 正在标的物品名
  var order = []; // 按详情页编号排好的物品

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function clamp(n) {
    return Math.max(0, Math.min(100, n));
  }

  // ---------- 存和读 ----------
  function save() {
    if (!setup) return;
    try {
      localStorage.setItem(SAVE_KEY + setup.slug, JSON.stringify({
        spots: spots,
        post: $('m-post').value.trim(),
        labels: photos.map(function (p) { return p.label; })
      }));
    } catch (e) {
      // 存不下就算了，不影响用
    }
  }

  function loadSaved(slug) {
    try {
      return JSON.parse(localStorage.getItem(SAVE_KEY + slug) || 'null');
    } catch (e) {
      return null;
    }
  }

  // ---------- 第 1 步：选桌搭 ----------
  var select = $('m-setup');
  D.SETUPS.forEach(function (it) {
    var option = document.createElement('option');
    option.value = it.slug;
    option.textContent = it.title + ' · ' + it.by + (PHOTOS[it.slug] ? ' · 已有照片' : '');
    select.appendChild(option);
  });

  function useSetup(slug) {
    setup = D.find(slug) || D.SETUPS[0];
    select.value = setup.slug;
    photos.forEach(function (p) {
      if (p.file) URL.revokeObjectURL(p.src);
    });
    photos = [];
    spots = {};
    order = [];
    D.groupItems(setup.items).forEach(function (group) {
      order = order.concat(group.items);
    });
    var names = order.map(function (item) { return item.name; });

    // 先拿 photos.js 里已经写好的，再用这台浏览器里没标完的盖上去
    var real = PHOTOS[setup.slug] || {};
    (real.photos || []).forEach(function (p, i) {
      photos.push({ src: p.src, w: p.w, h: p.h, label: p.label || defaultLabel(i), repo: true });
    });
    var startSpots = real.spots || {};
    var post = real.post || '';
    var saved = loadSaved(setup.slug);
    if (saved) {
      startSpots = saved.spots || startSpots;
      post = saved.post != null ? saved.post : post;
      (saved.labels || []).forEach(function (label, i) {
        if (photos[i] && label) photos[i].label = label;
      });
    }
    var dropped = 0;
    Object.keys(startSpots).forEach(function (name) {
      var at = startSpots[name];
      if (names.indexOf(name) < 0) {
        dropped += 1;
        return;
      }
      if (at && at.length === 2) spots[name] = [clamp(+at[0]), clamp(+at[1])];
    });
    $('m-post').value = post;

    var note = setup.items.length + ' 件同款，路径 /setups/' + setup.slug + '。';
    if (real.photos) note += ' photos.js 里已经有 ' + real.photos.length + ' 张照片，下面接着改就行。';
    if (dropped) note += ' 有 ' + dropped + ' 个旧位置对应的物品已经不在清单里，没有带过来。';
    $('m-setup-note').textContent = note;

    active = firstOpen(null);
    renderPhotos();
    renderStage();
    renderItems();
    renderOutput();
    history.replaceState(null, '', '?slug=' + encodeURIComponent(setup.slug));
  }

  select.addEventListener('change', function () {
    useSetup(select.value);
  });

  function defaultLabel(i) {
    return i === 0 ? '全景' : '图 ' + (i + 1);
  }

  // ---------- 第 2 步：照片 ----------
  $('m-files').addEventListener('change', function (event) {
    var files = Array.prototype.slice.call(event.target.files || []);
    event.target.value = '';
    files.forEach(addFile);
  });

  function addFile(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      D.toast(file.name + ' 不是 JPG、PNG 或 WebP，没有放进来');
      return;
    }
    var src = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      photos.push({
        src: src,
        w: img.naturalWidth,
        h: img.naturalHeight,
        label: defaultLabel(photos.length),
        file: file,
        img: img
      });
      renderPhotos();
      if (photos.length === 1) renderStage();
      renderOutput();
      save();
    };
    img.onerror = function () {
      URL.revokeObjectURL(src);
      D.toast(file.name + ' 打不开，换一张试试');
    };
    img.src = src;
  }

  // 压缩以后的尺寸：最长边不超过 MAX_SIDE，原图更小就不放大
  function outSize(p) {
    if (!p.file) return { w: p.w, h: p.h };
    var k = Math.min(1, MAX_SIDE / Math.max(p.w, p.h));
    return { w: Math.round(p.w * k), h: Math.round(p.h * k) };
  }

  function outSrc(p, i) {
    return p.repo ? p.src : 'photos/' + setup.slug + '/' + (i + 1) + '.' + EXT;
  }

  function download(p, i) {
    var size = outSize(p);
    var canvas = document.createElement('canvas');
    canvas.width = size.w;
    canvas.height = size.h;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(p.img, 0, 0, size.w, size.h);
    canvas.toBlob(function (blob) {
      if (!blob) {
        D.toast('这个浏览器存不了压缩图，换 Chrome 试试');
        return;
      }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (i + 1) + '.' + EXT;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      D.toast('已下载 ' + a.download + '，' + Math.round(blob.size / 1024) + ' KB');
    }, MIME, QUALITY);
  }

  function smallBtn(text, onClick) {
    var b = D.el('button', 'btn btn--sm', text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function renderPhotos() {
    var list = $('m-photos');
    list.textContent = '';
    photos.forEach(function (p, i) {
      var li = D.el('li', 'mphoto');
      var thumb = document.createElement('img');
      thumb.className = 'mphoto__thumb';
      thumb.src = p.src;
      thumb.alt = '';
      li.appendChild(thumb);

      var info = D.el('div', 'mphoto__info');
      var label = document.createElement('input');
      label.className = 'mphoto__label';
      label.type = 'text';
      label.value = p.label;
      label.setAttribute('aria-label', '第 ' + (i + 1) + ' 张照片的名字');
      label.addEventListener('input', function () {
        p.label = label.value.trim() || defaultLabel(i);
        renderOutput();
        save();
      });
      info.appendChild(label);
      var size = outSize(p);
      var meta = (i === 0 ? '第 1 张 · 编号标在这张上 · ' : '第 ' + (i + 1) + ' 张 · ') +
        (p.repo ? '已在仓库：' + p.src : '存成 ' + outSrc(p, i) + ' · ' + size.w + ' × ' + size.h);
      info.appendChild(D.el('p', 'mphoto__meta', meta));
      var ratio = p.w / p.h;
      if (ratio < 0.8 || ratio > 2) {
        info.appendChild(D.el('p', 'mphoto__meta mphoto__meta--warn',
          ratio < 0.8 ? '这张比 4:5 还窄，详情页大图两边会留空，最好先裁一下' : '这张比 2:1 还扁，详情页大图上下会留空，最好先裁一下'));
      }
      li.appendChild(info);

      var actions = D.el('div', 'mphoto__actions');
      if (p.file) {
        actions.appendChild(smallBtn('下载压缩图', function () { download(p, i); }));
      }
      if (i > 0) {
        actions.appendChild(smallBtn('设为第一张', function () {
          if (Object.keys(spots).length && !window.confirm('换了第一张，已经标好的位置会清空。继续吗？')) return;
          var before = photos.slice();
          photos.splice(i, 1);
          photos.unshift(p);
          relabel(before);
          spots = {};
          active = firstOpen(null);
          renderAll();
        }));
      }
      actions.appendChild(smallBtn('拿掉', function () {
        if (i === 0 && Object.keys(spots).length && !window.confirm('拿掉第一张，已经标好的位置会清空。继续吗？')) return;
        if (p.file) URL.revokeObjectURL(p.src);
        var before = photos.slice();
        photos.splice(i, 1);
        relabel(before);
        if (i === 0) {
          spots = {};
          active = firstOpen(null);
        }
        renderAll();
      }));
      li.appendChild(actions);
      list.appendChild(li);
    });
  }

  // 换了顺序以后，还是默认名字（全景、图 2……）的照片按新位置重新起名，自己改过的名字不动
  function relabel(before) {
    photos.forEach(function (p, i) {
      if (p.label === defaultLabel(before.indexOf(p))) p.label = defaultLabel(i);
    });
  }

  function renderAll() {
    renderPhotos();
    renderStage();
    renderItems();
    renderOutput();
    save();
  }

  // ---------- 第 3 步：标位置 ----------
  var frame = $('m-frame');
  var stageImg = $('m-img');
  var layer = $('m-spots');

  function renderStage() {
    var first = photos[0];
    $('m-stage-empty').hidden = !!first;
    frame.hidden = !first;
    if (first && stageImg.getAttribute('src') !== first.src) {
      stageImg.src = first.src;
      stageImg.alt = setup.title + '：' + first.label;
    }
    renderSpots();
  }

  function numberOf(name) {
    for (var i = 0; i < order.length; i++) {
      if (order[i].name === name) return i + 1;
    }
    return 0;
  }

  function firstOpen(after) {
    var start = after ? order.findIndex(function (item) { return item.name === after; }) + 1 : 0;
    for (var k = 0; k < order.length; k++) {
      var item = order[(start + k) % order.length];
      if (!spots[item.name]) return item.name;
    }
    return null;
  }

  function renderSpots() {
    layer.textContent = '';
    if (!photos[0]) return;
    order.forEach(function (item) {
      var at = spots[item.name];
      if (!at) return;
      var spot = D.el('button', 'spot');
      spot.type = 'button';
      spot.style.left = at[0] + '%';
      spot.style.top = at[1] + '%';
      spot.title = item.name;
      spot.setAttribute('aria-label', '第 ' + numberOf(item.name) + ' 件：' + item.name + '，横 ' + at[0] + '%，竖 ' + at[1] + '%');
      spot.appendChild(D.el('span', 'spot__num', String(numberOf(item.name))));
      spot.classList.toggle('is-active', item.name === active);
      spot.dataset.name = item.name;
      layer.appendChild(spot);
    });
  }

  function pointAt(event) {
    var rect = frame.getBoundingClientRect();
    return [
      round1(clamp((event.clientX - rect.left) / rect.width * 100)),
      round1(clamp((event.clientY - rect.top) / rect.height * 100))
    ];
  }

  function changed() {
    renderSpots();
    renderItems();
    renderOutput();
    save();
  }

  var drag = null;

  frame.addEventListener('pointerdown', function (event) {
    if (event.button !== 0) return;
    var spot = event.target.closest('.spot');
    event.preventDefault();
    if (spot) {
      // 拖已经放好的编号点
      active = spot.dataset.name;
      drag = { name: active, spot: spot, id: event.pointerId };
      frame.setPointerCapture(event.pointerId);
      spot.classList.add('is-drag');
      renderItems();
      layer.querySelectorAll('.spot').forEach(function (node) {
        node.classList.toggle('is-active', node === spot);
      });
      spot.focus({ preventScroll: true });
      return;
    }
    if (!active) {
      D.toast(firstOpen(null) ? '先在右边选一件，再点照片' : '都标完了，想改哪件就拖它的编号点');
      return;
    }
    var name = active;
    spots[name] = pointAt(event);
    active = firstOpen(name);
    changed();
  });

  frame.addEventListener('pointermove', function (event) {
    if (!drag || event.pointerId !== drag.id) return;
    var at = pointAt(event);
    spots[drag.name] = at;
    drag.spot.style.left = at[0] + '%';
    drag.spot.style.top = at[1] + '%';
  });

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    var name = drag.name;
    drag = null;
    changed();
    var spot = layer.querySelector('.spot.is-active');
    if (spot && spot.dataset.name === name) spot.focus({ preventScroll: true });
  }
  frame.addEventListener('pointerup', endDrag);
  frame.addEventListener('pointercancel', endDrag);

  // 选中编号点后：方向键挪 0.5%（按住 Shift 挪 2%），Delete 或退格删掉
  layer.addEventListener('keydown', function (event) {
    var spot = event.target.closest('.spot');
    if (!spot) return;
    var name = spot.dataset.name;
    var step = event.shiftKey ? 2 : 0.5;
    var move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (move) {
      event.preventDefault();
      var at = spots[name];
      spots[name] = [round1(clamp(at[0] + move[0])), round1(clamp(at[1] + move[1]))];
      active = name;
      changed();
      var again = layer.querySelector('.spot.is-active');
      if (again) again.focus({ preventScroll: true });
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      delete spots[name];
      active = name;
      changed();
    }
  });

  function renderItems() {
    var holder = $('m-items');
    holder.textContent = '';
    var n = 0;
    D.groupItems(setup.items).forEach(function (group) {
      var section = D.el('div', 'mgroup');
      section.appendChild(D.el('p', 'mgroup__name', group.name));
      var list = D.el('ul', 'mgroup__list');
      group.items.forEach(function (item) {
        n += 1;
        var done = !!spots[item.name];
        var li = D.el('li', 'mitem');
        li.classList.toggle('is-done', done);
        li.classList.toggle('is-active', item.name === active);
        var pick = D.el('button', 'mitem__pick');
        pick.type = 'button';
        pick.setAttribute('aria-pressed', String(item.name === active));
        pick.appendChild(D.el('span', 'mitem__num', String(n)));
        pick.appendChild(D.el('span', 'mitem__name', item.name));
        pick.addEventListener('click', function () {
          active = item.name;
          renderSpots();
          renderItems();
        });
        li.appendChild(pick);
        var clear = D.el('button', 'mitem__clear', '清除');
        clear.type = 'button';
        clear.hidden = !done;
        clear.setAttribute('aria-label', '清除位置：' + item.name);
        clear.addEventListener('click', function () {
          delete spots[item.name];
          active = item.name;
          changed();
        });
        li.appendChild(clear);
        list.appendChild(li);
      });
      section.appendChild(list);
      holder.appendChild(section);
    });
    var count = Object.keys(spots).length;
    $('m-count').textContent = '已标 ' + count + ' / ' + order.length + ' 件' +
      (active ? ' · 正在标第 ' + numberOf(active) + ' 件' : (count === order.length && count ? ' · 全部标完' : ''));
  }

  // ---------- 第 4 步：生成代码 ----------
  $('m-post').addEventListener('input', function () {
    renderOutput();
    save();
  });

  function q(text) {
    return "'" + String(text).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  }

  function renderOutput() {
    var how = $('m-how');
    how.textContent = '';
    function step(html) {
      var li = document.createElement('li');
      li.innerHTML = html;
      how.appendChild(li);
    }
    function code(text) {
      var c = document.createElement('code');
      c.textContent = text;
      return c.outerHTML;
    }

    if (!photos.length) {
      $('m-code').value = '';
      step('先在第 2 步放至少一张照片。');
      return;
    }

    var fresh = photos.filter(function (p) { return !p.repo; });
    if (fresh.length) {
      var names = [];
      photos.forEach(function (p, i) {
        if (!p.repo) names.push(code(outSrc(p, i)));
      });
      step('在第 2 步点「下载压缩图」，把下载的文件放进仓库，路径分别是 ' + names.join('、') + '。');
    }
    step('打开仓库里的 ' + code('photos.js') + '，把下面这段粘到 ' + code('window.DESKSHELF_PHOTOS = {') + ' 和 ' + code('};') +
      ' 中间。' + (PHOTOS[setup.slug] ? '这张桌搭原来那一段先删掉。' : ''));
    step('合进 main 以后，线上版一两分钟内就会换上照片。');

    var lines = [];
    lines.push('  ' + q(setup.slug) + ': {');
    // 还留着原来的渲染图时，「3D 渲染示例」的标记也要带上；全换成真实照片就不带了
    if ((PHOTOS[setup.slug] || {}).render && photos.some(function (p) { return p.repo; })) lines.push('    render: true,');
    lines.push('    photos: [');
    photos.forEach(function (p, i) {
      var size = outSize(p);
      lines.push('      { src: ' + q(outSrc(p, i)) + ', w: ' + size.w + ', h: ' + size.h + ', label: ' + q(p.label) + ' }' +
        (i < photos.length - 1 ? ',' : ''));
    });
    lines.push('    ],');
    var post = $('m-post').value.trim();
    if (/^https:\/\//.test(post)) lines.push('    post: ' + q(post) + ',');
    var placed = order.filter(function (item) { return spots[item.name]; });
    lines.push('    spots: {');
    placed.forEach(function (item, i) {
      var at = spots[item.name];
      lines.push('      ' + q(item.name) + ': [' + at[0] + ', ' + at[1] + ']' + (i < placed.length - 1 ? ',' : ''));
    });
    lines.push('    }');
    lines.push('  },');
    $('m-code').value = lines.join('\n');
  }

  $('m-copy').addEventListener('click', function () {
    var text = $('m-code').value;
    if (!text) {
      D.toast('还没有可以复制的代码');
      return;
    }
    function fallback() {
      $('m-code').select();
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      D.toast(ok ? '代码已复制' : '没复制成功，选中文本框里的内容手动复制');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        D.toast('代码已复制');
      }, fallback);
    } else {
      fallback();
    }
  });

  useSetup(new URLSearchParams(window.location.search).get('slug'));
})();
