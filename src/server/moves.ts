import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { batch, db, prepare, statement } from "@/db";
import { members, offices, shipments } from "@/db/schema";
import {
  FAILURE_REASONS,
  MAX_ATTEMPTS,
  SCAN_ACTIONS,
  STATUS_LABELS,
  canMove,
  type Status,
} from "@/shared/workflow";
import { Refusal, refuse, requireStaff, visibleShipments, type Viewer } from "./viewer";

type Row = typeof shipments.$inferSelect;

interface Change {
  to: Status;
  set?: Partial<Row>;
  eventOffice: string | null;
  reason?: string | null;
  note?: string;
}

/** The event insert, written only when the guarded update before it changed the row. */
function eventInsert(shipmentId: string, actorId: string, change: Change, now: string) {
  return prepare(
    `insert into shipment_events (id, shipment_id, seq, status, office_id, actor_id, reason, note, created_at)
     select ?, ?, (select coalesce(max(seq), 0) + 1 from shipment_events where shipment_id = ?), ?, ?, ?, ?, ?, ?
     where exists (select 1 from shipments where id = ? and status = ? and updated_at = ?)`,
    crypto.randomUUID(),
    shipmentId,
    shipmentId,
    change.to,
    change.eventOffice,
    actorId,
    change.reason ?? null,
    change.note ?? "",
    now,
    shipmentId,
    change.to,
    now,
  );
}

/**
 * Moves one shipment from the status it was read in. The update is guarded
 * by that status and its last change, so two people moving it at once can't
 * both succeed, and each change writes its event in the same batch.
 */
async function move(row: Row, actorId: string, changes: Change[]) {
  const now = new Date().toISOString();
  const items: D1PreparedStatement[] = [];
  let from = row.status as Status;
  let stamp = row.updatedAt;
  for (const change of changes) {
    if (!canMove(from, change.to))
      refuse(`${row.tracking}: can't go from ${STATUS_LABELS[from]} to ${STATUS_LABELS[change.to]}`);
    items.push(
      statement(
        db
          .update(shipments)
          .set({ ...change.set, status: change.to, updatedAt: now })
          .where(and(eq(shipments.id, row.id), eq(shipments.status, from), eq(shipments.updatedAt, stamp))),
      ),
      eventInsert(row.id, actorId, change, now),
    );
    from = change.to;
    stamp = now;
  }
  items.push(prepare("select status, updated_at from shipments where id = ?", row.id));
  const results = await batch(items);
  const after = results[results.length - 1]?.results[0] as { status: string; updated_at: string } | undefined;
  if (after?.status !== from || after.updated_at !== now) refuse(`${row.tracking}: changed by someone else, try again`);
}

async function officeExists(id: string) {
  const [office] = await db.select({ id: offices.id }).from(offices).where(eq(offices.id, id));
  if (!office) refuse("Pick an office");
}

/** A courier who may take shipments from this office. */
async function courierAt(courierId: string, officeId: string | null) {
  const [courier] = await db.select().from(members).where(eq(members.id, courierId));
  if (!courier || courier.role !== "courier") refuse("Pick a courier");
  if (officeId && courier.officeId !== officeId) refuse("That courier works at another office");
  return courier;
}

export const scanInput = z
  .object({
    action: z.enum(SCAN_ACTIONS),
    numbers: z.array(z.string().trim().toUpperCase().min(1).max(40)).min(1).max(200),
    officeId: z.string().optional(),
    courierId: z.string().optional(),
    note: z.string().trim().max(500).default(""),
  })
  .strict();

/** The scan screen: one action applied to each scanned number, each with its own result. */
export async function applyScan(viewer: Viewer, input: z.infer<typeof scanInput>) {
  requireStaff(viewer);
  // Staff act for their own office; an admin names the office.
  const office = viewer.admin ? input.officeId || null : viewer.officeId;
  if (input.action === "at_office") {
    if (!office) refuse("Pick an office");
    await officeExists(office);
  }
  if (input.action === "in_transit") {
    if (!input.officeId) refuse("Pick the office it goes to");
    await officeExists(input.officeId);
  }
  if (input.action === "out_for_delivery" && !input.courierId) refuse("Pick a courier");
  if (office && input.action !== "in_transit") await officeExists(office);

  const results: { number: string; ok: boolean; message: string }[] = [];
  for (const number of [...new Set(input.numbers)]) {
    try {
      const [row] = await db
        .select()
        .from(shipments)
        .where(and(eq(shipments.tracking, number), visibleShipments(viewer)));
      if (!row) refuse(`${number}: no shipment with this number at your office`);
      const change = await scanChange(viewer, row, input, office);
      await move(row, viewer.id, [change]);
      results.push({ number, ok: true, message: STATUS_LABELS[change.to] });
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      results.push({ number, ok: false, message: error.message });
    }
  }
  return results;
}

async function scanChange(
  viewer: Viewer,
  row: Row,
  input: z.infer<typeof scanInput>,
  office: string | null,
): Promise<Change> {
  const note = input.note;
  switch (input.action) {
    case "picked_up":
      return { to: "picked_up", set: office ? { officeId: office } : {}, eventOffice: office, note };
    case "at_office":
      return { to: "at_office", set: { officeId: office, destOfficeId: null }, eventOffice: office, note };
    case "in_transit":
      if (input.officeId === row.officeId) refuse(`${row.tracking}: already at that office`);
      return { to: "in_transit", set: { destOfficeId: input.officeId! }, eventOffice: input.officeId!, note };
    case "out_for_delivery": {
      const courier = await courierAt(input.courierId!, row.officeId);
      return {
        to: "out_for_delivery",
        set: { courierId: courier.id },
        eventOffice: row.officeId,
        note: note || `Assigned to ${courier.email}`,
      };
    }
    case "returning":
      return { to: "returning", set: { courierId: null }, eventOffice: row.officeId, note };
    case "returned_to_merchant":
      return { to: "returned_to_merchant", set: { courierId: null }, eventOffice: row.officeId, note };
  }
}

