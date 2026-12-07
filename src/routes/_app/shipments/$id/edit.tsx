import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { NotFoundState } from "@/client/components/NotFound";
import { PageHeader } from "@/client/components/PageHeader";
import { ShipmentForm } from "@/client/components/ShipmentForm";
import { getShipmentFn, updateShipmentFn } from "@/serverFunctions/app";

export const Route = createFileRoute("/_app/shipments/$id/edit")({
  loader: ({ params }) => getShipmentFn({ data: { id: params.id } }),
  component: EditShipment,
});

function EditShipment() {
  const found = Route.useLoaderData();
  const navigate = useNavigate();
  if (!found || !found.shipment.editable) return <NotFoundState title="Shipment not found" />;
  const { shipment } = found;
  return (
    <>
      <PageHeader title={`Edit ${shipment.tracking}`} />
      <ShipmentForm
        initial={{ ...shipment, deliveryType: shipment.deliveryType === "pickup" ? "pickup" : "home" }}
        submitLabel="Save changes"
        onSubmit={async (fields) => {
          await updateShipmentFn({ data: { id: shipment.id, shipment: fields } });
          await navigate({ to: "/shipments/$id", params: { id: shipment.id } });
        }}
      />
    </>
  );
}
