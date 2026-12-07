import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { members, shipmentEvents, shipments } from "@/db/schema";
import { STATUSES, type Status } from "@/shared/workflow";
import { visibleShipments, type Viewer } from "./viewer";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const statsInput = z.object({ from: day, to: day }).strict();

function nextDay(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

/** Counts for shipments created in the range, limited to what the viewer may see. */
export async function dashboard(viewer: Viewer, { from, to }: z.infer<typeof statsInput>) {
  const start = `${from}T00:00:00.000Z`;
  const end = nextDay(to);
  const rows = await db
    .select({
      status: shipments.status,
      count: sql<number>`count(*)`,
      cod: sql<number>`coalesce(sum(${shipments.codAmount}), 0)`,
      collected: sql<number>`coalesce(sum(${shipments.collectedAmount}), 0)`,
    })
    .from(shipments)
    .where(and(visibleShipments(viewer), gte(shipments.createdAt, start), lt(shipments.createdAt, end)))
    .groupBy(shipments.status);
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  let codTotal = 0;
  let collected = 0;
  for (const row of rows) {
    if (row.status in counts) counts[row.status as Status] = Number(row.count);
    if (row.status !== "cancelled") codTotal += Number(row.cod);
    collected += Number(row.collected);
  }
  const closed = counts.delivered + counts.returned_to_merchant;
  const deliveredRate = closed === 0 ? null : Math.round((counts.delivered / closed) * 100);

  // Couriers at the viewer's office (every courier for an admin), and anyone
  // who delivered or failed an attempt there in the range, whatever their role now.
  let couriers: { id: string; email: string; delivered: number; failed: number }[] = [];
  const staff = viewer.role === "staff" && viewer.officeId;
  if (viewer.admin || staff) {
    const current = await db
      .select({ id: members.id, email: members.email })
      .from(members)
      .where(and(eq(members.role, "courier"), viewer.admin ? undefined : eq(members.officeId, viewer.officeId!)));
    const tallies = await db
      .select({
        actor: shipmentEvents.actorId,
        email: members.email,
        status: shipmentEvents.status,
        count: sql<number>`count(*)`,
      })
      .from(shipmentEvents)
      .leftJoin(members, eq(members.id, shipmentEvents.actorId))
      .where(
        and(
          inArray(shipmentEvents.status, ["delivered", "attempt_failed"]),
          gte(shipmentEvents.createdAt, start),
          lt(shipmentEvents.createdAt, end),
          viewer.admin ? undefined : eq(shipmentEvents.officeId, viewer.officeId!),
        ),
      )
      .groupBy(shipmentEvents.actorId, shipmentEvents.status);
    const people = new Map(current.map((c) => [c.id, c.email]));
    for (const t of tallies) if (!people.has(t.actor)) people.set(t.actor, t.email ?? "");
    const tally = (id: string, status: string) =>
      Number(tallies.find((t) => t.actor === id && t.status === status)?.count ?? 0);
    couriers = [...people]
      .map(([id, email]) => ({ id, email, delivered: tally(id, "delivered"), failed: tally(id, "attempt_failed") }))
      .sort((a, b) => a.email.localeCompare(b.email));
  }
  return { counts, deliveredRate, codTotal, collected, couriers, showCouriers: !!(viewer.admin || staff) };
}
