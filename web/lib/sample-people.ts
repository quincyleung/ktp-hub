import type { Profile } from "./people";
import type { RsvpPerson } from "./rsvp";

// Made-up brothers for guests (like graders), so they see the same People page
// and profiles as members without seeing real members' details. For the
// course only: after it, guests won't get People at all.
type Extras = "phone" | "instagram" | "isLead";
const sample = (
  p: Omit<Profile, "email" | "imageUrl" | "linkedin" | Extras> & Partial<Pick<Profile, Extras>>,
): Profile => ({
  phone: null,
  instagram: null,
  isLead: false,
  ...p,
  email: `${p.name.split(" ")[0].toLowerCase()}@example.com`,
  imageUrl: null,
  linkedin: null,
});

// 15 in the chapter (4 on the e-board, 4 committee leads, 5 more brothers and
// 2 pledges), plus one alum. Keep the ids: guests' added points refer to them.
export const SAMPLE_PROFILES: Profile[] = [
  // E-Board
  sample({ id: "sample-1", name: "Avery Chen", type: "board", pronouns: "she/her", year: "2027", major: "Computer Science", minor: "Economics", hometown: "San Jose, CA", pledgeClass: "Alpha", interests: ["Product", "Running", "Coffee"], about: "President. Ask me about internships or the best study spots on campus.", phone: "+13125550142", instagram: "avery.example" }),
  sample({ id: "sample-2", name: "Jordan Patel", type: "board", pronouns: "he/him", year: "2028", major: "Data Science", minor: null, hometown: "Edison, NJ", pledgeClass: "Beta", interests: ["ML", "Basketball"], about: "Director of Prof Dev. I run resume reviews every quarter." }),
  sample({ id: "sample-9", name: "Noah Williams", type: "board", pronouns: "he/him", year: "2027", major: "Computer Science", minor: "Statistics", hometown: "Minneapolis, MN", pledgeClass: "Alpha", interests: ["Recruiting", "Soccer"], about: "Director of Membership. I plan rush every fall.", phone: "+13125550177" }),
  sample({ id: "sample-10", name: "Grace Liu", type: "board", pronouns: "she/her", year: "2028", major: "Statistics", minor: "Computer Science", hometown: "Boston, MA", pledgeClass: "Beta", interests: ["Finance", "Baking"], about: "Director of Finance. Dues questions go to me." }),
  // Committee leads (one per committee; see SAMPLE_LEADS)
  sample({ id: "sample-3", name: "Maya Rodriguez", type: "brother", isLead: true, pronouns: "she/her", year: "2028", major: "Computer Science, Mathematics", minor: null, hometown: "Houston, TX", pledgeClass: "Beta", interests: ["Algorithms", "Climbing"], about: null }),
  sample({ id: "sample-4", name: "Ethan Brooks", type: "brother", isLead: true, pronouns: "he/him", year: "2029", major: "Economics", minor: "Computer Science", hometown: "Chicago, IL", pledgeClass: "Gamma", interests: ["Fintech", "Chess"], about: "Always down to grab food at the Reg.", instagram: "ethan.example" }),
  sample({ id: "sample-11", name: "Olivia Martin", type: "brother", isLead: true, pronouns: "she/her", year: "2029", major: "Computer Science", minor: "Linguistics", hometown: "Portland, OR", pledgeClass: "Gamma", interests: ["NLP", "Ceramics"], about: "Committee lead. Come to a meeting, no experience needed." }),
  sample({ id: "sample-12", name: "Diego Alvarez", type: "brother", isLead: true, pronouns: "he/him", year: "2028", major: "Physics, Computer Science", minor: null, hometown: "Miami, FL", pledgeClass: "Beta", interests: ["Quantum computing", "Guitar"], about: null, instagram: "diego.example" }),
  // Brothers
  sample({ id: "sample-5", name: "Priya Nair", type: "brother", pronouns: "she/her", year: "2029", major: "Cognitive Science", minor: "Computer Science", hometown: "Seattle, WA", pledgeClass: "Gamma", interests: ["Design", "Photography"], about: null }),
  sample({ id: "sample-6", name: "Sam Okafor", type: "brother", pronouns: "they/them", year: "2028", major: "Physics", minor: null, hometown: "Atlanta, GA", pledgeClass: "Beta", interests: ["Quantum computing"], about: null }),
  sample({ id: "sample-13", name: "Hannah Lee", type: "brother", pronouns: "she/her", year: "2029", major: "Economics, Data Science", minor: null, hometown: "Irvine, CA", pledgeClass: "Gamma", interests: ["Consulting", "Tennis"], about: null }),
  sample({ id: "sample-14", name: "Isaac Thompson", type: "brother", pronouns: "he/him", year: "2027", major: "Mathematics", minor: "Computer Science", hometown: "Nashville, TN", pledgeClass: "Alpha", interests: ["Quant", "Poker"], about: "Ask me about trading interviews." }),
  sample({ id: "sample-15", name: "Zoe Adams", type: "brother", pronouns: "she/her", year: "2029", major: "Computer Science", minor: null, hometown: "Philadelphia, PA", pledgeClass: "Gamma", interests: ["Security", "Hiking"], about: null }),
  // Pledges
  sample({ id: "sample-7", name: "Lena Fischer", type: "pledge", pronouns: "she/her", year: "2030", major: "Undeclared", minor: null, hometown: "Denver, CO", pledgeClass: "Delta", interests: ["Web dev"], about: null }),
  sample({ id: "sample-16", name: "Ryan Murphy", type: "pledge", pronouns: "he/him", year: "2029", major: "Computer Science", minor: null, hometown: "Columbus, OH", pledgeClass: "Delta", interests: ["Game dev"], about: null }),
  // Alumni
  sample({ id: "sample-8", name: "Marcus Kim", type: "alumni", pronouns: "he/him", year: "2026", major: "Computer Science", minor: null, hometown: "Los Angeles, CA", pledgeClass: "Alpha", interests: ["Startups"], about: "Software engineer now. Happy to chat about recruiting." }),
];

export const getSampleProfile = (id: string) => SAMPLE_PROFILES.find((p) => p.id === id) ?? null;

/** The made-up committee leads, one per committee: the first leads this quarter's first committee (A to Z), and so on. */
export const SAMPLE_LEADS = SAMPLE_PROFILES.filter((p) => p.isLead);

const REASONS = ["Midterm that night", "Out of town", "Class until 7", "Feeling sick", null];

/**
 * Made-up RSVPs for one of guests' events: 4 to 10 going and up to 2 who
 * can't, picked from the brothers and pledges. The same each time for an event.
 */
export function sampleRsvps(eventId: string): { going: RsvpPerson[]; cantGo: RsvpPerson[] } {
  let seed = [...eventId].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const next = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32;
  const pool = SAMPLE_PROFILES.filter((p) => p.type !== "alumni" && !SAMPLE_INACTIVE.has(p.id))
    .map((p) => ({ p, order: next() }))
    .sort((a, b) => a.order - b.order)
    .map(({ p }) => ({ id: p.id, name: p.name, imageUrl: p.imageUrl }));
  const going = 4 + Math.floor(next() * 7);
  const cantGo = Math.floor(next() * 3);
  return {
    going: pool.slice(0, going),
    cantGo: pool.slice(going, going + cantGo).map((p) => ({ ...p, reason: REASONS[Math.floor(next() * REASONS.length)] })),
  };
}

/** The made-up brothers who are inactive this quarter (People's Inactive tab, Brothers' points). */
export const SAMPLE_INACTIVE = new Set(["sample-6"]);
