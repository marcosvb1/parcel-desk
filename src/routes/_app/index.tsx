import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/client/components/ui/native-select";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { formatAmount, formatDate } from "@/client/lib/format";
import { useMe } from "@/client/lib/useMe";
import { STATUSES, STATUS_LABELS } from "@/shared/workflow";
import { listShipmentsFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/")({
  validateSearch: z.object({ q: z.string().optional().catch(undefined), status: z.string().optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listShipmentsFn({ data: { q: deps.q ?? "", status: deps.status ?? "" } }),
  component: Shipments,
});

function Shipments() {
  const rows = Route.useLoaderData();
  const { q = "", status = "" } = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const me = useMe();
  const sends = me.admin || me.role === "merchant";
  const filtered = !!(q || status);
  const set = (next: { q?: string; status?: string }) =>
    navigate({ search: (prev) => ({ ...prev, ...next }), replace: true });

  return (
    <>
      <PageHeader
        title="Shipments"
        actions={
          sends ? (
            <>
              <Button variant="outline" render={<Link to="/shipments/import" />}>
                Import CSV
              </Button>
              <Button render={<Link to="/shipments/new" />}>New shipment</Button>
            </>
          ) : null
        }
      />
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Search shipments"
            placeholder="Tracking number, recipient or phone"
            defaultValue={q}
            onChange={(event) => set({ q: event.target.value })}
            className="max-w-sm flex-1 bg-card"
          />
          <NativeSelect aria-label="Status" value={status} onChange={(event) => set({ status: event.target.value })}>
            <NativeSelectOption value="">All statuses</NativeSelectOption>
            {STATUSES.map((s) => (
              <NativeSelectOption key={s} value={s}>
                {STATUS_LABELS[s]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        {rows.length === 0 ? (
          filtered ? (
            <EmptyState kind="filtered" title="No shipments match" />
          ) : (
            <EmptyState
              media="rows"
              title="No shipments yet"
              description={sends ? "Create one or import a CSV file and it will appear here." : undefined}
            />
          )
        ) : (
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tracking</TableHead>
                  <TableHead>Recipient</TableHead>
                  <TableHead className="hidden sm:table-cell">Town</TableHead>
                  <TableHead className="text-right">COD</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden md:table-cell">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id} data-testid="shipment-row">
                    <TableCell className="font-mono text-xs">
                      <Link to="/shipments/$id" params={{ id: row.id }} className="text-primary hover:underline">
                        {row.tracking}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div>{row.recipientName}</div>
                      <div className="text-xs text-muted-foreground">{row.phone}</div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{row.town}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatAmount(row.codAmount)}</TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {formatDate(row.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        )}
      </div>
    </>
  );
}
