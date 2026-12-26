/**
 * Reading a class list (Excel or CSV) into students to add: a name, and
 * optionally the guardian's name and phone. Pure functions, unit-tested.
 */

import { inflateRawSync } from "node:zlib";

/** The most students one import may add. */
export const MAX_IMPORT_ROWS = 300;

export interface ImportRow {
  name: string;
  guardianName?: string;
  guardianPhone?: string;
}

export interface ImportPreview {
  rows: ImportRow[];
  /** Lines left out, counted from 1 as in the file, with why */
  skipped: { line: number; reason: "name" | "tooMany" }[];
  /** Lines whose phone was left out because it isn't a phone number */
  droppedPhones: number[];
}

const PHONE = /^[0-9+\-\s()]+$/;

/** Split CSV text into cells; the delimiter (tab, ; or ,) is guessed from the first line. */
export function csvToTable(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = firstLine.includes("\t")
    ? "\t"
    : (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0)
      ? ";"
      : ",";
  const table: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell === "") {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      table.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    table.push(row);
  }
  return table;
}

/** Header words for the name column ("طالب" alone is left out: Talib is a name) */
const NAME_WORDS = new Set(["اسم", "الاسم", "إسم", "الإسم", "الطالب", "name", "names", "student"]);
const PHONE_WORDS = new Set(["هاتف", "الهاتف", "جوال", "الجوال", "موبايل", "الموبايل", "phone", "mobile", "tel", "telephone"]);
const GUARDIAN_WORDS = new Set(["ولي", "الأهل", "الاهل", "والد", "الوالد", "guardian", "parent"]);
const NUMBER_WORDS = new Set(["رقم", "number", "no"]);

