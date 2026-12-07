import { Link } from "wouter";
import type { CSSProperties, ReactNode } from "react";
import { BRAND, tone, type, ease, BrandLogo, mascotPath } from "@/lib/ui";

// The page answers three questions, in order:
//   Who is this for?  People who build apps with AI and now have clients.
//   What is the gap?  Sites built the old way came with an editor. AI-built apps don't.
//   How does it work? Tag what the client can change. They edit. Everything else stays locked.

const eyebrow: CSSProperties = {
  fontSize: type.xs,
  fontWeight: 700,
  letterSpacing: "0.09em",
  textTransform: "uppercase",
  color: tone[500],
  marginBottom: 14,
};

const h2: CSSProperties = {
  fontSize: "clamp(26px, 4vw, 40px)",
  fontWeight: 700,
  letterSpacing: "-0.03em",
  lineHeight: 1.12,
};

const paperSoft = "rgba(250,249,246,0.72)";

const body: CSSProperties = { fontSize: type.base, lineHeight: 1.6, color: tone[600] };

const card: CSSProperties = {
  background: BRAND.surface,
  border: `1px solid ${tone[100]}`,
  borderRadius: 18,
  padding: "26px 24px",
};

function Section({ children, max = 920, pad = "0 24px 96px", center = false }: {
  children: ReactNode; max?: number; pad?: string; center?: boolean;
}) {
  return (
    <section style={{ padding: pad }}>
      <div style={{ maxWidth: max, margin: "0 auto", textAlign: center ? "center" : undefined }}>{children}</div>
    </section>
  );
}

function PrimaryButton({ href, children, testId }: { href: string; children: ReactNode; testId?: string }) {
  return (
    <Link
      href={href}
      data-testid={testId}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        height: 52,
        padding: "0 30px",
        borderRadius: 999,
        background: BRAND.ink,
        color: BRAND.paper,
        fontSize: 15,
        fontWeight: 600,
        letterSpacing: "-0.01em",
        textDecoration: "none",
        transition: `opacity 0.25s ${ease}`,
      }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.opacity = "0.9"; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.opacity = "1"; }}
    >
      {children}
    </Link>
  );
}