export const assignInput = z.object({ id: z.string().uuid(), courierId: z.string().min(1) }).strict();

/** Dispatch: give a shipment at the office to a courier, or move it to another. */
export async function assignCourier(viewer: Viewer, input: z.infer<typeof assignInput>) {
  requireStaff(viewer);
  const [row] = await db
    .select()
    .from(shipments)
    .where(and(eq(shipments.id, input.id), visibleShipments(viewer)));
  if (!row) refuse("No such shipment at your office");
  if (row.courierId === input.courierId && row.status === "out_for_delivery") refuse("Already with that courier");
  const courier = await courierAt(input.courierId, row.officeId);
  const note = row.status === "out_for_delivery" ? `Reassigned to ${courier.email}` : `Assigned to ${courier.email}`;
  await move(row, viewer.id, [
    { to: "out_for_delivery", set: { courierId: courier.id }, eventOffice: row.officeId, note },
  ]);
}

/** Shipments waiting at the viewer's office for a courier, or out with one. */
export async function dispatchList(viewer: Viewer) {
  requireStaff(viewer);
  const rows = await db
    .select({
      id: shipments.id,
      tracking: shipments.tracking,
      recipientName: shipments.recipientName,
      town: shipments.town,
      status: shipments.status,
      officeId: shipments.officeId,
      courierId: shipments.courierId,
      failedAttempts: shipments.failedAttempts,
    })
    .from(shipments)
    .where(
      and(
        inArray(shipments.status, ["at_office", "attempt_failed", "out_for_delivery"]),
        viewer.admin ? undefined : eq(shipments.officeId, viewer.officeId!),
      ),
    )
    .orderBy(shipments.status, shipments.createdAt)
    .limit(300);
  const couriers = await db
    .select({ id: members.id, email: members.email, officeId: members.officeId })
    .from(members)
    .where(and(eq(members.role, "courier"), viewer.admin ? undefined : eq(members.officeId, viewer.officeId!)))
    .orderBy(members.email);
  return { rows, couriers };
}

/** A courier's own run list. */
export async function runList(viewer: Viewer) {
  if (viewer.role !== "courier") refuse("Only couriers have a run list");
  const rows = await db
    .select({
      id: shipments.id,
      tracking: shipments.tracking,
      recipientName: shipments.recipientName,
      phone: shipments.phone,
      town: shipments.town,
      address: shipments.address,
      codAmount: shipments.codAmount,
      note: shipments.note,
      failedAttempts: shipments.failedAttempts,
    })
    .from(shipments)
    .where(and(eq(shipments.courierId, viewer.id), eq(shipments.status, "out_for_delivery")))
    .orderBy(shipments.town, shipments.createdAt);
  const [balance] = await db
    .select({ total: sql<number>`coalesce(sum(${shipments.collectedAmount}), 0)` })
    .from(shipments)
    .where(
      and(
        eq(shipments.collectedBy, viewer.id),
        eq(shipments.status, "delivered"),
        sql`${shipments.handoverId} is null`,
      ),
    );
  return { rows, balance: Number(balance?.total ?? 0) };
}

async function assignedRow(viewer: Viewer, id: string) {
  const [row] = await db
    .select()
    .from(shipments)
    .where(and(eq(shipments.id, id), eq(shipments.courierId, viewer.id), eq(shipments.status, "out_for_delivery")));
  if (!row) refuse("This shipment isn't on your run list");
  return row;
}

/** The courier delivered it and holds the cash on delivery. */
export async function markDelivered(viewer: Viewer, id: string) {
  const row = await assignedRow(viewer, id);
  await move(row, viewer.id, [
    {
      to: "delivered",
      set: {
        collectedAmount: row.codAmount,
        collectedBy: viewer.id,
        deliveredAt: new Date().toISOString(),
      },
      eventOffice: row.officeId,
      note: "",
    },
  ]);
}

export const attemptInput = z
  .object({
    id: z.string().uuid(),
    reason: z.enum(Object.keys(FAILURE_REASONS) as [keyof typeof FAILURE_REASONS]),
    note: z.string().trim().max(500).default(""),
  })
  .strict();

/** A failed attempt; the last allowed one also starts the return. */
export async function recordAttempt(viewer: Viewer, input: z.infer<typeof attemptInput>) {
  const row = await assignedRow(viewer, input.id);
  const attempts = row.failedAttempts + 1;
  const changes: Change[] = [
    {
      to: "attempt_failed",
      set: { failedAttempts: attempts, courierId: null },
      eventOffice: row.officeId,
      reason: input.reason,
      note: input.note,
    },
  ];
  if (attempts >= MAX_ATTEMPTS)
    changes.push({
      to: "returning",
      eventOffice: row.officeId,
      note: `${MAX_ATTEMPTS} failed attempts`,
    });
  await move(row, viewer.id, changes);
  return { returning: attempts >= MAX_ATTEMPTS };
}
