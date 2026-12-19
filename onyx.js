/* Onyx 的 Blender 导出文件：10 个独立根节点、无贴图、紧密排列的索引三角形。
   只读这一个 GLB 的数据子集，沿用站内 Three.js，不依赖外部 CDN。 */
(function () {
  'use strict';
  var T = window.THREE;
  var parts = [
    // 素材、名称、简模、节点、中心 x/z、摆放宽深高、底部离地高度 (cm)
    ['oxScreen', '显示器、悬臂与挂灯', 'mon27', [1, 2], 14.5, -29, 71, 14, 42, 75],
    ['oxMat', '黑色鼠标垫', 'matXL', [3], 48.5, 0, 51.5, 43.5, 0.4, 75],
    ['oxDock', '无线接收器底座', 'dock', [4], 47, -14, 6, 10, 1.6, 75.4],
    ['oxKeys', '紧凑机械键盘', 'kb75', [5], -2, 7.5, 32.2, 11.6, 3.4, 75],
    ['oxMouse', '白色无线鼠标', 'mouse', [6], 37.5, 3.5, 7, 12.3, 4.2, 75.4],
    ['oxTower', '玻璃侧透主机', 'pcDesk', [7], -48, -18.5, 44, 26, 43.3, 75],
    ['oxAudio', '头戴耳机与耳机架', 'headphones', [8], 62.5, -24.5, 23, 15, 28, 75],
    ['oxSeat', '黑色电竞椅', 'chair', [9], 10, 54, 62, 64, 129, 0]
  ];
  var groups;
  function parse(buf) {
    var header = new DataView(buf);
    if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(8, true) !== buf.byteLength) throw Error('Invalid Onyx GLB');
    var len = header.getUint32(12, true);
    var gl = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len)));
    var bin = 28 + len;
    function attribute(id) {
      var a = gl.accessors[id], v = gl.bufferViews[a.bufferView];
      var Format = {5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array}[a.componentType];
      var size = a.type === 'VEC3' ? 3 : 1;
      var offset = bin + (v.byteOffset || 0) + (a.byteOffset || 0);
      return new T.BufferAttribute(new Format(buf, offset, a.count * size), size);
    }
    var mats = gl.materials.map(function (m) {
      var p = m.pbrMetallicRoughness || {}, c = p.baseColorFactor || [1,1,1,1];
      var glass = m.alphaMode === 'BLEND';
      var mat = new T.MeshStandardMaterial({
        color: new T.Color().fromArray(c), roughness: p.roughnessFactor ?? 1,
        metalness: Math.min(0.62, p.metallicFactor ?? 1), side: glass ? T.FrontSide : T.DoubleSide,
        emissive: new T.Color().fromArray(m.emissiveFactor || [0,0,0]),
        transparent: glass, opacity: c[3], depthWrite: !glass
      });
      mat.name = m.name;
      return mat;
    });
    var nodes = gl.nodes.map(function (n) {
      var root = new T.Group();
      root.position.fromArray(n.translation).multiplyScalar(100);
      root.scale.fromArray(n.scale).multiplyScalar(100);
      if (n.rotation) root.quaternion.fromArray(n.rotation);
      gl.meshes[n.mesh].primitives.forEach(function (p) {
        var g = new T.BufferGeometry();
        g.setAttribute('position', attribute(p.attributes.POSITION));
        g.setAttribute('normal', attribute(p.attributes.NORMAL));
        g.setIndex(attribute(p.indices));
        var ob = new T.Mesh(g, mats[p.material]);
        ob.castShadow = !ob.material.transparent;
        ob.receiveShadow = true;
        ob.userData.onyx = true;
        root.add(ob);
      });
      return root;
    });
    var items = { desk: nodes[0] };
    parts.forEach(function (a) {
      var group = new T.Group();
      a[3].forEach(function (i) {
        nodes[i].position.sub(new T.Vector3(a[4], a[9], a[5]));
        group.add(nodes[i]);
      });
      items[a[0]] = group;
    });
    return items;
  }
  window.DeskOnyx = {
    register: function (cat, def) {
      parts.forEach(function (a) {
        var base = cat[a[2]];
        def(a[0], {
          name: a[1], group: base.group, kind: base.kind, on: base.on, level: base.level,
          w: a[6], d: a[7], h: a[8], platform: a[0] === 'oxMat' ? 0.4 : undefined,
          tone: a[0] === 'oxMouse' || a[0] === 'oxDock' ? 'white' : 'black',
          build: function (g, tone) {
            if (groups) return g.add(groups[a[0]].clone());
            var proxy = new T.Group();
            proxy.scale.set(a[6]/base.w, a[8]/base.h, a[7]/base.d);
            base.build(proxy, tone);
            g.add(proxy);
          }
        });
      });
    },
    layout: function (mk) { return parts.map(function (a) { return mk(a[0], a[4], a[5]); }); },
    desk: function (group, k) {
      if (!groups || k.style !== 'lift' || k.tone !== 'black') return false;
      var parent = new T.Group();
      parent.scale.set(k.w/152, k.h/75, k.d/75);
      parent.add(groups.desk.clone());
      group.add(parent);
      return true;
    },
    load: async function () {
      var res = await fetch('models/onyx.glb.gz');
      if (!res.ok) throw Error('Model HTTP ' + res.status);
      var buf = await res.arrayBuffer();
      if (new Uint8Array(buf)[0] === 31) {
        var stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
        buf = await new Response(stream).arrayBuffer();
      }
      groups = parse(buf);
    }
  };
})();
