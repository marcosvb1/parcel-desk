import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { EmptyState } from "@/client/components/EmptyState";
import { FormField } from "@/client/components/FormField";
import { PageHeader } from "@/client/components/PageHeader";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/client/components/ui/native-select";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { messageOf } from "@/client/lib/errors";
import { formatAmount, formatDate } from "@/client/lib/format";
import { createStatementFn, statementsFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/statements/")({
  loader: () => statementsFn(),
  component: Statements,
});

function Statements() {
  const { statements, merchants } = Route.useLoaderData();
  return (
    <>
      <PageHeader title="Statements" />
      {merchants ? <NewStatement merchants={merchants} /> : null}
      {statements.length === 0 ? (
        <EmptyState
          title="No statements yet"
          description={merchants ? undefined : "Statements for your delivered and returned shipments appear here."}
        />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Created</TableHead>
                {merchants ? <TableHead>Merchant</TableHead> : null}
                <TableHead className="text-right">Shipments</TableHead>
                <TableHead className="text-right">Net due</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {statements.map((s) => (
                <TableRow key={s.id} data-testid="statement-row">
                  <TableCell>
                    <Link to="/statements/$id" params={{ id: s.id }} className="text-primary hover:underline">
                      {formatDate(s.createdAt)}
                    </Link>
                  </TableCell>
                  {merchants ? <TableCell>{s.merchant}</TableCell> : null}
                  <TableCell className="text-right tabular-nums">{s.count}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatAmount(s.net)}</TableCell>
                  <TableCell>
                    <Badge variant={s.status === "paid" ? "success" : "outline"}>{s.status === "paid" ? "Paid" : "Open"}</Badge>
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

function NewStatement({ merchants }: { merchants: { id: string; email: string; ready: number }[] }) {
  const navigate = useNavigate();
  const [merchantId, setMerchantId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = merchants.find((m) => m.id === merchantId)?.ready ?? 0;
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
      <FormField id="statement-merchant" label="Merchant">
        <NativeSelect id="statement-merchant" value={merchantId} onChange={(e) => setMerchantId(e.target.value)}>
          <NativeSelectOption value="">Pick a merchant</NativeSelectOption>
          {merchants.map((m) => (
            <NativeSelectOption key={m.id} value={m.id}>
              {m.email}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <Button
        pending={pending}
        disabled={ready === 0}
        onClick={async () => {
          setPending(true);
          setError(null);
          try {
            const { id } = await createStatementFn({ data: { merchantId } });
            await navigate({ to: "/statements/$id", params: { id } });
          } catch (cause) {
            setError(messageOf(cause));
            setPending(false);
          }
        }}
      >
        Create statement
      </Button>
      {merchantId ? (
        <span className="pb-1.5 text-sm text-muted-foreground">
          {ready === 0 ? "Nothing to pay out" : `${ready} ${ready === 1 ? "shipment" : "shipments"} ready`}
        </span>
      ) : null}
      {error ? (
        <Alert variant="destructive" className="basis-full">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
