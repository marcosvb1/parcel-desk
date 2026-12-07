import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { publicTracking } from "@/server/tracking";

// Public: the tracking pages (/t, /t/:number) are open to anyone with a number.
// It returns only what src/server/tracking.ts picks for the public.
export const publicTrackingFn = createServerFn()
  .validator((data: unknown) => z.object({ number: z.string().max(60) }).parse(data))
  .handler(({ data }) => publicTracking(data.number));
