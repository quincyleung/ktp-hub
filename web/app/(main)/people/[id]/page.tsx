import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getMemberCommittees, getProfile, type MemberCommittee } from "@/lib/people";
import { formatPhone } from "@/lib/profile-fields";
import { getSampleProfile } from "@/lib/sample-people";
import { BADGE } from "@/lib/roles";
import { getViewer } from "@/lib/viewer";
import Avatar from "../../../avatar";
import BackButton from "../../../back-button";
import LeadToggle from "../../../lead-toggle";
import { InstagramIcon, LinkedInLineIcon, MailIcon, MessageIcon, PhoneIcon, PinIcon } from "../../../icons";
import { card, eyebrow, primaryButton } from "../../../ui";
import { PageSuspense } from "../../../spinner";

export default function PersonPage({ params }: PageProps<"/people/[id]">) {
  return (
    <PageSuspense label="Loading the profile">
      <BackButton />
      <ProfileView params={params} />
    </PageSuspense>
  );
}

// A round button with a word under it, for getting in touch (like a phone's Contacts app).
function Action({ href, label, external, children }: { href: string; label: string; external?: boolean; children: React.ReactNode }) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="flex w-16 flex-col items-center gap-1 text-[13px] font-semibold text-accent transition active:opacity-70"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/10">{children}</span>
      {label}
    </a>
  );
}

// One titled card ("About", "School", "In KTP").
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={`${card} mt-4`} aria-label={title}>
      <h2 className={eyebrow}>{title}</h2>
      {children}
    </section>
  );
}

// Label and value rows inside a section.
function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="mt-1 divide-y divide-line">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-3 py-2.5 last:pb-0">
          <dt className="w-28 shrink-0 font-semibold">{label}</dt>
          <dd className="min-w-0 break-words text-muted">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const committeeList = (committees: MemberCommittee[]) => (
  <ul>
    {committees.map((c) => (
      <li key={c.name}>
        {c.name}
        {c.lead && <span className="ml-1.5 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-bold text-accent">Lead</span>}
      </li>
    ))}
  </ul>
);

async function ProfileView({ params }: Pick<PageProps<"/people/[id]">, "params">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const { id } = await params;
  // Guests only see the sample people; members only see real ones.
  const isGuest = viewer.role === "guest";
  const p = isGuest ? getSampleProfile(id) : await getProfile(id);
  if (!p) notFound();
  const committees = isGuest ? [] : await getMemberCommittees(p.id);

  const isMe = viewer.memberId === p.id;
  const first = p.name.split(" ")[0];
  const school = [
    ["Class of", p.year],
    [p.major?.includes(",") ? "Majors" : "Major", p.major],
    [p.minor?.includes(",") ? "Minors" : "Minor", p.minor],
  ].filter((d): d is [string, string] => !!d[1]);
  const chapter: [string, React.ReactNode][] = [
    ...(p.pledgeClass ? ([["Pledge class", p.pledgeClass]] as [string, string][]) : []),
    ...(committees.length > 0 ? ([[committees.length > 1 ? "Committees" : "Committee", committeeList(committees)]] as [string, React.ReactNode][]) : []),
  ];
  // Text, call and email are for other people; your own links show so you can check them.
  const actions = [
    !isMe && p.phone && (
      <Action key="text" href={`sms:${p.phone}`} label="Text">
        <MessageIcon className="h-[22px] w-[22px]" />
      </Action>
    ),
    !isMe && p.phone && (
      <Action key="call" href={`tel:${p.phone}`} label="Call">
        <PhoneIcon className="h-[22px] w-[22px]" />
      </Action>
    ),
    !isMe && p.email && (
      <Action key="email" href={`mailto:${p.email}`} label="Email">
        <MailIcon className="h-[22px] w-[22px]" />
      </Action>
    ),
    p.instagram && (
      <Action key="ig" href={`https://instagram.com/${p.instagram}`} label="Instagram" external>
        <InstagramIcon className="h-[22px] w-[22px]" />
      </Action>
    ),
    p.linkedin && (
      <Action key="li" href={p.linkedin} label="LinkedIn" external>
        <LinkedInLineIcon className="h-[22px] w-[22px]" />
      </Action>
    ),
  ].filter(Boolean);

  return (
    <article>
      <div className="flex flex-col items-center text-center">
        <Avatar name={p.name} imageUrl={p.imageUrl} size={112} />
        <h1 className="mt-4 font-display text-[30px] font-semibold leading-tight text-heading">{p.name}</h1>
        {p.pronouns && <p className="mt-0.5 text-[15px] text-muted">{p.pronouns}</p>}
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
        {actions.length > 0 && (
          <nav aria-label={`Contact ${first}`} className="mt-5 flex justify-center gap-2">
            {actions}
          </nav>
        )}
        {/* Their phone number, written out, for anyone who'd rather copy it. */}
        {!isMe && p.phone && <p className="mt-2 text-sm text-muted">{formatPhone(p.phone)}</p>}
      </div>

      {/* The board picks committee leads here. Board members already run check-ins. */}
      {viewer.role === "board" && p.type !== "board" && p.type !== "alumni" && (
        <LeadToggle memberId={p.id} isLead={p.isLead} />
      )}

      {(p.hometown || p.about || p.interests.length > 0) && (
        <Section title="About">
          {p.hometown && (
            <p className="mt-2 flex items-center gap-1.5 text-muted">
              <PinIcon className="h-4 w-4 shrink-0" /> From {p.hometown}
            </p>
          )}
          {p.about && <p className="mt-2 whitespace-pre-line break-words">{p.about}</p>}
          {p.interests.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Interests">
              {p.interests.map((tag) => (
                <li key={tag} className="rounded-full bg-accent/10 px-3 py-1 text-[15px] font-semibold text-accent">
                  {tag}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {school.length > 0 && (
        <Section title="School">
          <Rows rows={school} />
        </Section>
      )}

      {chapter.length > 0 && (
        <Section title="In KTP">
          <Rows rows={chapter} />
        </Section>
      )}

      {isMe && (
        <Link href="/me/edit" className={primaryButton}>
          Edit your profile
        </Link>
      )}
    </article>
  );
}
