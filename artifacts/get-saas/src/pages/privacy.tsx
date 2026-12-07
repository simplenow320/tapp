import { Link } from "wouter";
import { BRAND, tone, type } from "@/lib/ui";

// Public page. Plain-language privacy policy for the hosted tapp service.
// Keep it in sync with what the code actually stores.

const UPDATED = "December 7, 2026";

const SECTIONS: Array<{ h: string; body: React.ReactNode }> = [
  {
    h: "Who we are",
    body: (
      <p>
        tapp is run by Simple Now LLC ("we"). This policy covers the hosted service at tapppro.com. If someone runs
        their own copy of the open source code, their copy is theirs, and this policy does not cover it.
      </p>
    ),
  },
  {
    h: "What we collect",
    body: (
      <ul>
        <li><strong>Your account:</strong> your name, email address and a scrambled (hashed) version of your password. If you sign in with Google, we get your name and email from Google. We never see your Google password.</li>
        <li><strong>Your projects:</strong> project names, the website addresses you connect, the fields you set up, the text, images, links and prices you or your clients save, drafts, and a history of who changed what.</li>
        <li><strong>Invites:</strong> the email addresses of clients you invite.</li>
        <li><strong>Billing:</strong> if you upgrade, Stripe handles your card. We never see or store card numbers. We keep your Stripe customer ID, your plan and your subscription status.</li>
        <li><strong>Sign-in cookie:</strong> one cookie that keeps you logged in. No advertising or tracking cookies.</li>
        <li><strong>Basic logs:</strong> server logs for security and fixing bugs. For connections from AI coding assistants we also log the IP address and browser type.</li>
      </ul>
    ),
  },
  {
    h: "How we use it",
    body: (
      <ul>
        <li>To run tapp: log you in, save and publish your content, and show your clients only what you allow.</li>
        <li>To send emails you need, like invites and password resets.</li>
        <li>To bill you if you choose a paid plan.</li>
        <li>To keep the service safe and fix problems.</li>
      </ul>
    ),
  },
  {
    h: "What we never do",
    body: (
      <p>
        We do not sell your data. We do not show ads. We do not use your content or your clients' content to train AI
        models.
      </p>
    ),
  },
  {
    h: "Who helps us run tapp",
    body: (
      <ul>
        <li><strong>Replit</strong> hosts the app.</li>
        <li><strong>Supabase</strong> hosts the database.</li>
        <li><strong>Stripe</strong> handles payments.</li>
        <li><strong>SendGrid</strong> sends our emails.</li>
        <li><strong>Google</strong> handles "Continue with Google" sign-in, only if you use it.</li>
      </ul>
    ),
  },
  {
    h: "Your choices",
    body: (
      <p>
        You can change your name and password in Settings. To get a copy of your data, or to delete your account and
        everything in it, email <a href="mailto:info@simplenow.co">info@simplenow.co</a>. We will take care of it within
        30 days. If you are a client of a builder who uses tapp, you can also ask that builder.
      </p>
    ),
  },
  {
    h: "How long we keep it",
    body: (
      <p>
        We keep your data while your account is open. When you delete your account, we remove your data, except what we
        must keep for taxes and billing records.
      </p>
    ),
  },
  {
    h: "Children",
    body: <p>tapp is for builders and businesses. It is not meant for anyone under 13.</p>,
  },
  {
    h: "Changes",
    body: <p>If we change this policy in a way that matters, we will email account owners before it takes effect.</p>,
  },
  {
    h: "Contact",
    body: (
      <p>
        Questions? Email <a href="mailto:info@simplenow.co">info@simplenow.co</a>.
      </p>
    ),
  },
];

export default function Privacy() {
  return (
    <div style={{ minHeight: "100dvh", background: BRAND.paper, color: BRAND.ink }}>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "64px 24px 96px" }}>
        <Link href="/" style={{ fontSize: type.sm, color: tone[500] }}>← tapp</Link>
        <h1 style={{ fontSize: 40, fontWeight: 700, letterSpacing: "-0.02em", margin: "24px 0 8px" }}>Privacy policy</h1>
        <p style={{ fontSize: type.sm, color: tone[500], margin: "0 0 40px" }}>Last updated {UPDATED}</p>
        {SECTIONS.map((s) => (
          <section key={s.h} style={{ marginBottom: 32 }}>
            <h2 style={{ fontSize: type.lg, fontWeight: 700, margin: "0 0 10px" }}>{s.h}</h2>
            <div style={{ fontSize: type.base, lineHeight: 1.7, color: tone[700] }}>{s.body}</div>
          </section>
        ))}
      </div>
    </div>
  );
}
