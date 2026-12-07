// The app's tools for AI clients, served by the Gateway at /mcp. They call
// the same queries as the pages, with the same role and ownership rules.
import { ToolError, defineTools } from "@every-app/sdk/server";
import { z } from "zod";
import * as ship from "@/server/shipments";
import { shipmentInput } from "@/server/shipmentInput";
import { publicTracking } from "@/server/tracking";
import { Refusal, viewerFor } from "@/server/viewer";

async function guard<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof Refusal) throw new ToolError(error.message);
    throw error;
  }
}

export const tools = defineTools({
  list_shipments: {
    description:
      "List shipments the user may see, newest first. Filter by text (tracking number, recipient or phone) and status.",
    risk: "read",
    input: ship.listInput,
    handler: async (input, { user }) => ship.listShipments(await viewerFor(user), input),
  },
  get_shipment: {
    description: "One shipment with its full status history, by id.",
    risk: "read",
    input: z.object({ id: z.string() }).strict(),
    handler: async ({ id }, { user }) =>
      (await ship.getShipment(await viewerFor(user), id)) ?? raise("No shipment with that id"),
  },
  create_shipment: {
    description: "Create a shipment as the signed-in merchant. Returns its tracking number.",
    risk: "write",
    idempotent: false,
    input: shipmentInput,
    handler: (input, { user }) => guard(async () => ship.createShipment(await viewerFor(user), input)),
  },
  track: {
    description: "The public status and timeline for a tracking number.",
    risk: "read",
    input: z.object({ number: z.string() }).strict(),
    handler: async ({ number }) => (await publicTracking(number)) ?? raise("No shipment with that number"),
  },
});

function raise(message: string): never {
  throw new ToolError(message);
}
