import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Phone } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/client/components/EmptyState";
import { FormField } from "@/client/components/FormField";
import { Refused } from "@/client/components/NotFound";
import { PageHeader } from "@/client/components/PageHeader";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { NativeSelect, NativeSelectOption } from "@/client/components/ui/native-select";
import { Textarea } from "@/client/components/ui/textarea";
import { messageOf } from "@/client/lib/errors";
import { formatAmount } from "@/client/lib/format";
import { FAILURE_REASONS, MAX_ATTEMPTS, type FailureReason } from "@/shared/workflow";
import { attemptFn, deliveredFn, runListFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/runs")({
  loader: () => runListFn(),
  component: Runs,
});

type Row = NonNullable<ReturnType<typeof Route.useLoaderData>>["rows"][number];

function Runs() {
  const data = Route.useLoaderData();
  const [open, setOpen] = useState<{ kind: "delivered" | "failed"; row: Row } | null>(null);
  if (!data) return <Refused testId="couriers-only" message="Only couriers have a run list" />;
  return (
    <>
      <PageHeader
        title="Run list"
        description={
          <>
            Cash held: <span data-testid="courier-balance" className="font-medium text-foreground tabular-nums">{formatAmount(data.balance)}</span>
          </>
        }
      />
      {data.rows.length === 0 ? (
        <EmptyState title="No deliveries assigned to you" />
      ) : (
        <ul className="space-y-3">
          {data.rows.map((row) => (
            <li key={row.id} data-testid="run-row" className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="font-medium">{row.recipientName}</div>
                  <div className="text-sm">{row.address}, {row.town}</div>
                  <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 text-sm text-primary">
                    <Phone className="size-3.5" aria-hidden />
                    {row.phone}
                  </a>
                  {row.note ? <div className="text-sm text-muted-foreground">{row.note}</div> : null}
                </div>
                <div className="text-right">
                  <div className="font-mono text-xs text-muted-foreground">{row.tracking}</div>
                  <div className="text-lg font-semibold tabular-nums">{formatAmount(row.codAmount)}</div>
                  {row.failedAttempts > 0 ? (
                    <div className="text-xs text-muted-foreground">Attempt {row.failedAttempts + 1} of {MAX_ATTEMPTS}</div>
                  ) : null}
                </div>
              </div>
              <div className="flex gap-2">
                <Button onClick={() => setOpen({ kind: "delivered", row })}>Delivered</Button>
                <Button variant="outline" onClick={() => setOpen({ kind: "failed", row })}>
                  Failed attempt
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {open?.kind === "delivered" ? <DeliveredDialog row={open.row} onClose={() => setOpen(null)} /> : null}
      {open?.kind === "failed" ? <AttemptDialog row={open.row} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function useAction(onClose: () => void) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(work: () => Promise<unknown>) {
    setPending(true);
    setError(null);
    try {
      await work();
      await router.invalidate();
      onClose();
    } catch (cause) {
      setError(messageOf(cause));
      setPending(false);
    }
  }
  return { pending, error, run };
}

function DeliveredDialog({ row, onClose }: { row: Row; onClose: () => void }) {
  const { pending, error, run } = useAction(onClose);
  return (
    <Dialog open onOpenChange={(next) => !next && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delivered to {row.recipientName}</DialogTitle>
          <DialogDescription data-testid="collect-amount">
            Collect {formatAmount(row.codAmount)} in cash.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button pending={pending} onClick={() => run(() => deliveredFn({ data: { id: row.id } }))}>
            Confirm delivery
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AttemptDialog({ row, onClose }: { row: Row; onClose: () => void }) {
  const { pending, error, run } = useAction(onClose);
  const [reason, setReason] = useState<FailureReason>("no_answer");
  const [note, setNote] = useState("");
  const last = row.failedAttempts + 1 >= MAX_ATTEMPTS;
  return (
    <Dialog open onOpenChange={(next) => !next && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Failed attempt</DialogTitle>
          {last ? <DialogDescription>This is the last attempt; the shipment will go back to the merchant.</DialogDescription> : null}
        </DialogHeader>
        <div className="space-y-4">
          <FormField id="attempt-reason" label="Reason">
            <NativeSelect
              id="attempt-reason"
              className="w-full"
              value={reason}
              onChange={(e) => setReason(e.target.value as FailureReason)}
            >
              {Object.entries(FAILURE_REASONS).map(([value, label]) => (
                <NativeSelectOption key={value} value={value}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="attempt-note" label="Attempt note">
            <Textarea id="attempt-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </FormField>
        </div>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button pending={pending} onClick={() => run(() => attemptFn({ data: { id: row.id, reason, note } }))}>
            Record attempt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
