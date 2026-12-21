export function uid(prefix = "t"): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

/** 短随机串（默认 6 位 36 进制），用于文件名后缀 */
export function shortId(len = 6): string {
  let out = "";
  while (out.length < len) {
    out += Math.random().toString(36).slice(2);
  }
  return out.slice(0, len);
}
