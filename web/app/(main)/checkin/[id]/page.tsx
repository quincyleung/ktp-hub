import { notFound, redirect } from "next/navigation";
import { requirement, type Category } from "@/lib/points";
import { UUID } from "@/lib/posts";
import { getGuestCheckin } from "@/lib/guest";
import { db } from "@/lib/supabase";
import { getViewer } from "@/lib/viewer";
import BackButton from "../../../back-button";
import CheckinDisplay from "../../../checkin-display";
import { PageSuspense } from "../../../spinner";
import { pageTitle } from "../../../ui";

// /checkin/<id>: the code for one check-in. /checkin/sample: the guests' sample.
export default function CheckinCodePage({ params }: PageProps<"/checkin/[id]">) {
  return (
    <PageSuspense>
      <BackButton />
      <CodeContent params={params} />
    </PageSuspense>
  );
}

async function CodeContent({ params }: Pick<PageProps<"/checkin/[id]">, "params">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const { id } = await params;

  // A guest's check-in (they run one like the board; it stays on their phone).
  if (id === "sample") {
    if (viewer.role !== "guest") notFound();
    const run = await getGuestCheckin();
    if (!run) redirect("/checkin/new");
    return (
      <>
        <Heading title={run.title} category={run.category} points={run.points} />
        <CheckinDisplay id="sample" canRemove={false} canEnd={false} />
      </>
    );
  }

  if (!UUID.test(id)) notFound();
  const { data: c } = await db()
    .from("checkins")
    .select("title, category, points, created_by")
    .eq("id", id)
    .maybeSingle();
  const mine = viewer.role === "lead" && c?.created_by === viewer.memberId;
  if (!c || !(viewer.role === "board" || mine)) notFound();

  return (
    <>
      <Heading title={c.title as string} category={c.category as Category} points={c.points as number} />
      <CheckinDisplay id={id} canRemove={viewer.role === "board"} canEnd canDelete={viewer.role === "board"} />
    </>
  );
}

function Heading({ title, category, points }: { title: string; category: Category; points: number }) {
  return (
    <header>
      <h1 className={pageTitle}>{title}</h1>
      <p className="mt-1 font-semibold text-accent">
        {requirement(category).label} · {points} {points === 1 ? "point" : "points"}
      </p>
    </header>
  );
}
