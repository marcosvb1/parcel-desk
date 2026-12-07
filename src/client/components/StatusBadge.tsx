import { Badge } from "@/client/components/ui/badge";
import { STATUS_LABELS, isStatus, type Status } from "@/shared/workflow";

const VARIANT: Record<Status, "outline" | "info" | "warning" | "success" | "destructive" | "secondary"> = {
  created: "outline",
  picked_up: "info",
  at_office: "info",
  in_transit: "info",
  out_for_delivery: "warning",
  delivered: "success",
  attempt_failed: "destructive",
  returning: "warning",
  returned_to_merchant: "secondary",
  cancelled: "secondary",
};

export function StatusBadge({ status, testId }: { status: string; testId?: string }) {
  if (!isStatus(status)) return null;
  return (
    <Badge variant={VARIANT[status]} data-testid={testId}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}
