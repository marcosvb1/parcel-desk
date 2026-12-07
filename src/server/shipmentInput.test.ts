import { describe, expect, it } from "vitest";
import { canMove } from "@/shared/workflow";
import { newTrackingNumber, parseCsv, readImport } from "./shipmentInput";

const header = "recipient_name,phone,province,town,address,description,cod_amount,delivery_type,note";

describe("workflow", () => {
  it("allows only the listed moves", () => {
    expect(canMove("created", "picked_up")).toBe(true);
    expect(canMove("created", "cancelled")).toBe(true);
    expect(canMove("at_office", "in_transit")).toBe(true);
    expect(canMove("in_transit", "at_office")).toBe(true);
    expect(canMove("attempt_failed", "out_for_delivery")).toBe(true);
    expect(canMove("attempt_failed", "returning")).toBe(true);
    expect(canMove("returning", "returned_to_merchant")).toBe(true);
    expect(canMove("at_office", "delivered")).toBe(false);
    expect(canMove("picked_up", "cancelled")).toBe(false);
    expect(canMove("delivered", "returning")).toBe(false);
    expect(canMove("cancelled", "picked_up")).toBe(false);
  });
});

describe("CSV import", () => {
  it("reads quoted fields with commas and quotes", () => {
    const rows = parseCsv('a,b\n"x, y","say ""hi"""\r\n');
    expect(rows).toEqual([
      { line: 1, cells: ["a", "b"] },
      { line: 2, cells: ["x, y", 'say "hi"'] },
    ]);
  });

  it("accepts a valid file", () => {
    const result = readImport(`${header}\nLina,0770112233,Coastal,Port Ellis,5 Mill St,Scarf,1800,home,\n`);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.shipments[0]).toMatchObject({ codAmount: 1800, deliveryType: "home" });
  });

  it("rejects the whole file and names each bad line", () => {
    const result = readImport(
      `${header}\nLina,0770112233,Coastal,Port Ellis,5 Mill St,Scarf,1800,home,\nOmar,12,Coastal,,9 Dock,Lamp,-5,home,\nSara,0550,X,Y,Z,W,12.5,drone,\n`,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((e) => e.line)).toEqual([3, 4]);
      expect(result.errors[0]!.message).toMatch(/Phone/);
      expect(result.errors[0]!.message).toMatch(/Town/);
      expect(result.errors[0]!.message).toMatch(/Cash on delivery/);
      expect(result.errors[1]!.message).toMatch(/Delivery type/);
    }
  });

  it("refuses a file without the required columns", () => {
    const result = readImport("name,phone\nA,0550112233\n");
    expect(result.ok).toBe(false);
  });
});

describe("tracking numbers", () => {
  it("are long, readable and distinct", () => {
    const numbers = new Set(Array.from({ length: 500 }, newTrackingNumber));
    expect(numbers.size).toBe(500);
    for (const n of numbers) expect(n).toMatch(/^PD[A-HJ-NP-Z2-9]{12}$/);
  });
});
