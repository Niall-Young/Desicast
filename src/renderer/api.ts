import type { Settings } from "../core/types";
export interface MCPInfo {
  command: string;
  cliExecutable: string;
  args: string[];
  env: Record<string, string>;
  cliInstalled: boolean;
  cliPath?: string;
  cliInPath: boolean;
  recommendedDir: string;
  configuration: string;
  codexCommand: string;
  claudeCommand: string;
  dataDirectory: string;
  packaged: boolean;
}
export type CLIInfo = MCPInfo;
declare global {
  interface Window {
    desicast: {
      call: (
        method: string,
        input?: unknown,
      ) => Promise<{ ok: boolean; value?: unknown; error?: string }>;
      onSourcesChanged?: (listener: () => void) => () => void;
    };
  }
}
export async function api<T>(method: string, input?: unknown): Promise<T> {
  if (!window.desicast) throw new Error("请通过 Electron 启动 DesiCast");
  const result = await window.desicast.call(method, input);
  if (!result.ok) throw new Error(result.error || "操作失败");
  return result.value as T;
}
export const initialSettings: Settings = {
  theme: "system",
  model: { baseUrl: "https://api.openai.com/v1", model: "", consent: false },
};
const SVG_CACHE_LIMIT = 512;
const svgUrlCache = new Map<string, string>();
const monochromeCache = new Map<string, boolean>();
function memoizeSvg<T>(cache: Map<string, T>, svg: string, compute: () => T): T {
  const cached = cache.get(svg);
  if (cached !== undefined) return cached;
  const value = compute();
  if (cache.size >= SVG_CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(svg, value);
  return value;
}
export function svgUrl(svg: string) {
  return memoizeSvg(
    svgUrlCache,
    svg,
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  );
}
export function isMonochrome(svg: string) {
  return memoizeSvg(
    monochromeCache,
    svg,
    () =>
      !/<(?:linearGradient|radialGradient)/.test(svg) &&
      new Set(
        [...svg.matchAll(/(?:fill|stroke)="([^"\s]+)"/g)]
          .map((match) => match[1])
          .filter((value) => value !== "none" && value !== "transparent"),
      ).size <= 1,
  );
}
