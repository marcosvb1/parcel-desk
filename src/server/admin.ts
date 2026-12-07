import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { members, offices } from "@/db/schema";
import { ROLES } from "@/shared/workflow";
import { refuse, requireAdmin, type Viewer } from "./viewer";

export const officeInput = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    province: z.string().trim().min(1, "Province is required").max(80),
    town: z.string().trim().min(1, "Town is required").max(80),
  })
  .strict();

/** Every member may read office names: they label shipments and pickers. */
export function listOffices() {
  return db.select().from(offices).orderBy(asc(offices.name));
}

export async function addOffice(viewer: Viewer, input: z.infer<typeof officeInput>) {
  requireAdmin(viewer);
  const [existing] = await db.select({ id: offices.id }).from(offices).where(eq(offices.name, input.name));
  if (existing) refuse("An office with that name exists");
  await db.insert(offices).values({ id: crypto.randomUUID(), ...input, createdAt: new Date().toISOString() });
}

export const updateOfficeInput = officeInput.extend({ id: z.string().uuid() }).strict();

export async function updateOffice(viewer: Viewer, { id, ...input }: z.infer<typeof updateOfficeInput>) {
  requireAdmin(viewer);
  await db.update(offices).set(input).where(eq(offices.id, id));
}

export async function listMembers(viewer: Viewer) {
  requireAdmin(viewer);
  return db
    .select({ id: members.id, email: members.email, role: members.role, officeId: members.officeId })
    .from(members)
    .orderBy(asc(members.email));
}

export const memberInput = z
  .object({ id: z.string().min(1), role: z.enum(ROLES), officeId: z.string().nullable() })
  .strict();

export async function setMember(viewer: Viewer, input: z.infer<typeof memberInput>) {
  requireAdmin(viewer);
  const officeId = input.role === "merchant" ? null : input.officeId;
  if (input.role !== "merchant") {
    if (!officeId) refuse("Couriers and staff need an office");
    const [office] = await db.select({ id: offices.id }).from(offices).where(eq(offices.id, officeId));
    if (!office) refuse("Pick an office");
  }
  const [row] = await db
    .update(members)
    .set({ role: input.role, officeId })
    .where(eq(members.id, input.id))
    .returning({ id: members.id });
  if (!row) refuse("No such member");
}
