import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { EmptyState } from "@/client/components/EmptyState";
import { FormField } from "@/client/components/FormField";
import { Refused } from "@/client/components/NotFound";
import { PageHeader } from "@/client/components/PageHeader";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Checkbox } from "@/client/components/ui/checkbox";
import { NativeSelect, NativeSelectOption } from "@/client/components/ui/native-select";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { messageOf } from "@/client/lib/errors";
import { formatAmount, formatDate, formatDateTime } from "@/client/lib/format";
import { cashFn, handoverFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/cash")({
  loader: () => cashFn(),
  component: Cash,
});

function Cash() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const [courierId, setCourierId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!data) return <Refused testId="staff-only" message="Only office staff can record cash" />;

  const held = data.held.filter((row) => row.courierId === courierId);
  const total = held.filter((row) => picked.includes(row.id)).reduce((sum, row) => sum + (row.amount ?? 0), 0);

  async function record() {
    setPending(true);
    setError(null);
    try {
      await handoverFn({ data: { courierId, shipmentIds: picked } });
      setPicked([]);
      await router.invalidate();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <PageHeader title="Courier cash" />

      <section className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">Held by couriers</h2>
        {data.couriers.length === 0 ? (
          <EmptyState title="No couriers yet" description="An admin gives members the courier role on the Admin page." />
        ) : (
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Courier</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.couriers.map((c) => (
                  <TableRow key={c.id} data-testid="courier-outstanding">
                    <TableCell>{c.email}</TableCell>
                    <TableCell className="text-right tabular-nums" data-testid="outstanding-amount">
                      {formatAmount(c.outstanding)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">Record a handover</h2>
        <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <FormField id="handover-courier" label="Courier">
            <NativeSelect
              id="handover-courier"
              value={courierId}
              onChange={(e) => {
                setCourierId(e.target.value);
                setPicked([]);
              }}
            >
              <NativeSelectOption value="">Pick a courier</NativeSelectOption>
              {data.couriers.map((c) => (
                <NativeSelectOption key={c.id} value={c.id}>
                  {c.email}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
          {courierId && held.length === 0 ? (
            <p className="text-sm text-muted-foreground">This courier holds no cash.</p>
          ) : null}
          {held.length > 0 ? (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {held.map((row) => (
                <li key={row.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                  <Checkbox
                    aria-label={row.tracking}
                    checked={picked.includes(row.id)}
                    onCheckedChange={(on) =>
                      setPicked((list) => (on ? [...list, row.id] : list.filter((id) => id !== row.id)))
                    }
                  />
                  <span className="font-mono text-xs">{row.tracking}</span>
                  <span className="min-w-0 flex-1 truncate">{row.recipientName}</span>
                  <span className="text-muted-foreground">{row.deliveredAt ? formatDate(row.deliveredAt) : ""}</span>
                  <span className="tabular-nums">{formatAmount(row.amount ?? 0)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          {held.length > 0 ? (
            <Button pending={pending} disabled={picked.length === 0} onClick={record}>
              Record handover{picked.length > 0 ? ` of ${formatAmount(total)}` : ""}
            </Button>
          ) : null}
        </div>
      </section>

      {data.recent.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold tracking-tight">Recent handovers</h2>
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Courier</TableHead>
                  <TableHead className="text-right">Shipments</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recent.map((h) => (
                  <TableRow key={h.id} data-testid="handover-row">
                    <TableCell>{formatDateTime(h.createdAt)}</TableCell>
                    <TableCell>{h.courier}</TableCell>
                    <TableCell className="text-right tabular-nums">{h.count}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatAmount(h.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        </section>
      ) : null}
    </>
  );
}
