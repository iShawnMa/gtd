/* 一次性校验：zh / en 字典 key 是否对齐，以及代码里用到的 key 是否都存在 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "src/lib/i18n.ts"), "utf8");
const zhSrc = src.split("const en:")[0];
const enSrc = src.split("const en:")[1];

const keysOf = (s) =>
  new Set([...s.matchAll(/^\s*"([A-Za-z0-9_.]+)":/gm)].map((m) => m[1]));
const kz = keysOf(zhSrc);
const ke = keysOf(enSrc);

console.log("zh keys:", kz.size, "en keys:", ke.size);
console.log("missing in en:", [...kz].filter((k) => !ke.has(k)).join(", ") || "none");
console.log("missing in zh:", [...ke].filter((k) => !kz.has(k)).join(", ") || "none");

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
  }
})(path.join(root, "src"));

const used = new Map();
for (const f of files) {
  if (f.endsWith("i18n.ts")) continue;
  const text = fs.readFileSync(f, "utf8");
  for (const m of text.matchAll(/\bt\(\s*"([A-Za-z0-9_.]+)"/g)) {
    if (!used.has(m[1])) used.set(m[1], path.relative(root, f));
  }
  for (const m of text.matchAll(/Key:\s*"([a-z]+\.[A-Za-z0-9_.]+)"/g)) {
    if (!used.has(m[1])) used.set(m[1], path.relative(root, f));
  }
}

const missing = [...used].filter(([k]) => !kz.has(k) && !ke.has(k));
console.log("used keys:", used.size);
console.log(
  "used but undefined:",
  missing.map(([k, f]) => `${k} (${f})`).join(", ") || "none",
);