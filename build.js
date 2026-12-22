/* deskshelf 3D 摆一摆：把一张桌搭的布局搬进 3D，拖动摆放、换成自己的桌子尺寸、检查放不放得下。
   用的是 vendor/three.min.js（three.js r159，全局变量 THREE），视角控制和拖拽是这里自己写的。
   单位一律是厘米。场景坐标：后墙内侧是 z = 0，往前（朝向坐着的人）是 +z，地面是 y = 0。
   物品的 x、z 记的是相对桌面中心的位置，所以改桌子尺寸、挪桌子时，桌上的东西跟着桌子走。 */
(function () {
  'use strict';

  var D = window.Deskshelf;
  var Sketch = window.DeskSketch;
  var T = window.THREE;

  function $(id) {
    return document.getElementById(id);
  }

  var PI = Math.PI;
  var DEG = PI / 180;
  var WALL_GAP = 3; // 桌子离墙的距离
  var WALL_H = 250;
  var TOP_T = 3; // 桌板厚度
  var NOOP = function () {};

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function round(v, step) {
    step = step || 1;
    return Math.round(v / step) * step;
  }

  // ---------- 颜色 ----------
  var COLOR = {
    light: '#F1F0EC', white: '#FBFBF9', dark: '#36363B', black: '#202024',
    oak: '#DEC6A2', walnut: '#86603F', felt: '#BDB8AE', fabric: '#56565C', sage: '#B9C7B0', sand: '#E4D9C6',
    screen: '#2E3137', glass: '#41454D', metal: '#C3C5C8', steel: '#8F9297',
    keys: '#FFFFFF', keysDark: '#45454B', leaf: '#93B283', leaf2: '#6F9262', pot: '#D39D7D', paper: '#FFFFFF',
    brass: '#C9A65F', book1: '#DCD5C8', book2: '#A6B8C5', book3: '#CF9580',
    floor: '#ECEAE5', wall: '#F8F7F3', rug: '#E3DFD7'
  };

  // 可以给用户挑的颜色和它们的中文名
  var TONE_NAME = {
    white: '白', light: '浅灰', dark: '深灰', black: '黑', oak: '原木', walnut: '胡桃',
    felt: '毛毡灰', fabric: '布面深灰', sage: '灰绿', sand: '米色', metal: '银', brass: '黄铜', pot: '陶土'
  };

  var mats = {};
  function M(key) {
    if (!mats[key]) mats[key] = new T.MeshLambertMaterial({ color: COLOR[key] || key });
    return mats[key];
  }

  var EDGE = new T.LineBasicMaterial({ color: 0x151515, transparent: true, opacity: 0.72 });
  // 深色的面上黑线看不见，改用浅一点的灰线
  var EDGE_ON_DARK = new T.LineBasicMaterial({ color: 0x77777f, transparent: true, opacity: 0.9 });
  var EDGE_SEL = new T.LineBasicMaterial({ color: 0xe8542a });
  var EDGE_WARN = new T.LineBasicMaterial({ color: 0xd92d20 });

  // ---------- 拼模型用的小工具：每块都带一圈描边，和站里的线稿是一个味道 ----------
  function part(g, geo, tone, x, y, z, opt) {
    opt = opt || {};
    var mesh = new T.Mesh(geo, M(tone));
    mesh.position.set(x, y, z);
    if (opt.rx) mesh.rotation.x = opt.rx;
    if (opt.ry) mesh.rotation.y = opt.ry;
    if (opt.rz) mesh.rotation.z = opt.rz;
    if (opt.s) mesh.scale.set(opt.s[0], opt.s[1], opt.s[2]);
    mesh.castShadow = opt.shadow !== false;
    mesh.receiveShadow = true;
    if (!opt.noEdge) {
      var base = (isDark(tone) || tone === 'screen' || tone === 'glass' || tone === 'keysDark') ? EDGE_ON_DARK : EDGE;
      var edges = new T.LineSegments(new T.EdgesGeometry(geo, opt.edge || 28), base);
      edges.raycast = NOOP;
      edges.userData.edge = true;
      edges.userData.base = base;
      mesh.add(edges);
    }
    g.add(mesh);
    return mesh;
  }

  // 长方体：x、z 是底面中心，y 是底面高度
  function box(g, w, h, d, x, y, z, tone, opt) {
    return part(g, new T.BoxGeometry(w, h, d), tone, x, y + h / 2, z, opt);
  }

  function cyl(g, r1, r2, h, x, y, z, tone, opt) {
    return part(g, new T.CylinderGeometry(r1, r2, h, (opt && opt.seg) || 28), tone, x, y + h / 2, z, opt);
  }

  // 两点之间的一根细杆
  var UP = new T.Vector3(0, 1, 0);
  function rod(g, a, b, r, tone) {
    var va = new T.Vector3(a[0], a[1], a[2]);
    var vb = new T.Vector3(b[0], b[1], b[2]);
    var dir = vb.clone().sub(va);
    var mesh = part(g, new T.CylinderGeometry(r, r, dir.length(), 10), tone, 0, 0, 0, { noEdge: true });
    mesh.position.copy(va).add(vb).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
    return mesh;
  }

  // 低多边形的一团叶子
  function blob(g, r, x, y, z, tone, s) {
    return part(g, new T.IcosahedronGeometry(r, 0), tone, x, y, z, { s: s || [1, 1, 1], edge: 1 });
  }

  function pivot(g, x, y, z, rx, ry) {
    var p = new T.Group();
    p.position.set(x, y, z);
    p.rotation.x = rx || 0;
    p.rotation.y = ry || 0;
    g.add(p);
    return p;
  }

  function isDark(t) {
    return t === 'dark' || t === 'black' || t === 'walnut' || t === 'fabric';
  }

  // ---------- 素材库 ----------
  // w、d、h 是外形尺寸；on 是放在哪：desk 桌面、floor 地上、under 桌板下面；
  // level 决定谁能垫在谁下面：0 桌垫地毯，1 增高架支架，2 一般物品，3 挂在显示器上；
  // platform 是能在上面放东西的物品的上表面高度
  var GROUPS = [
    ['screen', '屏幕'], ['input', '键鼠'], ['top', '桌面'], ['light', '灯具'], ['deco', '摆件'], ['floor', '地上和桌下']
  ];
  var CAT = {};
  var ORDER = [];

  function def(id, o) {
    o.id = id;
    o.level = o.level == null ? 2 : o.level;
    o.on = o.on || 'desk';
    CAT[id] = o;
    ORDER.push(id);
  }

  function monitor(w, h, d) {
    return function (g, t) {
      var zn = -d / 2 + 5;
      box(g, 24, 1.2, d - 2, 0, 0, 0, t);
      box(g, 4.5, 16, 3, 0, 1.2, zn, t);
      box(g, w, h - 9, 2.4, 0, 9, zn + 3, t);
      box(g, w - 1.6, h - 10.6, 0.2, 0, 9.8, zn + 4.3, 'screen', { edge: 80, shadow: false });
    };
  }

  def('mon24', { name: '24 英寸显示器', group: 'screen', kind: '显示器', w: 54, d: 18, h: 41, monitor: true, tone: 'dark', tones: ['dark', 'black', 'white', 'light'], build: monitor(54, 41, 18) });
  def('mon27', { name: '27 英寸显示器', group: 'screen', kind: '显示器', w: 61, d: 20, h: 46, monitor: true, tone: 'dark', tones: ['dark', 'black', 'white', 'light'], build: monitor(61, 46, 20) });
  def('mon32', { name: '32 英寸显示器', group: 'screen', kind: '显示器', w: 72, d: 22, h: 52, monitor: true, tone: 'dark', tones: ['dark', 'black', 'white', 'light'], build: monitor(72, 52, 22) });
  def('mon34', {
    name: '34 英寸带鱼屏', group: 'screen', kind: '显示器', w: 81, d: 24, h: 45, monitor: true, tone: 'black', tones: ['dark', 'black', 'white'],
    build: function (g, t) {
      var zn = -24 / 2 + 5;
      box(g, 30, 1.2, 20, 0, 0, 0, t);
      box(g, 5, 16, 3, 0, 1.2, zn, t);
      var R = 95;
      var n = 7;
      var span = 80 / R;
      var seg = 80 / n;
      for (var i = 0; i < n; i++) {
        var a = -span / 2 + span * (i + 0.5) / n;
        var x = R * Math.sin(a);
        var z = zn + 3 + R * (1 - Math.cos(a));
        part(g, new T.BoxGeometry(seg + 0.4, 36, 2.4), t, x, 9 + 18, z, { ry: -a });
        part(g, new T.BoxGeometry(seg + 0.4, 34.4, 0.2), 'screen', x + 1.3 * Math.sin(a), 9 + 18, z + 1.3 * Math.cos(a), { ry: -a, edge: 80, shadow: false });
      }
    }
  });
  def('monV', { name: '竖放的显示器', group: 'screen', kind: '显示器', w: 36, d: 20, h: 70, monitor: true, tone: 'dark', tones: ['dark', 'black', 'white', 'light'], build: monitor(36, 70, 20) });
  def('laptop', {
    name: '笔记本电脑', group: 'screen', kind: '显示器', w: 31, d: 22, h: 21, tone: 'metal', tones: ['metal', 'dark', 'light'],
    build: function (g, t) {
      box(g, 31, 1.5, 22, 0, 0, 0, t);
      box(g, 26, 0.15, 9, 0, 1.5, -3.5, isDark(t) ? 'keysDark' : 'keys', { edge: 80 });
      box(g, 10, 0.1, 5.5, 0, 1.5, 6.5, 'light', { edge: 80 });
      var p = pivot(g, 0, 1.5, -10.6, -0.3);
      box(p, 31, 21, 0.8, 0, 0, 0.4, t);
      box(p, 29, 18.5, 0.1, 0, 1.3, 0.85, 'screen', { edge: 80, shadow: false });
    }
  });
  def('crt', {
    name: 'CRT 显示器', group: 'screen', kind: '显示器', w: 40, d: 40, h: 38, tone: 'sand', tones: ['sand', 'light', 'dark'],
    build: function (g, t) {
      box(g, 24, 4, 22, 0, 0, -2, t);
      box(g, 40, 34, 26, 0, 4, 1, t);
      box(g, 32, 28, 12, 0, 7, -18, t);
      box(g, 32, 25, 0.4, 0, 8.5, 14.1, 'screen', { edge: 80, shadow: false });
    }
  });
  def('tablet', {
    name: '平板和支架', group: 'screen', kind: '绘图', w: 26, d: 16, h: 19, tone: 'dark', tones: ['dark', 'light'],
    build: function (g) {
      box(g, 14, 1, 12, 0, 0, 0, 'metal');
      rod(g, [0, 1, -4], [0, 9, -1], 0.6, 'metal');
      var p = pivot(g, 0, 2, 1, -0.42);
      box(p, 25, 17, 0.8, 0, 0, 0, 'dark');
      box(p, 23.4, 15.4, 0.1, 0, 0.8, 0.45, 'screen', { edge: 80, shadow: false });
    }
  });

  function keyboard(w, d) {
    return function (g, t) {
      box(g, w, 2, d, 0, 0, 0, t);
      var rows = 5;
      var rd = (d - 2.4) / rows;
      for (var i = 0; i < rows; i++) {
        box(g, w - 2.4, 1.2, rd - 0.45, 0, 2, -d / 2 + 1.2 + rd * (i + 0.5), isDark(t) ? 'keysDark' : 'keys', { shadow: false });
      }
    };
  }

  def('kbFull', { name: '全尺寸键盘', group: 'input', kind: '键盘', w: 44, d: 14, h: 3.2, tone: 'light', tones: ['white', 'light', 'dark', 'black'], build: keyboard(44, 14) });
  def('kb75', { name: '75% 键盘', group: 'input', kind: '键盘', w: 32, d: 13, h: 3.4, tone: 'light', tones: ['white', 'light', 'dark', 'black', 'sage'], build: keyboard(32, 13) });
  def('kbSplit', {
    name: '分体键盘', group: 'input', kind: '键盘', w: 46, d: 16, h: 3.2, tone: 'dark', tones: ['white', 'light', 'dark', 'black'],
    build: function (g, t) {
      [-1, 1].forEach(function (side) {
        var p = pivot(g, side * 11.5, 0, 0, 0, -side * 0.14);
        keyboard(19, 13.5)(p, t);
      });
    }
  });
  def('mouse', {
    name: '鼠标', group: 'input', kind: '鼠标', w: 6.5, d: 12, h: 3.8, tone: 'light', tones: ['white', 'light', 'dark', 'black'],
    build: function (g, t) {
      part(g, new T.SphereGeometry(1, 24, 12, 0, PI * 2, 0, PI / 2), t, 0, 0, 0, { s: [3.25, 3.8, 6], edge: 45 });
      box(g, 0.6, 0.6, 1.4, 0, 3.4, -2.2, 'dark', { noEdge: true });
    }
  });
  def('trackball', {
    name: '轨迹球', group: 'input', kind: '鼠标', w: 10, d: 13, h: 6, tone: 'light', tones: ['light', 'dark'],
    build: function (g, t) {
      box(g, 10, 2.8, 13, 0, 0, 0, t);
      part(g, new T.SphereGeometry(3.1, 20, 14), 'brass', 0, 3.2, -0.5, { edge: 60 });
    }
  });
  def('drawpad', {
    name: '数位板', group: 'input', kind: '绘图', w: 35, d: 23, h: 1, tone: 'dark', tones: ['dark', 'light'],
    build: function (g, t) {
      box(g, 35, 0.9, 23, 0, 0, 0, t);
      box(g, 25, 0.1, 16, 2.5, 0.9, 0, 'screen', { edge: 80 });
      rod(g, [-14, 1.4, -6], [-13, 1.4, 8], 0.5, 'black');
    }
  });

  def('mat', { name: '桌垫 90 × 40', group: 'top', kind: '桌垫', w: 90, d: 40, h: 0.4, level: 0, platform: 0.4, tone: 'felt', tones: ['felt', 'fabric', 'black', 'sand', 'sage', 'walnut'], build: function (g, t) { box(g, 90, 0.4, 40, 0, 0, 0, t, { shadow: false }); } });
  def('matS', { name: '桌垫 70 × 30', group: 'top', kind: '桌垫', w: 70, d: 30, h: 0.4, level: 0, platform: 0.4, tone: 'felt', tones: ['felt', 'fabric', 'sand', 'sage', 'walnut'], build: function (g, t) { box(g, 70, 0.4, 30, 0, 0, 0, t, { shadow: false }); } });
  def('matXL', { name: '大号鼠标垫 120 × 50', group: 'top', kind: '桌垫', w: 120, d: 50, h: 0.3, level: 0, platform: 0.3, tone: 'black', tones: ['black', 'fabric', 'felt', 'sand'], build: function (g, t) { box(g, 120, 0.3, 50, 0, 0, 0, t, { shadow: false }); } });
  def('riser', {
    name: '显示器增高架', group: 'top', kind: '支架', w: 60, d: 22, h: 10, level: 1, platform: 10, tone: 'oak', tones: ['oak', 'walnut', 'white', 'black'],
    build: function (g, t) {
      box(g, 60, 1.8, 22, 0, 8.2, 0, t);
      box(g, 1.8, 8.2, 22, -29.1, 0, 0, t);
      box(g, 1.8, 8.2, 22, 29.1, 0, 0, t);
    }
  });
  def('laptopStand', {
    name: '笔记本支架', group: 'top', kind: '支架', w: 26, d: 24, h: 12, level: 1, platform: 12, tone: 'metal', tones: ['metal', 'dark', 'oak'],
    build: function (g, t) {
      box(g, 1.2, 10.8, 20, -11, 0, 0, t);
      box(g, 1.2, 10.8, 20, 11, 0, 0, t);
      box(g, 26, 1.2, 24, 0, 10.8, 0, t);
    }
  });
  def('arm', {
    name: '显示器挂臂', group: 'top', kind: '支架', w: 12, d: 12, h: 44, tone: 'black', tones: ['black', 'white', 'metal'],
    build: function (g, t) {
      box(g, 7, 6, 8, 0, -6, -2, t);
      cyl(g, 1.6, 1.6, 38, 0, 0, -2, t);
      rod(g, [0, 36, -2], [0, 40, 10], 1.2, t);
      box(g, 6, 6, 2, 0, 37, 10, t);
    }
  });
  def('dock', { name: '扩展坞', group: 'top', kind: '配件', w: 12, d: 6, h: 2.2, tone: 'dark', tones: ['dark', 'metal', 'light'], build: function (g, t) { box(g, 12, 2.2, 6, 0, 0, 0, t); } });
  def('typewriter', {
    name: '打字机', group: 'top', kind: '键盘', w: 34, d: 28, h: 19, tone: 'sage', tones: ['sage', 'dark', 'sand'],
    build: function (g, t) {
      box(g, 32, 6, 26, 0, 0, 1, t);
      box(g, 30, 5, 11, 0, 6, -6, t);
      box(g, 26, 1, 10, 0, 6, 7, 'keysDark', { shadow: false });
      part(g, new T.CylinderGeometry(1.8, 1.8, 34, 16), 'dark', 0, 12.6, -6, { rz: PI / 2 });
      box(g, 21, 7, 0.2, 0, 12.6, -7.2, 'paper');
    }
  });

  def('lamp', {
    name: '台灯', group: 'light', kind: '灯具', w: 18, d: 16, h: 42, tone: 'black', tones: ['black', 'white', 'brass', 'dark'],
    build: function (g, t) {
      cyl(g, 7, 7.4, 1.6, -4, 0, 2, t);
      rod(g, [-4, 1.6, 2], [-2, 30, -4], 0.6, t);
      rod(g, [-2, 30, -4], [7, 36, 4], 0.6, t);
      var shade = part(g, new T.CylinderGeometry(1.8, 5.6, 7, 24, 1, true), t, 8.5, 32.5, 5.5, { rz: 0.5, edge: 50 });
      // 灯罩是开口的，里外两面都要画
      shade.material = new T.MeshLambertMaterial({ color: COLOR[t] || t, side: T.DoubleSide });
    }
  });
  def('lightbar', {
    name: '屏幕挂灯', group: 'light', kind: '灯具', w: 45, d: 8, h: 3, level: 3, tone: 'black', tones: ['black', 'white', 'metal'],
    build: function (g, t) {
      part(g, new T.CylinderGeometry(1.4, 1.4, 45, 18), t, 0, 2.4, 0.6, { rz: PI / 2 });
      box(g, 5, 2.4, 6, 0, 0, -1, t);
    }
  });
  def('floorLamp', {
    name: '落地灯', group: 'light', kind: '灯具', on: 'floor', w: 30, d: 30, h: 160, tone: 'black', tones: ['black', 'white', 'brass'],
    build: function (g, t) {
      cyl(g, 14, 15, 2, 0, 0, 0, t);
      rod(g, [0, 2, 0], [0, 140, 0], 1, t);
      cyl(g, 14, 18, 20, 0, 140, 0, 'paper', { seg: 32 });
    }
  });

  def('plant', {
    name: '小盆栽', group: 'deco', kind: '摆件', w: 12, d: 12, h: 24, tone: 'pot', tones: ['pot', 'white', 'dark'],
    build: function (g, t) {
      cyl(g, 5.6, 4.4, 10, 0, 0, 0, t);
      blob(g, 4.6, 0, 15, 0, 'leaf');
      blob(g, 3.6, -3.4, 19, 1.2, 'leaf2');
      blob(g, 3.8, 3.2, 18, -1.4, 'leaf');
    }
  });
  def('mug', {
    name: '马克杯', group: 'deco', kind: '摆件', w: 12, d: 9, h: 10, tone: 'white', tones: ['white', 'dark', 'sand', 'sage'],
    build: function (g, t) {
      cyl(g, 4.2, 4, 9.5, -1.2, 0, 0, t);
      part(g, new T.TorusGeometry(2.5, 0.6, 8, 16, PI), t, 3, 4.75, 0, { rz: -PI / 2, edge: 60 });
    }
  });
  def('books', {
    name: '一摞书', group: 'deco', kind: '收纳', w: 23, d: 17, h: 9, tone: 'book1', tones: null,
    build: function (g) {
      box(g, 22, 3, 16, 0, 0, 0, 'book1', { ry: 0.04 });
      box(g, 20, 2.5, 15, 0.6, 3, 0, 'book2', { ry: -0.09 });
      box(g, 21, 3.4, 15.5, -0.6, 5.5, 0.4, 'book3', { ry: 0.12 });
    }
  });
  def('speaker', {
    name: '桌面音箱', group: 'deco', kind: '摆件', w: 10, d: 14, h: 17, tone: 'dark', tones: ['dark', 'white', 'walnut'],
    build: function (g, t) {
      box(g, 10, 17, 14, 0, 0, 0, t);
      part(g, new T.CylinderGeometry(3.3, 3.3, 0.6, 24), 'screen', 0, 5.6, 7.1, { rx: PI / 2 });
      part(g, new T.CylinderGeometry(1.4, 1.4, 0.6, 18), 'screen', 0, 12.6, 7.1, { rx: PI / 2 });
    }
  });
  def('headphones', {
    name: '耳机和耳机架', group: 'deco', kind: '摆件', w: 18, d: 12, h: 26, tone: 'black', tones: ['black', 'white', 'walnut'],
    build: function (g, t) {
      cyl(g, 6, 6.4, 1.2, 0, 0, 0, t);
      rod(g, [0, 1.2, 0], [0, 23.5, 0], 0.7, 'metal');
      box(g, 3, 1.2, 9, 0, 23, 0, t);
      part(g, new T.TorusGeometry(7.2, 1, 8, 24, PI), 'dark', 0, 17.6, 0, { edge: 60 });
      box(g, 3, 7, 6.5, -7.2, 9.4, 0, 'dark');
      box(g, 3, 7, 6.5, 7.2, 9.4, 0, 'dark');
    }
  });
  def('radio', {
    name: '收音机', group: 'deco', kind: '摆件', w: 26, d: 12, h: 15, tone: 'walnut', tones: ['walnut', 'oak', 'sand'],
    build: function (g, t) {
      box(g, 26, 15, 12, 0, 0, 0, t);
      box(g, 11, 9, 0.3, -5.5, 3, 6.1, 'felt', { shadow: false });
      part(g, new T.CylinderGeometry(3, 3, 0.8, 24), 'brass', 7, 7.5, 6.3, { rx: PI / 2 });
      rod(g, [9, 15, -3], [17, 31, -3], 0.3, 'metal');
    }
  });
  def('pcDesk', {
    name: '主机（放桌上）', group: 'deco', kind: '配件', w: 21, d: 45, h: 45, tone: 'dark', tones: ['dark', 'white', 'black'],
    build: pcBuild
  });

  function pcBuild(g, t) {
    box(g, 21, 45, 45, 0, 0, 0, t);
    box(g, 17, 39, 0.3, 0, 3, 22.6, 'glass', { shadow: false });
    cyl(g, 0.9, 0.9, 0.4, 6, 41, 22.5, 'metal', { rx: PI / 2, noEdge: true });
  }

  def('minipc', {
    name: '迷你主机', group: 'deco', kind: '配件', w: 20, d: 20, h: 9.5, tone: 'metal', tones: ['metal', 'dark', 'white'],
    build: function (g, t) {
      box(g, 20, 9.5, 20, 0, 0, 0, t);
      box(g, 6, 0.5, 0.2, -5, 1.6, 10.05, 'dark', { noEdge: true });
      cyl(g, 0.5, 0.5, 0.2, 7, 1.8, 10.05, 'dark', { rx: PI / 2, noEdge: true });
    }
  });
  def('pc', { name: '主机', group: 'floor', kind: '配件', on: 'floor', w: 21, d: 45, h: 45, tone: 'dark', tones: ['dark', 'white', 'black'], build: pcBuild });
  def('chair', {
    name: '办公椅', group: 'floor', kind: '椅子', on: 'floor', w: 64, d: 64, h: 108, tone: 'fabric', tones: ['fabric', 'dark', 'black', 'light', 'sand'],
    build: function (g, t) {
      for (var i = 0; i < 5; i++) {
        var a = i / 5 * PI * 2 + PI / 2;
        var ex = Math.cos(a) * 29;
        var ez = Math.sin(a) * 29;
        rod(g, [0, 7, 0], [ex, 4.4, ez], 1.4, 'black');
        part(g, new T.SphereGeometry(2.2, 12, 8), 'black', ex, 2.2, ez, { noEdge: true });
      }
      cyl(g, 2.6, 2.6, 34, 0, 6, 0, 'metal', { noEdge: true });
      box(g, 50, 7, 48, 0, 40, -2, t);
      var back = pivot(g, 0, 46, 24, 0.12);
      box(back, 46, 58, 5, 0, 0, 0, t);
      [-1, 1].forEach(function (s) {
        rod(g, [s * 23, 44, 4], [s * 24, 60, 4], 1, 'black');
        box(g, 6, 2, 24, s * 24, 60, 0, 'black');
      });
    }
  });
  def('drawers', {
    name: '抽屉柜', group: 'floor', kind: '收纳', on: 'floor', w: 40, d: 50, h: 58, tone: 'white', tones: ['white', 'light', 'oak', 'walnut', 'black'],
    build: function (g, t) {
      box(g, 40, 58, 50, 0, 0, 0, t);
      for (var i = 0; i < 3; i++) {
        box(g, 37, 17, 0.4, 0, 2.5 + i * 18.4, 25.2, t, { shadow: false });
        box(g, 10, 1, 1, 0, 15 + i * 18.4, 25.6, 'steel', { noEdge: true });
      }
    }
  });
  def('tray', {
    name: '桌下理线槽', group: 'floor', kind: '理线', on: 'under', w: 80, d: 12, h: 10, tone: 'steel', tones: ['steel', 'white', 'black'],
    build: function (g, t) {
      box(g, 80, 1, 12, 0, 0, 0, t);
      box(g, 80, 10, 1, 0, 0, 5.5, t);
      box(g, 80, 10, 1, 0, 0, -5.5, t);
      box(g, 22, 4, 6, -14, 1, 0, 'light');
    }
  });
  def('floorPlant', {
    name: '落地绿植', group: 'floor', kind: '摆件', on: 'floor', w: 40, d: 40, h: 120, tone: 'white', tones: ['white', 'pot', 'dark'],
    build: function (g, t) {
      cyl(g, 15, 12, 30, 0, 0, 0, t);
      [[0, 0, 0, 120, 14], [-8, 2, -3, 92, 12], [9, -3, 2, 84, 11], [-3, -8, 4, 70, 10]].forEach(function (l, i) {
        rod(g, [l[0] * 0.2, 30, l[1] * 0.2], [l[0], l[3] - l[4] * 0.6, l[1]], 0.7, 'leaf2');
        blob(g, l[4], l[0], l[3] - l[4] * 0.4, l[1], i % 2 ? 'leaf2' : 'leaf', [1, 0.8, 1]);
      });
    }
  });
  def('rug', { name: '地毯 160 × 120', group: 'floor', kind: '桌垫', on: 'floor', w: 160, d: 120, h: 0.8, level: 0, platform: 0.8, tone: 'rug', tones: ['rug', 'sand', 'sage', 'fabric'], build: function (g, t) { box(g, 160, 0.8, 120, 0, 0, 0, t, { shadow: false }); } });

  TONE_NAME.rug = '燕麦';

  // ---- 个别桌搭的主角 ----
  def('wheel', {
    name: '方向盘底座', group: 'deco', kind: '配件', w: 32, d: 34, h: 32, tone: 'black', tones: ['black', 'dark'],
    build: function (g, t) {
      box(g, 14, 12, 20, 0, 0, -7, t);
      rod(g, [0, 14, 2], [0, 17, 10], 2, 'steel');
      var p = pivot(g, 0, 17, 11, -0.35);
      part(p, new T.TorusGeometry(13.5, 1.5, 10, 36), t, 0, 0, 0, { edge: 60 });
      cyl(p, 3.4, 3.4, 1.6, 0, -0.8, 0, 'dark', { rx: PI / 2 });
      box(p, 24, 2, 0.8, 0, -1, 0, 'steel', { noEdge: true });
      box(p, 2, 12, 0.8, 0, -12.5, 0, 'steel', { noEdge: true });
    }
  });
  def('pedals', {
    name: '踏板组', group: 'floor', kind: '配件', on: 'floor', w: 42, d: 32, h: 26, tone: 'dark', tones: ['dark', 'black', 'metal'],
    build: function (g, t) {
      box(g, 42, 3, 30, 0, 0, 0, t);
      [-13, 0, 13].forEach(function (x) {
        var p = pivot(g, x, 3, -6, -0.35);
        box(p, 1.4, 14, 1.4, 0, 0, 0, 'steel', { noEdge: true });
        box(p, 6, 10, 1, 0, 12, 0.8, 'metal');
      });
    }
  });
  def('lightbox', {
    name: '看样灯箱', group: 'deco', kind: '灯具', w: 42, d: 26, h: 36, tone: 'light', tones: ['light', 'white', 'dark'],
    build: function (g, t) {
      box(g, 42, 1.4, 26, 0, 0, 0, t);
      box(g, 42, 5, 26, 0, 31, 0, t);
      box(g, 1.4, 29.6, 26, -20.3, 1.4, 0, t);
      box(g, 1.4, 29.6, 26, 20.3, 1.4, 0, t);
      box(g, 39.2, 29.6, 1, 0, 1.4, -12.5, 'white');
      box(g, 34, 0.5, 6, 0, 30.4, 2, 'keys', { shadow: false });
      box(g, 16, 0.3, 11, -3, 1.4, 1, 'book3', { ry: 0.1, shadow: false });
    }
  });
  def('ladder', {
    name: '梯形置物架', group: 'floor', kind: '收纳', on: 'floor', w: 50, d: 36, h: 160, tone: 'oak', tones: ['oak', 'walnut', 'white', 'black'],
    build: function (g, t) {
      [-1, 1].forEach(function (s) {
        rod(g, [s * 23.5, 0, 16], [s * 23.5, 160, -15], 1.3, t);
        rod(g, [s * 23.5, 0, -15], [s * 23.5, 160, -16.5], 1.3, t);
      });
      [[22, 30], [60, 24], [98, 17], [134, 11]].forEach(function (l) {
        box(g, 47, 1.8, l[1], 0, l[0], -16 + l[1] / 2, t);
      });
      box(g, 14, 18, 12, -12, 23.8, -5, 'book2');
      box(g, 9, 16, 10, 12, 61.8, -6, 'book3');
      cyl(g, 4.4, 3.6, 8, -11, 99.8, -7, 'pot');
      blob(g, 6, -11, 113, -7, 'leaf');
    }
  });
  // wall：挂在后墙上，只能左右挪；h 从地面算到最高处
  def('pegboard', {
    name: '墙上洞洞板', group: 'deco', kind: '收纳', on: 'floor', wall: true, w: 120, d: 2.6, h: 148, tone: 'white', tones: ['white', 'black', 'metal', 'oak'],
    build: function (g, t) {
      box(g, 120, 62, 1, 0, 86, -0.8, t);
      for (var x = -5; x <= 5; x++) {
        for (var y = 0; y < 5; y++) box(g, 1.2, 1.2, 0.2, x * 11, 92 + y * 12, -0.3, isDark(t) ? 'metal' : 'steel', { noEdge: true, shadow: false });
      }
      box(g, 26, 2, 1.4, -38, 110, 0.4, 'oak');
      box(g, 7, 9, 1.2, -44, 112, 0.4, 'book3');
      box(g, 9, 6, 1.2, -33, 112, 0.4, 'book2');
      part(g, new T.TorusGeometry(7, 0.8, 8, 24), 'dark', 42, 122, 0.4, { edge: 60 });
      rod(g, [30, 134, 0.4], [30, 116, 0.4], 0.5, 'steel');
      rod(g, [25, 134, 0.4], [25, 119, 0.4], 0.5, 'brass');
    }
  });

  // ---------- 型号和自定义尺寸 ----------
  // 物品可以挂一个型号（it.p，见 products.js），也可以自己填尺寸（it.sz）；都没有就用素材库的默认尺寸
  var PROD = (window.DeskProducts && window.DeskProducts.byId) || {};
  var PROD_LIST = (window.DeskProducts && window.DeskProducts.list) || [];

  function dimsOf(it) {
    var b = CAT[it.type];
    if (it.sz) return it.sz;
    var p = it.p && PROD[it.p];
    if (p) return { w: p.w, d: p.d, h: p.keepH ? b.h : p.h };
    return { w: b.w, d: b.d, h: b.h };
  }

  function nameOf(it) {
    var p = it.p && PROD[it.p];
    return p ? p.short : CAT[it.type].name;
  }

  // 型号能换成哪些：同一类、同一组的东西（屏幕换屏幕，键盘换键盘）
  function compatible(type) {
    var dd = CAT[type];
    return PROD_LIST.filter(function (p) {
      var pd = CAT[p.type];
      return pd && pd.kind === dd.kind && pd.group === dd.group && pd.on === dd.on && !!pd.monitor === !!dd.monitor;
    });
  }

  function fmt(v) {
    return String(Math.round(v * 10) / 10);
  }

  // ---------- 状态 ----------
  var seq = 0;

  function mk(type, x, z, rotDeg, tone) {
    return { uid: ++seq, type: type, x: x, z: z, rot: (rotDeg || 0) * DEG, tone: tone || CAT[type].tone };
  }

  function blank() {
    return {
      desk: { w: 140, d: 70, h: 73, style: 'legs', tone: 'oak', x: 0 },
      room: { w: 320, d: 300 },
      items: [mk('chair', 0, 70 / 2 + 20)]
    };
  }

  // ---------- 按桌搭数据摆出初始布局（和 sketch.js 画线稿的规则保持一致） ----------
  function fromSetup(s) {
    function tag(t) { return s.tags.indexOf(t) >= 0; }
    function item(w) {
      return s.items.some(function (it) { return it.name.indexOf(w) >= 0 || it.kind === w; });
    }
    var w = s.width;
    var d = s.depth;
    var flip = s.idx % 2 === 1 ? -1 : 1; // 台灯放哪边，和线稿一样左右交替
    var lift = tag('升降桌') || item('升降桌');
    var dark = s.cat === '电竞';
    var allWhite = tag('全白');
    var deskTone = (tag('胡桃木') || s.cat === '复古') ? 'walnut' : (allWhite ? 'white' : (dark ? 'black' : 'oak'));
    var st = {
      desk: { w: w, d: d, h: lift ? 75 : 73, style: lift ? 'lift' : ((s.cat === '小户型' || tag('宿舍')) ? 'trestle' : 'legs'), tone: deskTone, x: 0 },
      room: { w: Math.max(300, round(w + 120, 10)), d: 300 },
      items: []
    };
    if (onyx && s.slug === 'onyx') {
      st.items = onyx.layout(mk);
      return st;
    }
    var items = st.items;
    function add(type, x, z, rot, tone) {
      var it = mk(type, round(x, 0.5), round(z, 0.5), rot, tone);
      items.push(it);
      return it;
    }
    var monTone = dark ? 'black' : (allWhite ? 'white' : 'dark');
    var inTone = dark ? 'black' : ((allWhite || s.cat === '极简') ? 'white' : 'light');
    function backZ(type) { return -d / 2 + 3 + CAT[type].d / 2; }

    // ---- 屏幕 ----
    var main = null;
    var spanL = 0;
    var spanR = 0;
    function span(it) {
      corners(it).forEach(function (p) {
        spanL = Math.min(spanL, p[0]);
        spanR = Math.max(spanR, p[0]);
      });
    }
    function mon(type, x, zAdd, rot) {
      var m = add(type, x, backZ(type) + (zAdd || 0), rot || 0, monTone);
      span(m);
      return m;
    }
    if (tag('CRT')) {
      // 旁边有打字机时，CRT 让到右边去
      main = add('crt', tag('打字机') ? w / 2 - 24 : 0, backZ('crt'), 0);
      spanL = Infinity;
      spanR = -Infinity;
      span(main);
    } else if (tag('宿舍')) {
      add('laptopStand', 0, -d / 2 + 16, 0, 'metal');
      main = add('laptop', 0, -d / 2 + 16, 0, 'metal');
      spanL = -16; spanR = 16;
    } else if (tag('平板')) {
      main = add('tablet', 0, -d / 2 + 14, 0);
      spanL = -13; spanR = 13;
    } else if (tag('三屏')) {
      // 两侧的屏转 28° 朝向中间，往外、往前各让一点，不和中间那块打架
      main = mon('mon27', 0);
      mon('mon24', -60, 10, 28);
      mon('mon24', 60, 10, -28);
    } else if (tag('带鱼屏')) {
      main = mon('mon34', 0);
    } else if (tag('竖屏')) {
      main = mon('mon27', -14);
      mon('monV', -14 + 30.5 + 20, 2, -14);
    } else if (tag('双屏')) {
      var big = w >= 140 ? 'mon27' : 'mon24';
      var half = CAT[big].w / 2 + 2.5;
      main = mon(big, -half, 2, 9);
      mon(big, half, 2, -9);
    } else if (item('笔记本支架')) {
      var withScreen = item('便携显示器') && w >= 110;
      add('laptopStand', withScreen ? -w / 4 : 0, -d / 2 + 16, 0, 'metal');
      var lap = add('laptop', withScreen ? -w / 4 : 0, -d / 2 + 16, 0, 'metal');
      main = withScreen ? mon('mon24', w / 4 - 4) : lap;
      spanL = Math.min(spanL, (withScreen ? -w / 4 : 0) - 16);
      spanR = Math.max(spanR, 16);
    } else {
      var one = w <= 100 ? 'mon24' : ((w >= 180 && s.cat === '设计师') ? 'mon32' : 'mon27');
      main = mon(one, 0);
    }
    if (item('增高架') && main && CAT[main.type].monitor) {
      add('riser', main.x, main.z, 0, deskTone === 'walnut' ? 'walnut' : 'oak');
    }

    // ---- 键盘、鼠标、桌垫 ----
    var kz = d / 2 - 15;
    var kbType = null;
    if (tag('打字机')) {
      add('typewriter', -w / 2 + 20, kz - 4, 0);
    } else if (!tag('宿舍') && !tag('平板')) {
      kbType = item('分体') ? 'kbSplit' : ((item('75%') || tag('机械键盘') || item('磁轴') || item('折叠') || w < 120) ? 'kb75' : 'kbFull');
    }
    var mouseX = 0;
    if (kbType) {
      var kbW = CAT[kbType].w;
      var mouseType = item('轨迹球') ? 'trackball' : 'mouse';
      mouseX = kbW / 2 + 10;
      // 桌垫往里收一点，别探出桌边
      var matType = item('鼠标垫') ? (w >= 140 ? 'matXL' : 'mat') : (item('桌垫') ? (w >= 120 ? 'mat' : 'matS') : null);
      if (matType) {
        var matZ = Math.min(kz - 3, d / 2 - CAT[matType].d / 2 - 3);
        add(matType, 4, matZ, 0, item('鼠标垫') ? 'black' : (deskTone === 'walnut' ? 'walnut' : 'felt'));
      }
      // 模拟赛车：正中间留给方向盘，键盘让到左边，鼠标让到右边
      var racing = tag('模拟赛车');
      if (racing) {
        mouseX = 30;
        add('wheel', 0, d / 2 - 18, 0);
        add('pedals', 0, d / 2 - 34, 0);
      }
      add(kbType, racing ? -kbW / 2 - 20 : 0, kz, 0, inTone);
      add(mouseType, mouseX, kz, 0, inTone);
    }
    if (item('数位板')) {
      // 平板手绘：数位板就放在键盘的位置；其他桌面放在键盘左边，放不下就不放
      if (!kbType) add('drawpad', 0, Math.min(kz - 2, d / 2 - 15), 0);
      else if (w / 2 - CAT[kbType].w / 2 - 6 >= 37) add('drawpad', -(CAT[kbType].w / 2 + 22), kz - 4, 0);
    }

    // ---- 桌面后排两侧：和线稿一样，从桌边往里一件件放，放不下就不放 ----
    var zone = {};
    zone[-1] = { outer: -w / 2 + 4, inner: (isFinite(spanL) ? Math.min(spanL, 0) : 0) - 4 };
    zone[1] = { outer: w / 2 - 4, inner: (isFinite(spanR) ? Math.max(spanR, 0) : 0) + 4 };
    function place(side, width, fromInner) {
      var zn = zone[side];
      if (Math.abs(zn.outer - zn.inner) < width) return null;
      var x;
      if (fromInner) {
        x = zn.inner + side * width / 2;
        zn.inner += side * (width + 3);
      } else {
        x = zn.outer - side * width / 2;
        zn.outer -= side * (width + 3);
      }
      return x;
    }
    var near = -flip; // 台灯这一侧
    var far = flip;
    if (dark) {
      [-1, 1].forEach(function (side) {
        var x = place(side, 10, true);
        if (x != null) add('speaker', x, -d / 2 + 12, -side * 12, 'dark');
      });
    }
    if (item('挂灯') && main && CAT[main.type].monitor) {
      var lb = add('lightbar', main.x, main.z - CAT[main.type].d / 2 + 9, 0, monTone === 'white' ? 'white' : 'black');
      lb.rot = main.rot;
    } else if (item('台灯')) {
      var lampSide = near;
      var lx = place(lampSide, 18);
      if (lx == null) {
        lampSide = -near;
        lx = place(lampSide, 18);
      }
      if (lx != null) add('lamp', lx, -d / 2 + 12, lampSide > 0 ? 180 : 0, s.cat === '复古' ? 'brass' : (allWhite ? 'white' : 'black'));
    }
    if (tag('灯箱')) {
      var bxl = place(near, CAT.lightbox.w);
      if (bxl != null) add('lightbox', bxl, backZ('lightbox'), 0);
    }
    if (tag('收音机')) {
      var rx = place(far, 26);
      if (rx != null) add('radio', rx, -d / 2 + 10, -far * 10);
    }
    if (s.cat === '极简' || s.cat === '小户型' || s.cat === '设计师') {
      var px = place(far, 12);
      if (px != null) add('plant', px, -d / 2 + 10, 0, allWhite ? 'white' : 'pot');
    }
    if ((s.cat === '编程' || s.cat === '复古') && !tag('收音机')) {
      var bx = place(far, 24);
      if (bx != null) add('books', bx, -d / 2 + 12, -far * 6);
    }
    if (item('扩展坞')) add('dock', far * 24, -d / 2 + 26, 0);
    // 杯子放在鼠标外侧，挤不下就算了
    var mugX = w / 2 - 12;
    if (kbType && mugX - 6 > mouseX + 8) add('mug', mugX, kz - 6, -20, allWhite ? 'white' : 'sand');

    // ---- 地上和桌下 ----
    if (idx3(s) === 0 && !tag('宿舍')) add('rug', 0, d / 2 + 26, 0);
    add('chair', 0, d / 2 + 24, 0, dark ? 'black' : (allWhite ? 'light' : 'fabric'));
    if (dark || s.cat === '编程') add('pc', far * (w / 2 - (lift ? 34 : 22)), -d / 2 + 26, 0, dark ? 'black' : 'dark');
    if (s.cat === '理线' || item('理线槽')) add('tray', 0, -d / 2 + 10, 0);
    if (tag('收纳') && w >= 120 && !tag('洞洞板')) add('drawers', near * (w / 2 - 26), -d / 2 + 26, 0);
    if (tag('洞洞板')) add('pegboard', 0, 0, 0);
    if (item('梯形置物架')) add('ladder', near * (w / 2 + 34), -d / 2 + 20, 0);
    if (w <= 120 && !tag('宿舍')) add('floorPlant', far * (w / 2 + 34), -d / 2 + 22, 0);
    return st;
  }

  function idx3(s) {
    return s.idx % 3;
  }

  // ---------- 打包：分享链接和本地保存都用这个紧凑格式 ----------
  var STYLES = ['legs', 'lift', 'trestle'];
  var DESK_TONES = ['oak', 'walnut', 'white', 'black'];

  function pack(st) {
    return {
      v: 1,
      k: [st.desk.w, st.desk.d, st.desk.h, st.desk.style, st.desk.tone, st.desk.x],
      r: [st.room.w, st.room.d],
      i: st.items.map(function (it) {
        var row = [it.type, round(it.x, 0.5), round(it.z, 0.5), round(it.rot / DEG, 1), it.tone];
        if (it.p || it.sz) row.push(it.p || 0);
        if (it.sz) row.push([it.sz.w, it.sz.d, it.sz.h]);
        return row;
      })
    };
  }

  function num(v, a, b, fallback) {
    v = Number(v);
    return isFinite(v) ? clamp(v, a, b) : fallback;
  }

  function unpack(p) {
    if (!p || p.v !== 1 || !Array.isArray(p.k) || !Array.isArray(p.i)) return null;
    var st = {
      desk: {
        w: num(p.k[0], 60, 240, 140), d: num(p.k[1], 40, 100, 70), h: num(p.k[2], 60, 125, 73),
        style: STYLES.indexOf(p.k[3]) >= 0 ? p.k[3] : 'legs',
        tone: DESK_TONES.indexOf(p.k[4]) >= 0 ? p.k[4] : 'oak',
        x: num(p.k[5], -300, 300, 0)
      },
      room: { w: num(p.r && p.r[0], 160, 600, 320), d: num(p.r && p.r[1], 160, 600, 300) },
      items: []
    };
    p.i.slice(0, 120).forEach(function (row) {
      if (!Array.isArray(row) || !CAT[row[0]]) return;
      var dd = CAT[row[0]];
      var tone = dd.tones && dd.tones.indexOf(row[4]) >= 0 ? row[4] : dd.tone;
      var it = mk(row[0], num(row[1], -400, 400, 0), num(row[2], -400, 400, 0), num(row[3], -360, 360, 0), tone);
      if (typeof row[5] === 'string' && PROD[row[5]] && PROD[row[5]].type === row[0]) it.p = row[5];
      if (Array.isArray(row[6]) && row[6].length === 3) it.sz = { w: num(row[6][0], 1, 300, dd.w), d: num(row[6][1], 1, 300, dd.d), h: num(row[6][2], 0.2, 250, dd.h) };
      st.items.push(it);
    });
    fitRoom(st);
    return st;
  }

  function fitRoom(st) {
    st.room.w = Math.max(st.room.w, st.desk.w + 20);
    st.room.d = Math.max(st.room.d, st.desk.d + 60);
    var maxX = (st.room.w - st.desk.w) / 2;
    st.desk.x = clamp(st.desk.x, -maxX, maxX);
  }

  function b64(str) {
    return window.btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function unb64(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    return window.atob(str);
  }

  // ---------- 读地址，决定这一页摆的是哪张桌搭 ----------
  var params = new URLSearchParams(window.location.search);
  var slug = params.get('slug');
  var setup = slug ? D.find(slug) : null;
  var onyx = setup && setup.slug === 'onyx' ? window.DeskOnyx : null;
  var detailed = false;
  if (onyx) {
    WALL_GAP = 12; // 给悬臂关节留出桌后空间
    onyx.register(CAT, def);
  }
  // 自己的布局存在 KEY；打开别人分享的布局、而自己又已经有一份时，那份单独存在 SHARED_KEY，两份互不覆盖
  var KEY = 'deskshelf:3d:' + (setup ? setup.slug : 'blank');
  var SHARED_KEY = KEY + ':shared';

  function initialState() {
    return setup ? fromSetup(setup) : blank();
  }

  function readLayout(key) {
    try {
      var saved = window.localStorage.getItem(key);
      return saved ? unpack(JSON.parse(saved)) : null;
    } catch (err) {
      return null;
    }
  }

  // 这一页自己的地址。看别人分享的那份时带上 shared=1，刷新后还是那份
  function pageUrl(isShared) {
    var query = (setup ? ['slug=' + encodeURIComponent(setup.slug)] : []).concat(isShared ? ['shared=1'] : []).join('&');
    return window.location.href.split(/[?#]/)[0] + (query ? '?' + query : '');
  }

  var state = null;
  var startNote = '';
  var own = readLayout(KEY);
  var shared = false; // 现在摆的是不是别人分享的那份（而且自己另有一份）
  var hashMatch = /(?:^|[#&])s=([A-Za-z0-9_-]+)/.exec(window.location.hash);
  if (hashMatch) {
    try {
      state = unpack(JSON.parse(unb64(hashMatch[1])));
    } catch (err) {
      state = null;
    }
    if (state) {
      shared = !!own && JSON.stringify(pack(own)) !== JSON.stringify(pack(state));
      startNote = shared ? '打开的是别人分享的布局，你自己的那份还在' : '打开的是别人分享的布局，改动会存成你自己的一份';
    }
  } else if (own && params.get('shared') === '1') {
    state = readLayout(SHARED_KEY);
    shared = !!state;
  }
  if (!state && own) {
    state = own;
    startNote = '接着你上次的布局继续摆';
  }
  if (!state) {
    state = initialState();
    fitRoom(state);
  }

  // ---------- 页面文字 ----------
  if (setup) {
    $('b-path').textContent = '/3d/' + setup.slug;
    $('b-title').textContent = setup.title;
    document.title = setup.title + ' · 3D 摆一摆 · deskshelf';
    var source = $('source');
    source.hidden = false;
    $('source-path').textContent = '/setups/' + setup.slug;
    $('source-title').textContent = setup.title;
    $('source-by').textContent = setup.by + ' · 原桌面 ' + setup.width + ' × ' + setup.depth + ' cm';
    $('source-link').href = D.detailUrl(setup);
    var shot = $('source-shot');
    shot.href = D.detailUrl(setup);
    if (setup.photos) D.paintShot(shot, setup, null, setup.photos[0]);
    else D.paintShot(shot, setup, Sketch.front(setup, { ratio: 4 / 3 }));
    delete shot.dataset.shot;
  } else {
    $('b-path').textContent = '/3d/blank';
    $('b-title').textContent = '从一张空桌子开始';
  }

  var loadSel = $('b-load');
  var blankOpt = D.el('option', null, '空白桌面');
  blankOpt.value = '__blank';
  loadSel.appendChild(blankOpt);
  var optGroup = D.el('optgroup');
  optGroup.label = '已复刻的桌搭';
  D.SETUPS.filter(function (s) { return s.d3; }).forEach(function (s) {
    var o = D.el('option', null, s.title);
    o.value = s.slug;
    optGroup.appendChild(o);
  });
  loadSel.appendChild(optGroup);
  if (setup && setup.d3) loadSel.value = setup.slug;
  loadSel.addEventListener('change', function () {
    var v = loadSel.value;
    if (!v) return;
    window.location.href = v === '__blank' ? 'build.html' : 'build.html?slug=' + encodeURIComponent(v);
  });

  // ---------- three.js 场景 ----------
  var canvas = $('b-canvas');
  var stage = $('stage');
  var renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true });
  } catch (err) {
    renderer = null;
  }
  if (!renderer) {
    $('fallback').hidden = false;
    canvas.hidden = true;
    document.body.classList.add('no-3d');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.setClearColor(0xf6f6f4, 1);

  var scene = new T.Scene();
  var camera = new T.PerspectiveCamera(30, 1, 5, 6000);

  var hemi = new T.HemisphereLight(0xffffff, 0xd8d4cc, 2.1);
  scene.add(hemi);
  var sun = new T.DirectionalLight(0xffffff, 1.9);
  sun.position.set(-160, 320, 260);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -360;
  sun.shadow.camera.right = 360;
  sun.shadow.camera.top = 360;
  sun.shadow.camera.bottom = -360;
  sun.shadow.camera.near = 50;
  sun.shadow.camera.far = 1200;
  sun.shadow.bias = -0.0006;
  sun.shadow.radius = 4;
  scene.add(sun);
  scene.add(sun.target);

  var roomGroup = new T.Group();
  var deskGroup = new T.Group();
  var itemsGroup = new T.Group();
  var guideGroup = new T.Group();
  scene.add(roomGroup, deskGroup, itemsGroup, guideGroup);
  var walls = {};

  function deskZc() {
    return WALL_GAP + state.desk.d / 2;
  }

  function disposeGroup(g) {
    g.traverse(function (o) {
      if (o.geometry && !o.userData.onyx) o.geometry.dispose();
    });
    while (g.children.length) g.remove(g.children[0]);
  }

  // ---- 房间：地面、三面墙、50 cm 一格的地面网格 ----
  var roomKey = '';
  function buildRoom() {
    var key = state.room.w + 'x' + state.room.d;
    if (key === roomKey) return;
    roomKey = key;
    disposeGroup(roomGroup);
    var rw = state.room.w;
    var rd = state.room.d;
    box(roomGroup, rw + 4, 2, rd + 2, 0, -2, rd / 2 - 1, 'floor', { shadow: false });
    walls.back = box(roomGroup, rw + 4, WALL_H, 2, 0, 0, -1, 'wall', { shadow: false });
    walls.left = box(roomGroup, 2, WALL_H, rd, -rw / 2 - 1, 0, rd / 2, 'wall', { shadow: false });
    walls.right = box(roomGroup, 2, WALL_H, rd, rw / 2 + 1, 0, rd / 2, 'wall', { shadow: false });
    var pts = [];
    for (var x = -rw / 2 + 50; x < rw / 2; x += 50) pts.push(x, 0.05, 0, x, 0.05, rd);
    for (var z = 50; z < rd; z += 50) pts.push(-rw / 2, 0.05, z, rw / 2, 0.05, z);
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    var grid = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0xd9d6cf }));
    grid.raycast = NOOP;
    roomGroup.add(grid);
  }

  // ---- 桌子 ----
  var deskKey = '';
  function buildDesk() {
    var k = state.desk;
    var key = [k.w, k.d, k.h, k.style, k.tone].join('|');
    deskGroup.position.set(k.x, 0, deskZc());
    if (key === deskKey) return;
    deskKey = key;
    disposeGroup(deskGroup);
    var w = k.w;
    var d = k.d;
    var top = k.h - TOP_T;
    var frame = k.style === 'lift' ? (k.tone === 'white' ? 'white' : 'black') : k.tone;
    if (!(onyx && onyx.desk(deskGroup, k))) {
      var deskTop = box(deskGroup, w, TOP_T, d, 0, top, 0, k.tone);
      deskTop.userData.desk = true;
      if (k.style === 'legs') {
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
          box(deskGroup, 4, top, 4, c[0] * (w / 2 - 6), 0, c[1] * (d / 2 - 6), frame);
        });
        box(deskGroup, w - 16, 6, 2, 0, top - 6, -d / 2 + 6, frame);
      } else if (k.style === 'lift') {
        [-1, 1].forEach(function (s) {
          var x = s * (w / 2 - 14);
          box(deskGroup, 6, 3, d - 8, x, 0, 0, frame);
          box(deskGroup, 7.5, top - 12, 5.5, x, 3, 0, frame);
          box(deskGroup, 6, top - 18, 4, x, 7, 0, frame);
          box(deskGroup, 5, 3, d - 12, x, top - 3, 0, frame);
        });
        box(deskGroup, w - 28 - 6, 4, 4, 0, top - 5, -d / 6, frame);
        box(deskGroup, 8, 1.6, 4, w / 2 - 22, top - 1.6, d / 2 - 4, 'dark');
      } else {
        [-1, 1].forEach(function (s) {
          box(deskGroup, 2.5, top, d - 4, s * (w / 2 - 2.5), 0, 0, frame);
        });
        box(deskGroup, w - 8, 28, 1.5, 0, top - 28, -d / 2 + 6, frame);
      }
    }
    // 尺寸参考线：桌面前沿和右沿外侧，各带两头的短竖线
    var gp = [];
    var gy = k.h + 0.3;
    gp.push(-w / 2, gy, d / 2 + 7, w / 2, gy, d / 2 + 7);
    gp.push(-w / 2, gy, d / 2 + 4, -w / 2, gy, d / 2 + 10, w / 2, gy, d / 2 + 4, w / 2, gy, d / 2 + 10);
    gp.push(w / 2 + 7, gy, -d / 2, w / 2 + 7, gy, d / 2);
    gp.push(w / 2 + 4, gy, -d / 2, w / 2 + 10, gy, -d / 2, w / 2 + 4, gy, d / 2, w / 2 + 10, gy, d / 2);
    gp.push(w / 2 + 7, 0, d / 2 + 7, w / 2 + 7, k.h, d / 2 + 7);
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(gp, 3));
    var guides = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0x8a8a8a }));
    guides.raycast = NOOP;
    guides.userData.guides = true;
    guides.visible = measure;
    deskGroup.add(guides);
  }

  // ---- 物品 ----
  var views = {}; // uid → { group, type, tone, ring }

  function viewKey(it) {
    var dm = dimsOf(it);
    return [it.type, it.tone, dm.w, dm.d, dm.h, detailed].join('|');
  }

  function buildItem(it) {
    var dd = CAT[it.type];
    var dm = dimsOf(it);
    var g = new T.Group();
    // 模型按默认尺寸搭，换了型号或填了尺寸就整体缩放过去
    var inner = new T.Group();
    inner.scale.set(dm.w / dd.w, dm.h / dd.h, dm.d / dd.d);
    dd.build(inner, it.tone);
    g.add(inner);
    g.traverse(function (o) {
      if (o.isMesh) o.userData.uid = it.uid;
    });
    // 选中或有问题时，在物品底下画一圈占地范围
    var hw = dm.w / 2 + 1.5;
    var hd = dm.d / 2 + 1.5;
    var rg = new T.BufferGeometry();
    rg.setAttribute('position', new T.Float32BufferAttribute([-hw, 0.2, -hd, hw, 0.2, -hd, hw, 0.2, hd, -hw, 0.2, hd], 3));
    var ring = new T.LineLoop(rg, EDGE_SEL);
    ring.raycast = NOOP;
    ring.visible = false;
    g.add(ring);
    itemsGroup.add(g);
    return { group: g, key: viewKey(it), ring: ring, edgeMat: null };
  }

  // mat 为空时，每条描边换回它原本的颜色
  function setEdges(view, mat) {
    if (view.edgeMat === mat) return;
    view.edgeMat = mat;
    view.group.traverse(function (o) {
      if (o.userData.edge) o.material = mat || o.userData.base;
    });
  }

  // ---------- 摆放规则：谁垫在谁下面、有没有超出桌边、有没有挤在一起 ----------
  function corners(it) {
    var dd = dimsOf(it);
    var c = Math.cos(it.rot);
    var s = Math.sin(it.rot);
    var hw = dd.w / 2;
    var hd = dd.d / 2;
    // 绕 y 轴转 rot：局部 (x, z) → (x cos + z sin, -x sin + z cos)
    return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(function (p) {
      return [it.x + p[0] * c + p[1] * s, it.z - p[0] * s + p[1] * c];
    });
  }

  function contains(it, px, pz) {
    var dd = dimsOf(it);
    var dx = px - it.x;
    var dz = pz - it.z;
    var c = Math.cos(it.rot);
    var s = Math.sin(it.rot);
    var lx = dx * c - dz * s;
    var lz = dx * s + dz * c;
    return Math.abs(lx) <= dd.w / 2 && Math.abs(lz) <= dd.d / 2;
  }

  // 两个转过角度的矩形有没有重叠，返回压进去的深度（分离轴判定）
  function overlapDepth(a, b) {
    var pa = corners(a);
    var pb = corners(b);
    var axes = [];
    [a, b].forEach(function (it) {
      axes.push([Math.cos(it.rot), -Math.sin(it.rot)], [Math.sin(it.rot), Math.cos(it.rot)]);
    });
    var depth = Infinity;
    for (var i = 0; i < axes.length; i++) {
      var ax = axes[i];
      var minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      pa.forEach(function (p) { var v = p[0] * ax[0] + p[1] * ax[1]; minA = Math.min(minA, v); maxA = Math.max(maxA, v); });
      pb.forEach(function (p) { var v = p[0] * ax[0] + p[1] * ax[1]; minB = Math.min(minB, v); maxB = Math.max(maxB, v); });
      var o = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (o <= 0) return 0;
      depth = Math.min(depth, o);
    }
    return depth;
  }

  function onDeskTop(x, z) {
    return Math.abs(x) <= state.desk.w / 2 && Math.abs(z) <= state.desk.d / 2;
  }

  var stats = { warnings: 0, onDesk: 0, onFloor: 0, cover: 0 };

  function relayout() {
    var k = state.desk;
    var list = state.items.slice().sort(function (a, b) {
      return CAT[a.type].level - CAT[b.type].level;
    });
    list.forEach(function (it) {
      var dd = CAT[it.type];
      var on;
      var base;
      if (dd.on === 'under') {
        on = 'under';
        base = k.h - TOP_T - dimsOf(it).h - 0.5;
      } else if (dd.wall) {
        // 挂墙的东西贴着后墙，不能转、不能往前挪
        it.z = dimsOf(it).d / 2 + 0.2 - deskZc();
        it.rot = 0;
        on = 'floor';
        base = 0;
      } else if (dd.on === 'floor' || !onDeskTop(it.x, it.z)) {
        on = 'floor';
        base = 0;
      } else {
        on = 'desk';
        base = k.h;
      }
      it._stack = null;
      list.forEach(function (o) {
        if (o === it || o._on !== on || o._y == null) return;
        var od = CAT[o.type];
        if (od.level >= dd.level) return;
        var oh = dimsOf(o).h;
        var lift = od.platform != null ? od.platform * oh / od.h : (dd.level === 3 && od.monitor ? oh : null);
        if (lift == null) return;
        var topY = o._y + lift;
        if (topY > base - 0.01 && contains(o, it.x, it.z)) {
          base = topY;
          it._stack = o;
        }
      });
      it._on = on;
      it._y = base;
      it._warn = [];
    });

    var area = 0;
    stats = { warnings: 0, onDesk: 0, onFloor: 0, cover: 0 };
    list.forEach(function (it) {
      var dd = CAT[it.type];
      if (it._on === 'desk' || it._on === 'under') {
        if (it._on === 'desk') stats.onDesk += 1;
        var over = 0;
        corners(it).forEach(function (p) {
          over = Math.max(over, Math.abs(p[0]) - k.w / 2, Math.abs(p[1]) - k.d / 2);
        });
        if (over > 0.5) it._warn.push((it._on === 'under' ? '伸出桌子外面 ' : '超出桌边 ') + Math.ceil(over) + ' cm');
        // 桌面占用只算直接放在桌板上的东西，桌垫不算
        if (it._on === 'desk' && !it._stack && dd.level >= 1 && dd.level <= 2) area += dimsOf(it).w * dimsOf(it).d;
      } else {
        stats.onFloor += 1;
        if (dd.on === 'desk') it._warn.push('掉到地上了');
      }
    });
    // 同一层上的物品互相挤：桌垫、增高架这类本来就是拿来垫东西的，不算
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      var ad = CAT[a.type];
      if (ad.level !== 2) continue;
      for (var j = i + 1; j < list.length; j++) {
        var b = list[j];
        var bd = CAT[b.type];
        if (!!ad.wall !== !!bd.wall) continue;
        if (bd.level !== 2 || a._on !== b._on || a._on === 'under') continue;
        if (Math.abs(a._y - b._y) > 1) continue;
        if (overlapDepth(a, b) > 1) {
          a._warn.push('和' + nameOf(b) + '挤在一起');
          b._warn.push('和' + nameOf(a) + '挤在一起');
        }
      }
    }
    list.forEach(function (it) {
      if (it._warn.length) stats.warnings += 1;
    });
    stats.cover = Math.round(area / (k.w * k.d) * 100);
  }

  // ---------- 把状态同步到场景 ----------
  var selected = null; // uid
  var measure = true;

  function findItem(uid) {
    for (var i = 0; i < state.items.length; i++) {
      if (state.items[i].uid === uid) return state.items[i];
    }
    return null;
  }

  function syncScene() {
    fitRoom(state);
    buildRoom();
    buildDesk();
    relayout();
    var seen = {};
    var dzc = deskZc();
    state.items.forEach(function (it) {
      var v = views[it.uid];
      if (v && v.key !== viewKey(it)) {
        disposeGroup(v.group);
        itemsGroup.remove(v.group);
        v = null;
      }
      if (!v) v = views[it.uid] = buildItem(it);
      seen[it.uid] = true;
      v.group.position.set(state.desk.x + it.x, it._y, dzc + it.z);
      v.group.rotation.y = it.rot;
      var sel = it.uid === selected;
      var warn = it._warn.length > 0;
      setEdges(v, sel ? EDGE_SEL : (warn ? EDGE_WARN : null));
      v.ring.visible = sel || warn;
      v.ring.material = sel ? EDGE_SEL : EDGE_WARN;
    });
    Object.keys(views).forEach(function (uid) {
      if (!seen[uid]) {
        disposeGroup(views[uid].group);
        itemsGroup.remove(views[uid].group);
        delete views[uid];
      }
    });
    if (selected != null && !findItem(selected)) selected = null;
    invalidate();
  }

  // ---------- 相机：自己写的环绕视角 ----------
  var cam = { theta: 0.68, phi: 0.88, radius: 400, target: new T.Vector3() };
  var VIEWS = {
    iso: { theta: 0.68, phi: 0.88 },
    front: { theta: 0, phi: 1.12 },
    top: { theta: 0, phi: 0.02 },
    side: { theta: PI / 2, phi: 1.2 }
  };
  var currentView = 'iso';

  function fitRadius() {
    var aspect = camera.aspect || 1.5;
    var span = Math.max(state.desk.w + 60, state.desk.d * 1.8 + 60, 150);
    var r = span / 2 / Math.tan(camera.fov * DEG / 2) * 1.05;
    if (aspect < 1.25) r *= Math.pow(1.25 / aspect, 0.72);
    return clamp(r, 120, 2200);
  }

  function homeTarget() {
    return new T.Vector3(state.desk.x, state.desk.h * 0.72, deskZc() + 6);
  }

  function placeCamera() {
    var sp = Math.sin(cam.phi);
    camera.position.set(
      cam.target.x + cam.radius * sp * Math.sin(cam.theta),
      cam.target.y + cam.radius * Math.cos(cam.phi),
      cam.target.z + cam.radius * sp * Math.cos(cam.theta)
    );
    camera.up.set(0, 1, 0);
    if (cam.phi < 0.05) camera.up.set(-Math.sin(cam.theta), 0, -Math.cos(cam.theta));
    camera.lookAt(cam.target);
    // 挡在相机和桌子之间的墙藏起来
    var cp = camera.position;
    if (walls.back) walls.back.visible = cp.z > 0;
    if (walls.left) walls.left.visible = cp.x > -state.room.w / 2;
    if (walls.right) walls.right.visible = cp.x < state.room.w / 2;
  }

  var anim = null;
  function goView(name, instant) {
    currentView = name;
    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.view === name));
    });
    var to = {
      theta: VIEWS[name].theta,
      phi: VIEWS[name].phi,
      radius: fitRadius() * (name === 'top' ? 0.92 : 1),
      target: homeTarget()
    };
    if (name === 'top') to.target.y = state.desk.h;
    // 绕最近的方向转过去，不绕一大圈
    var dt = to.theta - cam.theta;
    dt = Math.atan2(Math.sin(dt), Math.cos(dt));
    to.theta = cam.theta + dt;
    if (instant || !D.motionOK()) {
      cam.theta = to.theta;
      cam.phi = to.phi;
      cam.radius = to.radius;
      cam.target.copy(to.target);
      anim = null;
      invalidate();
      return;
    }
    anim = { from: { theta: cam.theta, phi: cam.phi, radius: cam.radius, target: cam.target.clone() }, to: to, t0: performance.now(), dur: 520 };
    invalidate();
  }

  function easeOut(t) {
    return 1 - Math.pow(1 - t, 3.2);
  }

  // ---------- 尺寸标注：HTML 标签跟着 3D 位置走 ----------
  var labelsEl = $('labels');
  var labels = {};

  function label(key, cls) {
    if (!labels[key]) {
      var node = D.el('span', 'slabel ' + (cls || ''));
      labelsEl.appendChild(node);
      labels[key] = node;
    }
    return labels[key];
  }

  var tmpV = new T.Vector3();
  function project(x, y, z, node) {
    tmpV.set(x, y, z).project(camera);
    var visible = tmpV.z < 1 && tmpV.z > -1;
    var w = stage.clientWidth;
    var h = stage.clientHeight;
    var sx = (tmpV.x + 1) / 2 * w;
    var sy = (1 - tmpV.y) / 2 * h;
    node.style.transform = 'translate(' + Math.round(sx) + 'px,' + Math.round(sy) + 'px) translate(-50%,-50%)';
    node.hidden = !visible || sx < -40 || sx > w + 40 || sy < -20 || sy > h + 20;
  }

  function updateLabels() {
    var k = state.desk;
    var dzc = deskZc();
    var lw = label('w', 'slabel--dim');
    var ld = label('d', 'slabel--dim');
    var lh = label('h', 'slabel--dim');
    lw.textContent = k.w + ' cm';
    ld.textContent = k.d + ' cm';
    lh.textContent = '高 ' + k.h;
    [lw, ld, lh].forEach(function (n) { n.classList.toggle('is-off', !measure); });
    if (measure) {
      project(k.x, k.h + 0.3, dzc + k.d / 2 + 7, lw);
      project(k.x + k.w / 2 + 7, k.h + 0.3, dzc, ld);
      project(k.x + k.w / 2 + 7, k.h * 0.5, dzc + k.d / 2 + 7, lh);
    }
    var ls = label('sel', 'slabel--sel');
    var it = selected != null ? findItem(selected) : null;
    if (it && !dragging) {
      var sdm = dimsOf(it);
      ls.textContent = nameOf(it) + ' · ' + fmt(sdm.w) + ' × ' + fmt(sdm.d) + ' cm';
      project(k.x + it.x, it._y + sdm.h + 6, dzc + it.z, ls);
    } else {
      ls.hidden = true;
    }
    // 有问题的物品头上挂一个提示
    var used = {};
    state.items.forEach(function (o) {
      if (!o._warn.length || o.uid === selected) return;
      var n = label('w' + o.uid, 'slabel--warn');
      n.textContent = '!';
      n.title = o._warn.join('；');
      project(k.x + o.x, o._y + dimsOf(o).h + 4, dzc + o.z, n);
      used['w' + o.uid] = true;
    });
    Object.keys(labels).forEach(function (key) {
      if (key.charAt(0) === 'w' && key !== 'w' && !used[key]) {
        labels[key].remove();
        delete labels[key];
      }
    });
  }

  // ---------- 渲染：有变化才画一帧 ----------
  var raf = 0;
  function invalidate() {
    if (!raf) raf = window.requestAnimationFrame(frame);
  }

  function frame(now) {
    raf = 0;
    if (anim) {
      var t = clamp((now - anim.t0) / anim.dur, 0, 1);
      var e = easeOut(t);
      cam.theta = anim.from.theta + (anim.to.theta - anim.from.theta) * e;
      cam.phi = anim.from.phi + (anim.to.phi - anim.from.phi) * e;
      cam.radius = anim.from.radius + (anim.to.radius - anim.from.radius) * e;
      cam.target.lerpVectors(anim.from.target, anim.to.target, e);
      if (t < 1) invalidate();
      else anim = null;
    }
    placeCamera();
    renderer.render(scene, camera);
    updateLabels();
  }

  var sized = false;
  function resize() {
    var w = stage.clientWidth;
    var h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // 第一次拿到真实尺寸时才按画面比例摆相机
    if (!sized) {
      sized = true;
      goView('iso', true);
    }
    invalidate();
  }

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);
  window.addEventListener('resize', resize);

  // ---------- 拖拽、环绕、缩放 ----------
  var ray = new T.Raycaster();
  var ndc = new T.Vector2();
  var plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  var hitPoint = new T.Vector3();
  var pointers = {};
  var dragging = null; // { it, off: {x, z}, moved }
  var orbit = null; // { x, y, theta, phi, pan }
  var pinch = null;

  function setNdc(event) {
    var rect = canvas.getBoundingClientRect();
    ndc.set((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }

  var pickY = 0; // 点中的那个位置有多高
  function pick(event) {
    setNdc(event);
    // 桌子也算进去：点在桌板上时，不会选中被它挡住的理线槽和抽屉柜
    var hit = ray.intersectObjects([itemsGroup, deskGroup], true)[0];
    if (hit) pickY = hit.point.y;
    var uid = hit && hit.object.userData.uid;
    return uid != null ? findItem(uid) : null;
  }

  function planeHit(event, y) {
    setNdc(event);
    plane.constant = -y;
    return ray.ray.intersectPlane(plane, hitPoint);
  }

  // 平移：从 start 出发，沿屏幕的左右和上下方向挪视点（单位厘米）
  function panFrom(start, dx, dy) {
    var right = new T.Vector3().setFromMatrixColumn(camera.matrix, 0);
    var up = new T.Vector3().setFromMatrixColumn(camera.matrix, 1);
    cam.target.copy(start).addScaledVector(right, -dx).addScaledVector(up, dy);
  }

  // 拖到房间外面时拉回来
  function keepInRoom(it) {
    var dd = dimsOf(it);
    var r = Math.max(dd.w, dd.d) / 2 * 0.7;
    var rw = state.room.w;
    var minX = -rw / 2 + r - state.desk.x;
    var maxX = rw / 2 - r - state.desk.x;
    var minZ = -deskZc() + r * 0.6;
    var maxZ = state.room.d - deskZc() - r;
    it.x = clamp(it.x, minX, maxX);
    it.z = clamp(it.z, minZ, maxZ);
  }

  canvas.addEventListener('pointerdown', function (event) {
    if (event.button === 1) return;
    canvas.setPointerCapture(event.pointerId);
    pointers[event.pointerId] = { x: event.clientX, y: event.clientY };
    var ids = Object.keys(pointers);
    if (ids.length === 2) {
      // 第二根手指落下：改成双指缩放，取消正在进行的拖拽
      if (dragging && dragging.moved) commit();
      dragging = null;
      orbit = null;
      var a = pointers[ids[0]];
      var b = pointers[ids[1]];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), radius: cam.radius, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, target: cam.target.clone() };
      canvas.classList.remove('is-dragging');
      return;
    }
    anim = null;
    var it = event.button === 0 ? pick(event) : null;
    if (it) {
      select(it.uid);
      // 挂墙的东西离地高，按点中的高度算拖动距离，才跟得上手
      var y = CAT[it.type].wall ? pickY : it._y;
      if (planeHit(event, y)) {
        dragging = { it: it, off: { x: it.x - (hitPoint.x - state.desk.x), z: it.z - (hitPoint.z - deskZc()) }, y: y, moved: false, sx: event.clientX, sy: event.clientY };
        canvas.classList.add('is-dragging');
      }
    } else {
      orbit = { x: event.clientX, y: event.clientY, theta: cam.theta, phi: cam.phi, pan: event.button === 2 || event.shiftKey, target: cam.target.clone(), moved: false };
    }
  });

  canvas.addEventListener('pointermove', function (event) {
    if (pointers[event.pointerId]) pointers[event.pointerId] = { x: event.clientX, y: event.clientY };
    if (pinch) {
      var ids = Object.keys(pointers);
      if (ids.length < 2) return;
      var a = pointers[ids[0]];
      var b = pointers[ids[1]];
      var dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist > 0) {
        cam.radius = clamp(pinch.radius * pinch.dist / dist, 80, 2400);
        // 两根手指一起挪就是平移，画面跟着手指走
        var perPx = 2 * cam.radius * Math.tan(camera.fov * DEG / 2) / (stage.clientHeight || 1);
        panFrom(pinch.target, ((a.x + b.x) / 2 - pinch.x) * perPx, ((a.y + b.y) / 2 - pinch.y) * perPx);
        invalidate();
      }
      return;
    }
    if (dragging) {
      if (!dragging.moved && Math.hypot(event.clientX - dragging.sx, event.clientY - dragging.sy) < 3) return;
      if (!planeHit(event, dragging.y)) return;
      var it = dragging.it;
      it.x = round(hitPoint.x - state.desk.x + dragging.off.x, event.altKey ? 0.5 : 1);
      it.z = round(hitPoint.z - deskZc() + dragging.off.z, event.altKey ? 0.5 : 1);
      keepInRoom(it);
      dragging.moved = true;
      syncScene();
      if (it.uid === selected) paintInspector();
      return;
    }
    if (orbit) {
      var dx = event.clientX - orbit.x;
      var dy = event.clientY - orbit.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) orbit.moved = true;
      if (orbit.pan) {
        panFrom(orbit.target, dx * cam.radius * 0.0016, dy * cam.radius * 0.0016);
      } else {
        cam.theta = orbit.theta - dx * 0.0085;
        cam.phi = clamp(orbit.phi - dy * 0.0065, 0.02, 1.5);
        if (orbit.moved && currentView) {
          currentView = '';
          Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (b) {
            b.setAttribute('aria-pressed', 'false');
          });
        }
      }
      invalidate();
      return;
    }
    // 只是指着：物品上显示可以抓的手势
    if (event.pointerType === 'mouse') {
      hoverEvent = event;
      if (!hoverRaf) hoverRaf = window.requestAnimationFrame(hoverCheck);
    }
  });

  var hoverEvent = null;
  var hoverRaf = 0;
  function hoverCheck() {
    hoverRaf = 0;
    if (!hoverEvent || dragging || orbit) return;
    canvas.classList.toggle('is-over', !!pick(hoverEvent));
  }

  function endPointer(event) {
    delete pointers[event.pointerId];
    if (pinch) {
      if (Object.keys(pointers).length < 2) pinch = null;
      return;
    }
    if (dragging) {
      if (dragging.moved) commit();
      dragging = null;
      canvas.classList.remove('is-dragging');
      invalidate();
    } else if (orbit) {
      // 在空白处点一下（没有拖动）就是取消选中
      if (!orbit.moved && event.type === 'pointerup') select(null);
      orbit = null;
    }
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('contextmenu', function (event) {
    event.preventDefault();
  });
  canvas.addEventListener('wheel', function (event) {
    event.preventDefault();
    anim = null;
    var delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    cam.radius = clamp(cam.radius * Math.exp(delta * 0.0012), 80, 2400);
    invalidate();
  }, { passive: false });

  function zoomBy(f) {
    anim = null;
    cam.radius = clamp(cam.radius * f, 80, 2400);
    invalidate();
  }
  $('zoom-in').addEventListener('click', function () { zoomBy(0.82); });
  $('zoom-out').addEventListener('click', function () { zoomBy(1.22); });

  Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (b) {
    b.addEventListener('click', function () { goView(b.dataset.view); });
  });

  var measureBtn = $('b-measure');
  measureBtn.addEventListener('click', function () {
    measure = !measure;
    measureBtn.setAttribute('aria-pressed', String(measure));
    deskGroup.traverse(function (o) {
      if (o.userData.guides) o.visible = measure;
    });
    invalidate();
  });

  // ---------- 历史记录和保存 ----------
  var hist = [];
  var hi = -1;
  var saveTimer = 0;

  function snapshot(st) {
    st = st || state;
    return JSON.stringify({ desk: st.desk, room: st.room, items: st.items.map(function (it) {
      return { uid: it.uid, type: it.type, x: it.x, z: it.z, rot: it.rot, tone: it.tone, p: it.p || null, sz: it.sz || null };
    }) });
  }

  function restore(json) {
    var s = JSON.parse(json);
    state.desk = s.desk;
    state.room = s.room;
    state.items = s.items;
    syncScene();
    paintAll();
  }

  function commit() {
    window.clearTimeout(commitTimer);
    commitTimer = 0;
    var snap = snapshot();
    if (hist[hi] === snap) return;
    hist = hist.slice(0, hi + 1);
    hist.push(snap);
    if (hist.length > 120) hist.shift();
    hi = hist.length - 1;
    paintUndo();
    persistSoon();
  }

  function undo() {
    if (hi <= 0) return;
    hi -= 1;
    restore(hist[hi]);
    paintUndo();
    persistSoon();
  }

  function redo() {
    if (hi >= hist.length - 1) return;
    hi += 1;
    restore(hist[hi]);
    paintUndo();
    persistSoon();
  }

  function paintUndo() {
    $('b-undo').disabled = hi <= 0;
    $('b-redo').disabled = hi >= hist.length - 1;
  }

  var saveState = $('save-state');
  function persistSoon() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(persist, 250);
  }

  function persist() {
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    try {
      window.localStorage.setItem(shared ? SHARED_KEY : KEY, JSON.stringify(pack(state)));
      saveState.textContent = shared ? '别人分享的这份单独存着，不影响你自己的布局' : '已自动保存在这台设备的浏览器里';
    } catch (err) {
      saveState.textContent = '这个浏览器存不下来，关掉页面就没了；可以先复制链接留着';
    }
  }

  // 改完马上关页面或切走：把还没来得及存的先存掉
  function flush() {
    if (commitTimer) commit();
    if (saveTimer) persist();
  }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush();
  });

  $('b-undo').addEventListener('click', undo);
  $('b-redo').addEventListener('click', redo);

  // ---------- 选中、增删改 ----------
  function select(uid) {
    if (selected === uid) return;
    selected = uid;
    syncScene();
    paintInspector();
    paintList();
  }

  function addItem(type, pid) {
    var k = state.desk;
    var it = mk(type, 0, 0, 0);
    if (pid && PROD[pid]) it.p = pid;
    // on 和 level 看素材，尺寸看型号
    var dd = Object.create(CAT[type]);
    var dm = dimsOf(it);
    dd.w = dm.w;
    dd.d = dm.d;
    dd.h = dm.h;
    var candidates = [];
    if (type === 'lightbar') {
      var host = state.items.filter(function (o) { return CAT[o.type].monitor; })[0];
      if (host) {
        it.x = host.x;
        it.z = host.z - dimsOf(host).d / 2 + 9;
        it.rot = host.rot;
        candidates = null;
      }
    }
    if (candidates && dd.on === 'under') {
      candidates = [[0, -k.d / 2 + 10]];
    } else if (candidates && dd.wall) {
      candidates = [[0, 0]];
    } else if (candidates && dd.on === 'floor') {
      if (type === 'chair') candidates.push([0, k.d / 2 + 20]);
      if (type === 'rug') candidates.push([0, k.d / 2 + 26]);
      var side = k.w / 2 + Math.max(dd.w, dd.d) / 2 + 12;
      [1, -1].forEach(function (s) {
        candidates.push([s * side, -k.d / 2 + dd.d / 2 + 4], [s * side, 0], [s * side, k.d / 2]);
      });
      candidates.push([k.w / 2 - dd.w / 2 - 10, -k.d / 2 + dd.d / 2 + 6], [-k.w / 2 + dd.w / 2 + 10, -k.d / 2 + dd.d / 2 + 6]);
    } else if (candidates) {
      // 从桌面中间往两边、从前往后找一个空位
      // 矮的东西（键鼠、杯子）先往前排找，高的东西（灯、屏幕、音箱）先往后排找
      var zs = [k.d / 2 - dd.d / 2 - 6, 0, -k.d / 2 + dd.d / 2 + 4];
      if (dd.h >= 15) zs.reverse();
      var xs = [0];
      for (var x = 10; x <= k.w / 2; x += 10) xs.push(x, -x);
      zs.forEach(function (z) {
        xs.forEach(function (xx) { candidates.push([xx, z]); });
      });
    }
    if (candidates) {
      relayout();
      var found = null;
      for (var i = 0; i < candidates.length && !found; i++) {
        it.x = round(candidates[i][0]);
        it.z = round(candidates[i][1]);
        var trial = state.items.concat([it]);
        var saved = state.items;
        state.items = trial;
        relayout();
        state.items = saved;
        var ok = !it._warn.length;
        if (ok) found = candidates[i];
      }
      if (!found) {
        it.x = round(candidates[0][0]);
        it.z = round(candidates[0][1]);
      }
    }
    keepInRoom(it);
    state.items.push(it);
    selected = it.uid;
    syncScene();
    commit();
    paintAll();
    D.toast(nameOf(it) + ' 放好了，拖动可以换位置');
  }

  function removeItem(uid) {
    var it = findItem(uid);
    if (!it) return;
    state.items = state.items.filter(function (o) { return o.uid !== uid; });
    if (selected === uid) selected = null;
    syncScene();
    commit();
    paintAll();
    D.toast('删掉了' + nameOf(it) + '，可以撤销');
  }

  function duplicate(uid) {
    var it = findItem(uid);
    if (!it) return;
    var copy = mk(it.type, it.x + 8, it.z + 4, it.rot / DEG, it.tone);
    copy.p = it.p || null;
    if (it.sz) copy.sz = { w: it.sz.w, d: it.sz.d, h: it.sz.h };
    keepInRoom(copy);
    state.items.push(copy);
    selected = copy.uid;
    syncScene();
    commit();
    paintAll();
  }

  function rotateSel(deg) {
    var it = selected != null && findItem(selected);
    if (!it) return;
    var r = Math.round(it.rot / DEG + deg);
    r = ((r + 180) % 360 + 360) % 360 - 180;
    it.rot = r * DEG;
    syncScene();
    paintInspector();
    paintList();
    commitSoon();
  }

  var commitTimer = 0;
  function commitSoon() {
    window.clearTimeout(commitTimer);
    commitTimer = window.setTimeout(commit, 400);
  }

  // ---------- 素材库 ----------
  var ICON_EXTRA = {
    plant: 'M12 20v-7M12 13c0-4-3.5-5.5-6-6 0 3 1.5 6 6 6zM12 11c0-4 2.5-6 6-6.5 0 3.5-2 6.5-6 6.5zM7.5 20h9l-1-4h-7z',
    mug: 'M5.5 7h10v9a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3zM15.5 9.5h1.5a2.5 2.5 0 0 1 0 5h-1.5',
    speaker: 'M7 3.5h10v17H7zM12 15a2.5 2.5 0 1 0 0-.01M12 8.5h.01',
    headphones: 'M5 15v-3a7 7 0 0 1 14 0v3M4 14.5h3v5H4zM17 14.5h3v5h-3z',
    pc: 'M7.5 3.5h9v17h-9zM10 7h4M10 10h4M12 16.5h.01',
    pcDesk: 'M7.5 3.5h9v17h-9zM10 7h4M10 10h4M12 16.5h.01',
    floorPlant: 'M12 21v-9M12 12c0-5-4-7-7-7.5 0 4 2 7.5 7 7.5zM12 9c0-4 3-6.5 7-7 0 4-2.5 7-7 7zM8 21h8',
    floorLamp: 'M8 4h8l2 5H6zM12 9v11M8.5 20.5h7',
    books: 'M5 16h14v3.5H5zM6 12.5h12V16H6zM5 9h13v3.5H5z',
    radio: 'M4 9h16v10H4zM9 14a2.5 2.5 0 1 0 0-.01M14 12.5h3M14 15.5h3M15 9l4-5',
    rug: 'M4 7h16v10H4zM4 9.5H2.5M4 12H2.5M4 14.5H2.5M20 9.5h1.5M20 12h1.5M20 14.5h1.5',
    arm: 'M5 20h5M7.5 20V10l8-4M15 4l4 2.5-1.5 2.5-4-2.5z',
    drawers: 'M5 3.5h14v17H5zM5 9h14M5 14.5h14M10 6.2h4M10 11.7h4M10 17.2h4',
    tray: 'M3 8v5h18V8M7 13v3M17 13v3',
    crt: 'M4 5h16v12H4zM7 8h10v6H7zM8 17l-1 3h10l-1-3',
    laptop: 'M5.5 6h13v9h-13zM3 15h18l-1.5 3h-15z',
    typewriter: 'M4 13h16v6H4zM6 13V9h12v4M8 9V4.5h8V9M7 16h10'
  };

  function iconFor(type) {
    var p = ICON_EXTRA[type];
    if (!p) return Sketch.icon(CAT[type].kind);
    return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + p + '"></path></svg>';
  }

  function dims(dd) {
    return fmt(dd.w) + '×' + fmt(dd.d) + (dd.h >= 5 ? '×' + fmt(dd.h) : '');
  }

  var libTabs = $('lib-tabs');
  var lib = $('lib');
  var activeGroup = 'model';
  var libSearch = $('lib-search');
  var libQuery = '';

  function assetButton(type, name, sub, label, onClick) {
    var b = D.el('button', 'asset');
    b.type = 'button';
    b.innerHTML = '<span class="asset__icon">' + iconFor(type) + '</span>';
    var text = D.el('span', 'asset__text');
    text.appendChild(D.el('span', 'asset__name', name));
    text.appendChild(D.el('span', 'asset__dims', sub));
    b.appendChild(text);
    b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    return b;
  }

  function paintModels() {
    var q = libQuery.trim().toLowerCase();
    var found = PROD_LIST.filter(function (p) {
      return !q || (p.brand + ' ' + p.model + ' ' + p.short + ' ' + CAT[p.type].name).toLowerCase().indexOf(q) >= 0;
    });
    found.forEach(function (p) {
      lib.appendChild(assetButton(p.type, p.short, p.brand + ' · ' + dims(p) + ' cm',
        '放一个' + p.brand + ' ' + p.model + '（' + dims(p) + ' 厘米）', function () { addItem(p.type, p.id); }));
    });
    if (!found.length) {
      var empty = D.el('p', 'lib__empty', '没找到这个型号。可以先放一个通用的，再在右边填上它的尺寸。');
      lib.appendChild(empty);
    }
  }

  function paintLib() {
    lib.textContent = '';
    libSearch.parentNode.hidden = activeGroup !== 'model';
    if (activeGroup === 'model') {
      paintModels();
      Array.prototype.forEach.call(libTabs.children, function (c) {
        c.setAttribute('aria-pressed', String(c.dataset.group === activeGroup));
      });
      return;
    }
    ORDER.filter(function (id) { return CAT[id].group === activeGroup; }).forEach(function (id) {
      var dd = CAT[id];
      var b = D.el('button', 'asset');
      b.type = 'button';
      b.innerHTML = '<span class="asset__icon">' + iconFor(id) + '</span>';
      var text = D.el('span', 'asset__text');
      text.appendChild(D.el('span', 'asset__name', dd.name));
      text.appendChild(D.el('span', 'asset__dims', dims(dd) + ' cm'));
      b.appendChild(text);
      b.setAttribute('aria-label', '放一个' + dd.name + '（' + dims(dd) + ' 厘米）');
      b.addEventListener('click', function () { addItem(id); });
      lib.appendChild(b);
    });
    Array.prototype.forEach.call(libTabs.children, function (c) {
      c.setAttribute('aria-pressed', String(c.dataset.group === activeGroup));
    });
  }

  libSearch.addEventListener('input', function () {
    libQuery = libSearch.value;
    paintLib();
  });

  [['model', '按型号']].concat(GROUPS).forEach(function (gr) {
    var c = D.el('button', 'chip chip--sm', gr[1]);
    c.type = 'button';
    c.dataset.group = gr[0];
    c.addEventListener('click', function () {
      activeGroup = gr[0];
      paintLib();
    });
    libTabs.appendChild(c);
  });

  // ---------- 右侧：选中的物品 ----------
  var insp = $('insp');

  function swatches(container, list, current, onPick, labelPrefix) {
    container.textContent = '';
    list.forEach(function (tone) {
      var s = D.el('button', 'swatch');
      s.type = 'button';
      s.setAttribute('role', 'radio');
      s.setAttribute('aria-checked', String(tone === current));
      s.setAttribute('aria-label', (labelPrefix || '') + (TONE_NAME[tone] || tone));
      s.title = TONE_NAME[tone] || tone;
      s.style.setProperty('--sw', COLOR[tone]);
      s.addEventListener('click', function () { onPick(tone); });
      container.appendChild(s);
    });
  }

  function gapText(it) {
    var dd = dimsOf(it);
    var k = state.desk;
    if (CAT[it.type].wall) return '挂在后墙上，只能左右挪';
    if (it._on === 'floor') {
      var toWall = Math.round(deskZc() + it.z - dd.d / 2);
      return '在地上 · 离后墙 ' + Math.max(0, toWall) + ' cm';
    }
    var xs = corners(it).map(function (p) { return p[0]; });
    var zs = corners(it).map(function (p) { return p[1]; });
    var left = Math.round(Math.min.apply(null, xs) + k.w / 2);
    var right = Math.round(k.w / 2 - Math.max.apply(null, xs));
    var front = Math.round(k.d / 2 - Math.max.apply(null, zs));
    return '离左边 ' + left + ' · 右边 ' + right + ' · 前沿 ' + front + ' cm';
  }

  function paintInspector() {
    var it = selected != null ? findItem(selected) : null;
    insp.hidden = !it;
    // 窄屏上设置栏在场景下面，选中后在场景里放一条常用操作，不用往下翻
    $('qbar').hidden = !it;
    stage.classList.toggle('has-sel', !!it);
    if (!it) return;
    $('q-name').textContent = nameOf(it);
    var dd = CAT[it.type];
    var dm = dimsOf(it);
    var prod = it.p && PROD[it.p];
    $('insp-icon').innerHTML = iconFor(it.type);
    $('insp-name').textContent = nameOf(it);
    $('insp-dims').textContent = it.sz ? '自己填的尺寸' : (prod ? prod.brand + ' · ' + prod.model : '通用尺寸 · ' + dd.name);

    // 型号：同类的几款可以直接换，换了以后按它的官方尺寸画
    var sel = $('insp-model');
    var options = compatible(it.type);
    $('insp-model-field').hidden = !options.length;
    sel.textContent = '';
    var none = D.el('option', null, '通用尺寸');
    none.value = '';
    sel.appendChild(none);
    options.forEach(function (o) {
      var opt = D.el('option', null, o.brand + ' ' + o.model);
      opt.value = o.id;
      sel.appendChild(opt);
    });
    sel.value = prod ? prod.id : '';
    var src = $('insp-src');
    src.hidden = !prod || !!it.sz;
    if (prod) src.href = prod.src;

    // 外形尺寸：直接改数字就是自己家那件东西的尺寸
    [['w', 'insp-w'], ['d', 'insp-d'], ['h', 'insp-h']].forEach(function (pair) {
      var input = $(pair[1]);
      if (document.activeElement !== input) input.value = fmt(dm[pair[0]]);
    });
    $('insp-size-reset').hidden = !it.sz;
    $('insp-size-reset').textContent = prod ? '恢复成官方尺寸' : '恢复默认尺寸';
    var warn = $('insp-warn');
    warn.hidden = !it._warn.length;
    warn.textContent = it._warn.join('；');
    var fx = $('insp-x');
    var fz = $('insp-z');
    if (document.activeElement !== fx) fx.value = round(it.x, 0.5);
    if (document.activeElement !== fz) fz.value = round(it.z, 0.5);
    $('insp-gap').textContent = gapText(it);
    var deg = Math.round(it.rot / DEG);
    $('insp-rot').value = deg;
    $('insp-rot-val').textContent = deg + '°';
    var toneField = $('insp-tone-field');
    toneField.hidden = !dd.tones;
    if (dd.tones) {
      swatches($('insp-tones'), dd.tones, it.tone, function (tone) {
        it.tone = tone;
        syncScene();
        paintInspector();
        commit();
      });
    }
  }

  function bindNumber(input, apply) {
    input.addEventListener('input', function () {
      var v = parseFloat(input.value);
      if (!isFinite(v)) return;
      apply(v);
    });
    input.addEventListener('change', function () {
      commit();
      paintInspector();
    });
  }

  bindNumber($('insp-x'), function (v) {
    var it = findItem(selected);
    if (!it) return;
    it.x = v;
    keepInRoom(it);
    syncScene();
    $('insp-gap').textContent = gapText(it);
    paintList();
  });
  bindNumber($('insp-z'), function (v) {
    var it = findItem(selected);
    if (!it) return;
    it.z = v;
    keepInRoom(it);
    syncScene();
    $('insp-gap').textContent = gapText(it);
    paintList();
  });
  $('insp-rot').addEventListener('input', function () {
    var it = findItem(selected);
    if (!it) return;
    it.rot = Number($('insp-rot').value) * DEG;
    $('insp-rot-val').textContent = $('insp-rot').value + '°';
    syncScene();
  });
  $('insp-rot').addEventListener('change', function () {
    commit();
    paintInspector();
    paintList();
  });
  $('rot-ccw').addEventListener('click', function () { rotateSel(15); });
  $('rot-cw').addEventListener('click', function () { rotateSel(-15); });
  $('insp-dup').addEventListener('click', function () { duplicate(selected); });
  $('insp-del').addEventListener('click', function () { removeItem(selected); });
  $('q-ccw').addEventListener('click', function () { rotateSel(15); });
  $('q-cw').addEventListener('click', function () { rotateSel(-15); });
  $('q-dup').addEventListener('click', function () { duplicate(selected); });
  $('q-del').addEventListener('click', function () { removeItem(selected); });
  $('q-more').addEventListener('click', function () {
    insp.scrollIntoView({ block: 'start', behavior: D.motionOK() ? 'smooth' : 'auto' });
  });
  $('insp-close').addEventListener('click', function () { select(null); });

  $('insp-model').addEventListener('change', function () {
    var it = findItem(selected);
    if (!it) return;
    var id = $('insp-model').value;
    var prod = PROD[id];
    if (prod) {
      it.type = prod.type;
      it.p = prod.id;
      var dd = CAT[it.type];
      if (dd.tones && dd.tones.indexOf(it.tone) < 0) it.tone = dd.tone;
    } else {
      it.p = null;
    }
    it.sz = null;
    syncScene();
    paintInspector();
    paintList();
    commit();
  });

  function setSize() {
    var it = findItem(selected);
    if (!it) return;
    var cur = dimsOf(it);
    var next = {
      w: clamp(parseFloat($('insp-w').value) || cur.w, 1, 300),
      d: clamp(parseFloat($('insp-d').value) || cur.d, 1, 300),
      h: clamp(parseFloat($('insp-h').value) || cur.h, 0.2, 250)
    };
    if (next.w === cur.w && next.d === cur.d && next.h === cur.h) return;
    // 填回来的正好是型号（或默认）的尺寸，就不算自己改过
    var saved = it.sz;
    it.sz = null;
    var base = dimsOf(it);
    it.sz = (next.w === base.w && next.d === base.d && next.h === base.h) ? null : next;
    if (it.sz === saved) return;
    syncScene();
    paintInspector();
    paintList();
    commit();
  }

  ['insp-w', 'insp-d', 'insp-h'].forEach(function (id) {
    $(id).addEventListener('change', setSize);
  });
  $('insp-size-reset').addEventListener('click', function () {
    var it = findItem(selected);
    if (!it) return;
    it.sz = null;
    syncScene();
    paintInspector();
    paintList();
    commit();
  });

  // ---------- 右侧：桌子和房间 ----------
  function bindSlider(id, get, set) {
    var range = $(id);
    var box2 = $(id + '-n');
    function apply(v) {
      set(v);
      syncScene();
      paintDesk();
      paintList();
      if (selected != null) paintInspector();
    }
    range.addEventListener('input', function () { apply(Number(range.value)); });
    range.addEventListener('change', function () { commit(); });
    box2.addEventListener('change', function () {
      var v = parseFloat(box2.value);
      if (!isFinite(v)) { paintDesk(); return; }
      apply(clamp(v, Number(box2.min || range.min), Number(box2.max || range.max)));
      commit();
    });
    return function () {
      var v = get();
      range.value = v;
      if (document.activeElement !== box2) box2.value = v;
    };
  }

  var painters = [
    bindSlider('desk-w', function () { return state.desk.w; }, function (v) { state.desk.w = v; }),
    bindSlider('desk-d', function () { return state.desk.d; }, function (v) { state.desk.d = v; }),
    bindSlider('desk-h', function () { return state.desk.h; }, function (v) { state.desk.h = v; }),
    bindSlider('room-w', function () { return state.room.w; }, function (v) { state.room.w = v; }),
    bindSlider('room-d', function () { return state.room.d; }, function (v) { state.room.d = v; }),
    bindSlider('desk-x', function () { return state.desk.x; }, function (v) { state.desk.x = v; })
  ];

  Array.prototype.forEach.call(document.querySelectorAll('[data-style]'), function (b) {
    b.addEventListener('click', function () {
      state.desk.style = b.dataset.style;
      // 升降桌默认站着也能用的高度范围；切过去时给一个常见坐姿高度
      syncScene();
      paintDesk();
      commit();
    });
  });

  var presetBox = $('desk-presets');
  ((window.DeskProducts && window.DeskProducts.desks) || []).forEach(function (pr) {
    var b = D.el('button', 'chip chip--sm', pr.w + ' × ' + pr.d);
    b.type = 'button';
    b.dataset.w = pr.w;
    b.dataset.d = pr.d;
    if (pr.note) b.title = pr.note;
    b.setAttribute('aria-label', '桌面 ' + pr.w + ' × ' + pr.d + ' 厘米' + (pr.note ? '（' + pr.note + '）' : ''));
    b.addEventListener('click', function () {
      state.desk.w = pr.w;
      state.desk.d = pr.d;
      syncScene();
      paintAll();
      commit();
      goView(currentView || 'iso');
    });
    presetBox.appendChild(b);
  });

  function paintDesk() {
    fitRoom(state);
    Array.prototype.forEach.call(presetBox.children, function (b) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.w) === state.desk.w && Number(b.dataset.d) === state.desk.d));
    });
    var maxX = (state.room.w - state.desk.w) / 2;
    $('desk-x').min = -maxX;
    $('desk-x').max = maxX;
    $('desk-x-n').min = -maxX;
    $('desk-x-n').max = maxX;
    $('room-w').min = Math.max(160, state.desk.w + 20);
    $('room-w-n').min = $('room-w').min;
    painters.forEach(function (p) { p(); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-style]'), function (b) {
      b.setAttribute('aria-checked', String(b.dataset.style === state.desk.style));
    });
    swatches($('desk-tones'), DESK_TONES, state.desk.tone, function (tone) {
      state.desk.tone = tone;
      syncScene();
      paintDesk();
      commit();
    }, '桌面颜色：');
    $('desk-meta').textContent = state.desk.w + ' × ' + state.desk.d + ' cm';
    $('room-meta').textContent = state.room.w + ' × ' + state.room.d;
  }

  // ---------- 右侧：场景清单 ----------
  var listEl = $('list');

  function paintList() {
    listEl.textContent = '';
    var order = state.items.slice().sort(function (a, b) {
      var rank = { desk: 0, under: 1, floor: 2 };
      var da = dimsOf(a);
      var db = dimsOf(b);
      return (rank[a._on] - rank[b._on]) || (db.w * db.d - da.w * da.d);
    });
    order.forEach(function (it) {
      var name = nameOf(it);
      var li = D.el('li', 'brow');
      if (it.uid === selected) li.classList.add('is-sel');
      if (it._warn.length) li.classList.add('is-warn');
      var b = D.el('button', 'brow__main');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(it.uid === selected));
      b.innerHTML = '<span class="brow__icon" aria-hidden="true">' + iconFor(it.type) + '</span>';
      var text = D.el('span', 'brow__text');
      text.appendChild(D.el('span', 'brow__name', name));
      var where = CAT[it.type].wall ? '墙上' : it._on === 'floor' ? '地上' : (it._on === 'under' ? '桌下' : (it._stack ? '垫在' + nameOf(it._stack) + ' 上' : '桌面'));
      text.appendChild(D.el('span', 'brow__meta', it._warn.length ? it._warn.join('；') : where + ' · ' + dims(dimsOf(it))));
      b.appendChild(text);
      b.addEventListener('click', function () { select(it.uid === selected ? null : it.uid); });
      var del = D.el('button', 'brow__del');
      del.type = 'button';
      del.setAttribute('aria-label', '删掉：' + name);
      del.innerHTML = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7"></path></svg>';
      del.addEventListener('click', function () { removeItem(it.uid); });
      li.appendChild(b);
      li.appendChild(del);
      listEl.appendChild(li);
    });
    $('list-count').textContent = state.items.length + ' 件';
    $('list-meta').textContent = '桌面占用 ' + stats.cover + '%';
    var alert = $('list-alert');
    alert.hidden = !stats.warnings;
    alert.textContent = stats.warnings ? stats.warnings + ' 件东西摆得有问题，标红的就是' : '';
    $('b-clear').hidden = !state.items.length;
    canvas.setAttribute('aria-label', '桌面布局的 3D 场景：' + state.desk.w + ' × ' + state.desk.d + ' 厘米的桌子，桌上 ' + stats.onDesk + ' 件东西，地上 ' + stats.onFloor + ' 件');
  }

  $('b-clear').addEventListener('click', function () {
    state.items = state.items.filter(function (it) { return CAT[it.type].on !== 'desk'; });
    selected = null;
    syncScene();
    commit();
    paintAll();
    D.toast('桌面清空了，地上的东西还在；可以撤销');
  });

  if (setup) {
    $('b-reset').addEventListener('click', function () {
      var fresh = fromSetup(setup);
      state.desk = fresh.desk;
      state.room = fresh.room;
      state.items = fresh.items;
      selected = null;
      syncScene();
      commit();
      paintAll();
      goView('iso');
      D.toast('已恢复成最初的布局，可以撤销');
    });
  }

  function paintAll() {
    paintDesk();
    paintInspector();
    paintList();
  }

  // ---------- 分享和导出 ----------
  function shareUrl() {
    return pageUrl(false) + '#s=' + b64(JSON.stringify(pack(state)));
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = D.el('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      if (ok) resolve(); else reject(new Error('copy failed'));
    });
  }

  $('b-share').addEventListener('click', function () {
    var url = shareUrl();
    copyText(url).then(function () {
      D.toast('链接已复制，别人打开就是现在这个布局');
    }, function () {
      window.prompt('复制下面这个链接：', url);
    });
  });

  $('b-export').addEventListener('click', function () {
    // 导出前先把选中的高亮去掉，画干净的一帧
    var keep = selected;
    selected = null;
    syncScene();
    placeCamera();
    renderer.render(scene, camera);
    canvas.toBlob(function (blob) {
      selected = keep;
      syncScene();
      if (!blob) {
        D.toast('导出失败了，再试一次');
        return;
      }
      var a = D.el('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'deskshelf-3d-' + (setup ? setup.slug : 'blank') + '.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      D.toast('图片已导出');
    }, 'image/png');
  });

  // ---------- 键盘 ----------
  document.addEventListener('keydown', function (event) {
    var tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    var mod = event.metaKey || event.ctrlKey;
    var key = event.key;
    if (mod && (key === 'z' || key === 'Z')) {
      event.preventDefault();
      if (event.shiftKey) redo(); else undo();
      return;
    }
    if (mod && (key === 'y' || key === 'Y')) {
      event.preventDefault();
      redo();
      return;
    }
    if (selected == null) return;
    var it = findItem(selected);
    if (!it) return;
    if (mod && (key === 'd' || key === 'D')) {
      event.preventDefault();
      duplicate(selected);
    } else if (key === 'Delete' || key === 'Backspace') {
      event.preventDefault();
      removeItem(selected);
    } else if (key === 'Escape') {
      select(null);
    } else if (key === 'r' || key === 'R') {
      rotateSel(event.shiftKey ? 90 : -90);
    } else if (key === '[' || key === ']') {
      rotateSel(key === '[' ? 15 : -15);
    } else if (key.indexOf('Arrow') === 0) {
      event.preventDefault();
      var step = event.shiftKey ? 10 : 1;
      // 方向键按屏幕上的方向挪：先把相机朝向换算到桌面平面上
      var right = { x: Math.cos(cam.theta), z: -Math.sin(cam.theta) };
      var fwd = { x: -Math.sin(cam.theta), z: -Math.cos(cam.theta) };
      var v = key === 'ArrowLeft' ? [-right.x, -right.z] : key === 'ArrowRight' ? [right.x, right.z] : key === 'ArrowUp' ? [fwd.x, fwd.z] : [-fwd.x, -fwd.z];
      // 吸到最近的轴上，免得斜着走
      if (Math.abs(v[0]) > Math.abs(v[1])) v = [Math.sign(v[0]), 0]; else v = [0, Math.sign(v[1])];
      it.x = round(it.x + v[0] * step, 0.5);
      it.z = round(it.z + v[1] * step, 0.5);
      keepInRoom(it);
      syncScene();
      paintInspector();
      paintList();
      commitSoon();
    }
  });

  // ---------- 开场 ----------
  paintLib();
  syncScene();
  paintAll();
  hist = [snapshot()];
  hi = 0;
  paintUndo();
  resize();
  saveState.textContent = shared ? '别人分享的这份单独存着，不影响你自己的布局' : startNote ? '已自动保存在这台设备的浏览器里' : '改动会自动保存在这台设备的浏览器里';
  if (startNote) window.setTimeout(function () { D.toast(startNote); }, 400);
  // 分享链接打开后，把地址里的长串去掉，免得之后刷新又被它覆盖
  function cleanUrl() {
    try {
      window.history.replaceState(null, '', pageUrl(shared));
    } catch (err) {
      // 个别环境不允许改地址栏，不影响摆放
    }
  }
  if (hashMatch) {
    cleanUrl();
    persist();
  }
  // 页面开着的时候又把一条分享链接粘进地址栏：只有 # 后面变了，浏览器不会自己重新打开
  window.addEventListener('hashchange', function () {
    if (/(?:^|[#&])s=/.test(window.location.hash)) window.location.reload();
  });

  // 看的是别人分享的那份：告诉用户自己的还在，可以回去，也可以换成这份
  $('b-shared').hidden = !shared;
  $('b-mine').href = pageUrl(false);
  $('b-take').addEventListener('click', function () {
    // 把自己原来那份垫在历史记录下面，点一次撤销就能换回来
    hist = [snapshot(own), snapshot()];
    hi = 1;
    shared = false;
    try {
      window.localStorage.removeItem(SHARED_KEY);
    } catch (err) {
      // 存不了的浏览器本来也没有这一份
    }
    persist();
    cleanUrl();
    paintUndo();
    $('b-shared').hidden = true;
    D.toast('换成这份了，点撤销能换回你原来的');
  });

  if (onyx) {
    stage.dataset.model = 'loading';
    stage.setAttribute('aria-busy', 'true');
    onyx.load().then(function () {
      detailed = true;
      deskKey = '';
      var rim = new T.DirectionalLight(0xe6f2ff, 2.5);
      rim.position.set(120, 180, -100);
      scene.add(rim);
      syncScene();
      stage.dataset.model = 'ready';
    }).catch(function (err) {
      console.warn('Onyx', err);
      stage.dataset.model = 'fallback';
      D.toast('精细模型加载失败，已使用简化模型。可刷新重试。');
    }).finally(function () { stage.removeAttribute('aria-busy'); });
  }

  // 给自动化测试和调试留一个口子
  window.DeskBuild = {
    state: function () { return state; },
    catalog: CAT,
    select: select,
    add: addItem,
    view: goView,
    pack: function () { return pack(state); },
    // 物品在画布上的位置（相对画布左上角的像素），给自动化测试用
    screenOf: function (uid) {
      var it = findItem(uid);
      if (!it) return null;
      tmpV.set(state.desk.x + it.x, it._y + dimsOf(it).h / 2, deskZc() + it.z).project(camera);
      return { x: (tmpV.x + 1) / 2 * stage.clientWidth, y: (1 - tmpV.y) / 2 * stage.clientHeight };
    }
  };
})();
