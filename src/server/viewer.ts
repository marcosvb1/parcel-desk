import { isAdmin, type EveryAppUser } from "@every-app/sdk/server";
import { and, eq, isNull, ne, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { members, shipments } from "@/db/schema";
import type { Role } from "@/shared/workflow";

export interface Viewer {
  id: string;
  email: string;
  role: Role;
  officeId: string | null;
  admin: boolean;
}

/** A message the person sees; anything else is an internal error. */
export class Refusal extends Error {}

export function refuse(message: string): never {
  throw new Refusal(message);
}

/** The app's record of the signed-in person, made the first time they open the app. */
export async function viewerFor(user: EveryAppUser): Promise<Viewer> {
  let [row] = await db.select().from(members).where(eq(members.id, user.id));
  if (!row) {
    [row] = await db
      .insert(members)
      .values({ id: user.id, email: user.email })
      .onConflictDoNothing()
      .returning();
    row ??= (await db.select().from(members).where(eq(members.id, user.id)))[0];
  } else if (row.email !== user.email) {
    await db.update(members).set({ email: user.email }).where(eq(members.id, user.id));
    row = { ...row, email: user.email };
  }
  return {
    id: user.id,
    email: user.email,
    role: row!.role as Role,
    officeId: row!.officeId,
    admin: isAdmin(user),
  };
}

export function requireAdmin(viewer: Viewer): void {
  if (!viewer.admin) refuse("Admins only");
}

/** Staff with an office, or an admin. */
export function requireStaff(viewer: Viewer): void {
  if (viewer.admin) return;
  if (viewer.role !== "staff") refuse("Only office staff can do this");
  if (!viewer.officeId) refuse("Ask an admin to attach you to an office first");
}

export function isStaff(viewer: Viewer): boolean {
  return viewer.admin || (viewer.role === "staff" && viewer.officeId !== null);
}

/** Which shipments this person may see, as a condition on `shipments`. */
export function visibleShipments(viewer: Viewer): SQL | undefined {
  if (viewer.admin) return undefined;
  switch (viewer.role) {
    case "merchant":
      return eq(shipments.merchantId, viewer.id);
    case "courier":
      return eq(shipments.courierId, viewer.id);
    case "staff":
      if (!viewer.officeId) return eq(shipments.id, "");
      return or(
        eq(shipments.officeId, viewer.officeId),
        eq(shipments.destOfficeId, viewer.officeId),
        and(isNull(shipments.officeId), ne(shipments.status, "cancelled")),
      );
  }
}
