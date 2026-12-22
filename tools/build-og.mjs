// 画分享链接时的预览图 og/<slug>.jpg（1200 × 630）。有照片的用第一张照片，没有的用线稿。
// 图不常变，画好以后存在仓库里；新加了桌搭或换了照片再跑。要先装两个画图的库：
//
//   npm install --no-save sharp @resvg/resvg-js
//   node tools/build-og.mjs            只补缺的
//   node tools/build-og.mjs onyx       重画指定的几张（home 是首页那张）
//   node tools/build-og.mjs --all      全部重画
//
// 中文用系统里装的黑体（Linux 上要有文泉驿或思源黑体），西文用 fonts/ 里的 Inter。
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Resvg } from '@resvg/resvg-js';
import { ROOT, Deskshelf, Sketch } from './site-data.mjs';

const W = 1200;
const H = 630;
const BAND = 122; // 底下写标题的那一条
const FONT = "Inter, 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', 'WenQuanYi Zen Hei', sans-serif";
const args = process.argv.slice(2);
const out = path.join(ROOT, 'og');
fs.mkdirSync(out, { recursive: true });

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');

// 线稿里的颜色在网页上由样式表给，这里换成算好的值（和 styles.css 里 .sk-* 一致）
function sketch(it, w, h) {
  const ink = it.dark ? '#ececf2' : '#111111';
  const svg = Sketch.front(it, { ratio: w / h });
  const box = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number);
  const css = `.sk-fill,.sk-rug{fill:${it.bg}}.sk-rug,.sk-floor,.sk-dot{stroke:none}.sk-soft{stroke-opacity:.36}` +
    `.sk-tone{fill:${mix(it.bg, ink, 0.09)}}.sk-floor{fill:${mix(it.bg, ink, 0.055)}}.sk-dot{fill:${ink};fill-opacity:.5}`;
  return svg
    .replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" color="${ink}" `)
    .replace('stroke-width="1.25"', `stroke-width="${(2.4 * box[2] / w).toFixed(3)}"`)
    .replace(/currentColor/g, ink)
    .replace('>', `><style>${css}</style><rect x="${box[0] - 50}" y="${box[1] - 50}" width="${box[2] + 100}" height="${box[3] + 100}" fill="${it.bg}" stroke="none"/>`);
}

function render(svg) {
  return new Resvg(svg, { font: { loadSystemFonts: true } }).render().asPng();
}

function band(title, note) {
  return render(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${BAND}"><rect width="${W}" height="${BAND}" fill="#fff"/>` +
    `<text x="48" y="77" font-family="${FONT}" font-size="44" font-weight="700" fill="#111">${esc(title)}</text>` +
    `<text x="${W - 48}" y="75" text-anchor="end" font-family="${FONT}" font-size="26" fill="#555">${esc(note)}</text></svg>`);
}

async function save(name, layers) {
  await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } })
    .composite(layers).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(out, `${name}.jpg`));
  console.log(`og/${name}.jpg`);
}

const wanted = (name) => args.includes('--all') || args.includes(name) ||
  (!args.length && !fs.existsSync(path.join(out, `${name}.jpg`)));

for (const it of Deskshelf.SETUPS) {
  if (!wanted(it.slug)) continue;
  const h = H - BAND;
  const art = it.photos
    ? await sharp(path.join(ROOT, it.photos[0].src)).resize(W, h, { fit: 'cover', position: 'centre' }).toBuffer()
    : render(sketch(it, W, h));
  await save(it.slug, [
    { input: art, left: 0, top: 0 },
    { input: band(it.title, `${it.demoRender ? '3D 渲染示例 · ' : it.sample ? '示例 · ' : ''}${it.items.length} 件同款 · deskshelf`), left: 0, top: h }
  ]);
}

if (wanted('home')) {
  // 首页：四张不同分类的桌搭并排
  const h = H - BAND;
  const pick = ['white-oak-minimal', 'dark-oled-triple', 'studio-display-designer', 'walnut-retro-radio'].map(Deskshelf.find).filter(Boolean);
  const w = W / pick.length;
  await save('home', pick.map((it, i) => ({ input: render(sketch(it, w, h)), left: i * w, top: 0 }))
    .concat({ input: band('看桌搭，把同款带回家', 'deskshelf · 桌搭图库'), left: 0, top: h }));
}
