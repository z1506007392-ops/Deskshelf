/* deskshelf 真实照片和标注位置。
   这里写了照片的桌搭，首页卡片和详情页就用照片；没写的继续用线稿。
   一条记录长这样（mark.html 标注小工具会直接生成，复制过来粘到下面的大括号里就行）：

   'white-oak-minimal': {
     photos: [
       { src: 'photos/white-oak-minimal/1.webp', w: 1600, h: 1067, label: '全景' },
       { src: 'photos/white-oak-minimal/2.webp', w: 1600, h: 1200, label: '桌面俯拍' }
     ],
     post: 'https://...',   // 博主原帖链接，可省；写了以后「查看原帖」会跳过去
     spots: {               // 同款清单里每件物品在第一张照片上的位置，单位是照片宽高的百分比
       '白橡木升降桌 160 × 70': [48.2, 71.5],
       '27 英寸 4K 显示器': [50.1, 33.8]
     }
   },

   照片放在 photos/桌搭的 slug/ 下面。只收博主授权过的照片。

   render: true 表示图是我们自己用 Blender 渲染的示例，不是实拍：卡片和详情页会标「3D 渲染示例」，
   这张桌搭继续算示例。换成博主的真实照片时，把 render 这一行去掉。 */
window.DESKSHELF_PHOTOS = {
  onyx: {
    photos: [
      { src: 'photos/onyx/desk.webp', w: 1200, h: 1600, label: '全景 · Blender 渲染' },
      { src: 'photos/onyx/detail.webp', w: 1200, h: 800, label: '键鼠细节' }
    ],
    spots: {
      '黑色升降桌 152 × 75 cm': [17, 65], '黑色电竞椅': [24, 89],
      '27 英寸显示器': [49, 47], '悬臂支架': [78, 49], '屏幕挂灯': [51, 37.4],
      '紧凑机械键盘': [34, 63], '白色无线鼠标': [60, 68], '黑色加厚鼠标垫': [81, 76],
      '玻璃侧透主机': [15, 43], '头戴耳机与耳机架': [89, 56], '无线接收器底座': [72, 64]
    }
  },
  'white-oak-minimal': {
    render: true,
    photos: [{ src: 'photos/white-oak-minimal/desk.webp', card: 'photos/white-oak-minimal/card.webp', w: 1280, h: 1600, label: '全景 · 3D 渲染示例' }],
    spots: {
      '白橡木升降桌 160 × 70': [13, 52.5],
      '27 英寸 4K 显示器': [54.3, 38],
      '75% 铝壳机械键盘': [51.5, 52],
      '羊毛毡桌垫 90 × 40': [33, 53.6],
      '屏幕挂灯': [45.3, 31],
      '桌下理线槽': [47.7, 57.3]
    }
  },
  'rgb-battlestation': {
    render: true,
    photos: [{ src: 'photos/rgb-battlestation/desk.webp', card: 'photos/rgb-battlestation/card.webp', w: 1600, h: 1200, label: '全景 · 3D 渲染示例' }],
    spots: {
      '180 cm 电竞桌': [17, 62],
      '27 英寸 240Hz 主屏': [38, 43],
      '24 英寸 165Hz 副屏': [59.6, 42],
      '双屏显示器支架': [47.7, 53],
      '磁轴键盘': [40.9, 61.8],
      '轻量化无线鼠标': [54.4, 60.5],
      '全桌鼠标垫 100 × 50': [61, 63],
      'RGB 桌沿灯带': [34, 68],
      '电竞椅': [86, 56]
    }
  },
  'dual-monitor-dev': {
    render: true,
    photos: [{ src: 'photos/dual-monitor-dev/desk.webp', card: 'photos/dual-monitor-dev/card.webp', w: 1200, h: 1500, label: '全景 · 3D 渲染示例' }],
    spots: {
      '160 × 80 实木桌': [16.2, 59.9],
      '27 英寸 4K 显示器 × 2': [62.6, 43.5],
      '双臂显示器支架': [45.9, 46.5],
      '65% 机械键盘': [49.2, 57],
      '人体工学竖握鼠标': [63.6, 55],
      '羊毛毡桌垫': [33, 59.2],
      '屏幕挂灯': [32.5, 36.7],
      '人体工学椅': [86, 63]
    }
  },
  'studio-display-designer': {
    render: true,
    photos: [{ src: 'photos/studio-display-designer/desk.webp', card: 'photos/studio-display-designer/card.webp', w: 1280, h: 1280, label: '全景 · 3D 渲染示例' }],
    spots: {
      '180 cm 大桌面工作台': [79.8, 64.7],
      '27 英寸 5K 广色域显示器': [52.3, 48.7],
      '校色仪': [44.5, 51.5],
      '中号数位板': [30.6, 61.1],
      '高显色台灯': [67.9, 43.9],
      '显示器遮光罩': [43.6, 42.5],
      '样张收纳架': [26.4, 54.2]
    }
  },
  'tiny-room-80cm': {
    render: true,
    photos: [{ src: 'photos/tiny-room-80cm/desk.webp', card: 'photos/tiny-room-80cm/card.webp', w: 1200, h: 1500, label: '全景 · 3D 渲染示例' }],
    spots: {
      '80 × 50 窄款书桌': [69.9, 74.3],
      '15.6 英寸便携显示器': [61.5, 65],
      '折叠笔记本支架': [30, 67.5],
      '折叠蓝牙键盘': [43.6, 72],
      '静音无线鼠标': [58.3, 71.3],
      '夹式台灯': [38.8, 48.8],
      '墙面置物板': [50.8, 23.8]
    }
  },
  'clean-cable-underdesk': {
    render: true,
    photos: [{ src: 'photos/clean-cable-underdesk/desk.webp', card: 'photos/clean-cable-underdesk/card.webp', w: 1440, h: 1152, label: '全景 · 3D 渲染示例' }],
    spots: {
      '140 × 70 电动升降桌': [19.2, 40.3],
      '27 英寸显示器': [51.8, 27.7],
      '桌下理线槽': [46.7, 49],
      '插座收纳盒': [36.4, 46.5],
      '理线蛇皮管': [51.9, 72.2],
      '魔术贴扎带 20 条': [49.6, 45.4],
      '桌下主机托架': [63.8, 51.3],
      '桌面扩展坞': [28.8, 38.8],
      '屏幕挂灯': [44.6, 18.9]
    }
  },
  'walnut-retro-radio': {
    render: true,
    photos: [{ src: 'photos/walnut-retro-radio/desk.webp', card: 'photos/walnut-retro-radio/card.webp', w: 1200, h: 1500, label: '全景 · 3D 渲染示例' }],
    spots: {
      '胡桃木书桌 120 × 60': [14.1, 66.8],
      '24 英寸显示器': [51, 49.1],
      '木质显示器增高架': [40.2, 59.9],
      '复古圆键帽机械键盘': [47.7, 64.8],
      '黄铜台灯': [29.5, 49.4],
      '桌面收音机': [75, 60.4],
      '皮质桌垫': [26.1, 66.9]
    }
  },
  'all-white-compact': {
    render: true,
    photos: [{ src: 'photos/all-white-compact/desk.webp', card: 'photos/all-white-compact/card.webp', w: 1440, h: 1080, label: '全景 · 3D 渲染示例' }],
    spots: {
      '120 × 60 白色书桌': [22.2, 78],
      '24 英寸白色显示器': [51.5, 53],
      '白色矮轴无线键盘': [48.4, 73.8],
      '白色静音鼠标': [61.9, 71.8],
      '白色毛毡桌垫': [32.7, 77.1],
      '白色屏幕挂灯': [43.4, 43.3],
      '白色桌面收纳盒': [70, 65.9]
    }
  },
  'ultrawide-sim-racing': {
    render: true,
    photos: [{ src: 'photos/ultrawide-sim-racing/desk.webp', card: 'photos/ultrawide-sim-racing/card.webp', w: 1200, h: 1500, label: '全景 · 3D 渲染示例' }],
    spots: {
      '160 cm 电竞桌': [16.5, 62.3],
      '34 英寸带鱼屏': [30.1, 46.4],
      '直驱方向盘底座': [42.7, 55.1],
      '踏板组': [34.2, 75.9],
      '赛车座椅': [68.5, 63.1],
      '大号鼠标垫': [25.7, 59.5],
      '屏幕背光灯带': [14, 46.2]
    }
  },
  'vertical-monitor-vim': {
    render: true,
    photos: [{ src: 'photos/vertical-monitor-vim/desk.webp', card: 'photos/vertical-monitor-vim/card.webp', w: 1280, h: 1280, label: '全景 · 3D 渲染示例' }],
    spots: {
      '140 × 70 书桌': [22.3, 69.6],
      '27 英寸 4K 主屏': [41.2, 51.9],
      '24 英寸竖屏副屏': [62.5, 48.4],
      '可旋转显示器支架': [51.5, 60.5],
      '40% 机械键盘': [44.8, 66.8],
      '轨迹球': [55.8, 64.9],
      '屏幕挂灯': [38.3, 44.6]
    }
  },
  'ipad-sketch-corner': {
    render: true,
    photos: [{ src: 'photos/ipad-sketch-corner/desk.webp', card: 'photos/ipad-sketch-corner/card.webp', w: 1200, h: 1500, label: '全景 · 3D 渲染示例' }],
    spots: {
      '100 × 60 实木小桌': [80, 79],
      '11 英寸平板': [46.1, 66.7],
      '手写笔': [67, 75.1],
      '平板支架': [48.4, 73.8],
      '类纸膜': [31.2, 76.3],
      '护眼台灯': [36.6, 48.6],
      '马克笔收纳筒': [71.3, 68.2]
    }
  },
  'bay-window-desk': {
    render: true,
    photos: [{ src: 'photos/bay-window-desk/desk.webp', card: 'photos/bay-window-desk/card.webp', w: 1200, h: 1500, label: '全景 · 3D 渲染示例' }],
    spots: {
      '飘窗定制台面 120 × 55': [12, 60],
      '24 英寸显示器': [30.2, 48.4],
      '显示器支架': [41.6, 56],
      '无线键鼠套装': [29, 59.4],
      '飘窗坐垫': [73.4, 68.4],
      '夹式台灯': [21.7, 45.7],
      '窗边收纳篮': [81.9, 90.1]
    }
  },
  'pegboard-zero-wires': {
    render: true,
    photos: [{ src: 'photos/pegboard-zero-wires/desk.webp', card: 'photos/pegboard-zero-wires/card.webp', w: 1200, h: 1500, label: '全景 · 3D 渲染示例' }],
    spots: {
      '140 × 60 书桌': [13.1, 67.4],
      '27 英寸 Type-C 显示器': [53.5, 52.9],
      '金属洞洞板': [52.2, 32.1],
      '洞洞板挂钩套装': [72, 26.2],
      '无线机械键盘': [45.4, 66.3],
      '无线充电鼠标垫': [68.4, 68.1],
      '桌下理线槽': [50.8, 70.4],
      '屏幕挂灯': [44.7, 44.9]
    }
  },
  'crt-typewriter-nook': {
    render: true,
    photos: [{ src: 'photos/crt-typewriter-nook/desk.webp', card: 'photos/crt-typewriter-nook/card.webp', w: 1280, h: 1280, label: '全景 · 3D 渲染示例' }],
    spots: {
      '旧木书桌 110 × 60': [16.7, 78.7],
      '二手 CRT 显示器': [64.8, 60.6],
      '机械打字机': [28.3, 72.2],
      '打字机风格圆键帽键盘': [64.1, 76.1],
      '绿罩台灯': [42.5, 54.1],
      '皮质桌垫': [48.8, 78.3]
    }
  },
  'birch-ladder-shelf': {
    render: true,
    photos: [{ src: 'photos/birch-ladder-shelf/desk.webp', card: 'photos/birch-ladder-shelf/card.webp', w: 1200, h: 1500, label: '全景 · 3D 渲染示例' }],
    spots: {
      '桦木书桌 120 × 60': [6.7, 65.6],
      '24 英寸显示器': [35.2, 48.9],
      '桦木显示器增高架': [44.8, 58.2],
      '矮轴无线键盘': [33.5, 63.1],
      '羊毛毡桌垫': [17.6, 65],
      '屏幕挂灯': [28.3, 41.5],
      '桦木梯形置物架': [78.7, 48.3]
    }
  },
  'dark-oled-triple': {
    render: true,
    photos: [{ src: 'photos/dark-oled-triple/desk.webp', card: 'photos/dark-oled-triple/card.webp', w: 1440, h: 1080, label: '全景 · 3D 渲染示例' }],
    spots: {
      '200 cm 电竞桌': [79.7, 65.9],
      '27 英寸 OLED 主屏': [53, 44.9],
      '24 英寸副屏 × 2': [70.7, 46.1],
      '三联显示器支架': [51.9, 52.9],
      '磁轴键盘': [46.3, 61.2],
      '轻量化鼠标': [58.9, 61.1],
      '黑色大号鼠标垫': [66.6, 64.8],
      '屏幕背光灯带': [62.6, 54.9]
    }
  },
  'standing-desk-terminal': {
    render: true,
    photos: [{ src: 'photos/standing-desk-terminal/desk.webp', card: 'photos/standing-desk-terminal/card.webp', w: 1200, h: 1500, label: '全景 · 3D 渲染示例' }],
    spots: {
      '160 × 75 电动升降桌': [15.9, 44.5],
      '32 英寸 4K 显示器': [45.1, 31.5],
      '单臂显示器支架': [51.4, 38.2],
      '分体式机械键盘': [40.2, 42.4],
      '轨迹球': [61.7, 40.7],
      '屏幕挂灯': [40.3, 24.1],
      '站立抗疲劳垫': [38.6, 92.8],
      '人体工学椅': [91.5, 56.6]
    }
  },
  'color-proof-lightbox': {
    render: true,
    photos: [{ src: 'photos/color-proof-lightbox/desk.webp', card: 'photos/color-proof-lightbox/card.webp', w: 1440, h: 1080, label: '全景 · 3D 渲染示例' }],
    spots: {
      '180 × 90 大桌面工作台': [13.3, 70.8],
      '27 英寸专业校色显示器': [47.7, 47.4],
      '校色仪': [39.2, 49.7],
      'D50 看样灯箱': [68.9, 41.3],
      '标准色卡': [61.2, 64.8],
      '大号数位板': [24.5, 66],
      '样张收纳架': [22.7, 54.3]
    }
  },
  'dorm-loft-setup': {
    render: true,
    photos: [{ src: 'photos/dorm-loft-setup/desk.webp', card: 'photos/dorm-loft-setup/card.webp', w: 1280, h: 1280, label: '全景 · 3D 渲染示例' }],
    spots: {
      '宿舍桌面延长板 90 × 55': [30.3, 71.1],
      '便携显示器': [55, 63.9],
      '笔记本支架': [33.8, 66.8],
      '静音键鼠套装': [45, 69.6],
      '鼠标垫': [58.5, 70.4],
      '夹式台灯': [37.6, 51.3],
      '床下收纳架': [76.5, 64.7]
    }
  },
  'magnetic-cable-rail': {
    render: true,
    photos: [{ src: 'photos/magnetic-cable-rail/desk.webp', card: 'photos/magnetic-cable-rail/card.webp', w: 1200, h: 1500, label: '全景 · 3D 渲染示例' }],
    spots: {
      '150 × 70 书桌': [11.6, 70.9],
      '27 英寸显示器': [47.4, 47.9],
      '显示器支架': [63.5, 60],
      '无线键盘': [37, 68.9],
      '磁吸理线轨': [37.5, 60.8],
      '磁吸线夹': [74.5, 63],
      '磁吸充电底座': [82.6, 66.9],
      '屏幕挂灯': [39.6, 37.4]
    }
  }
};
