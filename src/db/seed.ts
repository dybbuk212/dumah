import { randomBytes } from "crypto";
import { db } from "@/db";
import { storedSecret } from "@/lib/secrets";
import {
  activities,
  apiKeys,
  campaigns,
  contacts,
  dailyMetrics,
  domains,
  segments,
  teamMembers,
  templates,
  workflows,
  workspaceSettings,
} from "@/db/schema";

const publicKey = () => `pk_${randomBytes(24).toString("hex")}`;
const secretKey = () => `sk_${randomBytes(24).toString("hex")}`;

function daysAgo(days: number, hour = 10) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date;
}

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

let seedPromise: Promise<void> | null = null;

async function seed() {
  const existing = await db.select().from(workspaceSettings).limit(1);
  if (existing.length > 0) return;

  await db.insert(workspaceSettings).values({
    id: 1,
    workspaceName: "DUMAH",
    fromName: "Dumah",
    fromEmail: "hello@dumah.email",
    replyTo: "alex@dumah.email",
    timezone: "America/New_York",
    domain: "dumah.email",
    plan: "Scale",
    monthlyLimit: 250000,
    publicKey: publicKey(),
    emailTracking: "enabled",
    customerLanguage: "English (US)",
  });

  await db.insert(campaigns).values([
    {
      name: "The Quiet Dispatch #38",
      subject: "The things worth keeping",
      status: "sent",
      audience: "All subscribers",
      recipients: 14820,
      delivered: 14591,
      opens: 7012,
      clicks: 1304,
      content: "This week, a few things worth slowing down for: one essay, one object, one question to carry with you.\n\nRead The Quiet Dispatch →",
      sentAt: hoursAgo(2),
      createdAt: daysAgo(8),
      updatedAt: hoursAgo(2),
    },
    {
      name: "Product notes: June",
      subject: "Small improvements, thoughtfully made",
      status: "sent",
      audience: "Customers",
      recipients: 8932,
      delivered: 8760,
      opens: 4112,
      clicks: 638,
      content: "This month we made Dumah faster, calmer, and a little more delightful.\n\nSee what’s new →",
      sentAt: daysAgo(3, 9),
      createdAt: daysAgo(7),
      updatedAt: daysAgo(3, 9),
    },
    {
      name: "A warm welcome",
      subject: "You’re in. Here’s what to expect.",
      status: "active",
      audience: "New subscribers",
      recipients: 6240,
      delivered: 6188,
      opens: 3862,
      clicks: 728,
      content: "Welcome. We’re glad you’re here.\n\nExpect thoughtful stories, useful ideas, and the occasional lovely thing — never noise.",
      sentAt: daysAgo(12, 12),
      createdAt: daysAgo(15),
      updatedAt: daysAgo(1),
    },
    {
      name: "Field notes: silence",
      subject: "On saying less and meaning more",
      status: "sent",
      audience: "Engaged readers",
      recipients: 9871,
      delivered: 9701,
      opens: 5233,
      clicks: 891,
      content: "What if the loudest thing an inbox ever received was a considered sentence?\n\nRead the essay →",
      sentAt: daysAgo(6, 14),
      createdAt: daysAgo(9),
      updatedAt: daysAgo(6, 14),
    },
    {
      name: "Your early access invitation",
      subject: "A first look, just for you",
      status: "scheduled",
      audience: "VIP subscribers",
      recipients: 1840,
      delivered: 0,
      opens: 0,
      clicks: 0,
      content: "You’re invited to experience what we’ve been working on. Early access begins tomorrow.",
      sentAt: daysAgo(-2, 9),
      createdAt: daysAgo(2),
      updatedAt: hoursAgo(5),
    },
    {
      name: "June field notes",
      subject: "What we’re learning this month",
      status: "draft",
      audience: "All subscribers",
      recipients: 24892,
      delivered: 0,
      opens: 0,
      clicks: 0,
      content: "A few observations from a month of building, reading, and paying attention.",
      createdAt: daysAgo(1),
      updatedAt: hoursAgo(1),
    },
  ]);

  await db.insert(contacts).values([
    { email: "olivia.martin@example.com", firstName: "Olivia", lastName: "Martin", segment: "VIP", lastActiveAt: hoursAgo(1) },
    { email: "noah.williams@example.com", firstName: "Noah", lastName: "Williams", segment: "Newsletter", lastActiveAt: hoursAgo(3) },
    { email: "emma.chen@example.com", firstName: "Emma", lastName: "Chen", segment: "Customers", lastActiveAt: hoursAgo(6) },
    { email: "liam.brown@example.com", firstName: "Liam", lastName: "Brown", segment: "Newsletter", lastActiveAt: hoursAgo(8) },
    { email: "sophia.garcia@example.com", firstName: "Sophia", lastName: "Garcia", segment: "Engaged", lastActiveAt: daysAgo(1, 14) },
    { email: "ethan.davis@example.com", firstName: "Ethan", lastName: "Davis", segment: "Newsletter", status: "pending", lastActiveAt: daysAgo(1, 11) },
    { email: "ava.wilson@example.com", firstName: "Ava", lastName: "Wilson", segment: "VIP", lastActiveAt: daysAgo(2, 16) },
    { email: "lucas.moore@example.com", firstName: "Lucas", lastName: "Moore", segment: "Customers", lastActiveAt: daysAgo(2, 9) },
    { email: "isabella.taylor@example.com", firstName: "Isabella", lastName: "Taylor", segment: "Newsletter", status: "unsubscribed", lastActiveAt: daysAgo(5, 10) },
    { email: "mason.anderson@example.com", firstName: "Mason", lastName: "Anderson", segment: "Engaged", lastActiveAt: daysAgo(6, 13) },
  ]);

  await db.insert(segments).values([
    {
      name: "Engaged readers",
      description: "Subscribers who open and click regularly.",
      type: "rules",
      rules: JSON.stringify([{ field: "segment", operator: "is", value: "Engaged" }]),
      createdAt: daysAgo(20),
    },
    {
      name: "Customers",
      description: "Everyone who has purchased at least once.",
      type: "rules",
      rules: JSON.stringify([{ field: "segment", operator: "is", value: "Customers" }]),
      createdAt: daysAgo(34),
    },
    {
      name: "VIP list",
      description: "Hand-picked contacts for early access.",
      type: "manual",
      rules: JSON.stringify([{ field: "segment", operator: "is", value: "VIP" }]),
      createdAt: daysAgo(48),
    },
  ]);

  await db.insert(apiKeys).values([
    { name: "Default", key: await storedSecret(secretKey()), access: "Full access", scope: "Any domain", createdAt: daysAgo(90) },
  ]);

  await db.insert(teamMembers).values([
    { name: "Alex Morgan", email: "alex@dumah.email", role: "Owner", status: "active" },
    { name: "Jordan Lee", email: "jordan@dumah.email", role: "Admin", status: "active" },
    { name: "Sam Rivera", email: "sam@dumah.email", role: "Member", status: "invited" },
  ]);

  await db.insert(domains).values([{ domain: "dumah.email", status: "pending" }]);

  await db.insert(workflows).values([
    { name: "Welcome journey", description: "A thoughtful first hello for every new subscriber.", trigger: "Contact subscribed", status: "active", steps: 4, entered: 1248, completed: 1102, updatedAt: hoursAgo(2) },
    { name: "Win back the quiet ones", description: "Reconnect with subscribers who haven’t opened in 60 days.", trigger: "No activity for 60 days", status: "active", steps: 3, entered: 386, completed: 214, updatedAt: daysAgo(1, 15) },
    { name: "Post-purchase care", description: "Help customers get the most from their recent order.", trigger: "Order completed", status: "paused", steps: 5, entered: 942, completed: 861, updatedAt: daysAgo(3, 11) },
    { name: "Birthday note", description: "Send a personal note and a little something special.", trigger: "Birthday is today", status: "draft", steps: 2, entered: 0, completed: 0, updatedAt: daysAgo(5, 9) },
  ]);

  await db.insert(templates).values([
    { name: "The quiet launch", category: "Product", subject: "Something new has arrived", content: "Meet the latest addition to Dumah. Considered details, honest materials, and made to last.\n\nDiscover what’s new →", accent: "sage" },
    { name: "A letter from us", category: "Newsletter", subject: "A few things on our minds", content: "Hello friend,\n\nWe’ve been thinking about what makes a message feel human. Here are a few of our favorite examples.\n\nRead the letter →", accent: "sand" },
    { name: "You’re invited", category: "Event", subject: "Save your seat", content: "Join us for an evening of good conversation and new perspectives.\n\nThursday, 6:00 PM\nReserve your place →", accent: "lavender" },
    { name: "A little welcome", category: "Onboarding", subject: "We’re so glad you’re here", content: "Welcome to the community. Here’s a small guide to help you feel at home.\n\nLet’s get started →", accent: "sky" },
    { name: "The weekly edit", category: "Newsletter", subject: "This week, beautifully considered", content: "Five stories, three objects, and one idea worth taking with you into the weekend.\n\nExplore the edit →", accent: "rose" },
    { name: "An offer, with warmth", category: "Promotion", subject: "A treat from us to you", content: "As a thank you for being here, enjoy 15% off your next order.\n\nUse code DUMAH15", accent: "gold" },
  ]);

  await db.insert(activities).values([
    { type: "campaign", title: "The Quiet Dispatch #38 was sent", detail: "14,591 emails delivered", createdAt: hoursAgo(2) },
    { type: "contact", title: "24 new subscribers joined", detail: "Mostly from your homepage form", createdAt: hoursAgo(4) },
    { type: "workflow", title: "Welcome journey completed", detail: "38 contacts finished the workflow", createdAt: hoursAgo(7) },
    { type: "domain", title: "dumah.email is verified", detail: "DKIM and SPF are looking healthy", createdAt: daysAgo(1, 12) },
    { type: "campaign", title: "Product notes: June was sent", detail: "46.2% open rate", createdAt: daysAgo(3, 9) },
    { type: "contact", title: "Segment updated", detail: "VIP list now has 1,840 contacts", createdAt: daysAgo(4, 16) },
  ]);

  const metricValues = [
    [3250, 1412, 228, 46, 3], [3680, 1650, 274, 62, 2], [3420, 1538, 240, 51, 4],
    [4100, 1904, 318, 74, 2], [4520, 2168, 348, 68, 3], [3980, 1780, 282, 59, 2],
    [4860, 2310, 402, 83, 3], [5240, 2536, 438, 76, 2], [4720, 2184, 366, 62, 4],
    [5580, 2742, 492, 91, 2], [6120, 3018, 534, 84, 3], [5840, 2826, 478, 73, 2],
    [6680, 3294, 586, 102, 3], [7120, 3542, 642, 96, 2],
  ];

  await db.insert(dailyMetrics).values(
    metricValues.map(([delivered, opens, clicks, contactsCount, unsubscribes], index) => {
      const day = daysAgo(metricValues.length - index - 1, 12);
      return {
        day: day.toISOString().slice(0, 10),
        delivered,
        opens,
        clicks,
        contacts: contactsCount,
        unsubscribes,
      };
    }),
  );
}

export function ensureSeed() {
  if (!seedPromise) {
    seedPromise = seed().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }
  return seedPromise;
}
