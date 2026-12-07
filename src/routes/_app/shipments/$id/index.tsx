import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { NotFoundState } from "@/client/components/NotFound";
import { PageHeader } from "@/client/components/PageHeader";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { messageOf } from "@/client/lib/errors";
import { formatAmount, formatDateTime } from "@/client/lib/format";
import { DELIVERY_TYPES, FAILURE_REASONS, PAYMENT_LABELS, type DeliveryType } from "@/shared/workflow";
import { cancelShipmentFn, getShipmentFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/shipments/$id/")({
  loader: ({ params }) => getShipmentFn({ data: { id: params.id } }),
  component: ShipmentPage,
});

function ShipmentPage() {
  const found = Route.useLoaderData();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  if (!found) return <NotFoundState title="Shipment not found" />;
  const { shipment: s, events } = found;

  async function cancel() {
    setPending(true);
    try {
      await cancelShipmentFn({ data: { id: s.id } });
      await router.invalidate();
    } catch (cause) {
      toast.error(messageOf(cause));
    } finally {
      setPending(false);
      setConfirming(false);
    }
  }

  return (
    <>
      <PageHeader
        title={<span data-testid="tracking-number" className="font-mono">{s.tracking}</span>}
        description={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={s.status} testId="shipment-status" />
            <Badge variant="outline" data-testid="payment-state">
              {PAYMENT_LABELS[s.payment]}
            </Badge>
          </div>
        }
        actions={
          <>
            <Button variant="outline" render={<Link to="/shipments/$id/label" params={{ id: s.id }} />}>
              Label
            </Button>
            {s.editable ? (
              <>
                <Button variant="outline" render={<Link to="/shipments/$id/edit" params={{ id: s.id }} />}>
                  Edit
                </Button>
                <Button variant="destructive" onClick={() => setConfirming(true)}>
                  Cancel shipment
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <dl className="grid gap-x-6 gap-y-4 rounded-xl border border-border bg-card p-5 text-sm shadow-xs sm:grid-cols-2">
        <Item term="Recipient">{s.recipientName}</Item>
        <Item term="Phone">{s.phone}</Item>
        <Item term="Address">
          <span data-testid="shipment-address">{s.address}</span>
        </Item>
        <Item term="Town">
          {s.town}, {s.province}
        </Item>
        <Item term="Items">{s.description}</Item>
        <Item term="Cash on delivery">{formatAmount(s.codAmount)}</Item>
        <Item term="Delivery type">{DELIVERY_TYPES[s.deliveryType as DeliveryType]}</Item>
        <Item term="Sender">{s.sender}</Item>
        {s.office ? <Item term="Office">{s.office}</Item> : null}
        {s.destOffice ? <Item term="Going to">{s.destOffice}</Item> : null}
        {s.courier ? <Item term="Courier">{s.courier}</Item> : null}
        {s.failedAttempts > 0 ? <Item term="Failed attempts">{s.failedAttempts}</Item> : null}
        {s.note ? <Item term="Note">{s.note}</Item> : null}
      </dl>

      <section className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">History</h2>
        <ol className="divide-y divide-border rounded-xl border border-border bg-card shadow-xs">
          {events.map((event) => (
            <li key={event.id} data-testid="event" className="flex flex-wrap items-start gap-x-4 gap-y-1 px-5 py-3 text-sm">
              <div className="w-36 shrink-0 text-muted-foreground tabular-nums">{formatDateTime(event.createdAt)}</div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={event.status} />
                  {event.office ? <span className="text-muted-foreground">{event.office}</span> : null}
                </div>
                {event.reason ? (
                  <div>{FAILURE_REASONS[event.reason as keyof typeof FAILURE_REASONS] ?? event.reason}</div>
                ) : null}
                {event.note ? <div className="text-muted-foreground">{event.note}</div> : null}
              </div>
              <div className="text-xs text-muted-foreground">{event.actor}</div>
            </li>
          ))}
        </ol>
      </section>

      {confirming ? (
        <ConfirmDialog
          title="Cancel this shipment?"
          confirmLabel="Cancel shipment"
          confirmTestId="confirm-cancel"
          destructive
          pending={pending}
          onConfirm={cancel}
          onClose={() => setConfirming(false)}
        >
          It can't be sent once cancelled.
        </ConfirmDialog>
      ) : null}
    </>
  );
}

function Item({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-muted-foreground">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}
