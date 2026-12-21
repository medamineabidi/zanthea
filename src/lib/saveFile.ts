import { isTauri, invoke } from "@tauri-apps/api/core";

export interface SaveFileOptions {
  filename: string;
  content: string;
}

export type SaveFileResult = { status: "saved" } | { status: "cancelled" };

export async function saveFile({ filename, content }: SaveFileOptions): Promise<SaveFileResult> {
  if (!isTauri()) {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return { status: "saved" };
  }

  const encoder = new TextEncoder();
  const data = Array.from(encoder.encode(content));
  const result = await invoke<string | null>("save_export_file", {
    filename,
    data,
    filters: [{ name: "CSV", extensions: ["csv"] }],
  });

  return result === null ? { status: "cancelled" } : { status: "saved" };
}

export interface SaveBinaryFileOptions {
  filename: string;
  data: Uint8Array;
  filters?: { name: string; extensions: string[] }[];
}

export async function saveBinaryFile({ filename, data, filters }: SaveBinaryFileOptions): Promise<SaveFileResult> {
  if (!isTauri()) {
    const blob = new Blob([data]);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return { status: "saved" };
  }

  const result = await invoke<string | null>("save_export_file", {
    filename,
    data: Array.from(data),
    filters: filters ?? [{ name: "Zanthea Backup", extensions: ["zbk"] }],
  });

  return result === null ? { status: "cancelled" } : { status: "saved" };
}

export interface OpenFileOptions {
  title?: string;
  filters?: { name: string; extensions: string[] }[];
}

export type OpenFileResult = { status: "selected"; path: string } | { status: "cancelled" };

export async function openFile({ title, filters }: OpenFileOptions): Promise<OpenFileResult> {
  if (!isTauri()) {
    return { status: "cancelled" };
  }

  const { open } = await import("@tauri-apps/plugin-dialog");
  const filePath = await open({
    title,
    multiple: false,
    filters,
  });

  if (filePath === null || (Array.isArray(filePath) && filePath.length === 0)) {
    return { status: "cancelled" };
  }

  const path = Array.isArray(filePath) ? filePath[0].toString() : filePath.toString();
  return { status: "selected", path };
}

export async function readBinaryFile(filePath: string): Promise<Uint8Array> {
  if (!isTauri()) {
    throw new Error("readBinaryFile is only available in Tauri");
  }

  const { readFile } = await import("@tauri-apps/plugin-fs");
  const data = await readFile(filePath);
  return new Uint8Array(data);
}

export async function readTempFile(tempPath: string): Promise<Uint8Array> {
  return readBinaryFile(tempPath);
}