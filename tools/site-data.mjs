// 在 Node 里读出网页用的那份数据（shared.js + photos.js + sketch.js），给 tools/ 里的脚本用。
// 网页脚本需要的浏览器环境只补到够它跑完为止。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
if (!/^https:\/\/.+\/$/.test(SITE.url)) throw new Error('site.config.json 里的 url 要以 https:// 开头、以 / 结尾');

const window = {
  addEventListener() {},
  matchMedia: () => ({ matches: false }),
  location: { href: SITE.url }
};
window.window = window;
const context = vm.createContext({
  window,
  document: { querySelectorAll: () => [], querySelector: () => null, addEventListener() {} },
  URL
});
for (const file of ['sketch.js', 'photos.js', 'shared.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
}

export const Deskshelf = window.Deskshelf;
export const Sketch = window.DeskSketch;
