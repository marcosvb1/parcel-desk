import { Outlet, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/client/components/AppShell";
import { Nav } from "@/client/components/Nav";
import { getMe } from "@/serverFunctions/app";

// Every member page: the person's role decides the nav and what each page shows.
export const Route = createFileRoute("/_app")({
  loader: () => getMe(),
  head: () => ({ meta: [{ title: "Parcel Desk" }] }),
  component: Layout,
});

function Layout() {
  const me = Route.useLoaderData();
  return (
    <AppShell nav={<Nav me={me} />}>
      <Outlet />
    </AppShell>
  );
}