export default function LandingPage() {
  return (
    <div style={{ backgroundColor: BRAND.paper, color: BRAND.ink, minHeight: "100dvh" }}>

      {/* ── Hero: who it's for, in one line ─────────────────────────────── */}
      <Section max={780} pad="64px 24px 72px" center>
        <BrandLogo variant="compact" width={240} linkToHome={false} alt="tapp" style={{ margin: "0 auto 40px" }} />
        <h1
          style={{
            fontSize: "clamp(36px, 6.4vw, 64px)",
            fontWeight: 800,
            letterSpacing: "-0.04em",
            lineHeight: 1.02,
            marginBottom: 20,
          }}
        >
          You built it with AI.
          <br />
          Now your client wants to edit it.
        </h1>
        <p style={{ ...body, fontSize: type.md, maxWidth: 560, margin: "0 auto 32px" }}>
          tapp gives your client a simple editor for the parts you choose. They change the words,
          photos and prices. Your code stays locked.
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <PrimaryButton href="/signup" testId="button-hero-cta">Start free</PrimaryButton>
          <a
            href="#watch"
            style={{
              display: "inline-flex",
              alignItems: "center",
              height: 52,
              padding: "0 26px",
              borderRadius: 999,
              border: `1px solid ${tone[200]}`,
              color: BRAND.ink,
              fontSize: 15,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Watch it work
          </a>
        </div>
        <p style={{ fontSize: type.sm, color: tone[500], marginTop: 18 }}>
          Free for your first site · Open source
        </p>
      </Section>

      {/* ── The gap ──────────────────────────────────────────────────────── */}
      <Section>
        <div style={{ textAlign: "center", maxWidth: 720, margin: "0 auto 40px" }}>
          <p style={eyebrow}>The gap</p>
          <h2 style={h2}>
            Sites built the old way came with an editor. Apps built with AI don't.
          </h2>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
          <div style={card}>
            <p style={{ ...eyebrow, marginBottom: 10 }}>Built the old way</p>
            <p style={{ fontSize: type.md, fontWeight: 700, marginBottom: 8, letterSpacing: "-0.01em" }}>
              A login came with the site.
            </p>
            <p style={body}>
              Your client could fix a typo or change a price on their own. Nobody had to call the developer.
            </p>
          </div>
          <div style={{ ...card, background: BRAND.ink, borderColor: BRAND.ink }}>
            <p style={{ ...eyebrow, marginBottom: 10, color: paperSoft }}>Built with AI</p>
            <p style={{ fontSize: type.md, fontWeight: 700, marginBottom: 8, letterSpacing: "-0.01em", color: BRAND.paper }}>
              No editor. Just you.
            </p>
            <p style={{ ...body, color: paperSoft }}>
              Every "can you change one word?" lands on you. Your other choice is handing over the code and hoping
              nothing breaks.
            </p>
          </div>
        </div>
        <p
          style={{
            textAlign: "center",
            marginTop: 32,
            fontSize: "clamp(20px, 3vw, 26px)",
            fontWeight: 700,
            letterSpacing: "-0.02em",
          }}
        >
          tapp is the missing editor.
        </p>
      </Section>

      {/* ── Watch ────────────────────────────────────────────────────────── */}
      <section id="watch" style={{ padding: "0 24px 96px", scrollMarginTop: 24 }}>
        <div style={{ maxWidth: 880, margin: "0 auto" }}>
          <div
            style={{
              position: "relative",
              paddingTop: "56.25%",
              borderRadius: 20,
              overflow: "hidden",
              background: tone[100],
            }}
          >
            <iframe
              src="https://www.youtube-nocookie.com/embed/fJVh5Z-QgtM?rel=0"
              title="tapp in 60 seconds"
              loading="lazy"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
            />
          </div>
        </div>
      </section>

      {/* ── Who it's for ─────────────────────────────────────────────────── */}
      <Section>
        <div style={{ textAlign: "center", maxWidth: 680, margin: "0 auto 40px" }}>
          <p style={eyebrow}>Who it's for</p>
          <h2 style={h2}>For people who build with AI and now have clients.</h2>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
          {[
            { title: "You", text: "You build sites and apps for others with Replit, Cursor, Lovable or any AI tool. You want to keep building, not keep editing." },
            { title: "Your client", text: "The business owner you built it for. They just want to change a price, swap a photo or update their hours." },
            { title: "The deal", text: "They get an editor for the parts you pick. You keep the code, the layout and the keys." },
          ].map((item) => (
            <div key={item.title} style={card}>
              <p style={{ fontSize: type.md, fontWeight: 700, marginBottom: 8, letterSpacing: "-0.01em" }}>{item.title}</p>
              <p style={body}>{item.text}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* ── How it works ─────────────────────────────────────────────────── */}
      <Section max={760}>
        <p style={{ ...eyebrow, textAlign: "center", marginBottom: 12 }}>How it works</p>
        <h2 style={{ ...h2, textAlign: "center", marginBottom: 40 }}>Set it up once. Then let them edit.</h2>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 32, alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {[
              { n: "1", title: "Build your app with AI", text: "Any tool, any stack." },
              { n: "2", title: "Drop tapp into your app", text: "One time. Set up in minutes." },
              { n: "3", title: "Tag what your client can change", text: "Text, images, links, prices. Everything else stays locked." },
              { n: "4", title: "Invite your client", text: "They log in, type it, hit save, and it's live. Want to approve changes first? Turn on review." },
            ].map((step, i, arr) => (
              <div key={step.n} style={{ display: "flex", gap: 18 }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: "50%",
                      flexShrink: 0,
                      background: BRAND.ink,
                      color: BRAND.paper,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    {step.n}
                  </div>
                  {i < arr.length - 1 && <div style={{ width: 1, flex: 1, background: tone[200], margin: "6px 0" }} />}
                </div>
                <div style={{ paddingBottom: i < arr.length - 1 ? 22 : 0, paddingTop: 2 }}>
                  <p style={{ fontSize: type.md, fontWeight: 700, marginBottom: 4, letterSpacing: "-0.01em" }}>{step.title}</p>
                  <p style={body}>{step.text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="landing-mascot-side" aria-hidden="true" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            <img
              src={mascotPath}
              alt=""
              draggable={false}
              style={{ width: 140, height: 140, objectFit: "contain", display: "block", userSelect: "none" }}
            />
          </div>
        </div>
      </Section>

      {/* ── Control ──────────────────────────────────────────────────────── */}
      <Section max={880} pad="0 24px 80px">
        <div style={{ background: BRAND.ink, borderRadius: 22, padding: "44px 36px", textAlign: "center" }}>
          <p
            style={{
              fontSize: "clamp(20px, 3vw, 26px)",
              fontWeight: 700,
              color: BRAND.paper,
              letterSpacing: "-0.02em",
              lineHeight: 1.3,
              maxWidth: 560,
              margin: "0 auto 10px",
            }}
          >
            Your client edits the content. You keep the code.
          </p>
          <p style={{ ...body, color: paperSoft, maxWidth: 520, margin: "0 auto" }}>
            Every change is saved, so you can see who changed what. Layout, permissions and access stay with you.
          </p>
        </div>
      </Section>

      {/* ── Open source ──────────────────────────────────────────────────── */}
      <Section max={680} center>
        <p style={eyebrow}>Open source</p>
        <h2 style={{ ...h2, marginBottom: 14 }}>Read the code. Run it yourself. Or let us host it.</h2>
        <p style={{ ...body, marginBottom: 20 }}>
          tapp is open source, so your client's site never depends on a black box.
        </p>
        <a
          href="https://github.com/simplenow320/tapp"
          target="_blank"
          rel="noopener noreferrer"
          style={{ fontSize: type.base, fontWeight: 600, color: BRAND.ink }}
        >
          github.com/simplenow320/tapp
        </a>
      </Section>

      {/* ── Final CTA ────────────────────────────────────────────────────── */}
      <Section pad="0 24px 64px" center>
        <p style={{ fontSize: "clamp(24px, 4vw, 34px)", fontWeight: 700, letterSpacing: "-0.025em", marginBottom: 12, lineHeight: 1.2 }}>
          Built it with AI? Let your clients edit it.
        </p>
        <p style={{ fontSize: type.sm, color: tone[500], marginBottom: 24 }}>Free for your first site.</p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <PrimaryButton href="/signup">Start free</PrimaryButton>
          <Link
            href="/login"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              height: 52,
              padding: "0 28px",
              borderRadius: 999,
              color: BRAND.ink,
              fontSize: 15,
              fontWeight: 600,
              textDecoration: "none",
              border: `1px solid ${tone[200]}`,
            }}
          >
            Sign in
          </Link>
        </div>
      </Section>

      <footer style={{ padding: "24px 24px 40px", textAlign: "center", fontSize: type.xs, color: tone[400] }}>
        © {new Date().getFullYear()} Troy Evans ·{" "}
        <a href="https://github.com/simplenow320/tapp" target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "underline" }}>
          Open source on GitHub
        </a>
        {" "}·{" "}
        <a href="/privacy" style={{ color: "inherit", textDecoration: "underline" }}>Privacy</a>
      </footer>
    </div>
  );
}
