/**
 * Importing a class list: read the file on the server (no saving), then add
 * the students it lists, each with a one-time password for the login cards.
 */

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

export interface ImportRow {
  name: string;
  guardianName?: string;
  guardianPhone?: string;
}

export interface ImportPreview {
  rows: ImportRow[];
  skipped: { line: number; reason: "name" | "tooMany" }[];
  droppedPhones: number[];
}

export interface ImportedStudent {
  id: string;
  name: string;
  username: string;
  rawPassword: string;
  /** The parents' link secret and its 6-digit code, for the card */
  parentToken: string | null;
  parentCode: string | null;
}

/** Read an Excel or CSV file (base64) into the students it lists. */
export function usePreviewImport() {
  return useMutation({
    mutationFn: async (file: { fileName: string; contentBase64: string }) =>
      (await api.post<ImportPreview>("/students/import-preview", file)).data,
  });
}

/** Add the previewed students to a circle. */
export function useImportStudents() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ circleId, students }: { circleId: string; students: ImportRow[] }) =>
      (await api.post<{ created: ImportedStudent[]; count: number }>("/students/bulk", { circleId, students })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  });
}

/** Text in base64, as UTF-8 (pasted rows go to the server like a file). */
export function textToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** A file's bytes in base64. */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
