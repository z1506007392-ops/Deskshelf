// 给每张桌搭生成一页 setups/<slug>.html：内容和 detail.html 一样，只是标题、简介、预览图
// 直接写在网页里。微信、小红书、iMessage 这些读链接预览的程序不运行脚本，只认写死的内容。
// 同时更新其他页面的预览信息、pages.js（哪些桌搭有自己的页面）和 sitemap.xml。
//
//   node tools/build-pages.mjs           生成
//   node tools/build-pages.mjs --check   只检查有没有忘记重新生成，不写文件
//
// 网址只写在 site.config.json 里，换域名时改那一行，再跑一遍这个脚本。
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, SITE, Deskshelf } from './site-data.mjs';

const check = process.argv.includes('--check');
const stale = [];
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

function write(file, text) {
  const full = path.join(ROOT, file);
  if (fs.existsSync(full) && fs.readFileSync(full, 'utf8') === text) return;
  stale.push(file);
  if (check) return;
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

function replaceOnce(text, from, to, what) {
  const parts = text.split(from);
  if (parts.length !== 2) throw new Error(`${what}：应该正好出现一次，实际 ${parts.length - 1} 次`);
  return parts.join(to);
}

// ---------- 预览信息：写在 <head> 里的一段，前后有记号，重新生成时整段换掉 ----------
const START = '<!-- 预览信息由 tools/build-pages.mjs 生成，不要手改 -->';
const END = '<!-- /预览信息 -->';

function shareTags({ page, title, desc, image, type }) {
  const url = SITE.url + page;
  const img = SITE.url + image;
  return [
    START,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta property="og:site_name" content="${esc(SITE.name)}">`,
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:locale" content="zh_CN">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    END
  ].join('\n');
}

function withShareTags(html, tags, file) {
  const from = html.indexOf(START);
  if (from >= 0) {
    const to = html.indexOf(END, from);
    if (to < 0) throw new Error(`${file}：预览信息只有开头的记号，没有结尾的`);
    return html.slice(0, from) + tags + html.slice(to + END.length);
  }
  return replaceOnce(html, '<meta name="theme-color"', `${tags}\n<meta name="theme-color"`, file);
}

function titleOf(html) { return unesc(/<title>([^<]*)<\/title>/.exec(html)[1]); }
function descOf(html) { return unesc(/<meta name="description" content="([^"]*)">/.exec(html)[1]); }

// ---------- 一般页面：标题和简介用页面自己写的那份 ----------
const PLAIN = ['index.html', 'goods.html', 'build.html', 'submit.html', 'about.html', 'sponsor.html', 'copyright.html', 'privacy.html'];
for (const file of PLAIN) {
  const html = read(file);
  write(file, withShareTags(html, shareTags({
    page: file === 'index.html' ? '' : file,
    title: titleOf(html),
    desc: descOf(html),
    image: 'og/home.jpg',
    type: 'website'
  }), file));
}

// ---------- 每张桌搭一页 ----------
const template = read('detail.html');
const setups = Deskshelf.SETUPS;

// 页面放在 setups/ 里，指向站内的相对地址都要往上一层；# 开头的、完整网址和 mailto 不动
function fromSubfolder(html) {
  return html.replace(/\b(href|src)="(?!#|[a-z][a-z\d+.-]*:|\/)([^"]+)"/gi, '$1="../$2"');
}

for (const it of setups) {
  if (!/^[a-z\d-]+$/.test(it.slug)) throw new Error(`slug 只能用小写字母、数字和连字符：${it.slug}`);
  const image = `og/${it.slug}.jpg`;
  if (!fs.existsSync(path.join(ROOT, image))) console.warn(`缺预览图 ${image}，先用首页那张。补图见 tools/build-og.mjs`);
  const title = `${it.title} · deskshelf`;
  const names = it.items.map((item) => item.name);
  const desc = `${it.sample ? '示例桌搭。' : ''}${it.desc}同款清单 ${names.length} 件：${names.slice(0, 4).join('、')}${names.length > 4 ? '等' : ''}。`;

  let html = fromSubfolder(template);
  html = replaceOnce(html, `<title>${esc(titleOf(template))}</title>`, `<title>${esc(title)}</title>`, 'detail.html 的标题');
  html = replaceOnce(html, `content="${esc(descOf(template))}"`, `content="${esc(desc)}"`, 'detail.html 的简介');
  html = withShareTags(html, shareTags({
    page: `setups/${it.slug}.html`,
    title,
    desc,
    image: fs.existsSync(path.join(ROOT, image)) ? image : 'og/home.jpg',
    type: 'article'
  }), 'detail.html');
  html = replaceOnce(html, '<!doctype html>\n', `<!doctype html>\n<!-- 由 tools/build-pages.mjs 按 detail.html 生成，不要手改；要改就改 detail.html 再重新生成 -->\n`, 'detail.html 开头');
  // 标题和简介先写进正文，脚本跑起来以后会再填一遍；清单给不运行脚本的读者
  html = replaceOnce(html, '<h1 id="setup-title"></h1>', `<h1 id="setup-title">${esc(it.title)}</h1>`, 'detail.html 的 h1');
  html = replaceOnce(html, '<p class="prose" id="setup-desc"></p>', `<p class="prose" id="setup-desc">${esc(it.desc)}</p>`, 'detail.html 的简介段落');
  html = replaceOnce(html, '<div class="items" id="items"></div>',
    `<div class="items" id="items"></div>\n  <noscript><ul>${names.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></noscript>`, 'detail.html 的清单');
  html = replaceOnce(html, '<script src="../sketch.js', `<script>window.DESKSHELF_PAGE = { root: '../', slug: '${it.slug}' };</script>\n<script src="../sketch.js`, 'detail.html 的脚本');
  write(`setups/${it.slug}.html`, html);
}

// 桌搭从数据里删掉以后，它的页面也不留
const dir = path.join(ROOT, 'setups');
if (fs.existsSync(dir)) {
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.html') || setups.some((it) => `${it.slug}.html` === name)) continue;
    stale.push(`setups/${name}（多出来的）`);
    if (!check) fs.unlinkSync(path.join(dir, name));
  }
}

write('pages.js',
  '/* 由 tools/build-pages.mjs 生成，不要手改。有自己页面（setups/<slug>.html）的桌搭；\n' +
  '   不在这里的，站内链接会退回 detail.html?slug=，所以忘了重新生成也不会出现打不开的链接。 */\n' +
  `window.DESKSHELF_PAGES = ${JSON.stringify(setups.map((it) => it.slug), null, 2)};\n`);

const urls = PLAIN.map((f) => (f === 'index.html' ? '' : f)).concat(setups.map((it) => `setups/${it.slug}.html`));
write('sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((u) => `  <url><loc>${esc(SITE.url + u)}</loc></url>\n`).join('') + '</urlset>\n');

if (!stale.length) console.log('都是最新的，没有要改的文件。');
else if (check) {
  console.error('下面这些文件和数据对不上，运行 node tools/build-pages.mjs 重新生成：\n  ' + stale.join('\n  '));
  process.exit(1);
} else console.log(`更新了 ${stale.length} 个文件。`);