/** The words of a header cell, so "باسم" is not taken for "اسم" */
function words(cell: string): string[] {
  return cell.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/**
 * Which columns hold the name and the guardian's name and phone, from a header
 * row. A bare "number" column (a serial number) is not a phone; "guardian's
 * number" is.
 */
function columnsFromHeader(header: string[]): { name: number; guardianName: number; guardianPhone: number } | null {
  // A row with a phone number in it is a student, not titles
  if (header.some((c) => PHONE.test(c.trim()) && c.replace(/\D/g, "").length >= 6)) return null;
  const cells = header.map(words);
  const has = (c: string[], set: Set<string>) => c.some((w) => set.has(w));
  const isGuardian = (c: string[]) => has(c, GUARDIAN_WORDS);
  const isPhone = (c: string[]) => has(c, PHONE_WORDS) || (has(c, NUMBER_WORDS) && isGuardian(c));
  const isName = (c: string[]) => has(c, NAME_WORDS);
  let name = cells.findIndex((c) => isName(c) && !isGuardian(c) && !isPhone(c));
  if (name < 0) {
    // A header that names both the guardian and the phone but not the
    // student: the name is the first other titled column
    if (!cells.some(isGuardian) || !cells.some(isPhone)) return null;
    name = cells.findIndex((c) => c.length > 0 && !isGuardian(c) && !isPhone(c) && !has(c, NUMBER_WORDS));
    if (name < 0) return null;
  }
  return {
    name,
    guardianName: cells.findIndex((c) => isGuardian(c) && !isPhone(c)),
    guardianPhone: cells.findIndex((c) => isPhone(c)),
  };
}

/**
 * Students from a table. With a header row (a column called name or اسم) the
 * columns are found by their titles; without one, the columns are the name,
 * then the guardian's name, then the guardian's phone.
 */
export function parseStudentRows(table: string[][]): ImportPreview {
  const rows: ImportRow[] = [];
  const skipped: ImportPreview["skipped"] = [];
  const droppedPhones: number[] = [];
  const firstFilled = table.findIndex((r) => r.some((c) => c.trim() !== ""));
  if (firstFilled < 0) return { rows, skipped, droppedPhones };

  const header = columnsFromHeader(table[firstFilled]!);
  const cols = header ?? { name: 0, guardianName: 1, guardianPhone: 2 };
  const start = header ? firstFilled + 1 : firstFilled;

  for (let i = start; i < table.length; i++) {
    const cells = table[i]!.map((c) => c.trim());
    if (cells.every((c) => c === "")) continue;
    const line = i + 1;
    const name = cells[cols.name] ?? "";
    if (name.length < 2 || name.length > 100) {
      skipped.push({ line, reason: "name" });
      continue;
    }
    if (rows.length >= MAX_IMPORT_ROWS) {
      skipped.push({ line, reason: "tooMany" });
      continue;
    }
    const row: ImportRow = { name };
    const guardianName = cols.guardianName >= 0 ? cells[cols.guardianName] : undefined;
    if (guardianName) row.guardianName = guardianName.slice(0, 100);
    const phone = cols.guardianPhone >= 0 ? cells[cols.guardianPhone] : undefined;
    if (phone) {
      if (PHONE.test(phone) && phone.length <= 20) row.guardianPhone = phone;
      else droppedPhones.push(line);
    }
    rows.push(row);
  }
  return { rows, skipped, droppedPhones };
}

/** The most an .xlsx file may unpack to: far more than 300 students need. */
export const MAX_XLSX_UNPACKED_BYTES = 5 * 1024 * 1024;

/**
 * What a zip file (such as an .xlsx) really unpacks to, found by unpacking
 * each entry with a cap on the output, or null when it can't be read (not a
 * zip, or a ZIP64 file, which no class list needs). Past `limit` it stops and
 * answers more than `limit`, so a small file that unpacks to gigabytes is
 * refused before ExcelJS opens it, whatever sizes the file claims.
 */
export function zipUnpackedSize(zip: Buffer, limit: number): number | null {
  // The end-of-central-directory record: at least 22 bytes, at most 64 KB of comment after it
  const minEnd = Math.max(0, zip.length - 22 - 0xffff);
  let end = -1;
  for (let i = zip.length - 22; i >= minEnd; i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) return null;
  const entries = zip.readUInt16LE(end + 10);
  let offset = zip.readUInt32LE(end + 16);
  if (entries === 0xffff || offset === 0xffffffff) return null;
  let total = 0;
  try {
    for (let n = 0; n < entries; n++) {
      if (offset + 46 > zip.length || zip.readUInt32LE(offset) !== 0x02014b50) return null;
      const method = zip.readUInt16LE(offset + 10);
      const compressed = zip.readUInt32LE(offset + 20);
      const local = zip.readUInt32LE(offset + 42);
      if (local + 30 > zip.length || zip.readUInt32LE(local) !== 0x04034b50) return null;
      const dataStart = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(dataStart, dataStart + compressed);
      if (method === 0) total += data.length;
      else if (method === 8) total += inflateRawSync(data, { maxOutputLength: limit - total + 1 }).length;
      else return null;
      if (total > limit) return limit + 1;
      offset += 46 + zip.readUInt16LE(offset + 28) + zip.readUInt16LE(offset + 30) + zip.readUInt16LE(offset + 32);
    }
  } catch (error) {
    // Unpacking stopped at the cap
    if ((error as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") return limit + 1;
    return null;
  }
  return total;
}

/**
 * CSV bytes as text: UTF-8, or the Arabic Windows code page that Excel uses
 * for a plain "CSV (Comma delimited)" file on Arabic Windows.
 */
export function decodeCsv(bytes: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1256").decode(bytes);
  }
}

/**
 * A spreadsheet cell as text. A phone typed into Excel without formatting
 * the column as text is kept as a number and loses its leading zero
 * (0999123456 becomes 999123456): a 9-digit whole number gets it back.
 */
export function excelCellText(value: unknown, text: string): string {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1e8 && value < 1e9) return `0${value}`;
  return text;
}
