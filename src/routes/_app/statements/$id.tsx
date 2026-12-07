import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { NotFoundState } from "@/client/components/NotFound";
import { PageHeader } from "@/client/components/PageHeader";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { messageOf } from "@/client/lib/errors";
import { formatAmount, formatDate } from "@/client/lib/format";
import { discardStatementFn, markPaidFn, statementFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/statements/$id")({
  loader: ({ params }) => statementFn({ data: { id: params.id } }),
  component: StatementPage,
});

function StatementPage() {
  const found = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState<"paid" | "discard" | null>(null);
  const [pending, setPending] = useState(false);
  if (!found) return <NotFoundState title="Statement not found" />;
  const { statement: s, lines, canManage } = found;
  const open = s.status === "open";

  async function act(work: () => Promise<unknown>, after: () => Promise<unknown>) {
    setPending(true);
    try {
      await work();
      await after();
    } catch (cause) {
      toast.error(messageOf(cause));
    } finally {
      setPending(false);
      setConfirm(null);
    }
  }

  return (
    <>
      <PageHeader
        title={`Statement for ${s.merchant ?? ""}`}
        backLink={
          <Link to="/statements" className="text-sm text-muted-foreground hover:text-foreground print:hidden">
            Statements
          </Link>
        }
        description={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={open ? "outline" : "success"} data-testid="statement-status">
              {open ? "Open" : "Paid"}
            </Badge>
            <span>
              Created {formatDate(s.createdAt)}
              {s.paidAt ? `, paid ${formatDate(s.paidAt)}` : ""}
            </span>
          </div>
        }
        actions={
          <div className="flex gap-2 print:hidden">
            <Button variant="outline" onClick={() => window.print()}>
              <Printer aria-hidden />
              Print
            </Button>
            {canManage && open ? (
              <>
                <Button variant="outline" onClick={() => setConfirm("discard")}>
                  Discard
                </Button>
                <Button onClick={() => setConfirm("paid")}>Mark paid</Button>
              </>
            ) : null}
          </div>
        }
      />

      <dl className="grid gap-4 rounded-xl border border-border bg-card p-5 text-sm shadow-xs sm:grid-cols-4">
        <Total term="Collected" testId="statement-collected" value={s.collected} />
        <Total term="Delivery fees" testId="statement-fees" value={s.fees} />
        <Total term="Return fees" testId="statement-return-fees" value={s.returnFees} />
        <Total term="Net due" testId="statement-net" value={s.net} strong />
      </dl>

      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tracking</TableHead>
              <TableHead>Recipient</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Collected</TableHead>
              <TableHead className="text-right">Fee</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell className="font-mono text-xs">{line.tracking}</TableCell>
                <TableCell>
                  {line.recipientName}
                  <div className="text-xs text-muted-foreground">{line.town}</div>
                </TableCell>
                <TableCell>
                  <StatusBadge status={line.status} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatAmount(line.collected ?? 0)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatAmount(line.fee ?? 0)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>

      {confirm === "paid" ? (
        <ConfirmDialog
          title={`Mark ${formatAmount(s.net)} as paid?`}
          confirmLabel="Mark paid"
          confirmTestId="confirm-paid"
          pending={pending}
          onClose={() => setConfirm(null)}
          onConfirm={() => act(() => markPaidFn({ data: { id: s.id } }), () => router.invalidate())}
        >
          A paid statement can't be changed or discarded.
        </ConfirmDialog>
      ) : null}
      {confirm === "discard" ? (
        <ConfirmDialog
          title="Discard this statement?"
          confirmLabel="Discard"
          destructive
          pending={pending}
          onClose={() => setConfirm(null)}
          onConfirm={() =>
            act(() => discardStatementFn({ data: { id: s.id } }), () => navigate({ to: "/statements" }))
          }
        >
          Its shipments become available for a new statement.
        </ConfirmDialog>
      ) : null}
    </>
  );
}

function Total({ term, value, testId, strong }: { term: string; value: number; testId: string; strong?: boolean }): ReactNode {
  return (
    <div className="space-y-0.5">
      <dt className="text-muted-foreground">{term}</dt>
      <dd data-testid={testId} className={strong ? "text-xl font-semibold tabular-nums" : "text-xl tabular-nums"}>
        {formatAmount(value)}
      </dd>
    </div>
  );
}
