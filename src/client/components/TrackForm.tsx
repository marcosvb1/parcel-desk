import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";

/** A plain GET form to /t, which redirects to the number's page. */
export function TrackForm() {
  return (
    <form method="get" action="/t" className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-5 shadow-xs">
      <div className="min-w-0 flex-1 space-y-1.5">
        <Label htmlFor="track-number">Tracking number</Label>
        <Input id="track-number" name="n" required autoComplete="off" className="font-mono" />
      </div>
      <Button type="submit">Track</Button>
    </form>
  );
}
