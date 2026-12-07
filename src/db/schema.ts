import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const timestamp = (name: string) =>
  text(name)
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

/** Offices and stations where shipments are received, sorted and dispatched. */
export const offices = sqliteTable("offices", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  province: text("province").notNull(),
  town: text("town").notNull(),
  createdAt: timestamp("created_at"),
});

/** One row per Gateway user (`user.id`), made the first time they open the app. */
export const members = sqliteTable("members", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  // merchant | courier | staff. Admin comes from the Gateway (isAdmin).
  role: text("role").notNull().default("merchant"),
  officeId: text("office_id"),
  createdAt: timestamp("created_at"),
});

export const shipments = sqliteTable(
  "shipments",
  {
    id: text("id").primaryKey(),
    tracking: text("tracking").notNull().unique(),
    merchantId: text("merchant_id").notNull(),
    recipientName: text("recipient_name").notNull(),
    phone: text("phone").notNull(),
    province: text("province").notNull(),
    town: text("town").notNull(),
    address: text("address").notNull(),
    description: text("description").notNull(),
    codAmount: integer("cod_amount").notNull(),
    deliveryType: text("delivery_type").notNull(), // home | pickup
    note: text("note").notNull().default(""),
    status: text("status").notNull().default("created"),
    officeId: text("office_id"),
    destOfficeId: text("dest_office_id"),
    courierId: text("courier_id"),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    collectedAmount: integer("collected_amount"),
    collectedBy: text("collected_by"),
    deliveredAt: text("delivered_at"),
    handoverId: text("handover_id"),
    statementId: text("statement_id"),
    feeAmount: integer("fee_amount"),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at"),
  },
  (t) => [
    index("shipments_merchant").on(t.merchantId),
    index("shipments_office").on(t.officeId),
    index("shipments_courier").on(t.courierId),
    index("shipments_status").on(t.status),
  ],
);

/** The immutable history of a shipment: nothing updates or deletes these rows. */
export const shipmentEvents = sqliteTable(
  "shipment_events",
  {
    id: text("id").primaryKey(),
    shipmentId: text("shipment_id").notNull(),
    seq: integer("seq").notNull(),
    status: text("status").notNull(),
    officeId: text("office_id"),
    actorId: text("actor_id").notNull(),
    reason: text("reason"),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at"),
  },
  (t) => [index("events_shipment").on(t.shipmentId, t.seq)],
);

/** Cash a courier handed to an office for delivered shipments. */
export const handovers = sqliteTable("handovers", {
  id: text("id").primaryKey(),
  courierId: text("courier_id").notNull(),
  recordedBy: text("recorded_by").notNull(),
  officeId: text("office_id"),
  total: integer("total").notNull(),
  count: integer("count").notNull(),
  createdAt: timestamp("created_at"),
});

/** What a merchant is owed for a set of closed shipments. */
export const statements = sqliteTable("statements", {
  id: text("id").primaryKey(),
  merchantId: text("merchant_id").notNull(),
  createdBy: text("created_by").notNull(),
  status: text("status").notNull().default("open"), // open | paid
  collected: integer("collected").notNull(),
  fees: integer("fees").notNull(),
  returnFees: integer("return_fees").notNull(),
  net: integer("net").notNull(),
  count: integer("count").notNull(),
  createdAt: timestamp("created_at"),
  paidAt: text("paid_at"),
});

/** Delivery fees: one row with province "" for the defaults, one per province override. */
export const fees = sqliteTable("fees", {
  province: text("province").primaryKey(),
  home: integer("home").notNull(),
  pickup: integer("pickup").notNull(),
  returnFee: integer("return_fee").notNull().default(0),
});
