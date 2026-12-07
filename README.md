# Parcel Desk

Parcel Desk runs a parcel delivery service. Merchants send shipments, office staff scan them from office to office, couriers deliver them and collect the cash, and recipients follow their parcel on a public tracking page.

Inspired by https://ecotrack.dz

Built with [oss.new](https://oss.new) for [EveryApp](https://github.com/every-app/every-app).

## Features

- Create shipments, import them from a CSV file, print a QR label, search and filter them.
- Move shipments through pickup, offices, transit, delivery and return, by scanning, with a full history.
- Manage offices and roles, dispatch shipments to couriers, and work a courier's run list.
- Track cash collected by couriers, record handovers and pay merchants with printable statements.
- Let anyone with a tracking number follow its status at `/t/<number>`.
- See counts, delivered rate, cash totals and courier results for a date range.

Left out: accounts and sign-in, which your Gateway handles; native mobile apps; SMS and email alerts; partner networks; a merchant API and store plugins; stock and pickup scheduling; sorting centres; plans and branding.

## Setup

```sh
pnpm install
pnpm dev                # run locally behind the dev Gateway
pnpm test               # unit tests
pnpm run deploy         # deploy to your Cloudflare account behind your Gateway
```

There are no secrets or settings to fill in: the database is a D1 binding and the Gateway signs people in. After the first deploy, an owner or admin opens Admin to add offices, set delivery fees and give members their roles. Everyone else starts as a merchant.

The packaged-release checks in `checks/` run against a built release with the oss.new runtime (`behavior.mjs`, `authorization.mjs`, `persistence.mjs`).

## Limitations

- People appear in Admin only after they first open the app.
- Amounts are whole numbers with no currency symbol.
- Labels carry a QR code, not a 1D barcode; scanners must read QR codes.
- `/t` and `/t/<number>` are public: anyone with a tracking number sees its status, town and dates.
- Real deployment and a real Gateway were not exercised here; only the local packaged-release checks were.
