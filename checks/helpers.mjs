// Shared steps for the suites: each one drives the app the way a person does.
import { expect } from "/home/user/oss-new/control/runtime/index.mjs";

export async function open(runtime, role, options) {
  const context = await runtime.context(role, options);
  return context.newPage();
}

/** Admin: add an office from the Admin page. */
export async function addOffice(page, name, province, town) {
  await page.goto("/admin");
  await page.getByTestId("office-name").fill(name);
  await page.getByTestId("office-province").fill(province);
  await page.getByTestId("office-town").fill(town);
  await page.getByTestId("office-add").click();
  await expect(page.getByTestId("office-row").filter({ hasText: name })).toBeVisible();
}

/** Admin: give a member a role and an office. */
export async function setRole(page, email, role, office) {
  await page.goto("/admin");
  const row = page.getByTestId("member-row").filter({ hasText: email });
  await row.getByTestId("member-role").selectOption(role);
  if (office) await row.getByTestId("member-office").selectOption({ label: office });
  await row.getByTestId("member-save").click();
  await expect(row.getByTestId("member-saved")).toBeVisible();
}

/** Merchant: fill the new shipment form and return the tracking number. */
export async function createShipment(page, s) {
  await page.goto("/shipments/new");
  await page.getByLabel("Recipient name").fill(s.name);
  await page.getByLabel("Phone").fill(s.phone);
  await page.getByLabel("Province").fill(s.province);
  await page.getByLabel("Town").fill(s.town);
  await page.getByLabel("Address").fill(s.address);
  await page.getByLabel("Items").fill(s.items);
  await page.getByLabel("Cash on delivery").fill(String(s.cod));
  await page.getByLabel("Delivery type").selectOption(s.type ?? "home");
  if (s.note) await page.getByLabel("Note").fill(s.note);
  await Promise.all([
    page.waitForURL(/\/shipments\/[^/]+$/),
    page.getByRole("button", { name: "Create shipment" }).click(),
  ]);
  await expect(page.getByTestId("shipment-status")).toHaveText("Created");
  const tracking = (await page.getByTestId("tracking-number").textContent()).trim();
  expect(tracking).toMatch(/^[A-Z0-9]{12,}$/);
  return tracking;
}

/** Staff or admin: scan numbers into the scan screen and apply one action. */
export async function scan(page, numbers, action, { office, courier, note } = {}) {
  await page.goto("/scan");
  await page.getByLabel("Action").selectOption(action);
  if (office) await page.getByLabel("Office").selectOption({ label: office });
  if (courier) await page.getByLabel("Courier").selectOption({ label: courier });
  if (note) await page.getByLabel("Note").fill(note);
  const input = page.getByLabel("Tracking number");
  for (const number of numbers) {
    await input.fill(number);
    await input.press("Enter");
  }
  await expect(page.getByTestId("scan-item")).toHaveCount(numbers.length);
  await page.getByTestId("scan-apply").click();
  await expect(page.getByTestId("scan-result")).toHaveCount(numbers.length);
  return page.getByTestId("scan-result");
}
