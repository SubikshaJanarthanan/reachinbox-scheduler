import { parse } from "csv-parse/sync";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Extracts and dedupes valid-looking email addresses from an uploaded
 * CSV/text file buffer. Works whether the file is a single column of
 * addresses or a full CSV with headers - we just scan every cell.
 */
export function extractEmailsFromBuffer(buffer: Buffer): string[] {
  const text = buffer.toString("utf-8").trim();
  if (!text) return [];

  const found = new Set<string>();

  try {
    const rows: string[][] = parse(text, {
      relax_column_count: true,
      skip_empty_lines: true,
    });
    for (const row of rows) {
      for (const cell of row) {
        const value = (cell || "").trim();
        if (EMAIL_REGEX.test(value)) found.add(value.toLowerCase());
      }
    }
  } catch {
    // Not valid CSV - fall back to line/whitespace splitting (plain
    // text list of addresses).
    const tokens = text.split(/[\s,;]+/);
    for (const token of tokens) {
      const value = token.trim();
      if (EMAIL_REGEX.test(value)) found.add(value.toLowerCase());
    }
  }

  return Array.from(found);
}
