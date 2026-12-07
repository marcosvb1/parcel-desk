import { Link } from "@tanstack/react-router";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";

export function NotFoundState({ title = "Not found" }: { title?: string }) {
  return (
    <div data-testid="not-found">
      <EmptyState
        kind="filtered"
        title={title}
        description="It doesn't exist, or it isn't yours to see."
        action={<Button variant="outline" render={<Link to="/" />}>Back to shipments</Button>}
      />
    </div>
  );
}

export function Refused({ testId, message }: { testId: string; message: string }) {
  return (
    <div data-testid={testId}>
      <EmptyState kind="error" title={message} />
    </div>
  );
}
