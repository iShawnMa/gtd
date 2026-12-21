export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** 统一拼接口前缀：basePath 只在构建期替换，禁止在业务代码里手写 "/api/..." */
export function apiUrl(path: string): string {
  return `${BASE_PATH}${path}`;
}