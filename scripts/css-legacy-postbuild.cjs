/**
 * 构建后把 Tailwind v4 的 CSS 产物降级到老浏览器能解析的形式。
 *
 * 背景：Tailwind v4 输出包含 `@layer`（Chrome 99+）与 `color-mix()/oklab()`
 * （Chrome 111+）。Chromium 91 这类嵌入式浏览器会把整块规则丢弃，表现为
 * “页面有内容、完全没有样式”。
 *
 * 用法：next build 之后执行 `node scripts/css-legacy-postbuild.cjs`
 * 目标浏览器取自 package.json 的 browserslist（chrome >= 91）。
 */

const fs = require("fs");
const path = require("path");
const postcss = require("postcss");
const presetEnv = require("postcss-preset-env");
const colorMixFunction = require("@csstools/postcss-color-mix-function");
const oklabFunction = require("@csstools/postcss-oklab-function");

const ROOT = path.resolve(__dirname, "..");
const STATIC_DIR = path.join(ROOT, ".next", "static");

/** 递归列出目录下所有 .css */
function listCss(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listCss(p));
    else if (entry.name.endsWith(".css")) out.push(p);
  }
  return out;
}

const countOf = (text, needle) => text.split(needle).length - 1;

(async () => {
  const files = listCss(STATIC_DIR);
  if (!files.length) {
    console.warn("[css-legacy] 没找到 CSS 产物，跳过");
    return;
  }

  for (const file of files) {
    const input = fs.readFileSync(file, "utf8");
    const result = await postcss([
      colorMixFunction({ preserve: false }),
      oklabFunction({ preserve: false, subFeatures: { displayP3: false, relativeColorSyntax: false } }),
      presetEnv({
        stage: 2,
        features: {
          "cascade-layers": true,
          "color-mix-function": true,
          "oklab-function": true,
          "opacity-percentage": true,
          "logical-properties-and-values": false,
        },
      }),
    ]).process(input, { from: file, map: false });

    fs.writeFileSync(file, result.css);
    console.log(
      `[css-legacy] ${path.relative(ROOT, file)}  ${input.length} -> ${result.css.length} bytes`,
      `| @layer ${countOf(result.css, "@layer")}`,
      `color-mix ${countOf(result.css, "color-mix")}`,
      `oklab ${countOf(result.css, "oklab")}`,
    );
  }
})();
