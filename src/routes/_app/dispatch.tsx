import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/client/components/EmptyState";
import { Refused } from "@/client/components/NotFound";
import { PageHeader } from "@/client/components/PageHeader";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Button } from "@/client/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/client/components/ui/native-select";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { messageOf } from "@/client/lib/errors";
import { assignFn, dispatchFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/dispatch")({
  loader: () => dispatchFn(),
  component: Dispatch,
});

function Dispatch() {
  const data = Route.useLoaderData();
  if (!data) return <Refused testId="staff-only" message="Only office staff can dispatch shipments" />;
  const officeName = (id: string | null) => data.offices.find((o) => o.id === id)?.name ?? "";
  return (
    <>
      <PageHeader title="Dispatch" />
      {data.rows.length === 0 ? (
        <EmptyState title="Nothing waiting for a courier" description="Shipments received at the office appear here." />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tracking</TableHead>
                <TableHead>Town</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Courier</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((row) => (
                <TableRow key={row.id} data-testid="dispatch-row">
                  <TableCell>
                    <Link to="/shipments/$id" params={{ id: row.id }} className="font-mono text-xs text-primary hover:underline">
                      {row.tracking}
                    </Link>
                    <div className="text-xs text-muted-foreground">{officeName(row.officeId)}</div>
                  </TableCell>
                  <TableCell>{row.town}</TableCell>
                  <TableCell>
                    <StatusBadge status={row.status} />
                    {row.failedAttempts > 0 ? (
                      <div className="mt-1 text-xs text-muted-foreground">{row.failedAttempts} failed</div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Assign
                      shipmentId={row.id}
                      tracking={row.tracking}
                      current={row.courierId}
                      couriers={data.couriers.filter((c) => c.officeId === row.officeId)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </>
  );
}

function Assign({
  shipmentId,
  tracking,
  current,
  couriers,
}: {
  shipmentId: string;
  tracking: string;
  current: string | null;
  couriers: { id: string; email: string }[];
}) {
  const router = useRouter();
  const [courierId, setCourierId] = useState(current ?? "");
  const [pending, setPending] = useState(false);
  if (couriers.length === 0) return <span className="text-sm text-muted-foreground">No couriers at this office</span>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect aria-label={`Courier for ${tracking}`} value={courierId} onChange={(e) => setCourierId(e.target.value)}>
        <NativeSelectOption value="">Pick a courier</NativeSelectOption>
        {couriers.map((c) => (
          <NativeSelectOption key={c.id} value={c.id}>
            {c.email}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Button
        size="sm"
        variant="outline"
        pending={pending}
        disabled={!courierId || courierId === current}
        onClick={async () => {
          setPending(true);
          try {
            await assignFn({ data: { id: shipmentId, courierId } });
            await router.invalidate();
          } catch (cause) {
            toast.error(messageOf(cause));
          } finally {
            setPending(false);
          }
        }}
      >
        {current ? "Reassign" : "Assign"}
      </Button>
    </div>
  );
}
