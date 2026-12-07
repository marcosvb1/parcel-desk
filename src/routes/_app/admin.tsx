import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Check, X } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/client/components/EmptyState";
import { FormField } from "@/client/components/FormField";
import { Refused } from "@/client/components/NotFound";
import { PageHeader } from "@/client/components/PageHeader";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/client/components/ui/native-select";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { messageOf } from "@/client/lib/errors";
import { formatAmount } from "@/client/lib/format";
import { ROLES, type Role } from "@/shared/workflow";
import {
  addOfficeFn,
  adminFn,
  removeOverrideFn,
  saveFeesFn,
  saveOverrideFn,
  setMemberFn,
} from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/admin")({
  loader: () => adminFn(),
  component: Admin,
});

const ROLE_LABELS: Record<Role, string> = { merchant: "Merchant", courier: "Courier", staff: "Office staff" };

function Admin() {
  const data = Route.useLoaderData();
  if (!data) return <Refused testId="admin-only" message="Only admins can open this page" />;
  return (
    <>
      <PageHeader title="Admin" />
      <Offices offices={data.offices} />
      <Members members={data.members} offices={data.offices} />
      <Fees fees={data.fees} />
    </>
  );
}

type Office = { id: string; name: string; province: string; town: string };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

/** Runs a change, then reloads the page's data; returns whether it worked. */
function useChange() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(work: () => Promise<unknown>) {
    setPending(true);
    setError(null);
    try {
      await work();
      await router.invalidate();
      return true;
    } catch (cause) {
      setError(messageOf(cause));
      return false;
    } finally {
      setPending(false);
    }
  }
  return { pending, error, run };
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <Alert variant="destructive">
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  ) : null;
}

