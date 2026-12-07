import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { batch, db, prepare, statement } from "@/db";
import { members, offices, shipmentEvents, shipments, statements } from "@/db/schema";
import { isStatus, type PaymentState, type Status } from "@/shared/workflow";
import { newTrackingNumber, readImport, shipmentInput, type ShipmentInput } from "./shipmentInput";
import { refuse, visibleShipments, type Viewer } from "./viewer";

export const listInput = z
  .object({
    q: z.string().trim().max(100).default(""),
    status: z.string().default(""),
  })
  .strict();

export async function listShipments(viewer: Viewer, input: z.infer<typeof listInput>) {
  const conditions = [visibleShipments(viewer)];
  if (input.q) {
    const pattern = `%${input.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    const digits = input.q.replace(/\D/g, "");
    conditions.push(
      or(
        sql`${shipments.tracking} like ${pattern} escape '\\'`,
        sql`${shipments.recipientName} like ${pattern} escape '\\'`,
        sql`${shipments.phone} like ${pattern} escape '\\'`,
        digits.length >= 3
          ? sql`replace(replace(replace(${shipments.phone}, ' ', ''), '-', ''), '.', '') like ${`%${digits}%`}`
          : undefined,
      ),
    );
  }
  if (input.status && isStatus(input.status)) conditions.push(eq(shipments.status, input.status));
  return db
    .select({
      id: shipments.id,
      tracking: shipments.tracking,
      recipientName: shipments.recipientName,
      phone: shipments.phone,
      town: shipments.town,
      codAmount: shipments.codAmount,
      status: shipments.status,
      createdAt: shipments.createdAt,
    })
    .from(shipments)
    .where(and(...conditions))
    .orderBy(desc(shipments.createdAt), desc(shipments.id))
    .limit(200);
}

export function paymentState(statementId: string | null, statementStatus: string | null): PaymentState {
  if (!statementId) return "unpaid";
  return statementStatus === "paid" ? "paid" : "in_statement";
}

/** One shipment the viewer may see, with its timeline; null otherwise. */
export async function getShipment(viewer: Viewer, id: string) {
  const [row] = await db
    .select()
    .from(shipments)
    .where(and(eq(shipments.id, id), visibleShipments(viewer)));
  if (!row) return null;
  const [merchant] = await db.select({ email: members.email }).from(members).where(eq(members.id, row.merchantId));
  const [statement] = row.statementId
    ? await db.select({ status: statements.status }).from(statements).where(eq(statements.id, row.statementId))
    : [];
  const events = await db
    .select({
      id: shipmentEvents.id,
      status: shipmentEvents.status,
      reason: shipmentEvents.reason,
      note: shipmentEvents.note,
      createdAt: shipmentEvents.createdAt,
      office: offices.name,
      actor: members.email,
    })
    .from(shipmentEvents)
    .leftJoin(offices, eq(offices.id, shipmentEvents.officeId))
    .leftJoin(members, eq(members.id, shipmentEvents.actorId))
    .where(eq(shipmentEvents.shipmentId, row.id))
    .orderBy(asc(shipmentEvents.seq));
  const officeIds = [row.officeId, row.destOfficeId].filter((v): v is string => !!v);
  const officeRows = officeIds.length
    ? await db.select({ id: offices.id, name: offices.name }).from(offices).where(inArray(offices.id, officeIds))
    : [];
  const officeName = (oid: string | null) => officeRows.find((o) => o.id === oid)?.name ?? null;
  const [courier] = row.courierId
    ? await db.select({ email: members.email }).from(members).where(eq(members.id, row.courierId))
    : [];
  return {
    shipment: {
      id: row.id,
      tracking: row.tracking,
      recipientName: row.recipientName,
      phone: row.phone,
      province: row.province,
      town: row.town,
      address: row.address,
      description: row.description,
      codAmount: row.codAmount,
      deliveryType: row.deliveryType,
      note: row.note,
      status: row.status as Status,
      failedAttempts: row.failedAttempts,
      createdAt: row.createdAt,
      office: officeName(row.officeId),
      destOffice: officeName(row.destOfficeId),
      courier: courier?.email ?? null,
      sender: merchant?.email ?? "",
      payment: paymentState(row.statementId, statement?.status ?? null),
      editable: row.merchantId === viewer.id && row.status === "created",
    },
    events,
  };
}

function canSend(viewer: Viewer) {
  if (!viewer.admin && viewer.role !== "merchant") refuse("Only merchants send shipments");
}

function shipmentValues(viewer: Viewer, input: ShipmentInput, now: string) {
  return {
    id: crypto.randomUUID(),
    tracking: newTrackingNumber(),
    merchantId: viewer.id,
    ...input,
    status: "created",
    createdAt: now,
    updatedAt: now,
  };
}

function createdEvent(viewer: Viewer, shipmentId: string, now: string) {
  return {
    id: crypto.randomUUID(),
    shipmentId,
    seq: 1,
    status: "created",
    actorId: viewer.id,
    createdAt: now,
  };
}

export async function createShipment(viewer: Viewer, input: ShipmentInput) {
  canSend(viewer);
  const now = new Date().toISOString();
  const values = shipmentValues(viewer, input, now);
  await db.batch([
    db.insert(shipments).values(values),
    db.insert(shipmentEvents).values(createdEvent(viewer, values.id, now)),
  ]);
  return { id: values.id, tracking: values.tracking };
}

export const importInput = z.object({ csv: z.string().max(2_000_000) }).strict();

/** All rows or none: any invalid row rejects the file. */
export async function importShipments(viewer: Viewer, csv: string) {
  canSend(viewer);
  const result = readImport(csv);
  if (!result.ok) return { ok: false as const, errors: result.errors };
  const now = new Date().toISOString();
  const statementsToRun = result.shipments.flatMap((input) => {
    const values = shipmentValues(viewer, input, now);
    return [
      db.insert(shipments).values(values),
      db.insert(shipmentEvents).values(createdEvent(viewer, values.id, now)),
    ];
  });
  await db.batch(statementsToRun as [ (typeof statementsToRun)[number], ...(typeof statementsToRun)[number][] ]);
  return { ok: true as const, count: result.shipments.length };
}

export const updateInput = z.object({ id: z.string().uuid(), shipment: shipmentInput }).strict();

/** Only the merchant, only while created. */
export async function updateShipment(viewer: Viewer, { id, shipment }: z.infer<typeof updateInput>) {
  const [row] = await db
    .update(shipments)
    .set({ ...shipment, updatedAt: new Date().toISOString() })
    .where(and(eq(shipments.id, id), eq(shipments.merchantId, viewer.id), eq(shipments.status, "created")))
    .returning({ id: shipments.id });
  if (!row) refuse("This shipment can no longer be edited");
  return row;
}

export const idInput = z.object({ id: z.string().uuid() }).strict();

export async function cancelShipment(viewer: Viewer, id: string) {
  const now = new Date().toISOString();
  const results = await batch([
    statement(
      db
        .update(shipments)
        .set({ status: "cancelled", updatedAt: now })
        .where(and(eq(shipments.id, id), eq(shipments.merchantId, viewer.id), eq(shipments.status, "created"))),
    ),
    prepare(
      `insert into shipment_events (id, shipment_id, seq, status, office_id, actor_id, note, created_at)
       select ?, ?, (select coalesce(max(seq), 0) + 1 from shipment_events where shipment_id = ?), 'cancelled', null, ?, '', ?
       where exists (select 1 from shipments where id = ? and status = 'cancelled' and updated_at = ?)`,
      crypto.randomUUID(),
      id,
      id,
      viewer.id,
      now,
      id,
      now,
    ),
  ]);
  if ((results[0]?.meta.changes ?? 0) !== 1) refuse("Only a shipment that is still created can be cancelled");
  return { id };
}

export async function labelFor(viewer: Viewer, id: string) {
  const found = await getShipment(viewer, id);
  return found?.shipment ?? null;
}

