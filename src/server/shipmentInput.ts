import { z } from "zod";

const text = (label: string, max = 200) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);

/** Digits with an optional leading +, spaces, dots and dashes allowed between. */
export const phoneSchema = z
  .string()
  .trim()
  .refine((value) => /^\+?[0-9 .-]+$/.test(value), "Phone must be digits")
  .refine((value) => {
    const digits = value.replace(/\D/g, "").length;
    return digits >= 9 && digits <= 15;
  }, "Phone must have 9 to 15 digits");

export const shipmentInput = z
  .object({
    recipientName: text("Recipient name", 120),
    phone: phoneSchema,
    province: text("Province", 80),
    town: text("Town", 80),
    address: text("Address", 300),
    description: text("Items", 300),
    codAmount: z.coerce
      .number({ message: "Cash on delivery must be a number" })
      .int("Cash on delivery must be a whole amount")
      .min(0, "Cash on delivery can't be negative")
      .max(100_000_000, "Cash on delivery is too large"),
    deliveryType: z.enum(["home", "pickup"], {
      message: "Delivery type must be home or pickup",
    }),
    note: z.string().trim().max(500, "Note is too long").default(""),
  })
  .strict();
export type ShipmentInput = z.infer<typeof shipmentInput>;

export const CSV_COLUMNS = [
  "recipient_name",
  "phone",
  "province",
  "town",
  "address",
  "description",
  "cod_amount",
  "delivery_type",
  "note",
] as const;

export const MAX_IMPORT_ROWS = 500;

/** RFC 4180 rows: quoted fields may hold commas, quotes ("") and line breaks. */
export function parseCsv(input: string): { line: number; cells: string[] }[] {
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  const text = input.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else {
        if (char === "\n") line++;
        cell += char;
      }
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      cells.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      cells.push(cell);
      if (cells.some((value) => value.trim() !== "")) rows.push({ line: rowLine, cells });
      cells = [];
      cell = "";
      line++;
      rowLine = line;
    } else cell += char;
  }
  cells.push(cell);
  if (cells.some((value) => value.trim() !== "")) rows.push({ line: rowLine, cells });
  return rows;
}

export type ImportResult =
  | { ok: true; shipments: ShipmentInput[] }
  | { ok: false; errors: { line: number; message: string }[] };

/** Every row checked; the file is accepted only when all of them pass. */
export function readImport(csv: string): ImportResult {
  const rows = parseCsv(csv);
  const errors: { line: number; message: string }[] = [];
  if (rows.length === 0) return { ok: false, errors: [{ line: 1, message: "The file is empty" }] };
  const header = rows[0]!.cells.map((cell) => cell.trim().toLowerCase());
  const missing = CSV_COLUMNS.filter((column) => column !== "note" && !header.includes(column));
  if (missing.length > 0)
    return { ok: false, errors: [{ line: 1, message: `Missing columns: ${missing.join(", ")}` }] };
  const body = rows.slice(1);
  if (body.length === 0) return { ok: false, errors: [{ line: 2, message: "No shipments in the file" }] };
  if (body.length > MAX_IMPORT_ROWS)
    return { ok: false, errors: [{ line: 1, message: `At most ${MAX_IMPORT_ROWS} shipments per file` }] };
  const shipments: ShipmentInput[] = [];
  for (const row of body) {
    const value = (column: string) => row.cells[header.indexOf(column)]?.trim() ?? "";
    const amount = value("cod_amount");
    const parsed = shipmentInput.safeParse({
      recipientName: value("recipient_name"),
      phone: value("phone"),
      province: value("province"),
      town: value("town"),
      address: value("address"),
      description: value("description"),
      codAmount: /^\d+$/.test(amount) ? Number(amount) : amount === "" ? undefined : NaN,
      deliveryType: value("delivery_type").toLowerCase(),
      note: value("note"),
    });
    if (parsed.success) shipments.push(parsed.data);
    else
      errors.push({
        line: row.line,
        message: [...new Set(parsed.error.issues.map(issueMessage))].join("; "),
      });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, shipments };
}

function issueMessage(issue: z.core.$ZodIssue): string {
  if (issue.path[0] === "codAmount" && issue.code !== "too_big")
    return "Cash on delivery must be a whole amount of 0 or more";
  return issue.message;
}

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** "PD" and 12 random characters: easy to read aloud, impossible to guess. */
export function newTrackingNumber(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  let out = "PD";
  for (const byte of bytes) out += ALPHABET[byte % ALPHABET.length];
  return out;
}
