/* deskshelf 两个页面共用：示例数据、卡片、提示条、登录占位弹层、页面转场。
   数据目前是写死的示例，接后端时把 SETUPS 换成接口返回即可。 */
(function () {
  'use strict';

  // 每张桌搭有自己的一页 setups/<slug>.html（由 tools/build-pages.mjs 生成），在下一层文件夹里，
  // 所以站内的相对地址都用 local() 拼。DESKSHELF_PAGE 由那些页面自己写明；其他页面没有它，就是根目录
  var PAGE = window.DESKSHELF_PAGE || {};
  var HAS_PAGE = window.DESKSHELF_PAGES || [];

  function local(path) {
    return (PAGE.root || '') + path;
  }

  var CATS = ['全部', '极简', '电竞', '编程', '设计师', '小户型', '理线', '复古'];
  var LIGHT = ['#EFEAE2', '#E6ECE8', '#E9E6F0', '#F1E7E1', '#E3EAF1', '#EDEDEB', '#F2EEDC'];
  var DARK = ['#17181C', '#1E1B26', '#101418'];

  // 真实照片写在 photos.js 里；没有那个文件或者没写的桌搭用线稿
  var PHOTOS = window.DESKSHELF_PHOTOS || {};

  // 照片的宽高比，太窄太扁的收在 4:5 到 2:1 之间，放进卡片和大图时不会过长过扁
  function photoRatio(photo) {
    var n = photo && photo.w > 0 && photo.h > 0 ? photo.w / photo.h : 1.5;
    return Math.round(Math.min(2, Math.max(0.8, n)) * 1000) / 1000;
  }

  // 同款清单的分组，详情页和标注小工具共用，两边的编号才对得上。没归类的品类放在最后的「其他」
  var GROUPS = [
    ['桌椅', ['桌子', '椅子']],
    ['屏幕和支架', ['显示器', '支架']],
    ['键鼠和桌垫', ['键盘', '鼠标', '桌垫']],
    ['灯光', ['灯具']],
    ['理线和收纳', ['理线', '收纳']],
    ['创作工具', ['绘图', '校色']],
    ['配件和摆件', ['配件', '摆件']]
  ];

  function groupOf(kind) {
    for (var g = 0; g < GROUPS.length; g++) {
      if (GROUPS[g][1].indexOf(kind) >= 0) return g;
    }
    return GROUPS.length;
  }

  // 分组的名字，好物页的分类用它；没归类的品类叫「其他」
  function groupName(kind) {
    var g = groupOf(kind);
    return g < GROUPS.length ? GROUPS[g][0] : '其他';
  }

  // 按分组排好的清单：[{ name: 组名, items: [...] }]，组内保持数据里的顺序
  function groupItems(items) {
    var grouped = [];
    for (var g = 0; g <= GROUPS.length; g++) {
      var members = items.filter(function (item) {
        return groupOf(item.kind) === g;
      });
      if (members.length) grouped.push({ name: g < GROUPS.length ? GROUPS[g][0] : '其他', items: members });
    }
    return grouped;
  }

  // 每个分类一份兜底的简介和清单：新加的桌搭还没写自己的清单时用它（没有参考价）
  var CAT_SAMPLE = {
    '极简': {
      desc: '桌面上只留每天都用的东西，线全部走桌下，颜色控制在两三种以内。',
      items: [['原木色桌面', '桌子'], ['27 英寸显示器', '显示器'], ['矮轴无线键盘', '键盘'], ['毛毡桌垫', '桌垫'], ['屏幕挂灯', '灯具'], ['桌下理线槽', '理线']]
    },
    '电竞': {
      desc: '暗色环境加灯带，主屏高刷，耳机和手柄都有固定的位置。',
      items: [['电竞桌', '桌子'], ['高刷电竞显示器', '显示器'], ['磁轴键盘', '键盘'], ['轻量化鼠标', '鼠标'], ['大号鼠标垫', '桌垫'], ['屏幕背光灯带', '灯具']]
    },
    '编程': {
      desc: '屏幕面积优先，键盘手感其次，坐一整天也不累。',
      items: [['升降桌', '桌子'], ['4K 显示器', '显示器'], ['显示器支架', '支架'], ['分体式机械键盘', '键盘'], ['轨迹球', '鼠标'], ['人体工学椅', '椅子']]
    },
    '设计师': {
      desc: '屏幕颜色要准，手边要有画板和样张的位置，光线尽量均匀。',
      items: [['大桌面工作台', '桌子'], ['广色域显示器', '显示器'], ['数位板', '绘图'], ['校色仪', '校色'], ['高显色台灯', '灯具'], ['样张收纳架', '收纳']]
    },
    '小户型': {
      desc: '桌面不大，所以每件东西要么能挂起来，要么能收进去。',
      items: [['窄款书桌', '桌子'], ['便携显示器', '显示器'], ['笔记本支架', '支架'], ['折叠键盘', '键盘'], ['夹式台灯', '灯具'], ['墙面置物板', '收纳']]
    },
    '理线': {
      desc: '看得见的线一根不留：电源走桌下，数据线走线槽，充电线用磁吸收住。',
      items: [['升降桌', '桌子'], ['桌下理线槽', '理线'], ['插座收纳盒', '理线'], ['魔术贴扎带', '理线'], ['磁吸线夹', '理线'], ['桌面扩展坞', '配件']]
    },
    '复古': {
      desc: '木头、暖光和几件旧物，新设备尽量藏在后面。',
      items: [['胡桃木书桌', '桌子'], ['木质显示器增高架', '支架'], ['复古键帽机械键盘', '键盘'], ['黄铜台灯', '灯具'], ['桌面收音机', '摆件'], ['皮质桌垫', '桌垫']]
    }
  };

  // 每个桌搭自己的简介和同款清单：[物品名, 品类, 参考价下限, 参考价上限, 平替]（人民币，示例数据，不是实时售价）
  // 平替可省，写成 [平替物品名, 参考价下限, 参考价上限]，详情页会在那一行标「平替」。示例数据里还没有填
  // 再往后可以写这件东西自己的购买链接，比如 { '淘宝': 'https://...', '京东': 'https://...' }；没写的平台按物品名搜
  var OVERRIDES = {
    onyx: {
      desc: '左侧的玻璃机箱和右侧耳机架分列两端，显示器用悬臂固定，桌面中间留给键盘和鼠标。挂灯把光收在操作区，白色窗帘给深色桌面补了一层柔光。',
      items: [
        ['黑色升降桌 152 × 75 cm', '桌子'], ['黑色电竞椅', '椅子'],
        ['27 英寸显示器', '显示器'], ['悬臂支架', '支架'], ['屏幕挂灯', '灯具'],
        ['紧凑机械键盘', '键盘'], ['白色无线鼠标', '鼠标'], ['黑色加厚鼠标垫', '桌垫'],
        ['玻璃侧透主机', '配件'], ['头戴耳机与耳机架', '配件'], ['无线接收器底座', '配件']
      ]
    },
    'white-oak-minimal': {
      desc: '160 cm 的白橡木桌面配一块 27 寸屏，线全部走桌下，桌面上只留键盘、桌垫和一盏挂灯。适合想把工作区收干净、又不想显得冷清的人。',
      items: [['白橡木升降桌 160 × 70', '桌子', 2800, 4200], ['27 英寸 4K 显示器', '显示器', 1800, 2800], ['75% 铝壳机械键盘', '键盘', 600, 1200], ['羊毛毡桌垫 90 × 40', '桌垫', 80, 200], ['屏幕挂灯', '灯具', 200, 600], ['桌下理线槽', '理线', 60, 150]]
    },
    'rgb-battlestation': {
      desc: '两块高刷屏并排摆，灯带沿着桌沿走一圈，键鼠都挑轻的。打完一局，椅子往后一靠就是休息位。',
      items: [['180 cm 电竞桌', '桌子', 1200, 2200], ['27 英寸 240Hz 主屏', '显示器', 2200, 3500], ['24 英寸 165Hz 副屏', '显示器', 900, 1400], ['双屏显示器支架', '支架', 200, 500], ['磁轴键盘', '键盘', 400, 900], ['轻量化无线鼠标', '鼠标', 300, 700], ['全桌鼠标垫 100 × 50', '桌垫', 80, 200], ['RGB 桌沿灯带', '灯具', 80, 250], ['电竞椅', '椅子', 1200, 2500]]
    },
    'dual-monitor-dev': {
      desc: '两块 27 寸并排，左边写代码，右边开文档和终端。键盘是 65% 配列，鼠标换成了竖握的，手腕舒服很多。',
      items: [['160 × 80 实木桌', '桌子', 1500, 2500], ['27 英寸 4K 显示器 × 2', '显示器', 3600, 5600], ['双臂显示器支架', '支架', 300, 700], ['65% 机械键盘', '键盘', 500, 1100], ['人体工学竖握鼠标', '鼠标', 300, 600], ['羊毛毡桌垫', '桌垫', 80, 200], ['屏幕挂灯', '灯具', 200, 600], ['人体工学椅', '椅子', 1500, 3500]]
    },
    'studio-display-designer': {
      desc: '一块 5K 广色域屏放正中，左手边留给数位板，右手边是校色仪和样张。台灯选高显色的，晚上看颜色也不跑偏。',
      items: [['180 cm 大桌面工作台', '桌子', 2000, 3500], ['27 英寸 5K 广色域显示器', '显示器', 6000, 11000], ['校色仪', '校色', 1200, 2200], ['中号数位板', '绘图', 500, 1500], ['高显色台灯', '灯具', 300, 900], ['显示器遮光罩', '配件', 150, 400], ['样张收纳架', '收纳', 100, 300]]
    },
    'tiny-room-80cm': {
      desc: '只有 80 cm 宽的桌子，笔记本架高当主屏，便携屏立在旁边。键盘能折起来，台灯夹在桌边，墙上再挂一块置物板。',
      items: [['80 × 50 窄款书桌', '桌子', 300, 700], ['15.6 英寸便携显示器', '显示器', 700, 1400], ['折叠笔记本支架', '支架', 60, 200], ['折叠蓝牙键盘', '键盘', 150, 350], ['静音无线鼠标', '鼠标', 60, 150], ['夹式台灯', '灯具', 100, 300], ['墙面置物板', '收纳', 80, 200]]
    },
    'clean-cable-underdesk': {
      desc: '桌面上只看得到一根显示器线。插座、电源适配器和主机都挂在桌下，升降的时候线跟着走，不会扯到。',
      items: [['140 × 70 电动升降桌', '桌子', 1500, 2600], ['27 英寸显示器', '显示器', 1200, 2000], ['桌下理线槽', '理线', 60, 150], ['插座收纳盒', '理线', 50, 120], ['理线蛇皮管', '理线', 20, 50], ['魔术贴扎带 20 条', '理线', 15, 40], ['桌下主机托架', '收纳', 100, 250], ['桌面扩展坞', '配件', 300, 800], ['屏幕挂灯', '灯具', 200, 600]]
    },
    'walnut-retro-radio': {
      desc: '胡桃木桌面配黄铜台灯，显示器垫在木头增高架上，旁边是一台还能收台的老收音机。新东西都挑了深色，尽量不抢戏。',
      items: [['胡桃木书桌 120 × 60', '桌子', 1800, 3200], ['24 英寸显示器', '显示器', 800, 1300], ['木质显示器增高架', '支架', 100, 300], ['复古圆键帽机械键盘', '键盘', 400, 900], ['黄铜台灯', '灯具', 300, 800], ['桌面收音机', '摆件', 300, 900], ['皮质桌垫', '桌垫', 100, 300]]
    },
    'all-white-compact': {
      desc: '桌子、屏幕、键鼠、桌垫全部选白色，120 cm 的桌面看起来比实际大一圈。杂物统一收进一个白盒子里。',
      items: [['120 × 60 白色书桌', '桌子', 400, 900], ['24 英寸白色显示器', '显示器', 900, 1500], ['白色矮轴无线键盘', '键盘', 300, 700], ['白色静音鼠标', '鼠标', 80, 200], ['白色毛毡桌垫', '桌垫', 50, 120], ['白色屏幕挂灯', '灯具', 150, 400], ['白色桌面收纳盒', '收纳', 40, 120]]
    },
    'ultrawide-sim-racing': {
      desc: '一块 34 寸带鱼屏横在正前方，方向盘底座固定在桌沿，踏板放在桌下。平时把座椅推开，桌子照样能办公。',
      items: [['160 cm 电竞桌', '桌子', 1000, 1800], ['34 英寸带鱼屏', '显示器', 2500, 4500], ['直驱方向盘底座', '配件', 3000, 6000], ['踏板组', '配件', 800, 2500], ['赛车座椅', '椅子', 1500, 3500], ['大号鼠标垫', '桌垫', 60, 150], ['屏幕背光灯带', '灯具', 80, 250]]
    },
    'vertical-monitor-vim': {
      desc: '主屏横放写代码，副屏竖起来看日志和长文件，一屏能多看一倍的行数。手不离键盘，鼠标换成了轨迹球。',
      items: [['140 × 70 书桌', '桌子', 800, 1500], ['27 英寸 4K 主屏', '显示器', 1800, 2800], ['24 英寸竖屏副屏', '显示器', 900, 1400], ['可旋转显示器支架', '支架', 200, 500], ['40% 机械键盘', '键盘', 400, 1000], ['轨迹球', '鼠标', 300, 700], ['屏幕挂灯', '灯具', 200, 600]]
    },
    'ipad-sketch-corner': {
      desc: '一张 1 米的小桌子专门用来画画：平板斜立在支架上，笔和马克笔插在手边，晚上开一盏护眼台灯。',
      items: [['100 × 60 实木小桌', '桌子', 500, 1000], ['11 英寸平板', '绘图', 4000, 7000], ['手写笔', '绘图', 600, 1000], ['平板支架', '支架', 80, 250], ['类纸膜', '配件', 30, 80], ['护眼台灯', '灯具', 200, 500], ['马克笔收纳筒', '收纳', 30, 100]]
    },
    'bay-window-desk': {
      desc: '把飘窗铺上一块定制台面就是书桌，白天光线最好。屏幕装在支架上，不用的时候能推到一边，坐垫一铺就能盘腿坐。',
      items: [['飘窗定制台面 120 × 55', '桌子', 600, 1500], ['24 英寸显示器', '显示器', 800, 1300], ['显示器支架', '支架', 150, 400], ['无线键鼠套装', '键盘', 150, 400], ['飘窗坐垫', '椅子', 150, 400], ['夹式台灯', '灯具', 100, 300], ['窗边收纳篮', '收纳', 40, 120]]
    },
    'pegboard-zero-wires': {
      desc: '桌后墙上一整块洞洞板，耳机、充电器、小工具全挂上去。桌面只剩显示器和无线键鼠，一根线都看不见。',
      items: [['140 × 60 书桌', '桌子', 700, 1400], ['27 英寸 Type-C 显示器', '显示器', 1500, 2500], ['金属洞洞板', '收纳', 150, 400], ['洞洞板挂钩套装', '收纳', 40, 120], ['无线机械键盘', '键盘', 400, 900], ['无线充电鼠标垫', '桌垫', 150, 350], ['桌下理线槽', '理线', 60, 150], ['屏幕挂灯', '灯具', 200, 600]]
    },
    'crt-typewriter-nook': {
      desc: '一台二手 CRT 和一台机械打字机挤在旧木桌上，绿罩台灯一开就是上世纪的书房。打字机真的能用，键盘也换了打字机风格的圆键帽。',
      items: [['旧木书桌 110 × 60', '桌子', 400, 1200], ['二手 CRT 显示器', '显示器', 200, 800], ['机械打字机', '摆件', 500, 1500], ['打字机风格圆键帽键盘', '键盘', 300, 700], ['绿罩台灯', '灯具', 200, 500], ['皮质桌垫', '桌垫', 100, 300]]
    },
    'birch-ladder-shelf': {
      desc: '浅色桦木桌靠着一个梯形置物架，书和绿植放架子上，桌面只留一块屏和一套键盘。整个角落只有木色和白色。',
      items: [['桦木书桌 120 × 60', '桌子', 800, 1600], ['24 英寸显示器', '显示器', 800, 1300], ['桦木显示器增高架', '支架', 100, 250], ['矮轴无线键盘', '键盘', 300, 700], ['羊毛毡桌垫', '桌垫', 80, 200], ['屏幕挂灯', '灯具', 200, 600], ['桦木梯形置物架', '收纳', 300, 700]]
    },
    'dark-oled-triple': {
      desc: '三块屏围成一个弧，中间是 OLED 主屏，黑色画面真的是黑的。桌下一圈灯带，关了大灯只剩屏幕和一点暗光。',
      items: [['200 cm 电竞桌', '桌子', 1500, 2800], ['27 英寸 OLED 主屏', '显示器', 4000, 6500], ['24 英寸副屏 × 2', '显示器', 1600, 2800], ['三联显示器支架', '支架', 400, 900], ['磁轴键盘', '键盘', 400, 900], ['轻量化鼠标', '鼠标', 300, 700], ['黑色大号鼠标垫', '桌垫', 80, 200], ['屏幕背光灯带', '灯具', 80, 250]]
    },
    'standing-desk-terminal': {
      desc: '一块 32 寸 4K 屏开满终端窗口，下午站着写，晚上坐着看。分体键盘让肩膀能打开，脚下垫了一块抗疲劳垫。',
      items: [['160 × 75 电动升降桌', '桌子', 1800, 3000], ['32 英寸 4K 显示器', '显示器', 2200, 3500], ['单臂显示器支架', '支架', 200, 500], ['分体式机械键盘', '键盘', 800, 1600], ['轨迹球', '鼠标', 300, 700], ['屏幕挂灯', '灯具', 200, 600], ['站立抗疲劳垫', '配件', 150, 400], ['人体工学椅', '椅子', 1500, 3500]]
    },
    'color-proof-lightbox': {
      desc: '印刷前在这里对样：专业屏校准过，旁边一台 D50 看样灯箱，色卡随手能翻。180 cm 的台面摊得开整张样张。',
      items: [['180 × 90 大桌面工作台', '桌子', 2000, 3500], ['27 英寸专业校色显示器', '显示器', 8000, 15000], ['校色仪', '校色', 1200, 2200], ['D50 看样灯箱', '灯具', 1500, 4000], ['标准色卡', '校色', 300, 800], ['大号数位板', '绘图', 1500, 3000], ['样张收纳架', '收纳', 100, 300]]
    },
    'dorm-loft-setup': {
      desc: '上床下桌的标准宿舍位，笔记本架高，旁边加一块便携屏。东西都选能收起来的，查寝前五分钟就能清空桌面。',
      items: [['宿舍桌面延长板 90 × 55', '桌子', 150, 400], ['便携显示器', '显示器', 700, 1300], ['笔记本支架', '支架', 60, 200], ['静音键鼠套装', '键盘', 100, 250], ['鼠标垫', '桌垫', 20, 60], ['夹式台灯', '灯具', 80, 200], ['床下收纳架', '收纳', 60, 180]]
    },
    'magnetic-cable-rail': {
      desc: '桌沿背面装了一条磁吸理线轨，充电线用完一松手就吸回去。桌面上的充电底座也是磁吸的，手机放上去就充。',
      items: [['150 × 70 书桌', '桌子', 900, 1700], ['27 英寸显示器', '显示器', 1200, 2000], ['显示器支架', '支架', 150, 400], ['无线键盘', '键盘', 300, 700], ['磁吸理线轨', '理线', 80, 200], ['磁吸线夹', '理线', 30, 80], ['磁吸充电底座', '配件', 150, 400], ['屏幕挂灯', '灯具', 200, 600]]
    }
  };

  // slug, 标题, 分类, 占位比例, 可 3D 复刻, 博主（示例昵称）, 收藏数权重, 桌面宽 cm, 桌面深 cm, 其他标签
  var SETUPS = [
    ['onyx', '黑曜 · 单屏电竞桌搭', '电竞', '3 / 4', 1, 'Deskshelf', 0, 152, 75, ['黑色', '单屏', '升降桌', '侧透主机', 'Blender']],
    ['white-oak-minimal', '白橡木极简桌面', '极简', '4 / 5', 1, '阿木', 18, 160, 70, ['白橡木', '单屏', '理线']],
    ['rgb-battlestation', 'RGB 电竞战斗位', '电竞', '4 / 3', 1, '夜航', 20, 180, 80, ['RGB', '双屏']],
    ['dual-monitor-dev', '双屏开发工位', '编程', '3 / 4', 1, 'Kiko', 12, 160, 80, ['双屏', '机械键盘']],
    ['studio-display-designer', '设计师的单屏工作台', '设计师', '1 / 1', 1, '拾屿', 17, 180, 80, ['单屏', '校色']],
    ['tiny-room-80cm', '80 cm 小桌面', '小户型', '2 / 3', 1, '小满', 9, 80, 50, ['单屏', '收纳']],
    ['clean-cable-underdesk', '桌下理线示范', '理线', '5 / 4', 1, '灰尘', 19, 140, 70, ['升降桌', '收纳']],
    ['walnut-retro-radio', '胡桃木与老收音机', '复古', '4 / 5', 1, '旧时光', 7, 120, 60, ['胡桃木', '收音机']],
    ['all-white-compact', '全白紧凑桌面', '极简', '4 / 3', 1, 'Mono柚', 14, 120, 60, ['全白', '单屏']],
    ['ultrawide-sim-racing', '带鱼屏模拟赛车位', '电竞', '3 / 4', 1, '北纬三十', 11, 160, 80, ['带鱼屏', '模拟赛车']],
    ['vertical-monitor-vim', '竖屏 Vim 工位', '编程', '1 / 1', 1, 'Lin', 16, 140, 70, ['竖屏', '双屏']],
    ['ipad-sketch-corner', '平板手绘角落', '设计师', '2 / 3', 1, '周末工坊', 6, 100, 60, ['平板', '手绘']],
    ['bay-window-desk', '飘窗改书桌', '小户型', '4 / 5', 1, '南枝', 15, 120, 55, ['飘窗', '单屏']],
    ['pegboard-zero-wires', '洞洞板无线桌面', '理线', '3 / 4', 1, '阿木', 13, 140, 60, ['洞洞板', '收纳']],
    ['crt-typewriter-nook', 'CRT 与打字机角落', '复古', '1 / 1', 1, '旧时光', 5, 110, 60, ['CRT', '打字机']],
    ['birch-ladder-shelf', '桦木梯形架桌面', '极简', '3 / 4', 1, '拾屿', 10, 120, 60, ['桦木', '收纳']],
    ['dark-oled-triple', '暗色 OLED 三屏', '电竞', '4 / 5', 1, '夜航', 8, 200, 80, ['三屏', 'OLED']],
    ['standing-desk-terminal', '升降桌终端工位', '编程', '4 / 5', 1, 'Kiko', 4, 160, 75, ['升降桌', '单屏']],
    ['color-proof-lightbox', '校色看样台', '设计师', '4 / 3', 1, 'Mono柚', 3, 180, 90, ['校色', '灯箱']],
    ['dorm-loft-setup', '宿舍上床下桌', '小户型', '1 / 1', 1, '小满', 2, 90, 55, ['宿舍', '收纳']],
    ['magnetic-cable-rail', '磁吸理线轨', '理线', '4 / 5', 1, '灰尘', 1, 150, 70, ['磁吸', '收纳']]
  ].map(function (r, i) {
    // 旧桌搭的序号决定线稿配色和物品左右位置，新增首卡时保持原布局。
    if (i > 0) i--;
    var dark = r[2] === '电竞';
    var sample = OVERRIDES[r[0]] || CAT_SAMPLE[r[2]];
    // photos.js 里写了照片的桌搭用照片，卡片比例跟着第一张照片走
    var real = PHOTOS[r[0]];
    var photos = real && real.photos && real.photos.length ? real.photos.map(function (photo) {
      var copy = Object.assign({}, photo, { src: /^(https?:|data:|\/)/.test(photo.src) ? photo.src : local(photo.src) });
      if (copy.card) copy.card = local(copy.card);
      return copy;
    }) : null;
    var demoRender = !!(photos && real.render); // 图是 3D 渲染的示例，不是实拍
    return {
      slug: r[0],
      rendered: r[0] === 'onyx',
      sample: !photos || demoRender, // 没有真实照片的都是示例：昵称、清单、参考价是编出来看效果的，页面上要标明
      demoRender: demoRender,
      title: r[1],
      cat: r[2],
      ratio: photos ? String(photoRatio(photos[0])) : r[3],
      photos: photos,
      post: (real && real.post) || '',
      spots: (photos && real.spots) || null,
      d3: !!r[4],
      by: r[5],
      saved: r[6],
      width: r[7],
      depth: r[8],
      tags: [r[2]].concat(r[9]),
      desc: sample.desc,
      items: sample.items.map(function (item) {
        var alt = item[4];
        return {
          name: item[0],
          kind: item[1],
          low: item[2] || 0,
          high: item[3] || 0,
          alt: alt ? { name: alt[0], low: alt[1] || 0, high: alt[2] || 0 } : null,
          links: item[5] || null
        };
      }),
      idx: i,
      dark: dark,
      bg: dark ? DARK[i % DARK.length] : LIGHT[i % LIGHT.length]
    };
  });

  var CUBE_ICON =
    '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" aria-hidden="true"><path d="M6 1l4.5 2.5v5L6 11 1.5 8.5v-5z"></path><path d="M1.5 3.5L6 6l4.5-2.5M6 6v5"></path></svg>';
  var ARROW_ICON =
    '<svg class="arrow" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 7h9M8 3.5L11.5 7 8 10.5"></path></svg>';

  var EXTERNAL_ICON =
    '<svg class="arrow arrow--out" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l5-5M4.5 3.5h4v4"></path></svg>';

  var BOOKMARK_ICON =
    '<svg width="12" height="14" viewBox="0 0 14 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M2 1.5h10v13L7 11l-5 3.5z"></path></svg>';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function motionOK() {
    return !reduceMotion.matches;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function find(slug) {
    for (var i = 0; i < SETUPS.length; i++) {
      if (SETUPS[i].slug === slug) return SETUPS[i];
    }
    return null;
  }

  function detailUrl(it) {
    return local(HAS_PAGE.indexOf(it.slug) >= 0
      ? 'setups/' + it.slug + '.html'
      : 'detail.html?slug=' + encodeURIComponent(it.slug));
  }

  // 首页链接：标签正好是分类名时用 cat，否则用关键词搜索
  function tagUrl(tag) {
    var key = CATS.indexOf(tag) > 0 ? 'cat' : 'q';
    return local('index.html?') + key + '=' + encodeURIComponent(tag);
  }

  // ---------- 参考价 ----------
  function yuan(n) {
    return '¥' + n.toLocaleString('en-US');
  }

  function priceRange(low, high) {
    return low === high ? yuan(low) : yuan(low) + '–' + yuan(high).slice(1);
  }

  function priceText(low, high) {
    if (!low && !high) return '参考价待补';
    return '参考价 ' + priceRange(low, high);
  }

  // ---------- 去哪买：没有专门的购买链接时，按物品名去淘宝、京东搜同款 ----------
  // 手机和电脑的搜索页地址不一样，按设备选。加一个平台只要在这里加一行
  var SHOPS = [
    {
      name: '淘宝',
      wide: 'https://s.taobao.com/search?q=',
      phone: 'https://main.m.taobao.com/search/index.html?q='
    },
    {
      name: '京东',
      wide: 'https://search.jd.com/Search?enc=utf-8&keyword=',
      phone: 'https://so.m.jd.com/ware/search.action?keyword='
    }
  ];

  // 「27 英寸 4K 显示器 × 2」「魔术贴扎带 20 条」这种数量不放进搜索词；「160 × 70」是尺寸，要留着
  function shopQuery(name) {
    return name.replace(/([^\d\s])\s*×\s*\d+$/, '$1').replace(/\s+\d+\s*条$/, '').trim();
  }

  function shopLinks(item) {
    var phone = window.matchMedia('(hover: none) and (max-width: 900px)').matches;
    return SHOPS.map(function (shop) {
      var own = item.links && item.links[shop.name];
      return {
        name: shop.name,
        url: /^https:\/\//.test(own) ? own : (phone ? shop.phone : shop.wide) + encodeURIComponent(shopQuery(item.name))
      };
    });
  }

  // 一件物品的一组购买链接，text 决定按钮上写什么
  function shopAnchors(item, className, text) {
    return shopLinks(item).map(function (shop) {
      var link = el('a', className, text ? text(shop.name) : shop.name);
      link.insertAdjacentHTML('beforeend', EXTERNAL_ICON);
      link.href = shop.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer nofollow';
      link.setAttribute('aria-label', '去' + shop.name + '看：' + item.name);
      return link;
    });
  }

  // ---------- 搜索：几个词都要对上。空格不影响，搜「4K显示器」也能找到「4K 显示器」 ----------
  function searchTerms(q) {
    return q.toLowerCase().split(/\s+/).filter(Boolean);
  }

  function searchHit(terms, texts) {
    var hay = texts.join('|').toLowerCase().replace(/\s+/g, '');
    return terms.every(function (term) {
      return hay.indexOf(term) >= 0;
    });
  }

  // ---------- 收藏：存 slug 列表；浏览器禁用存储时退回到只在当前页面有效 ----------
  var SAVED_KEY = 'deskshelf:saved';
  var savedFallback = null;

  function readSaved() {
    if (savedFallback) return savedFallback;
    try {
      var list = JSON.parse(window.localStorage.getItem(SAVED_KEY));
      return Array.isArray(list) ? list : [];
    } catch (err) {
      return [];
    }
  }

  function isSaved(slug) {
    return readSaved().indexOf(slug) >= 0;
  }

  // 返回有没有真的存下来
  function setSaved(slug, saved) {
    var list = readSaved().filter(function (s) {
      return s !== slug;
    });
    if (saved) list.push(slug);
    var kept = true;
    try {
      window.localStorage.setItem(SAVED_KEY, JSON.stringify(list));
      savedFallback = null;
    } catch (err) {
      savedFallback = list;
      kept = false;
    }
    paintSavedLink();
    return kept;
  }

  // 收藏过、现在也还在站里的桌搭，最近收藏的在前
  function savedSetups() {
    return readSaved().map(find).filter(Boolean).reverse();
  }

  // 收藏按钮点下去之后的反馈：图标弹一下，底部出提示条
  function saveFeedback(button, saved, kept) {
    var icon = button.querySelector('svg');
    if (saved && icon && icon.animate && motionOK()) {
      icon.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }],
        { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
      );
    }
    if (!saved) toast('已取消收藏');
    else toast(kept ? '已收藏，在页面顶部的「收藏」里能找到' : '已收藏，但这个浏览器存不下来，关掉页面就没了');
  }

  // 给占位图上色并放进线稿。data-shot 记着是哪张桌搭，页面转场靠它配对
  // 传了 photo 时放照片，不放线稿；照片没加载出来之前露的是同一块底色
  function paintShot(shot, it, art, photo) {
    shot.dataset.shot = it.slug;
    shot.style.setProperty('--shot-bg', it.bg);
    shot.classList.toggle('shot--dark', it.dark && !photo);
    shot.classList.toggle('shot--photo', !!photo);
    if (photo) {
      shot.appendChild(photoArt(photo, it.title + (it.demoRender ? '（3D 渲染示例，不是实拍）' : '')));
    } else if (art) {
      var holder = el('span', 'shot__art');
      holder.innerHTML = art;
      shot.appendChild(holder);
    }
  }

  // 一张照片：外面套一层 shot__art，悬停放大和换图动画跟线稿共用
  function photoArt(photo, alt, eager) {
    var holder = el('span', 'shot__art');
    var img = document.createElement('img');
    img.className = 'shot__photo';
    // 卡片上用小图；屏幕特别宽或特别清晰时浏览器自己换大图
    if (photo.card && photo.w) {
      img.sizes = '(max-width: 640px) 46vw, (max-width: 1000px) 31vw, 320px';
      img.srcset = photo.card + ' 720w, ' + photo.src + ' ' + photo.w + 'w';
    }
    img.src = photo.src;
    img.alt = alt || '';
    if (photo.w && photo.h) {
      img.width = photo.w;
      img.height = photo.h;
    }
    img.decoding = 'async';
    if (!eager) img.loading = 'lazy';
    holder.appendChild(img);
    return holder;
  }

  // 传了 ratio（比如 4 / 5）时比例由外层样式定，线稿按这个比例画；不传就用桌搭自己的占位比例
  function card(it, ratio) {
    var article = el('article', 'card');
    article.dataset.slug = it.slug;

    var shot = el('a', 'shot');
    shot.href = detailUrl(it);
    shot.setAttribute('aria-label', '查看桌搭：' + it.title);
    if (!ratio) shot.style.aspectRatio = it.ratio;
    if (it.photos) paintShot(shot, it, null, it.photos[0]);
    else paintShot(shot, it, window.DeskSketch.front(it, { ratio: ratio }));
    if (it.d3) {
      var tag = el('span', 'tag-3d');
      // 窄卡片上只留「3D」，给右上角的收藏按钮让位置
      tag.innerHTML = CUBE_ICON + '<span><span class="tag-3d__more">可 </span>3D<span class="tag-3d__more"> 复刻</span></span>';
      shot.appendChild(tag);
    }
    shot.appendChild(el('span', 'shot__label', it.rendered ? 'Blender 渲染' : (it.demoRender ? '3D 渲染示例 · ' : it.sample ? '示例 · ' : '') + it.items.length + ' 件同款'));

    // 图下面一行：标题和博主；标题和图是同一个链接，键盘只停一次
    var meta = el('div', 'card__meta');
    var title = el('a', 'card__title', it.title);
    title.href = detailUrl(it);
    title.tabIndex = -1;
    title.setAttribute('aria-hidden', 'true');
    var by = el('span', 'card__by');
    var avatar = el('span', 'avatar', it.by.charAt(0));
    avatar.setAttribute('aria-hidden', 'true');
    by.appendChild(avatar);
    by.appendChild(document.createTextNode(it.by));
    meta.appendChild(title);
    meta.appendChild(by);

    // 卡片右上角的快速收藏。和图是并列的两个控件，不嵌在链接里面
    var save = el('button', 'card__save');
    save.type = 'button';
    save.innerHTML = BOOKMARK_ICON;
    save.setAttribute('aria-label', '收藏：' + it.title);
    save.setAttribute('aria-pressed', String(isSaved(it.slug)));
    save.addEventListener('click', function () {
      var saved = save.getAttribute('aria-pressed') !== 'true';
      var kept = setSaved(it.slug, saved);
      save.setAttribute('aria-pressed', String(saved));
      saveFeedback(save, saved, kept);
    });

    article.appendChild(shot);
    article.appendChild(save);
    article.appendChild(meta);
    return article;
  }

  // 转场被打断（比如动画还没完就又点了别处）时浏览器会让这几个 promise 失败，
  // 这是正常情况，接住它，不让控制台报「未处理的错误」
  function quiet(viewTransition) {
    var noop = function () {};
    viewTransition.ready.catch(noop);
    viewTransition.updateCallbackDone.catch(noop);
    viewTransition.finished.catch(noop);
  }

  // 有变化时用浏览器的视图转场把前后两帧接起来；不支持或用户关了动效就直接换
  var localTransitions = 0;

  function transition(update) {
    if (!document.startViewTransition || !motionOK()) {
      update();
      return;
    }
    // .vt-local 告诉样式这是同一页里的转场（筛选栏不跟着淡入淡出）
    var root = document.documentElement;
    var done = function () {
      localTransitions -= 1;
      if (localTransitions === 0) root.classList.remove('vt-local');
    };
    localTransitions += 1;
    root.classList.add('vt-local');
    var running = document.startViewTransition(update);
    quiet(running);
    running.finished.then(done, done);
  }

  // ---------- 提示条 ----------
  var toastNode = null;
  var toastTimer = 0;

  function toast(message) {
    if (!toastNode) {
      toastNode = el('div', 'toast');
      toastNode.setAttribute('role', 'status');
      toastNode.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastNode);
      void toastNode.offsetWidth; // 先落一帧，第一次出现也有过渡
    }
    toastNode.textContent = message;
    toastNode.classList.add('is-open');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastNode.classList.remove('is-open');
    }, 2600);
  }

  // ---------- 顶部的「收藏」入口：每一页都有，由脚本放在登录按钮前面 ----------
  var savedLink = null;

  function paintSavedLink() {
    if (!savedLink) return;
    var n = savedSetups().length;
    savedLink.lastChild.textContent = n ? String(n) : '';
    savedLink.setAttribute('aria-label', '我的收藏，' + n + ' 张');
  }

  (function () {
    var login = document.querySelector('.site-header__login');
    if (!login) return;
    savedLink = el('a', 'site-header__saved');
    savedLink.href = local('index.html?saved=1');
    savedLink.innerHTML = BOOKMARK_ICON;
    savedLink.appendChild(el('span', '', '收藏'));
    savedLink.appendChild(el('span', 'site-header__count'));
    login.parentNode.insertBefore(savedLink, login);
    paintSavedLink();
    window.addEventListener('pageshow', paintSavedLink);
    window.addEventListener('storage', paintSavedLink);
  })();

  // ---------- 登录 ----------
  // 登录还没有后端，点击后用弹层说明，而不是毫无反应
  var loginDialog = null;

  function openLogin() {
    if (!loginDialog) {
      loginDialog = el('dialog', 'dialog');
      loginDialog.setAttribute('aria-labelledby', 'login-title');
      var form = el('form');
      form.method = 'dialog';
      var title = el('h2', 'dialog__title', '登录');
      title.id = 'login-title';
      var close = el('button', 'btn btn--dark', '知道了');
      close.type = 'submit';
      form.appendChild(el('p', 'path', '/login'));
      form.appendChild(title);
      form.appendChild(el('p', 'prose', '登录功能还在开发中，暂时用不了。收藏会先保存在这台设备的浏览器里。'));
      form.appendChild(close);
      loginDialog.appendChild(form);
      // 点弹层外面的遮罩也能关
      loginDialog.addEventListener('click', function (event) {
        if (event.target === loginDialog) loginDialog.close();
      });
      document.body.appendChild(loginDialog);
    }
    if (typeof loginDialog.showModal === 'function') {
      loginDialog.showModal();
    } else {
      window.alert('登录功能还在开发中，暂时用不了。');
    }
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-login]'), function (btn) {
    btn.addEventListener('click', openLogin);
  });

  // ---------- 还没做好的入口 ----------
  // 写了 data-soon 的链接还没有去处，点了以后用提示条说明，而不是跳到页首或毫无反应
  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('[data-soon]');
    if (!link) return;
    event.preventDefault();
    toast(link.getAttribute('data-soon'));
  });

  // ---------- 页面之间的转场 ----------
  // 离开页面前只给「点中的那张」和「详情页的大图」留名字，这样只有它俩在两页之间变形，
  // 其余内容整体淡入淡出，不会满屏乱飞。
  function slugOf(url) {
    try {
      var at = new URL(url, window.location.href);
      var page = /\/setups\/([^/]+)\.html$/.exec(at.pathname);
      return page ? page[1] : at.searchParams.get('slug');
    } catch (err) {
      return null;
    }
  }

  function nameShots(keep) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-shot]'), function (shot) {
      shot.style.viewTransitionName = keep(shot) ? 'shot-' + shot.dataset.shot : 'none';
    });
    Array.prototype.forEach.call(document.querySelectorAll('.card__meta, .card__save, .filters'), function (node) {
      node.style.viewTransitionName = 'none';
    });
  }

  window.addEventListener('pageswap', function (event) {
    if (event.viewTransition) quiet(event.viewTransition);
    if (!event.viewTransition || !event.activation) return;
    var target = slugOf(event.activation.entry.url);
    nameShots(function (shot) {
      return shot.id === 'main-shot' || shot.dataset.shot === target;
    });
  });

  window.addEventListener('pagereveal', function (event) {
    if (event.viewTransition) quiet(event.viewTransition);
  });

  // 从别的页面返回时（页面可能是从缓存里恢复的），收藏状态按最新的重画一遍
  window.addEventListener('pageshow', function () {
    Array.prototype.forEach.call(document.querySelectorAll('.card'), function (node) {
      var button = node.querySelector('.card__save');
      if (button) button.setAttribute('aria-pressed', String(isSaved(node.dataset.slug)));
    });
  });

  window.Deskshelf = {
    CATS: CATS,
    LIGHT: LIGHT,
    DARK: DARK,
    SETUPS: SETUPS,
    ARROW_ICON: ARROW_ICON,
    EXTERNAL_ICON: EXTERNAL_ICON,
    el: el,
    local: local,
    pageSlug: PAGE.slug || '',
    find: find,
    detailUrl: detailUrl,
    tagUrl: tagUrl,
    paintShot: paintShot,
    photoArt: photoArt,
    photoRatio: photoRatio,
    GROUP_NAMES: GROUPS.map(function (g) { return g[0]; }),
    groupName: groupName,
    groupItems: groupItems,
    priceRange: priceRange,
    priceText: priceText,
    shopAnchors: shopAnchors,
    searchTerms: searchTerms,
    searchHit: searchHit,
    savedSetups: savedSetups,
    card: card,
    motionOK: motionOK,
    transition: transition,
    toast: toast,
    slugOf: slugOf,
    isSaved: isSaved,
    setSaved: setSaved,
    saveFeedback: saveFeedback
  };
})();
