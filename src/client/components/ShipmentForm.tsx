import { useState, type FormEvent } from "react";
import { FormField } from "@/client/components/FormField";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/client/components/ui/native-select";
import { Textarea } from "@/client/components/ui/textarea";
import { messageOf } from "@/client/lib/errors";
import { DELIVERY_TYPES } from "@/shared/workflow";

export interface ShipmentFields {
  recipientName: string;
  phone: string;
  province: string;
  town: string;
  address: string;
  description: string;
  codAmount: number;
  deliveryType: "home" | "pickup";
  note: string;
}

export const EMPTY_SHIPMENT: ShipmentFields = {
  recipientName: "",
  phone: "",
  province: "",
  town: "",
  address: "",
  description: "",
  codAmount: 0,
  deliveryType: "home",
  note: "",
};

export function ShipmentForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial: ShipmentFields;
  submitLabel: string;
  onSubmit: (fields: ShipmentFields) => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "");
    setError(null);
    setPending(true);
    try {
      await onSubmit({
        recipientName: value("recipientName"),
        phone: value("phone"),
        province: value("province"),
        town: value("town"),
        address: value("address"),
        description: value("description"),
        codAmount: Number(value("codAmount")),
        deliveryType: value("deliveryType") === "pickup" ? "pickup" : "home",
        note: value("note"),
      });
    } catch (cause) {
      setError(messageOf(cause));
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6 rounded-xl border border-border bg-card p-5 shadow-xs">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="recipientName" label="Recipient name">
          <Input id="recipientName" name="recipientName" defaultValue={initial.recipientName} required />
        </FormField>
        <FormField id="phone" label="Phone">
          <Input id="phone" name="phone" type="tel" defaultValue={initial.phone} required />
        </FormField>
        <FormField id="province" label="Province">
          <Input id="province" name="province" defaultValue={initial.province} required />
        </FormField>
        <FormField id="town" label="Town">
          <Input id="town" name="town" defaultValue={initial.town} required />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="address" label="Address">
            <Input id="address" name="address" defaultValue={initial.address} required />
          </FormField>
        </div>
        <div className="sm:col-span-2">
          <FormField id="description" label="Items">
            <Input id="description" name="description" defaultValue={initial.description} required />
          </FormField>
        </div>
        <FormField id="codAmount" label="Cash on delivery">
          <Input
            id="codAmount"
            name="codAmount"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            defaultValue={initial.codAmount}
            required
          />
        </FormField>
        <FormField id="deliveryType" label="Delivery type">
          <NativeSelect id="deliveryType" name="deliveryType" defaultValue={initial.deliveryType} className="w-full">
            {Object.entries(DELIVERY_TYPES).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="note" label="Note">
            <Textarea id="note" name="note" defaultValue={initial.note} rows={2} />
          </FormField>
        </div>
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" pending={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
