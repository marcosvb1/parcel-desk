import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { shipmentEvents, shipments } from "@/db/schema";
import { DELIVERY_TYPES, PUBLIC_LABELS, isStatus, type DeliveryType } from "@/shared/workflow";

/**
 * What anyone holding a tracking number may see: status, delivery type,
 * destination town and dated steps. Never names, phone, address, amounts,
 * notes, offices or who did what.
 */
export async function publicTracking(number: string) {
  const tracking = number.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,40}$/.test(tracking)) return null;
  const [row] = await db
    .select({ id: shipments.id, status: shipments.status, town: shipments.town, deliveryType: shipments.deliveryType })
    .from(shipments)
    .where(eq(shipments.tracking, tracking));
  if (!row || !isStatus(row.status)) return null;
  const events = await db
    .select({ status: shipmentEvents.status, createdAt: shipmentEvents.createdAt })
    .from(shipmentEvents)
    .where(eq(shipmentEvents.shipmentId, row.id))
    .orderBy(asc(shipmentEvents.seq));
  return {
    tracking,
    status: PUBLIC_LABELS[row.status],
    town: row.town,
    deliveryType: DELIVERY_TYPES[row.deliveryType as DeliveryType] ?? "",
    events: events.map((e) => ({ label: isStatus(e.status) ? PUBLIC_LABELS[e.status] : "", at: e.createdAt })),
  };
}
