// Persistence: shipments, their history, offices and fees survive a restart.
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { open, addOffice, createShipment, scan } from "./helpers.mjs";

const runtime = await startRuntime();
try {
  let admin = await open(runtime, "owner");
  await admin.goto("/");
  await addOffice(admin, "Riverside Hub", "Coastal", "Port Ellis");
  await admin.getByTestId("fee-home").fill("650");
  await admin.getByTestId("fees-save").click();
  await expect(admin.getByTestId("fees-saved")).toBeVisible();
  const tracking = await createShipment(admin, {
    name: "Rania Toumi", phone: "0699 44 55 66", province: "Coastal", town: "Port Ellis",
    address: "41 Orchard Way", items: "Glass vase", cod: 5200, type: "pickup",
  });
  const url = new URL(admin.url()).pathname;
  await scan(admin, [tracking], "picked_up");

  await runtime.restart();

  admin = await open(runtime, "owner");
  await admin.goto(url);
  await expect(admin.getByTestId("tracking-number")).toHaveText(tracking);
  await expect(admin.getByTestId("shipment-status")).toHaveText("Picked up");
  await expect(admin.getByTestId("event")).toHaveCount(2);
  await expect(admin.getByTestId("shipment-address")).toHaveText("41 Orchard Way");
  await admin.goto("/admin");
  await expect(admin.getByTestId("office-row").filter({ hasText: "Riverside Hub" })).toBeVisible();
  await expect(admin.getByTestId("fee-home")).toHaveValue("650");
  const response = await runtime.fetch(`/t/${tracking}`);
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("Picked up");
} finally {
  await runtime.close();
}
