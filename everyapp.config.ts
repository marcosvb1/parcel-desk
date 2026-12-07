import { defineEveryApp } from "@every-app/sdk";

// defineEveryApp types the manifest. The Gateway keeps it; the Worker gets
// the bindings it lists (env.DB), never the file.
export default defineEveryApp({
  id: "parcel-desk",
  name: "Parcel Desk",
  description:
    "Run a parcel delivery service: shipments and labels, office scans, courier runs, cash on delivery and merchant payouts, with public tracking.",
  icon: "/icon.svg",
  // Merchants, couriers and office staff all work in it; an admin gives each a role.
  access: "everyone",
  resources: {
    d1: ["DB"],
  },
  // Every route needs a signed-in member except the tracking pages, which
  // recipients open with a tracking number. They show status, delivery type,
  // town and dates only (src/server/tracking.ts). The built assets they load
  // are listed under publicAssets.
  public: [
    { path: "/t", methods: ["GET"] },
    { path: "/t/:number", methods: ["GET"] },
  ],
  publicAssets: ["/assets/**", "/icon.svg"],
});
