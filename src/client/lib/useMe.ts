import { getRouteApi } from "@tanstack/react-router";

const layout = getRouteApi("/_app");

/** The signed-in person's role and office, from the layout's loader. */
export function useMe() {
  return layout.useLoaderData();
}
