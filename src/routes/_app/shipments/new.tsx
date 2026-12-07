import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PageHeader } from "@/client/components/PageHeader";
import { EMPTY_SHIPMENT, ShipmentForm } from "@/client/components/ShipmentForm";
import { createShipmentFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/shipments/new")({
  component: NewShipment,
});

function NewShipment() {
  const navigate = useNavigate();
  return (
    <>
      <PageHeader title="New shipment" />
      <ShipmentForm
        initial={EMPTY_SHIPMENT}
        submitLabel="Create shipment"
        onSubmit={async (fields) => {
          const created = await createShipmentFn({ data: fields });
          await navigate({ to: "/shipments/$id", params: { id: created.id } });
        }}
      />
    </>
  );
}
