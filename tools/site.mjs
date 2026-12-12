// 直接用 Node.js 檢查靜態網站。加上 --bump 才會更新版本。
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
const html = read('index.html');
const args = process.argv.slice(2);
assert(args.length === 0 || (args.length === 1 && args[0] === '--bump'), '用法為 node tools/site.mjs [--bump]');
const version = html.match(/^<!doctype html><!-- TCPD-V(\d+\.\d+) -->/)?.[1];
assert(version, '缺少首頁版本註解');
assert(html.includes(`name="tcpd-site-version" content="${version}"`), '版本標籤不一致');
assert(html.includes(`· V${version}<br>`), '頁尾版號不一致');

const tags = [...html.matchAll(/<script\b[^>]*>/g)].map(match => match[0]);
const scripts = tags.map((tag, index) => {
  assert(tag.includes('data-tcpd'), `復原包缺少腳本 ${tag}`);
  assert(tag.includes(' defer ') === (index > 0), `腳本載入順序有誤 ${tag}`);
  const parts = tag.match(/src="(js\/[a-z-]+\.js)\?v=(\d+\.\d+)"/);
  assert(parts && parts[2] === version, `腳本路徑或版號有誤 ${tag}`);
  return parts[1];
});
assert.equal(scripts[0], 'js/route.js');
assert.equal(scripts.at(-1), 'js/app.js');
const jsFiles = readdirSync(new URL('js/', root)).filter(n => n.endsWith('.js')).map(n => 'js/' + n);
assert.deepEqual([...scripts].sort(), jsFiles.sort(), '請核對入口頁的腳本清單，確認沒有遺漏或重複');
assert(html.includes(`id="tcpdStyles" rel="stylesheet" href="css/style.css?v=${version}"`), '樣式版號有誤');

const files = new Map();
const header = `/* TCPD-V${version} */`;
for (const file of [...scripts, 'css/style.css']) {
  const text = read(file);
  assert(text.startsWith(header), file + ' 首行版號不一致');
  if (file.endsWith('.js')) new Script(text, { filename: file });
  files.set(file, text);
}
// 在同一個指令碼範圍編譯，找出檔案之間重複宣告的名稱。全程不執行網站程式。
new Script(scripts.map(file => files.get(file)).join('\n;\n'));

const source = [html, ...files.values()].join('\n');
const images = new Set(source.match(/assets\/[a-z]+\/[a-z0-9-]+\.(?:png|webp)/g));
for (const image of images) {
  const digest = createHash('sha256').update(readFileSync(new URL(image, root))).digest('hex');
  assert(image.includes('-' + digest + '.'), '圖片名稱與內容不符 ' + image);
}
console.log(`V${version} 檢查通過，共 ${scripts.length} 個腳本、${images.size} 張圖片。`);

if (args[0] === '--bump') {
  const [major, minor] = version.split('.');
  const next = major + '.' + String(Number(minor) + 1).padStart(minor.length, '0');
  const page = html.replace(`<!-- TCPD-V${version} -->`, `<!-- TCPD-V${next} -->`)
    .replace(`name="tcpd-site-version" content="${version}"`, `name="tcpd-site-version" content="${next}"`)
    .replace(`· V${version}<br>`, `· V${next}<br>`)
    .replaceAll(`?v=${version}"`, `?v=${next}"`);
  for (const [file, text] of files) {
    writeFileSync(new URL(file, root), text.replace(header, `/* TCPD-V${next} */`));
  }
  writeFileSync(new URL('index.html', root), page);
  console.log(`已更新為 V${next}，請確認差異並測試。`);
}