function Offices({ offices }: { offices: Office[] }) {
  const { pending, error, run } = useChange();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const ok = await run(() =>
      addOfficeFn({
        data: {
          name: String(data.get("name") ?? ""),
          province: String(data.get("province") ?? ""),
          town: String(data.get("town") ?? ""),
        },
      }),
    );
    if (ok) form.reset();
  }
  return (
    <Section title="Offices">
      {offices.length === 0 ? (
        <EmptyState title="No offices yet" />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Town</TableHead>
                <TableHead>Province</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {offices.map((o) => (
                <TableRow key={o.id} data-testid="office-row">
                  <TableCell className="font-medium">{o.name}</TableCell>
                  <TableCell>{o.town}</TableCell>
                  <TableCell>{o.province}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
      <form onSubmit={submit} className="grid gap-3 rounded-xl border border-border bg-card p-5 shadow-xs sm:grid-cols-4 sm:items-end">
        <FormField id="office-name" label="Name">
          <Input id="office-name" name="name" required data-testid="office-name" />
        </FormField>
        <FormField id="office-province" label="Province">
          <Input id="office-province" name="province" required data-testid="office-province" />
        </FormField>
        <FormField id="office-town" label="Town">
          <Input id="office-town" name="town" required data-testid="office-town" />
        </FormField>
        <Button type="submit" pending={pending} data-testid="office-add">
          Add office
        </Button>
        <div className="sm:col-span-4">
          <ErrorLine error={error} />
        </div>
      </form>
    </Section>
  );
}

type Member = { id: string; email: string; role: string; officeId: string | null };

function Members({ members, offices }: { members: Member[]; offices: Office[] }) {
  return (
    <Section title="Members">
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Office</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((m) => (
              <MemberRow key={m.id} member={m} offices={offices} />
            ))}
          </TableBody>
        </Table>
      </TableCard>
      <p className="text-sm text-muted-foreground">People appear here after they first open the app.</p>
    </Section>
  );
}

function MemberRow({ member, offices }: { member: Member; offices: Office[] }) {
  const router = useRouter();
  const [role, setRole] = useState(member.role as Role);
  const [officeId, setOfficeId] = useState(member.officeId ?? "");
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const changed = role !== member.role || (role !== "merchant" && officeId !== (member.officeId ?? ""));
  return (
    <TableRow data-testid="member-row">
      <TableCell>{member.email}</TableCell>
      <TableCell>
        <NativeSelect
          aria-label={`Role of ${member.email}`}
          data-testid="member-role"
          value={role}
          onChange={(e) => {
            setRole(e.target.value as Role);
            setSaved(false);
          }}
        >
          {ROLES.map((r) => (
            <NativeSelectOption key={r} value={r}>
              {ROLE_LABELS[r]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </TableCell>
      <TableCell>
        {role === "merchant" ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <NativeSelect
            aria-label={`Office of ${member.email}`}
            data-testid="member-office"
            value={officeId}
            onChange={(e) => {
              setOfficeId(e.target.value);
              setSaved(false);
            }}
          >
            <NativeSelectOption value="">Pick an office</NativeSelectOption>
            {offices.map((o) => (
              <NativeSelectOption key={o.id} value={o.id}>
                {o.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </TableCell>
      <TableCell className="text-right">
        {saved && !changed ? (
          <span data-testid="member-saved" className="inline-flex items-center gap-1 text-sm text-success">
            <Check className="size-4" aria-hidden />
            Saved
          </span>
        ) : (
          <Button
            size="sm"
            variant="outline"
            data-testid="member-save"
            pending={pending}
            onClick={async () => {
              setPending(true);
              try {
                await setMemberFn({ data: { id: member.id, role, officeId: role === "merchant" ? null : officeId || null } });
                setSaved(true);
                await router.invalidate();
              } catch (cause) {
                toast.error(messageOf(cause));
              } finally {
                setPending(false);
              }
            }}
          >
            Save
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

type Fees = {
  home: number;
  pickup: number;
  returnFee: number;
  overrides: { province: string; home: number; pickup: number }[];
};

function Fees({ fees }: { fees: Fees }) {
  const base = useChange();
  const override = useChange();
  const [saved, setSaved] = useState(false);
  const num = (data: FormData, name: string) => Number(data.get(name) ?? 0);

  return (
    <Section title="Delivery fees">
      <form
        className="grid gap-3 rounded-xl border border-border bg-card p-5 shadow-xs sm:grid-cols-4 sm:items-end"
        onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setSaved(false);
          const ok = await base.run(() =>
            saveFeesFn({ data: { home: num(data, "home"), pickup: num(data, "pickup"), returnFee: num(data, "returnFee") } }),
          );
          setSaved(ok);
        }}
      >
        <FormField id="fee-home" label="Home delivery">
          <Input id="fee-home" name="home" type="number" min={0} step={1} defaultValue={fees.home} data-testid="fee-home" onChange={() => setSaved(false)} />
        </FormField>
        <FormField id="fee-pickup" label="Pickup point">
          <Input id="fee-pickup" name="pickup" type="number" min={0} step={1} defaultValue={fees.pickup} data-testid="fee-pickup" onChange={() => setSaved(false)} />
        </FormField>
        <FormField id="fee-return" label="Return">
          <Input id="fee-return" name="returnFee" type="number" min={0} step={1} defaultValue={fees.returnFee} data-testid="fee-return" onChange={() => setSaved(false)} />
        </FormField>
        <div className="flex items-center gap-3">
          <Button type="submit" pending={base.pending} data-testid="fees-save">
            Save fees
          </Button>
          {saved ? (
            <span data-testid="fees-saved" className="inline-flex items-center gap-1 text-sm text-success">
              <Check className="size-4" aria-hidden />
              Saved
            </span>
          ) : null}
        </div>
        <div className="sm:col-span-4">
          <ErrorLine error={base.error} />
        </div>
      </form>

      <h3 className="pt-2 text-sm font-medium">By province</h3>
      {fees.overrides.length > 0 ? (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Province</TableHead>
                <TableHead className="text-right">Home delivery</TableHead>
                <TableHead className="text-right">Pickup point</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {fees.overrides.map((o) => (
                <TableRow key={o.province} data-testid="override-row">
                  <TableCell className="capitalize">{o.province}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatAmount(o.home)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatAmount(o.pickup)}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${o.province}`}
                      onClick={() => override.run(() => removeOverrideFn({ data: { province: o.province } }))}
                    >
                      <X />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      ) : null}
      <form
        className="grid gap-3 rounded-xl border border-border bg-card p-5 shadow-xs sm:grid-cols-4 sm:items-end"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const ok = await override.run(() =>
            saveOverrideFn({
              data: { province: String(data.get("province") ?? ""), home: num(data, "home"), pickup: num(data, "pickup") },
            }),
          );
          if (ok) form.reset();
        }}
      >
        <FormField id="override-province" label="Province">
          <Input id="override-province" name="province" required data-testid="override-province" />
        </FormField>
        <FormField id="override-home" label="Home delivery">
          <Input id="override-home" name="home" type="number" min={0} step={1} required data-testid="override-home" />
        </FormField>
        <FormField id="override-pickup" label="Pickup point">
          <Input id="override-pickup" name="pickup" type="number" min={0} step={1} required data-testid="override-pickup" />
        </FormField>
        <Button type="submit" variant="outline" pending={override.pending} data-testid="override-add">
          Set province fees
        </Button>
        <div className="sm:col-span-4">
          <ErrorLine error={override.error} />
        </div>
      </form>
    </Section>
  );
}
