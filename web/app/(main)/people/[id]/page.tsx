import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getProfile } from "@/lib/people";
import { formatPhone } from "@/lib/profile-fields";
import { getSampleProfile } from "@/lib/sample-people";
import { BADGE } from "@/lib/roles";
import { getViewer } from "@/lib/viewer";
import Avatar from "../../../avatar";
import BackButton from "../../../back-button";
import LeadToggle from "../../../lead-toggle";
import { LinkedInIcon } from "../../../icons";
import { primaryButton, secondaryButton } from "../../../ui";
import { PageSuspense } from "../../../spinner";

export default function PersonPage({ params }: PageProps<"/people/[id]">) {
  return (
    <PageSuspense label="Loading the profile">
      <BackButton />
      <ProfileView params={params} />
    </PageSuspense>
  );
}

async function ProfileView({ params }: Pick<PageProps<"/people/[id]">, "params">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const { id } = await params;
  // Guests only see the sample people; members only see real ones.
  const p = viewer.role === "guest" ? getSampleProfile(id) : await getProfile(id);
  if (!p) notFound();

  const isMe = viewer.memberId === p.id;
  const details = [
    ["Graduation year", p.year],
    [p.major?.includes(",") ? "Majors" : "Major", p.major],
    [p.minor?.includes(",") ? "Minors" : "Minor", p.minor],
    ["Hometown", p.hometown],
    ["Pledge class", p.pledgeClass],
  ].filter((d): d is [string, string] => !!d[1]);
  const classes = p.classesNow.length + p.classesTaken.length;
  const empty =
    details.length === 0 && p.interests.length === 0 && !p.about && !p.linkedin && !p.phone && !p.instagram && !classes;
  const first = p.name.split(" ")[0];

  return (
    <article>
      <div className="flex flex-col items-center text-center">
        <Avatar name={p.name} imageUrl={p.imageUrl} size={128} />
        {p.pronouns && (
          <p className="mt-4 text-[13px] font-bold uppercase tracking-wide text-accent">{p.pronouns}</p>
        )}
        <div className={`${p.pronouns ? "" : "mt-4 "}flex items-center gap-2`}>
          <h1 className="text-[26px] font-bold leading-tight tracking-tight">{p.name}</h1>
          {p.linkedin && (
            <a
              href={p.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${p.name} on LinkedIn`}
              className="text-[#0a66c2]"
            >
              <LinkedInIcon className="h-6 w-6" />
            </a>
          )}
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <p
            className={`rounded-full px-3 py-0.5 text-sm font-bold ${
              p.type === "board" ? "bg-navy text-white" : "bg-accent/10 text-accent"
            }`}
          >
            {p.type === "board" ? "E-Board" : BADGE[p.type]}
          </p>
          {p.isLead && <p className="rounded-full bg-accent/10 px-3 py-0.5 text-sm font-bold text-accent">Committee lead</p>}
        </div>
      </div>

      {/* The board picks committee leads here. Board members already run check-ins. */}
      {viewer.role === "board" && p.type !== "board" && p.type !== "alumni" && (
        <LeadToggle memberId={p.id} name={p.name.split(" ")[0]} isLead={p.isLead} />
      )}

      {details.length > 0 && (
        <dl className="mt-6 divide-y divide-line rounded-2xl bg-surface">
          {details.map(([label, value]) => (
            <div key={label} className="flex gap-3 px-4 py-3">
              <dt className="w-28 shrink-0 font-semibold">{label}</dt>
              <dd className="min-w-0 break-words text-muted">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {(p.phone || p.instagram) && (
        <dl className="mt-4 divide-y divide-line rounded-2xl bg-surface" aria-label="Contact">
          {p.phone && (
            <div className="flex items-center gap-3 px-4 py-3">
              <dt className="w-28 shrink-0 font-semibold">Phone</dt>
              <dd className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <a href={`tel:${p.phone}`} className="truncate text-accent">
                  {formatPhone(p.phone)}
                </a>
                {!isMe && (
                  <a href={`sms:${p.phone}`} className="shrink-0 text-[15px] font-semibold text-accent">
                    Text
                  </a>
                )}
              </dd>
            </div>
          )}
          {p.instagram && (
            <div className="flex gap-3 px-4 py-3">
              <dt className="w-28 shrink-0 font-semibold">Instagram</dt>
              <dd className="min-w-0 truncate">
                <a
                  href={`https://instagram.com/${p.instagram}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent"
                >
                  @{p.instagram}
                </a>
              </dd>
            </div>
          )}
        </dl>
      )}

      {p.interests.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Interests">
          {p.interests.map((tag) => (
            <li key={tag} className="rounded-full bg-accent/10 px-3 py-1 text-[15px] font-semibold text-accent">
              {tag}
            </li>
          ))}
        </ul>
      )}

      {classes > 0 && (
        <section className="mt-6">
          <h2 className="font-bold">Classes</h2>
          {[
            ["This quarter", p.classesNow],
            ["Taken", p.classesTaken],
          ].map(([label, list]) =>
            list.length === 0 ? null : (
              <div key={label as string} className="mt-2">
                <h3 className="text-sm font-semibold text-muted">{label}</h3>
                <ul className="mt-1.5 flex flex-wrap gap-2">
                  {(list as string[]).map((c) => (
                    <li key={c} className="max-w-full">
                      {/* Who else has taken it: People, searched by the course code. */}
                      <Link
                        href={`/people?q=${encodeURIComponent(/^[A-Z]{4} \d{5}/.exec(c)?.[0] ?? c)}`}
                        className="block truncate rounded-full bg-surface px-3 py-1 text-[15px] font-semibold transition active:opacity-70"
                      >
                        {c}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ),
          )}
        </section>
      )}

      {p.about && (
        <section className="mt-6">
          <h2 className="font-bold">About me</h2>
          <p className="mt-1 whitespace-pre-line break-words">{p.about}</p>
        </section>
      )}

      {empty && !isMe && (
        <p className="mt-6 text-center text-muted">{first} hasn&apos;t filled in their profile yet.</p>
      )}

      {isMe ? (
        <>
          {empty && (
            <p className="mt-6 text-center text-muted">Add your year, major and more so brothers can get to know you.</p>
          )}
          <Link href="/me/edit" className={primaryButton}>
            Edit your profile
          </Link>
        </>
      ) : (
        <a href={`mailto:${p.email}`} className={secondaryButton}>
          Email {first}
        </a>
      )}
    </article>
  );
}
