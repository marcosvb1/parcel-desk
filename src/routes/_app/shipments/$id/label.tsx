import { Link, createFileRoute } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { NotFoundState } from "@/client/components/NotFound";
import { PageHeader } from "@/client/components/PageHeader";
import { QrCode } from "@/client/components/QrCode";
import { Button } from "@/client/components/ui/button";
import { formatAmount } from "@/client/lib/format";
import { DELIVERY_TYPES, type DeliveryType } from "@/shared/workflow";
import { getShipmentFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/shipments/$id/label")({
  loader: ({ params }) => getShipmentFn({ data: { id: params.id } }),
  component: Label,
});

function Label() {
  const found = Route.useLoaderData();
  if (!found) return <NotFoundState title="Shipment not found" />;
  const s = found.shipment;
  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="Label"
          backLink={
            <Link
              to="/shipments/$id"
              params={{ id: s.id }}
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              {s.tracking}
            </Link>
          }
          actions={
            <Button onClick={() => window.print()}>
              <Printer aria-hidden />
              Print
            </Button>
          }
        />
      </div>
      <article className="mx-auto max-w-md space-y-4 rounded-xl border-2 border-foreground bg-background p-5 text-foreground print:mx-0 print:border-foreground">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs uppercase text-muted-foreground">Tracking</div>
            <div data-testid="label-tracking" className="font-mono text-xl font-semibold tracking-wider">
              {s.tracking}
            </div>
            <div className="text-sm">{DELIVERY_TYPES[s.deliveryType as DeliveryType]}</div>
          </div>
          <QrCode value={s.tracking} className="size-28 shrink-0" testId="label-qr" />
        </div>
        <div className="border-t border-foreground pt-3" data-testid="label-recipient">
          <div className="text-xs uppercase text-muted-foreground">To</div>
          <div className="text-lg font-semibold">{s.recipientName}</div>
          <div>{s.phone}</div>
          <div>{s.address}</div>
          <div>
            {s.town}, {s.province}
          </div>
        </div>
        <div className="flex items-end justify-between gap-4 border-t border-foreground pt-3">
          <div data-testid="label-sender">
            <div className="text-xs uppercase text-muted-foreground">From</div>
            <div className="text-sm">{s.sender}</div>
          </div>
          <div className="text-right" data-testid="label-cod">
            <div className="text-xs uppercase text-muted-foreground">Collect</div>
            <div className="text-2xl font-bold tabular-nums">{formatAmount(s.codAmount)}</div>
          </div>
        </div>
        <div className="border-t border-foreground pt-3 text-sm">{s.description}</div>
      </article>
    </>
  );
}
