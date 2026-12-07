// Behavior: every frozen feature's main path, through the packaged release.
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { open, addOffice, setRole, createShipment, scan } from "./helpers.mjs";

const runtime = await startRuntime();
try {
  const admin = await open(runtime, "owner");
  const member = await open(runtime, "member");

  // Both people open the app once so it knows them.
  await member.goto("/");
  await expect(member.getByRole("heading", { level: 1, name: "Shipments" })).toBeVisible();
  await admin.goto("/");
  await runtime.assertBackLink(admin);

  // F003: offices, then fees (F004).
  await addOffice(admin, "Riverside Hub", "Coastal", "Port Ellis");
  await addOffice(admin, "Hillcrest Depot", "Highlands", "Marrow Peak");
  await admin.goto("/admin");
  await admin.getByTestId("fee-home").fill("600");
  await admin.getByTestId("fee-pickup").fill("400");
  await admin.getByTestId("fee-return").fill("250");
  await admin.getByTestId("fees-save").click();
  await expect(admin.getByTestId("fees-saved")).toBeVisible();
  await admin.getByTestId("override-province").fill("Highlands");
  await admin.getByTestId("override-home").fill("800");
  await admin.getByTestId("override-pickup").fill("500");
  await admin.getByTestId("override-add").click();
  await expect(admin.getByTestId("override-row").filter({ hasText: "Highlands" })).toContainText("800");

  // F001: the member is a merchant by default and creates a shipment.
  const first = await createShipment(member, {
    name: "Nadia Ferhat", phone: "0551 23 45 67", province: "Highlands", town: "Marrow Peak",
    address: "14 Cedar Lane, Block B", items: "Two linen cushions", cod: 4500, type: "home",
    note: "Call before noon",
  });
  await expect(member.getByTestId("payment-state")).toHaveText("Unpaid");

  // Edit while created.
  await member.getByRole("link", { name: "Edit" }).click();
  await member.getByLabel("Address").fill("16 Cedar Lane, Block B");
  await Promise.all([
    member.waitForURL(/\/shipments\/[^/]+$/),
    member.getByRole("button", { name: "Save changes" }).click(),
  ]);
  await expect(member.getByTestId("shipment-address")).toHaveText("16 Cedar Lane, Block B");

  // Label: tracking number as QR and text, recipient, COD and sender.
  const detailUrl = member.url();
  await member.goto(detailUrl + "/label");
  await expect(member.getByTestId("label-qr")).toBeVisible();
  await expect(member.getByTestId("label-tracking")).toHaveText(first);
  await expect(member.getByTestId("label-recipient")).toContainText("Nadia Ferhat");
  await expect(member.getByTestId("label-cod")).toContainText("4,500");
  await expect(member.getByTestId("label-sender")).toContainText("member@example.test");

  // A second shipment, then cancel it.
  const second = await createShipment(member, {
    name: "Karim Bensaid", phone: "0661 98 76 54", province: "Coastal", town: "Port Ellis",
    address: "3 Harbour Road", items: "Ceramic teapot", cod: 2200, type: "pickup",
  });
  await member.getByRole("button", { name: "Cancel shipment" }).click();
  await member.getByTestId("confirm-cancel").click();
  await expect(member.getByTestId("shipment-status")).toHaveText("Cancelled");
  await expect(member.getByRole("link", { name: "Edit" })).toHaveCount(0);

  // CSV import: one bad row rejects the whole file, reported by line.
  const header = "recipient_name,phone,province,town,address,description,cod_amount,delivery_type,note";
  await member.goto("/shipments/import");
  await member.getByTestId("import-file").setInputFiles({ name: "bad.csv", mimeType: "text/csv", buffer: Buffer.from(
    `${header}\nLina Saadi,0770112233,Coastal,Port Ellis,5 Mill St,Wool scarf,1800,home,\nOmar Haddad,12,Coastal,Port Ellis,9 Dock Rd,Lamp,-5,home,\n`) });
  await member.getByRole("button", { name: "Import" }).click();
  await expect(member.getByTestId("import-error").first()).toContainText("Line 3");
  await member.goto("/");
  await member.getByLabel("Search shipments").fill("Lina Saadi");
  await expect(member.getByTestId("shipment-row")).toHaveCount(0);

  await member.goto("/shipments/import");
  await member.getByTestId("import-file").setInputFiles({ name: "good.csv", mimeType: "text/csv", buffer: Buffer.from(
    `${header}\nLina Saadi,0770112233,Coastal,Port Ellis,5 Mill St,Wool scarf,1800,home,\n"Omar Haddad",0550443322,Highlands,Marrow Peak,"9 Dock Rd, Flat 2",Desk lamp,3200,pickup,Fragile\n`) });
  await member.getByRole("button", { name: "Import" }).click();
  await expect(member.getByTestId("import-done")).toContainText("2");

  // Search and status filter.
  await member.goto("/");
  await member.getByLabel("Search shipments").fill("Lina");
  await expect(member.getByTestId("shipment-row")).toHaveCount(1);
  await member.getByLabel("Search shipments").fill("");
  await member.getByLabel("Status").selectOption("cancelled");
  await expect(member.getByTestId("shipment-row")).toHaveCount(1);
  await expect(member.getByTestId("shipment-row")).toContainText(second);
  await member.getByLabel("Status").selectOption("");
  await member.getByLabel("Search shipments").fill(first);
  await expect(member.getByTestId("shipment-row")).toHaveCount(1);

  // F002: the admin moves the first shipment through offices on the scan screen.
  let results = await scan(admin, [first], "picked_up");
  await expect(results.first()).toContainText("Picked up");
  await expect(results.first()).not.toContainText("Refused");
  results = await scan(admin, [first], "at_office", { office: "Riverside Hub" });
  await expect(results.first()).toContainText("At office");
  await expect(results.first()).not.toContainText("Refused");
  // A move the workflow doesn't allow is refused with a message.
  results = await scan(admin, [first], "returned_to_merchant");
  await expect(results.first()).toContainText("can't");
  results = await scan(admin, [first], "in_transit", { office: "Hillcrest Depot" });
  await expect(results.first()).toContainText("In transit");
  await expect(results.first()).not.toContainText("Refused");
  results = await scan(admin, [first], "at_office", { office: "Hillcrest Depot" });
  await expect(results.first()).toContainText("At office");
  await expect(results.first()).not.toContainText("Refused");

  // F003: the member becomes a courier at Hillcrest; the admin dispatches to them.
  await setRole(admin, "member@example.test", "courier", "Hillcrest Depot");
  await admin.goto("/dispatch");
  const row = admin.getByTestId("dispatch-row").filter({ hasText: first });
  await row.getByLabel(`Courier for ${first}`).selectOption({ label: "member@example.test" });
  await row.getByRole("button", { name: "Assign" }).click();
  await expect(admin.getByTestId("dispatch-row").filter({ hasText: first })).toContainText("Out for delivery");

  // Courier: run list, a failed attempt, then delivery.
  await member.goto("/runs");
  await expect(member.getByTestId("run-row")).toHaveCount(1);
  await member.getByTestId("run-row").getByRole("button", { name: "Failed attempt" }).click();
  await member.getByLabel("Reason").selectOption("no_answer");
  await member.getByLabel("Attempt note").fill("Nobody at the door");
  await member.getByRole("button", { name: "Record attempt" }).click();
  await expect(member.getByTestId("run-row")).toHaveCount(0);

  await admin.goto("/dispatch");
  const again = admin.getByTestId("dispatch-row").filter({ hasText: first });
  await expect(again).toContainText("Delivery failed");
  await again.getByLabel(`Courier for ${first}`).selectOption({ label: "member@example.test" });
  await again.getByRole("button", { name: "Assign" }).click();
  await expect(admin.getByTestId("dispatch-row").filter({ hasText: first })).toContainText("Out for delivery");

  await member.goto("/runs");
  await member.getByTestId("run-row").getByRole("button", { name: "Delivered" }).click();
  await expect(member.getByTestId("collect-amount")).toContainText("4,500");
  await member.getByRole("button", { name: "Confirm delivery" }).click();
  await expect(member.getByTestId("run-row")).toHaveCount(0);
  await expect(member.getByTestId("courier-balance")).toContainText("4,500");

  // The timeline holds every step, with the reason for the failed attempt.
  await admin.goto("/");
  await admin.getByLabel("Search shipments").fill(first);
  await admin.getByTestId("shipment-row").getByRole("link").first().click();
  await expect(admin.getByTestId("shipment-status")).toHaveText("Delivered");
  await expect(admin.getByTestId("event")).toHaveCount(9);
  await expect(admin.getByTestId("event").filter({ hasText: "No answer" })).toBeVisible();
  const shipmentUrl = admin.url();

  // F004: the courier hands the cash over.
  await admin.goto("/cash");
  await expect(admin.getByTestId("courier-outstanding").filter({ hasText: "member@example.test" }).getByTestId("outstanding-amount")).toHaveText("4,500");
  await admin.getByLabel("Courier").selectOption({ label: "member@example.test" });
  await admin.getByRole("checkbox", { name: first }).click();
  await admin.getByRole("button", { name: "Record handover" }).click();
  await expect(admin.getByTestId("handover-row").first()).toContainText("4,500");
  await expect(admin.getByTestId("courier-outstanding").filter({ hasText: "member@example.test" }).getByTestId("outstanding-amount")).toHaveText("0");

  // Payout statement: 4,500 collected minus the Highlands home fee of 800.
  await admin.goto("/statements");
  await admin.getByLabel("Merchant").selectOption({ label: "member@example.test" });
  await Promise.all([
    admin.waitForURL(/\/statements\/[^/]+$/),
    admin.getByRole("button", { name: "Create statement" }).click(),
  ]);
  await expect(admin.getByTestId("statement-collected")).toContainText("4,500");
  await expect(admin.getByTestId("statement-fees")).toContainText("800");
  await expect(admin.getByTestId("statement-net")).toContainText("3,700");
  await expect(admin.getByTestId("statement-status")).toHaveText("Open");
  await admin.goto(shipmentUrl);
  await expect(admin.getByTestId("payment-state")).toHaveText("In statement");
  await admin.goBack();
  await admin.getByRole("button", { name: "Mark paid" }).click();
  await admin.getByTestId("confirm-paid").click();
  await expect(admin.getByTestId("statement-status")).toHaveText("Paid");
  // Nothing is left to put on another statement.
  await admin.goto("/statements");
  await admin.getByLabel("Merchant").selectOption({ label: "member@example.test" });
  await expect(admin.getByRole("button", { name: "Create statement" })).toBeDisabled();

  // The merchant sees their statement and the shipment's payment state.
  await setRole(admin, "member@example.test", "merchant");
  await member.goto("/statements");
  await expect(member.getByTestId("statement-row")).toHaveCount(1);
  await expect(member.getByTestId("statement-row")).toContainText("3,700");
  await member.goto(detailUrl);
  await expect(member.getByTestId("payment-state")).toHaveText("Paid");
  await expect(member.getByTestId("event").first()).toBeVisible();

  // F005: public tracking, anonymous, by page and by form.
  const anon = await open(runtime, null);
  await anon.goto("/t");
  await anon.getByLabel("Tracking number").fill(first);
  await Promise.all([anon.waitForURL(new RegExp(`/t/${first}$`)), anon.getByRole("button", { name: "Track" }).click()]);
  await expect(anon.getByTestId("public-status")).toHaveText("Delivered");
  await expect(anon.getByTestId("public-town")).toHaveText("Marrow Peak");
  await expect(anon.getByTestId("public-type")).toHaveText("Home delivery");
  await expect(anon.getByTestId("public-event")).toHaveCount(9);
  const publicText = await anon.locator("body").innerText();
  for (const hidden of ["Nadia", "0551", "Cedar", "4,500", "4500", "Nobody at the door", "member@example.test", "owner@example.test"])
    expect(publicText).not.toContain(hidden);
  const html = await (await runtime.fetch(`/t/${first}`)).text();
  for (const hidden of ["Nadia", "Cedar Lane", "Nobody at the door", "member@example.test"]) expect(html).not.toContain(hidden);
  await anon.goto("/t/ZZZZZZZZZZZZZZ");
  await expect(anon.getByTestId("public-not-found")).toBeVisible();
  const notFound = await runtime.fetch("/t/ZZZZZZZZZZZZZZ");
  expect(notFound.status).toBe(404);

  // F006: dashboard counts for the admin, scoped counts for the merchant.
  await admin.goto("/dashboard");
  await expect(admin.getByTestId("count-delivered")).toHaveText("1");
  await expect(admin.getByTestId("count-cancelled")).toHaveText("1");
  await expect(admin.getByTestId("count-created")).toHaveText("2");
  await expect(admin.getByTestId("delivered-rate")).toHaveText("100%");
  await expect(admin.getByTestId("cod-collected")).toContainText("4,500");
  const courierRow = admin.getByTestId("courier-stat-row").filter({ hasText: "member@example.test" });
  await expect(courierRow.getByTestId("courier-delivered")).toHaveText("1");
  await expect(courierRow.getByTestId("courier-failed")).toHaveText("1");
  await member.goto("/dashboard");
  await expect(member.getByTestId("count-delivered")).toHaveText("1");
  await expect(member.getByTestId("courier-stat-row")).toHaveCount(0);
  // A date range that ends before today shows nothing.
  await member.getByLabel("From").fill("2001-01-01");
  await member.getByLabel("To").fill("2001-01-31");
  await expect(member.getByTestId("count-delivered")).toHaveText("0");

  // Phone-sized smoke: the courier's run list and the shipments list fit a phone.
  const phone = await open(runtime, "member", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.goto("/");
  await expect(phone.getByRole("heading", { level: 1, name: "Shipments" })).toBeVisible();
  await expect(phone.getByTestId("shipment-row").first()).toBeVisible();
  const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  // The picture: the admin's shipments list with real work on it.
  await admin.goto("/");
  await expect(admin.getByTestId("shipment-row")).toHaveCount(4);
  await runtime.screenshot(admin);
} finally {
  await runtime.close();
}
