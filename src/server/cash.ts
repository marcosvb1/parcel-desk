import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { fees, handovers, members, shipments, statements } from "@/db/schema";
import { refuse, requireAdmin, requireStaff, type Viewer } from "./viewer";

const amount = z.coerce.number().int("Whole amounts only").min(0, "Can't be negative").max(100_000_000);

export const feesInput = z.object({ home: amount, pickup: amount, returnFee: amount }).strict();
export const overrideInput = z
  .object({ province: z.string().trim().min(1, "Province is required").max(80), home: amount, pickup: amount })
  .strict();

const DEFAULT_ROW = "";
const key = (province: string) => province.trim().toLowerCase();

export async function getFees() {
  const rows = await db.select().from(fees).orderBy(fees.province);
  const base = rows.find((row) => row.province === DEFAULT_ROW);
  return {
    home: base?.home ?? 0,
    pickup: base?.pickup ?? 0,
    returnFee: base?.returnFee ?? 0,
    overrides: rows.filter((row) => row.province !== DEFAULT_ROW).map(({ province, home, pickup }) => ({ province, home, pickup })),
  };
}

export async function saveFees(viewer: Viewer, input: z.infer<typeof feesInput>) {
  requireAdmin(viewer);
  await db
    .insert(fees)
    .values({ province: DEFAULT_ROW, ...input })
    .onConflictDoUpdate({ target: fees.province, set: input });
}

export async function saveOverride(viewer: Viewer, input: z.infer<typeof overrideInput>) {
  requireAdmin(viewer);
  const province = key(input.province);
  const values = { home: input.home, pickup: input.pickup };
  await db.insert(fees).values({ province, ...values, returnFee: 0 }).onConflictDoUpdate({ target: fees.province, set: values });
}

export async function removeOverride(viewer: Viewer, province: string) {
  requireAdmin(viewer);
  if (key(province) === DEFAULT_ROW) refuse("Pick a province");
  await db.delete(fees).where(eq(fees.province, key(province)));
}

// ---- Courier cash -------------------------------------------------------

const held = and(eq(shipments.status, "delivered"), isNull(shipments.handoverId), isNotNull(shipments.collectedBy));

/** Couriers this person handles cash for, with what each still holds. */
export async function cashOverview(viewer: Viewer) {
  requireStaff(viewer);
  const couriers = await db
    .select({ id: members.id, email: members.email })
    .from(members)
    .where(and(eq(members.role, "courier"), viewer.admin ? undefined : eq(members.officeId, viewer.officeId!)))
    .orderBy(members.email);
  const ids = couriers.map((c) => c.id);
  const heldRows = ids.length
    ? await db
        .select({
          id: shipments.id,
          tracking: shipments.tracking,
          recipientName: shipments.recipientName,
          amount: shipments.collectedAmount,
          courierId: shipments.collectedBy,
          deliveredAt: shipments.deliveredAt,
        })
        .from(shipments)
        .where(and(held, inArray(shipments.collectedBy, ids)))
        .orderBy(shipments.deliveredAt)
    : [];
  const recent = await db
    .select({
      id: handovers.id,
      courier: members.email,
      total: handovers.total,
      count: handovers.count,
      createdAt: handovers.createdAt,
    })
    .from(handovers)
    .leftJoin(members, eq(members.id, handovers.courierId))
    .where(viewer.admin ? undefined : eq(handovers.officeId, viewer.officeId!))
    .orderBy(desc(handovers.createdAt))
    .limit(20);
  return {
    couriers: couriers.map((c) => ({
      ...c,
      outstanding: heldRows.filter((r) => r.courierId === c.id).reduce((sum, r) => sum + (r.amount ?? 0), 0),
    })),
    held: heldRows,
    recent,
  };
}

export const handoverInput = z
  .object({ courierId: z.string().min(1), shipmentIds: z.array(z.string().uuid()).min(1, "Pick at least one shipment").max(500) })
  .strict();

export async function recordHandover(viewer: Viewer, input: z.infer<typeof handoverInput>) {
  requireStaff(viewer);
  const [courier] = await db.select().from(members).where(eq(members.id, input.courierId));
  if (!courier || courier.role !== "courier") refuse("Pick a courier");
  if (!viewer.admin && courier.officeId !== viewer.officeId) refuse("That courier works at another office");
  const rows = await db
    .select({ id: shipments.id, amount: shipments.collectedAmount })
    .from(shipments)
    .where(and(held, eq(shipments.collectedBy, courier.id), inArray(shipments.id, input.shipmentIds)));
  if (rows.length !== new Set(input.shipmentIds).size) refuse("Some of those shipments aren't held by this courier");
  const id = crypto.randomUUID();
  const total = rows.reduce((sum, r) => sum + (r.amount ?? 0), 0);
  await db.batch([
    db.insert(handovers).values({
      id,
      courierId: courier.id,
      recordedBy: viewer.id,
      officeId: courier.officeId,
      total,
      count: rows.length,
      createdAt: new Date().toISOString(),
    }),
    db
      .update(shipments)
      .set({ handoverId: id })
      .where(and(inArray(shipments.id, rows.map((r) => r.id)), isNull(shipments.handoverId))),
  ]);
  return { id, total };
}

// ---- Merchant statements ------------------------------------------------

/** Closed shipments not yet on any statement: delivered and handed over, or returned. */
const payable = and(
  isNull(shipments.statementId),
  or(
    and(eq(shipments.status, "delivered"), isNotNull(shipments.handoverId)),
    eq(shipments.status, "returned_to_merchant"),
  ),
);

