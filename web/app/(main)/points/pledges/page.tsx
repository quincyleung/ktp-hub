import ManagePointsPage from "../../../manage-points-page";

// Board: Pledges' points and dues. Pledges only need to pay dues.
export default function PledgesPointsPage({ searchParams }: PageProps<"/points/pledges">) {
  return <ManagePointsPage group="pledges" searchParams={searchParams} />;
}
