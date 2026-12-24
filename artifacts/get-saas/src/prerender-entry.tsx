import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import LandingPage from "@/pages/landing";

// Used only at build time by scripts/prerender.mjs. Never shipped to the browser.
export function renderLanding() {
  return renderToStaticMarkup(
    <Router ssrPath="/">
      <LandingPage />
    </Router>,
  );
}
