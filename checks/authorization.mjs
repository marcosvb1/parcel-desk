// Authorization: the perimeter, public exposure, ownership, roles and admin-only actions.
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { open, addOffice, setRole, createShipment, scan } from "./helpers.mjs";

/** Click, and keep the server-function call it makes so it can be replayed as someone else. */
async function capture(page, click) {
  const [request] = await Promise.all([
    page.waitForRequest((r) => r.url().includes("/_serverFn/") && r.method() === "POST"),
    click(),
  ]);
  const url = new URL(request.url());
  const headers = Object.fromEntries(
    Object.entries(await request.allHeaders()).filter(([name]) => !/^(cookie|host|content-length|origin|referer|:)/i.test(name)),
  );
  return { path: url.pathname + url.search, headers, body: request.postData() ?? "" };
}

async function replay(runtime, role, call, transform = (body) => body) {
  return runtime.fetch(call.path, { role, method: "POST", headers: call.headers, body: transform(call.body) });
}

const runtime = await startRuntime();
try {
  // Anonymous and outsider are refused on private pages; the members get in.
  await runtime.assertPrivateAccess(["/", "/dashboard", "/statements", "/shipments/new", "/admin"]);
  for (const path of ["/scan", "/dispatch", "/cash", "/runs", "/shipments/import"]) {
    expect((await runtime.fetch(path)).status, `anonymous ${path}`).not.toBe(200);
    expect((await runtime.fetch(path, { role: "outsider" })).status, `outsider ${path}`).not.toBe(200);
  }

  // The app has no sign-in of its own.
  for (const path of ["/login", "/signin", "/sign-in", "/signup", "/register", "/logout"]) {
    const response = await runtime.fetch(path, { role: "member" });
    expect(response.status, path).toBe(404);
    expect(await response.text()).not.toMatch(/type=["']?password/i);
  }

  const admin = await open(runtime, "owner");
  const member = await open(runtime, "member");
  await member.goto("/");
  await admin.goto("/");

  // The owner, an admin, sends a shipment of their own.
  const theirs = await createShipment(admin, {
    name: "Salima Ouali", phone: "0555 10 20 30", province: "Coastal", town: "Port Ellis",
    address: "22 Lighthouse Row", items: "Wall clock", cod: 3100,
  });
  const theirsUrl = new URL(admin.url()).pathname;

  // Another merchant can't find, open, edit, label or cancel it.
  await member.goto("/");
  await member.getByLabel("Search shipments").fill(theirs);
  await expect(member.getByTestId("shipment-row")).toHaveCount(0);
  for (const suffix of ["", "/edit", "/label"]) {
    await member.goto(theirsUrl + suffix);
    await expect(member.getByTestId("not-found")).toBeVisible();
    await expect(member.locator("body")).not.toContainText("Salima");
  }

  // Replaying the member's own edit and cancel against the owner's shipment changes nothing.
  const mine = await createShipment(member, {
    name: "Yacine Amrani", phone: "0770 11 22 33", province: "Coastal", town: "Port Ellis",
    address: "8 Quay Street", items: "Book set", cod: 1500,
  });
  const mineId = new URL(member.url()).pathname.split("/").pop();
  const theirsId = theirsUrl.split("/").pop();
  await member.getByRole("link", { name: "Edit" }).click();
  await member.getByLabel("Address").fill("Changed by someone else");
  const edit = await capture(member, () => member.getByRole("button", { name: "Save changes" }).click());
  await member.waitForURL(/\/shipments\/[^/]+$/);
  await replay(runtime, "member", edit, (body) => body.replaceAll(mineId, theirsId));
  await createShipment(member, {
    name: "Ines Larbi", phone: "0771 22 33 44", province: "Coastal", town: "Port Ellis",
    address: "2 Pier Lane", items: "Tea set", cod: 900,
  });
  const spareId = new URL(member.url()).pathname.split("/").pop();
  await member.getByRole("button", { name: "Cancel shipment" }).click();
  const cancel = await capture(member, () => member.getByTestId("confirm-cancel").click());
  await expect(member.getByTestId("shipment-status")).toHaveText("Cancelled");
  await replay(runtime, "member", cancel, (body) => body.replaceAll(spareId, theirsId));
  await admin.goto(theirsUrl);
  await expect(admin.getByTestId("shipment-status")).toHaveText("Created");
  await expect(admin.getByTestId("shipment-address")).toHaveText("22 Lighthouse Row");

  // Admin-only: a merchant sees no admin screens, and the admin's own call replayed as them is refused.
  await member.goto("/admin");
  await expect(member.getByTestId("admin-only")).toBeVisible();
  await expect(member.getByTestId("office-name")).toHaveCount(0);
  await admin.goto("/admin");
  await admin.getByTestId("office-name").fill("Westgate Office");
  await admin.getByTestId("office-province").fill("Coastal");
  await admin.getByTestId("office-town").fill("Port Ellis");
  const addOfficeCall = await capture(admin, () => admin.getByTestId("office-add").click());
  await expect(admin.getByTestId("office-row")).toHaveCount(1);
  await replay(runtime, "member", addOfficeCall, (body) => body.replaceAll("Westgate Office", "Rogue Office"));
  await admin.getByTestId("fee-home").fill("700");
  const feesCall = await capture(admin, () => admin.getByTestId("fees-save").click());
  await replay(runtime, "member", feesCall, (body) => body.replaceAll("700", "1"));
  await admin.reload();
  await expect(admin.getByTestId("office-row")).toHaveCount(1);
  await expect(admin.getByTestId("fee-home")).toHaveValue("700");

  // A merchant can't move shipments or record cash.
  for (const path of ["/scan", "/dispatch", "/cash"]) {
    await member.goto(path);
    await expect(member.getByTestId("staff-only")).toBeVisible();
  }
  const scanCall = await capture(admin, async () => {
    await admin.goto("/scan");
    await admin.getByLabel("Action").selectOption("picked_up");
    await admin.getByLabel("Tracking number").fill(mine);
    await admin.getByLabel("Tracking number").press("Enter");
    await admin.getByTestId("scan-apply").click();
  });
  await expect(admin.getByTestId("scan-result")).toContainText("Picked up");
  await expect(admin.getByTestId("scan-result")).not.toContainText("Refused");
  // The merchant replays a move from picked up to at office; it is refused.
  await scan(admin, [mine], "at_office", { office: "Westgate Office" });
  await addOffice(admin, "Eastfield Office", "Plains", "Dunmore");
  await setRole(admin, "member@example.test", "merchant");
  const refused = await replay(runtime, "member", scanCall, (body) => body.replaceAll("picked_up", "returning"));
  expect(await refused.text()).toContain("Only office staff");
  await admin.goto(theirsUrl.replace(theirsId, mineId));
  await expect(admin.getByTestId("shipment-status")).toHaveText("At office");

  // Staff see their own office's shipments only.
  await setRole(admin, "member@example.test", "staff", "Eastfield Office");
  await member.goto(theirsUrl.replace(theirsId, mineId));
  await expect(member.getByTestId("not-found")).toBeVisible();

  // A courier sees only what is assigned to them.
  await setRole(admin, "member@example.test", "courier", "Westgate Office");
  await member.goto(theirsUrl);
  await expect(member.getByTestId("not-found")).toBeVisible();
  await member.goto("/runs");
  await expect(member.getByTestId("run-row")).toHaveCount(0);
  await member.goto("/admin");
  await expect(member.getByTestId("admin-only")).toBeVisible();

  // Public tracking shows status only: none of the private fields, for anyone.
  for (const role of [undefined, "outsider"]) {
    const response = await runtime.fetch(`/t/${theirs}`, { role });
    expect(response.status).toBe(200);
    const html = await response.text();
    for (const hidden of ["Salima", "0555", "Lighthouse", "3100", "3,100", "Wall clock", "owner@example.test"])
      expect(html, `${role ?? "anonymous"} sees ${hidden}`).not.toContain(hidden);
  }
  const anon = await open(runtime, null);
  await anon.goto(`/t/${theirs}`);
  await expect(anon.getByTestId("public-status")).toHaveText("Created");
  await expect(anon.getByRole("link", { name: "All apps" })).toHaveCount(0);
} finally {
  await runtime.close();
}