function feeFor(
  table: Awaited<ReturnType<typeof getFees>>,
  row: { status: string; deliveryType: string; province: string },
) {
  if (row.status === "returned_to_merchant") return { fee: 0, returnFee: table.returnFee };
  const override = table.overrides.find((o) => o.province === key(row.province));
  const source = override ?? table;
  return { fee: row.deliveryType === "pickup" ? source.pickup : source.home, returnFee: 0 };
}

/** Merchants with something to pay out, for the statement form. */
export async function statementCandidates(viewer: Viewer) {
  requireStaff(viewer);
  const merchants = await db
    .select({
      id: members.id,
      email: members.email,
      ready: sql<number>`(select count(*) from shipments s where s.merchant_id = "members"."id" and s.statement_id is null and ((s.status = 'delivered' and s.handover_id is not null) or s.status = 'returned_to_merchant'))`,
    })
    .from(members)
    .where(sql`exists (select 1 from shipments s where s.merchant_id = "members"."id")`)
    .orderBy(members.email);
  return merchants.map((m) => ({ ...m, ready: Number(m.ready) }));
}

export async function createStatement(viewer: Viewer, merchantId: string) {
  requireStaff(viewer);
  const rows = await db
    .select({
      id: shipments.id,
      status: shipments.status,
      deliveryType: shipments.deliveryType,
      province: shipments.province,
      collected: shipments.collectedAmount,
    })
    .from(shipments)
    .where(and(eq(shipments.merchantId, merchantId), payable));
  if (rows.length === 0) refuse("Nothing to pay out for this merchant");
  const table = await getFees();
  const id = crypto.randomUUID();
  let collected = 0;
  let feeTotal = 0;
  let returnTotal = 0;
  const updates = rows.map((row) => {
    const { fee, returnFee } = feeFor(table, row);
    const take = row.status === "delivered" ? (row.collected ?? 0) : 0;
    collected += take;
    feeTotal += fee;
    returnTotal += returnFee;
    return db
      .update(shipments)
      .set({ statementId: id, feeAmount: fee + returnFee })
      .where(and(eq(shipments.id, row.id), isNull(shipments.statementId)));
  });
  await db.batch([
    db.insert(statements).values({
      id,
      merchantId,
      createdBy: viewer.id,
      collected,
      fees: feeTotal,
      returnFees: returnTotal,
      net: collected - feeTotal - returnTotal,
      count: rows.length,
      createdAt: new Date().toISOString(),
    }),
    ...updates,
  ]);
  return { id };
}

export async function listStatements(viewer: Viewer) {
  return db
    .select({
      id: statements.id,
      merchant: members.email,
      status: statements.status,
      collected: statements.collected,
      fees: statements.fees,
      returnFees: statements.returnFees,
      net: statements.net,
      count: statements.count,
      createdAt: statements.createdAt,
      paidAt: statements.paidAt,
    })
    .from(statements)
    .leftJoin(members, eq(members.id, statements.merchantId))
    .where(viewerStatements(viewer))
    .orderBy(desc(statements.createdAt))
    .limit(200);
}

function viewerStatements(viewer: Viewer) {
  if (viewer.admin || (viewer.role === "staff" && viewer.officeId)) return undefined;
  if (viewer.role === "merchant") return eq(statements.merchantId, viewer.id);
  return eq(statements.id, "");
}

export async function getStatement(viewer: Viewer, id: string) {
  const [statement] = await db
    .select({
      id: statements.id,
      merchant: members.email,
      status: statements.status,
      collected: statements.collected,
      fees: statements.fees,
      returnFees: statements.returnFees,
      net: statements.net,
      count: statements.count,
      createdAt: statements.createdAt,
      paidAt: statements.paidAt,
    })
    .from(statements)
    .leftJoin(members, eq(members.id, statements.merchantId))
    .where(and(eq(statements.id, id), viewerStatements(viewer)));
  if (!statement) return null;
  const lines = await db
    .select({
      id: shipments.id,
      tracking: shipments.tracking,
      recipientName: shipments.recipientName,
      town: shipments.town,
      status: shipments.status,
      collected: shipments.collectedAmount,
      fee: shipments.feeAmount,
    })
    .from(shipments)
    .where(eq(shipments.statementId, id))
    .orderBy(shipments.createdAt);
  return { statement, lines };
}

export async function markPaid(viewer: Viewer, id: string) {
  requireStaff(viewer);
  const [row] = await db
    .update(statements)
    .set({ status: "paid", paidAt: new Date().toISOString() })
    .where(and(eq(statements.id, id), eq(statements.status, "open")))
    .returning({ id: statements.id });
  if (!row) refuse("This statement is already paid");
}

/** An open statement can be discarded; its shipments become payable again. */
export async function discardStatement(viewer: Viewer, id: string) {
  requireStaff(viewer);
  const [statement] = await db.select().from(statements).where(eq(statements.id, id));
  if (!statement || statement.status !== "open") refuse("Only an open statement can be discarded");
  await db.batch([
    db
      .update(shipments)
      .set({ statementId: null, feeAmount: null })
      .where(
        and(
          eq(shipments.statementId, id),
          sql`exists (select 1 from statements where id = ${id} and status = 'open')`,
        ),
      ),
    db.delete(statements).where(and(eq(statements.id, id), eq(statements.status, "open"))),
  ]);
}
