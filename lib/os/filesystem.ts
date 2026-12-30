import { SEED_FILES, type VeinFile } from "./sources";

const STORAGE_KEY = "bloody-os-marrow-v1";

export type MarrowState = {
  files: Record<string, VeinFile>;
};

function seedState(): MarrowState {
  const files: Record<string, VeinFile> = {};
  for (const file of SEED_FILES) files[file.path] = { ...file };
  return { files };
}

export function loadMarrow(): MarrowState {
  const base = seedState();
  if (typeof window === "undefined") return base;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as MarrowState;
    if (!parsed || typeof parsed !== "object" || !parsed.files) return base;
    for (const [path, file] of Object.entries(parsed.files)) {
      if (!file || typeof file.body !== "string") continue;
      const seed = base.files[path];
      if (seed?.locked) continue;
      base.files[path] = {
        path,
        kind: file.kind === "text" ? "text" : "blood",
        body: file.body.slice(0, 24_000),
      };
    }
    return base;
  } catch {
    return base;
  }
}

export function saveMarrow(state: MarrowState) {
  if (typeof window === "undefined") return;
  const files: Record<string, VeinFile> = {};
  for (const file of Object.values(state.files)) {
    if (file.locked) continue;
    files[file.path] = file;
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ files }));
}

export function listPaths(state: MarrowState, prefix = "/"): string[] {
  return Object.keys(state.files)
    .filter((path) => path.startsWith(prefix))
    .sort();
}

export function normalizePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed.startsWith("/")) return `/${trimmed}`;
  return trimmed.replace(/\/+/g, "/");
}

export function readFile(state: MarrowState, path: string): VeinFile | null {
  return state.files[normalizePath(path)] ?? null;
}

export function writeFile(state: MarrowState, path: string, body: string, kind: VeinFile["kind"] = "blood"): MarrowState {
  const normalized = normalizePath(path);
  const existing = state.files[normalized];
  if (existing?.locked) {
    throw new Error(`${normalized} is a sealed vein`);
  }
  return {
    files: {
      ...state.files,
      [normalized]: {
        path: normalized,
        kind: existing?.kind ?? kind,
        body: body.slice(0, 24_000),
      },
    },
  };
}
