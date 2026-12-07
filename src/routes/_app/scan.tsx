import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ScanLine, X } from "lucide-react";
import { useRef, useState } from "react";
import { FormField } from "@/client/components/FormField";
import { Refused } from "@/client/components/NotFound";
import { PageHeader } from "@/client/components/PageHeader";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/client/components/ui/native-select";
import { messageOf } from "@/client/lib/errors";
import { SCAN_ACTIONS, SCAN_LABELS, type ScanAction } from "@/shared/workflow";
import { scanFn, scanSetupFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/scan")({
  loader: () => scanSetupFn(),
  component: Scan,
});

type Result = { number: string; ok: boolean; message: string };

function Scan() {
  const setup = Route.useLoaderData();
  const router = useRouter();
  const [action, setAction] = useState<ScanAction>("at_office");
  const [officeId, setOfficeId] = useState("");
  const [courierId, setCourierId] = useState("");
  const [note, setNote] = useState("");
  const [numbers, setNumbers] = useState<string[]>([]);
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  if (!setup) return <Refused testId="staff-only" message="Only office staff can scan shipments" />;

  const needsOffice = action === "in_transit" || (action === "at_office" && setup.admin);
  const couriers = setup.admin ? setup.couriers : setup.couriers.filter((c) => c.officeId === setup.officeId);

  function add(raw: string) {
    const number = raw.trim().toUpperCase();
    if (!number) return;
    setNumbers((list) => (list.includes(number) ? list : [...list, number]));
    setResults(null);
  }

  async function apply() {
    setPending(true);
    setError(null);
    try {
      const done = await scanFn({
        data: {
          action,
          numbers,
          officeId: needsOffice ? officeId || undefined : undefined,
          courierId: action === "out_for_delivery" ? courierId || undefined : undefined,
          note,
        },
      });
      setResults(done);
      setNumbers([]);
      await router.invalidate();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setPending(false);
      input.current?.focus();
    }
  }

  return (
    <>
      <PageHeader title="Scan" />
      <div className="grid gap-4 rounded-xl border border-border bg-card p-5 shadow-xs sm:grid-cols-2">
        <FormField id="scan-action" label="Action">
          <NativeSelect
            id="scan-action"
            className="w-full"
            value={action}
            onChange={(event) => setAction(event.target.value as ScanAction)}
          >
            {SCAN_ACTIONS.map((a) => (
              <NativeSelectOption key={a} value={a}>
                {SCAN_LABELS[a]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        {needsOffice ? (
          <FormField id="scan-office" label="Office">
            <NativeSelect id="scan-office" className="w-full" value={officeId} onChange={(e) => setOfficeId(e.target.value)}>
              <NativeSelectOption value="">Pick an office</NativeSelectOption>
              {setup.offices.map((o) => (
                <NativeSelectOption key={o.id} value={o.id}>
                  {o.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
        ) : null}
        {action === "out_for_delivery" ? (
          <FormField id="scan-courier" label="Courier">
            <NativeSelect id="scan-courier" className="w-full" value={courierId} onChange={(e) => setCourierId(e.target.value)}>
              <NativeSelectOption value="">Pick a courier</NativeSelectOption>
              {couriers.map((c) => (
                <NativeSelectOption key={c.id} value={c.id}>
                  {c.email}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
        ) : null}
        <FormField id="scan-note" label="Note">
          <Input id="scan-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="scan-input" label="Tracking number">
            <Input
              id="scan-input"
              ref={input}
              autoFocus
              autoComplete="off"
              className="font-mono"
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                add(event.currentTarget.value);
                event.currentTarget.value = "";
              }}
            />
          </FormField>
        </div>
      </div>

      {numbers.length > 0 ? (
        <section className="space-y-3">
          <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-xs">
            {numbers.map((number) => (
              <li key={number} data-testid="scan-item" className="flex items-center justify-between px-5 py-2">
                <span className="flex items-center gap-2 font-mono text-sm">
                  <ScanLine className="size-4 text-muted-foreground" aria-hidden />
                  {number}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${number}`}
                  onClick={() => setNumbers((list) => list.filter((n) => n !== number))}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
          <Button data-testid="scan-apply" pending={pending} onClick={apply}>
            {SCAN_LABELS[action]}: {numbers.length} {numbers.length === 1 ? "shipment" : "shipments"}
          </Button>
        </section>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {results ? (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-xs">
          {results.map((r) => (
            <li key={r.number} data-testid="scan-result" className="flex flex-wrap items-center gap-3 px-5 py-2 text-sm">
              <span className="font-mono">{r.number}</span>
              <Badge variant={r.ok ? "success" : "destructive"}>{r.ok ? r.message : "Refused"}</Badge>
              {r.ok ? null : <span className="text-muted-foreground">{r.message}</span>}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
