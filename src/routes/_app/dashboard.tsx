import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { FormField } from "@/client/components/FormField";
import { PageHeader } from "@/client/components/PageHeader";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Input } from "@/client/components/ui/input";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { formatAmount } from "@/client/lib/format";
import { STATUSES } from "@/shared/workflow";
import { dashboardFn } from "@/serverFunctions/app";

const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const isDay = (value: string | undefined) => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);

export const Route = createFileRoute("/_app/dashboard")({
  validateSearch: z.object({ from: z.string().optional().catch(undefined), to: z.string().optional().catch(undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => {
    const range = { from: isDay(deps.from) ? deps.from! : day(-29), to: isDay(deps.to) ? deps.to! : day(0) };
    return dashboardFn({ data: range }).then((stats) => ({ ...stats, range }));
  },
  component: Dashboard,
});

function Dashboard() {
  const { counts, deliveredRate, codTotal, collected, couriers, showCouriers, range } = Route.useLoaderData();
  const navigate = useNavigate({ from: "/dashboard" });
  const setRange = (next: { from?: string; to?: string }) => {
    const merged = { ...range, ...next };
    if (isDay(merged.from) && isDay(merged.to)) navigate({ search: merged, replace: true });
  };
  return (
    <>
      <PageHeader
        title="Dashboard"
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <FormField id="from" label="From">
              <Input id="from" type="date" value={range.from} onChange={(e) => setRange({ from: e.target.value })} />
            </FormField>
            <FormField id="to" label="To">
              <Input id="to" type="date" value={range.to} onChange={(e) => setRange({ to: e.target.value })} />
            </FormField>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Delivered rate" testId="delivered-rate" value={deliveredRate === null ? "—" : `${deliveredRate}%`} />
        <Metric label="Cash on delivery" testId="cod-total" value={formatAmount(codTotal)} />
        <Metric label="Collected" testId="cod-collected" value={formatAmount(collected)} />
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">By status</h2>
        <ul className="grid gap-2 sm:grid-cols-2 md:grid-cols-5">
          {STATUSES.map((status) => (
            <li key={status} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3 shadow-xs">
              <StatusBadge status={status} />
              <span data-testid={`count-${status}`} className="text-lg font-semibold tabular-nums">
                {counts[status]}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {showCouriers ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold tracking-tight">Couriers</h2>
          {couriers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No couriers yet.</p>
          ) : (
            <TableCard>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Courier</TableHead>
                    <TableHead className="text-right">Delivered</TableHead>
                    <TableHead className="text-right">Failed attempts</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {couriers.map((c) => (
                    <TableRow key={c.id} data-testid="courier-stat-row">
                      <TableCell>{c.email}</TableCell>
                      <TableCell className="text-right tabular-nums" data-testid="courier-delivered">
                        {c.delivered}
                      </TableCell>
                      <TableCell className="text-right tabular-nums" data-testid="courier-failed">
                        {c.failed}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableCard>
          )}
        </section>
      ) : null}
    </>
  );
}

function Metric({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div className="space-y-1 rounded-xl border border-border bg-card px-5 py-4 shadow-xs">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div data-testid={testId} className="text-2xl font-semibold tabular-nums">
        {value}
      </div>
    </div>
  );
}
