/* deskshelf 常见型号的外形尺寸，给 3D 小工具「按型号找」用。
   单位厘米，w 宽（左右）、d 深（前后）、h 高；显示器是带原装底座、调到最低时的尺寸。
   type 是 build.js 素材库里用来画它的那个积木模型，模型按这里的尺寸缩放，不画品牌外观。
   keepH：只用官方的宽和深，高度沿用积木模型（比如笔记本官方写的是合上时的厚度，场景里画的是打开的样子）。
   src 是尺寸的出处，能找到官方规格页的都用官方的。2026 年 12 月整理，型号更新后请核对。 */
(function () {
  'use strict';

  var LIST = [
    // ---- 显示器 ----
    { id: 'studio-display', brand: 'Apple', model: 'Studio Display（倾斜支架）', short: 'Studio Display', type: 'mon27', w: 62.3, d: 16.8, h: 47.8, src: 'https://www.apple.com/studio-display/specs/' },
    { id: 'u2723qe', brand: 'Dell', model: 'UltraSharp U2723QE', short: 'U2723QE', type: 'mon27', w: 61.1, d: 18.5, h: 38.5, src: 'https://www.dell.com/en-us/shop/dell-ultrasharp-27-4k-usb-c-hub-monitor-u2723qe/apd/210-bdpf/' },
    { id: '27gp850', brand: 'LG', model: 'UltraGear 27GP850', short: '27GP850', type: 'mon27', w: 61.4, d: 29.1, h: 46.6, src: 'https://www.lg.com/sg/monitors/gaming/27gp850-b' },
    { id: 'u3423we', brand: 'Dell', model: 'UltraSharp U3423WE 34 英寸带鱼屏', short: 'U3423WE', type: 'mon34', w: 81.3, d: 23.7, h: 39.3, src: 'https://www.displaydb.com/monitor/dell-u3423we' },
    { id: 'odyssey-g9', brand: 'Samsung', model: 'Odyssey OLED G9 49 英寸（G93SC）', short: 'Odyssey OLED G9', type: 'mon34', w: 119.5, d: 28.4, h: 52.9, src: 'https://connection.com/media/4ythszs1/samsung-oled-g9-datasheet.pdf' },

    // ---- 电脑 ----
    { id: 'mba13', brand: 'Apple', model: 'MacBook Air 13 英寸（M4）', short: 'MacBook Air 13', type: 'laptop', w: 30.41, d: 21.5, h: 1.13, keepH: true, src: 'https://support.apple.com/en-us/boxinfo/120697' },
    { id: 'mbp14', brand: 'Apple', model: 'MacBook Pro 14 英寸（M5）', short: 'MacBook Pro 14', type: 'laptop', w: 31.26, d: 22.12, h: 1.55, keepH: true, src: 'https://support.apple.com/125405' },
    { id: 'mac-mini', brand: 'Apple', model: 'Mac mini（M4）', short: 'Mac mini', type: 'minipc', w: 12.7, d: 12.7, h: 5.0, src: 'https://www.apple.com/mac-mini/specs/' },
    { id: 'mac-studio', brand: 'Apple', model: 'Mac Studio（2025）', short: 'Mac Studio', type: 'minipc', w: 19.7, d: 19.7, h: 9.5, src: 'https://www.apple.com/mac-studio/specs/' },

    // ---- 键盘 ----
    { id: 'mx-keys-s', brand: 'Logitech', model: 'MX Keys S', short: 'MX Keys S', type: 'kbFull', w: 43.02, d: 13.16, h: 2.05, src: 'https://logitech.com/en-us/products/keyboards/mx-keys-s-b.html' },
    { id: 'mx-keys-mini', brand: 'Logitech', model: 'MX Keys Mini', short: 'MX Keys Mini', type: 'kb75', w: 29.6, d: 13.2, h: 2.1, src: 'https://www.logitech.com/en/shop/p/mx-keys-mini' },
    { id: 'magic-kb-num', brand: 'Apple', model: 'Magic Keyboard（带触控 ID 和数字小键盘）', short: 'Magic Keyboard 带数字键', type: 'kbFull', w: 41.87, d: 11.49, h: 1.09, src: 'https://support.apple.com/121953' },
    { id: 'magic-kb', brand: 'Apple', model: 'Magic Keyboard（带触控 ID）', short: 'Magic Keyboard', type: 'kb75', w: 27.89, d: 11.49, h: 1.09, src: 'https://support.apple.com/121954' },
    { id: 'q1-max', brand: 'Keychron', model: 'Q1 Max（75%）', short: 'Keychron Q1 Max', type: 'kb75', w: 32.75, d: 14.5, h: 3.58, src: 'https://www.keychron.com/collections/wireless-keyboard/products/keychron-q1-max-qmk-via-wireless-custom-mechanical-keyboard' },
    { id: 'hhkb-hybrid', brand: 'HHKB', model: 'Professional HYBRID Type-S', short: 'HHKB HYBRID', type: 'kb75', w: 29.2, d: 12.06, h: 3.18, src: 'https://www.tomshardware.com/reviews/hhkb-professional-hybrid-type-s-snow-review-pretty-white-and-very-niche' },

    // ---- 鼠标 ----
    { id: 'mx-master-3s', brand: 'Logitech', model: 'MX Master 3S', short: 'MX Master 3S', type: 'mouse', w: 8.43, d: 12.49, h: 5.1, src: 'https://www.logitech.com/en-us/shop/p/mx-master-3s-business-wireless-mouse' },
    { id: 'superlight-2', brand: 'Logitech G', model: 'PRO X SUPERLIGHT 2', short: 'PRO X SUPERLIGHT 2', type: 'mouse', w: 6.35, d: 12.5, h: 4.0, src: 'https://logitechg.com/products/gaming-mice/pro-x2-superlight-wireless-mouse.html' },
    { id: 'magic-mouse', brand: 'Apple', model: 'Magic Mouse（USB-C）', short: 'Magic Mouse', type: 'mouse', w: 5.71, d: 11.35, h: 2.16, src: 'https://support.apple.com/121931' },

    // ---- 灯、音箱、椅子 ----
    { id: 'screenbar-halo', brand: 'BenQ', model: 'ScreenBar Halo 屏幕挂灯', short: 'ScreenBar Halo', type: 'lightbar', w: 50, d: 9.47, h: 9.71, keepH: true, src: 'https://www.benq.eu/en-eu/support/downloads-faq/faq/product/specification/e-reading-lamp-faq-kn-00005.html' },
    { id: 'a2-plus', brand: 'Audioengine', model: 'A2+ 桌面音箱（单只）', short: 'Audioengine A2+', type: 'speaker', w: 10.2, d: 13.3, h: 15.2, src: 'https://support.audioengineusa.com/hc/en-us/articles/24848780857371-A2-size-What-is-the-dimensions-of-the-A2' },
    { id: 'aeron-b', brand: 'Herman Miller', model: 'Aeron 椅 B 号（最低时）', short: 'Aeron B', type: 'chair', w: 71.9, d: 69.8, h: 93.3, src: 'https://www.hermanmiller.com/en_gb/products/seating/office-chairs/aeron-chairs/specs/' }
  ];

  // 常见的桌面尺寸，宽 × 深（厘米）。IKEA LAGKAPTEN / ALEX 的 120 × 60 和 140 × 60 高 73 cm
  var DESKS = [
    { w: 100, d: 50 },
    { w: 120, d: 60, note: 'IKEA LAGKAPTEN / ALEX 120 × 60，高 73' },
    { w: 140, d: 60, note: 'IKEA LAGKAPTEN / ALEX 140 × 60，高 73' },
    { w: 140, d: 70 },
    { w: 160, d: 80 },
    { w: 180, d: 80 }
  ];

  var BY_ID = {};
  LIST.forEach(function (p) {
    BY_ID[p.id] = p;
  });

  window.DeskProducts = { list: LIST, byId: BY_ID, desks: DESKS };
})();
