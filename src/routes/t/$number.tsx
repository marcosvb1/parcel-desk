import { createFileRoute, notFound } from "@tanstack/react-router";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { TrackForm } from "@/client/components/TrackForm";
import { Badge } from "@/client/components/ui/badge";
import { formatDateTime } from "@/client/lib/format";
import { publicTrackingFn } from "@/serverFunctions/tracking";

// Public (everyapp.config.ts): status, delivery type, town and dated steps only.
export const Route = createFileRoute("/t/$number")({
  loader: async ({ params }) => {
    const found = await publicTrackingFn({ data: { number: params.number } });
    if (!found) throw notFound();
    return found;
  },
  head: ({ params }) => ({ meta: [{ title: `Shipment ${params.number}` }] }),
  component: Tracking,
  notFoundComponent: Unknown,
});

function Tracking() {
  const t = Route.useLoaderData();
  return (
    <AppShell>
      <PageHeader
        title={<span className="font-mono">{t.tracking}</span>}
        description={
          <div className="flex flex-wrap items-center gap-2">
            <Badge data-testid="public-status">{t.status}</Badge>
            <span data-testid="public-type">{t.deliveryType}</span>
            <span aria-hidden>·</span>
            <span data-testid="public-town">{t.town}</span>
          </div>
        }
      />
      <ol className="divide-y divide-border rounded-xl border border-border bg-card shadow-xs">
        {[...t.events].reverse().map((event, index) => (
          <li key={`${event.at}-${index}`} data-testid="public-event" className="flex flex-wrap gap-x-6 gap-y-1 px-5 py-3 text-sm">
            <span className="w-40 shrink-0 text-muted-foreground tabular-nums">{formatDateTime(event.at)}</span>
            <span className={index === 0 ? "font-medium" : undefined}>{event.label}</span>
          </li>
        ))}
      </ol>
      <TrackForm />
    </AppShell>
  );
}

function Unknown() {
  return (
    <AppShell>
      <PageHeader title="Track a shipment" />
      <div data-testid="public-not-found">
        <EmptyState kind="filtered" title="No shipment with that number" description="Check the number on the label and try again." />
      </div>
      <TrackForm />
    </AppShell>
  );
}
