import { createServerFn } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { z } from "zod";
import * as admin from "@/server/admin";
import * as cash from "@/server/cash";
import * as moves from "@/server/moves";
import * as ship from "@/server/shipments";
import * as stats from "@/server/stats";
import { isStaff, viewerFor } from "@/server/viewer";

// Every function runs behind ensureUserMiddleware: the person the Gateway
// signed in, turned into the app's own record (role and office) by viewerFor.
const v = (user: Parameters<typeof viewerFor>[0]) => viewerFor(user);

export const getMe = createServerFn().middleware([ensureUserMiddleware]).handler(async ({ context }) => {
  const viewer = await v(context.user);
  return { email: viewer.email, role: viewer.role, admin: viewer.admin, officeId: viewer.officeId };
});

// ---- Shipments
export const listShipmentsFn = createServerFn().middleware([ensureUserMiddleware])
  .validator((data: unknown) => ship.listInput.parse(data))
  .handler(async ({ data, context }) => ship.listShipments(await v(context.user), data));
export const getShipmentFn = createServerFn().middleware([ensureUserMiddleware])
  .validator((data: unknown) => z.object({ id: z.string().max(64) }).parse(data))
  .handler(async ({ data, context }) => ship.getShipment(await v(context.user), data.id));
export const createShipmentFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => ship.updateInput.shape.shipment.parse(data))
  .handler(async ({ data, context }) => ship.createShipment(await v(context.user), data));
export const updateShipmentFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => ship.updateInput.parse(data))
  .handler(async ({ data, context }) => ship.updateShipment(await v(context.user), data));
export const cancelShipmentFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => ship.idInput.parse(data))
  .handler(async ({ data, context }) => ship.cancelShipment(await v(context.user), data.id));
export const importShipmentsFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => ship.importInput.parse(data))
  .handler(async ({ data, context }) => ship.importShipments(await v(context.user), data.csv));

// ---- Moving shipments
export const listOfficesFn = createServerFn().middleware([ensureUserMiddleware]).handler(() => admin.listOffices());
export const scanFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => moves.scanInput.parse(data))
  .handler(async ({ data, context }) => moves.applyScan(await v(context.user), data));
export const dispatchFn = createServerFn().middleware([ensureUserMiddleware]).handler(async ({ context }) => {
  const viewer = await v(context.user);
  if (!isStaff(viewer)) return null;
  return { ...(await moves.dispatchList(viewer)), offices: await admin.listOffices() };
});
export const assignFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => moves.assignInput.parse(data))
  .handler(async ({ data, context }) => moves.assignCourier(await v(context.user), data));
export const runListFn = createServerFn().middleware([ensureUserMiddleware]).handler(async ({ context }) => {
  const viewer = await v(context.user);
  return viewer.role === "courier" ? moves.runList(viewer) : null;
});
export const deliveredFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => ship.idInput.parse(data))
  .handler(async ({ data, context }) => moves.markDelivered(await v(context.user), data.id));
export const attemptFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => moves.attemptInput.parse(data))
  .handler(async ({ data, context }) => moves.recordAttempt(await v(context.user), data));

// ---- Cash and statements
export const cashFn = createServerFn().middleware([ensureUserMiddleware]).handler(async ({ context }) => {
  const viewer = await v(context.user);
  return isStaff(viewer) ? cash.cashOverview(viewer) : null;
});
export const handoverFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => cash.handoverInput.parse(data))
  .handler(async ({ data, context }) => cash.recordHandover(await v(context.user), data));
export const statementsFn = createServerFn().middleware([ensureUserMiddleware]).handler(async ({ context }) => {
  const viewer = await v(context.user);
  const staff = viewer.admin || (viewer.role === "staff" && !!viewer.officeId);
  return {
    statements: await cash.listStatements(viewer),
    merchants: staff ? await cash.statementCandidates(viewer) : null,
  };
});
export const statementFn = createServerFn().middleware([ensureUserMiddleware])
  .validator((data: unknown) => z.object({ id: z.string().max(64) }).parse(data))
  .handler(async ({ data, context }) => {
    const viewer = await v(context.user);
    const found = await cash.getStatement(viewer, data.id);
    return found && { ...found, canManage: viewer.admin || (viewer.role === "staff" && !!viewer.officeId) };
  });
export const createStatementFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => z.object({ merchantId: z.string().min(1) }).strict().parse(data))
  .handler(async ({ data, context }) => cash.createStatement(await v(context.user), data.merchantId));
export const markPaidFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => ship.idInput.parse(data))
  .handler(async ({ data, context }) => cash.markPaid(await v(context.user), data.id));
export const discardStatementFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => ship.idInput.parse(data))
  .handler(async ({ data, context }) => cash.discardStatement(await v(context.user), data.id));

// ---- Admin
export const adminFn = createServerFn().middleware([ensureUserMiddleware]).handler(async ({ context }) => {
  const viewer = await v(context.user);
  if (!viewer.admin) return null;
  return {
    offices: await admin.listOffices(),
    members: await admin.listMembers(viewer),
    fees: await cash.getFees(),
  };
});
export const addOfficeFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => admin.officeInput.parse(data))
  .handler(async ({ data, context }) => admin.addOffice(await v(context.user), data));
export const setMemberFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => admin.memberInput.parse(data))
  .handler(async ({ data, context }) => admin.setMember(await v(context.user), data));
export const saveFeesFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => cash.feesInput.parse(data))
  .handler(async ({ data, context }) => cash.saveFees(await v(context.user), data));
export const saveOverrideFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => cash.overrideInput.parse(data))
  .handler(async ({ data, context }) => cash.saveOverride(await v(context.user), data));
export const removeOverrideFn = createServerFn({ method: "POST" }).middleware([ensureUserMiddleware])
  .validator((data: unknown) => z.object({ province: z.string().max(80) }).strict().parse(data))
  .handler(async ({ data, context }) => cash.removeOverride(await v(context.user), data.province));

// ---- Dashboard
export const dashboardFn = createServerFn().middleware([ensureUserMiddleware])
  .validator((data: unknown) => stats.statsInput.parse(data))
  .handler(async ({ data, context }) => stats.dashboard(await v(context.user), data));

// ---- Scan screen setup: offices and couriers, or null for anyone who isn't staff
export const scanSetupFn = createServerFn().middleware([ensureUserMiddleware]).handler(async ({ context }) => {
  const viewer = await v(context.user);
  if (!isStaff(viewer)) return null;
  const { couriers } = await moves.dispatchList(viewer);
  return { offices: await admin.listOffices(), couriers, admin: viewer.admin, officeId: viewer.officeId };
});
