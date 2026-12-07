import { Link } from "@tanstack/react-router";
import type { Role } from "@/shared/workflow";

export interface Me {
  email: string;
  role: Role;
  admin: boolean;
  officeId: string | null;
}

/** The app's pages for this person's role. */
export function Nav({ me }: { me: Me }) {
  const staff = me.admin || me.role === "staff";
  const links: { to: string; label: string }[] = [
    { to: "/", label: "Shipments" },
    ...(me.role === "courier" && !me.admin ? [{ to: "/runs", label: "Run list" }] : []),
    ...(staff
      ? [
          { to: "/scan", label: "Scan" },
          { to: "/dispatch", label: "Dispatch" },
          { to: "/cash", label: "Cash" },
        ]
      : []),
    ...(me.role !== "courier" || me.admin ? [{ to: "/statements", label: "Statements" }] : []),
    { to: "/dashboard", label: "Dashboard" },
    ...(me.admin ? [{ to: "/admin", label: "Admin" }] : []),
  ];
  return (
    <nav className="flex min-w-0 items-center gap-4 overflow-x-auto text-sm">
      {links.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          activeOptions={{ exact: link.to === "/" }}
          className="shrink-0 text-muted-foreground transition-colors hover:text-foreground data-[status=active]:font-medium data-[status=active]:text-foreground"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
