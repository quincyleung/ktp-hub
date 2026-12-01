import ManagePointsPage from "../../../manage-points-page";

// Board: Brothers' points and dues (pledges are on /points/pledges).
export default function BrothersPointsPage({ searchParams }: PageProps<"/points/manage">) {
  return <ManagePointsPage group="brothers" searchParams={searchParams} />;
}
