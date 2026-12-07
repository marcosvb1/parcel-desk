import { Link, createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { PageHeader } from "@/client/components/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { messageOf } from "@/client/lib/errors";
import { importShipmentsFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/shipments/import")({
  component: ImportShipments,
});

const COLUMNS = "recipient_name, phone, province, town, address, description, cod_amount, delivery_type, note";

type Outcome =
  | { ok: true; count: number }
  | { ok: false; errors: { line: number; message: string }[] }
  | { failed: string };

function ImportShipments() {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("file");
    if (!(file instanceof File) || file.size === 0) return;
    setPending(true);
    setOutcome(null);
    try {
      setOutcome(await importShipmentsFn({ data: { csv: await file.text() } }));
    } catch (cause) {
      setOutcome({ failed: messageOf(cause) });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Import shipments"
        description={
          <>
            A CSV file with a header row: <code className="text-foreground">{COLUMNS}</code>. Delivery type is{" "}
            <code className="text-foreground">home</code> or <code className="text-foreground">pickup</code>.
          </>
        }
      />
      <form onSubmit={submit} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
        <Input name="file" type="file" accept=".csv,text/csv" required data-testid="import-file" className="max-w-sm" />
        <Button type="submit" pending={pending}>
          Import
        </Button>
      </form>
      {outcome && "failed" in outcome ? (
        <Alert variant="destructive">
          <AlertDescription>{outcome.failed}</AlertDescription>
        </Alert>
      ) : outcome && outcome.ok ? (
        <Alert data-testid="import-done">
          <AlertTitle>
            Imported {outcome.count} {outcome.count === 1 ? "shipment" : "shipments"}.
          </AlertTitle>
          <AlertDescription>
            <Link to="/" search={{ q: "", status: "created" }} className="text-primary hover:underline">
              See them in the list
            </Link>
          </AlertDescription>
        </Alert>
      ) : outcome ? (
        <Alert variant="destructive">
          <AlertTitle>Nothing was imported. Fix these rows and try again.</AlertTitle>
          <AlertDescription>
            <ul className="mt-1 space-y-0.5">
              {outcome.errors.map((error) => (
                <li key={`${error.line}-${error.message}`} data-testid="import-error">
                  Line {error.line}: {error.message}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
    </>
  );
}
