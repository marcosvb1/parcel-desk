// The shipment workflow: statuses, labels and which move is allowed from where.
// Shared by the server (which enforces it) and the pages (which label it).

export const STATUSES = [
  "created",
  "picked_up",
  "at_office",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "attempt_failed",
  "returning",
  "returned_to_merchant",
  "cancelled",
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  created: "Created",
  picked_up: "Picked up",
  at_office: "At office",
  in_transit: "In transit",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  attempt_failed: "Delivery failed",
  returning: "Returning",
  returned_to_merchant: "Returned",
  cancelled: "Cancelled",
};

/** What the public tracking page says for each status. */
export const PUBLIC_LABELS: Record<Status, string> = {
  created: "Created",
  picked_up: "Picked up",
  at_office: "At office",
  in_transit: "In transit",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  attempt_failed: "Delivery attempt missed",
  returning: "Returning to sender",
  returned_to_merchant: "Returned to sender",
  cancelled: "Cancelled",
};

const NEXT: Record<Status, readonly Status[]> = {
  created: ["picked_up", "cancelled"],
  picked_up: ["at_office"],
  at_office: ["in_transit", "out_for_delivery", "returning"],
  in_transit: ["at_office"],
  out_for_delivery: ["delivered", "attempt_failed", "out_for_delivery"],
  attempt_failed: ["out_for_delivery", "returning"],
  returning: ["returned_to_merchant"],
  delivered: [],
  returned_to_merchant: [],
  cancelled: [],
};

export function canMove(from: Status, to: Status): boolean {
  return NEXT[from].includes(to);
}

export function isStatus(value: string): value is Status {
  return (STATUSES as readonly string[]).includes(value);
}

/** The moves made from the scan screen. */
export const SCAN_ACTIONS = [
  "picked_up",
  "at_office",
  "in_transit",
  "out_for_delivery",
  "returning",
  "returned_to_merchant",
] as const;
export type ScanAction = (typeof SCAN_ACTIONS)[number];

export const SCAN_LABELS: Record<ScanAction, string> = {
  picked_up: "Picked up from merchant",
  at_office: "Received at office",
  in_transit: "Send to another office",
  out_for_delivery: "Hand to courier",
  returning: "Start return",
  returned_to_merchant: "Returned to merchant",
};

export const FAILURE_REASONS = {
  no_answer: "No answer",
  refused: "Refused by recipient",
  wrong_address: "Wrong address",
  absent: "Recipient away",
  postponed: "Recipient asked to postpone",
} as const;
export type FailureReason = keyof typeof FAILURE_REASONS;

/** After this many failed attempts a shipment starts its return. */
export const MAX_ATTEMPTS = 3;

export const ROLES = ["merchant", "courier", "staff"] as const;
export type Role = (typeof ROLES)[number];

export const DELIVERY_TYPES = { home: "Home delivery", pickup: "Pickup point" } as const;
export type DeliveryType = keyof typeof DELIVERY_TYPES;

export type PaymentState = "unpaid" | "in_statement" | "paid";
export const PAYMENT_LABELS: Record<PaymentState, string> = {
  unpaid: "Unpaid",
  in_statement: "In statement",
  paid: "Paid",
};

export function formatAmount(value: number): string {
  return value.toLocaleString("en-US");
}
