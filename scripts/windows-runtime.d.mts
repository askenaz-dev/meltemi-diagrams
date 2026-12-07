// Types of windows-runtime.mjs for the release check and its tests.

export interface ZipEntry {
  readonly path: string;
  readonly data: Uint8Array;
}

export interface NodePin {
  readonly version: string;
  readonly archive: string;
  readonly sha256: string;
}

export interface RuntimePackage {
  readonly name: string;
  readonly version: string;
  readonly license: string | null;
}

export interface RuntimeJson {
  readonly schema: 1;
  readonly platform: "win32-x64";
  readonly cliVersion: string;
  readonly nodeVersion: string;
  readonly node: string;
  readonly cli: string;
  readonly authoringGuide: string;
  readonly previewContentOnly: true;
  readonly source?: { readonly repository: string; readonly sha: string; readonly tag: string };
  readonly sha256: Readonly<Record<string, string>>;
  readonly packages: readonly RuntimePackage[];
}

export const RUNTIME_ASSET: string;
export const NODE: NodePin;
export const CLI_PATH: string;
export const GUIDE_PATH: string;
export const ZIP_LIMITS: { readonly entries: number; readonly bytes: number };

export function nodeUrl(pin?: NodePin): string;
export function dosDateTime(epoch: number | string | undefined): { time: number; date: number };
export function checkEntryPath(path: string): void;
export function writeZip(
  entries: readonly ZipEntry[],
  options?: { epoch?: number | string | undefined },
): Buffer;
export function readZip(bytes: Uint8Array, label?: string): { path: string; data: Buffer }[];
export function extractEntries(entries: readonly ZipEntry[], folder: string): void;
export function defaultCache(root?: string): string;
export function checkNodeArchive(bytes: Uint8Array, pin?: NodePin, where?: string): Uint8Array;
export function nodeArchive(options?: {
  cache?: string;
  pin?: NodePin;
  fetchImpl?: typeof fetch;
}): Promise<Buffer>;
export function nodeFiles(archive: Uint8Array, pin?: NodePin): { node: Buffer; license: Buffer };
export function packageOf(path: string): string;
export function allows(list: string | readonly string[] | undefined, wanted: string): boolean;
export function modulesEntries(modulesDir: string): {
  entries: { path: string; data: Buffer }[];
  packages: RuntimePackage[];
};
export function assembleRuntime(options: {
  modulesDir: string;
  archive: Uint8Array;
  version: string;
  epoch?: number | string | undefined;
  pin?: NodePin;
}): { zip: Buffer; runtime: RuntimeJson; entries: number };
export function checkRuntimeZip(
  zip: Uint8Array,
  version: string,
): { entries: { path: string; data: Buffer }[]; runtime: RuntimeJson };
export function checkRuntime(folder: string): {
  entries: { path: string; data: Buffer }[];
  runtime: RuntimeJson;
};
export function runRuntime(
  entries: readonly ZipEntry[],
  runtime: RuntimeJson,
  options?: { scratch?: string },
): Promise<string[]>;
