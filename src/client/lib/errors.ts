/** The message to show for a failed server call. */
export function messageOf(cause: unknown): string {
  if (cause instanceof Error && cause.message) {
    // A validation error arrives as zod's JSON list of issues.
    try {
      const issues = JSON.parse(cause.message) as { message?: string }[];
      if (Array.isArray(issues) && issues[0]?.message) return issues.map((i) => i.message).join(". ");
    } catch {
      // not JSON
    }
    return cause.message;
  }
  return "That didn't work. Try again.";
}
