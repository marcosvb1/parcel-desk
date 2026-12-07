import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AppShell } from "@/client/components/AppShell";
import { PageHeader } from "@/client/components/PageHeader";
import { TrackForm } from "@/client/components/TrackForm";

// Public (everyapp.config.ts): anyone with a tracking number. A plain GET
// form, so it works without the app's private server functions.
export const Route = createFileRoute("/t/")({
  validateSearch: z.object({ n: z.string().optional().catch(undefined) }),
  beforeLoad: ({ search }) => {
    const number = search.n?.trim().toUpperCase();
    if (number) throw redirect({ to: "/t/$number", params: { number } });
  },
  head: () => ({ meta: [{ title: "Track a shipment" }] }),
  component: Track,
});

function Track() {
  return (
    <AppShell>
      <PageHeader title="Track a shipment" />
      <TrackForm />
    </AppShell>
  );
}
