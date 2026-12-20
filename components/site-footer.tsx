"use client";

import PushpinTearFooter from "@/components/ui/pushpin-tear-footer";
import { SIGNUP_EMAIL_KEY } from "@/lib/signup-handoff";

const REPO = "https://github.com/Harsh-DevOps117/WINTER-HACK";

/** Fog Mode's landing-page footer: the torn-poster footer in the sky theme. */
export function SiteFooter({
  cta,
  signedIn,
  className,
}: {
  cta: { href: string; label: string };
  signedIn: boolean;
  className?: string;
}) {
  return (
    <PushpinTearFooter
      className={className}
      brand={
        <>
          fog mode<span style={{ color: "#1663d6" }}>.</span>
        </>
      }
      name="Fog Mode"
      tagline="make every connection"
      logoHref="#main-content"
      socials={[
        { icon: "github", label: "Source on GitHub", href: REPO },
        { icon: "chat", label: "Ask Fog Mode", href: "#main-content" },
      ]}
      action={{ label: cta.label, href: cta.href }}
      newsletter={
        signedIn
          ? null
          : {
              label: "Get an email the moment your change is at risk",
              placeholder: "you@example.com",
              button: "Continue to sign up",
              sentLabel: "taking you to sign up…",
            }
      }
      onSubscribe={(email) => {
        try {
          sessionStorage.setItem(SIGNUP_EMAIL_KEY, email);
        } catch {
          // Without storage, sign-up simply starts with an empty field.
        }
        window.location.assign("/signup");
      }}
      status={{ label: "Live checks every 5 minutes", href: "#honest" }}
      mark="Fog season 2026"
      timeZone="Asia/Kolkata"
      timeLabel="IST"
      columns={[
        {
          title: "product",
          links: [
            { label: "Route map", href: "#map" },
            { label: "Ask by voice", href: "#ask" },
            { label: "Reliability", href: "#honest" },
          ],
          cta: { label: "start.", href: cta.href },
        },
        {
          title: "help",
          links: [
            { label: "FAQ", href: "#faq" },
            {
              label: signedIn ? "Your journeys" : "Sign in",
              href: signedIn ? "/" : "/login",
            },
            { label: "Source", href: REPO },
          ],
          cta: { label: "ask.", href: "#main-content" },
        },
      ]}
      chat={{ label: "ask fog mode", href: "#main-content" }}
      sideLinks={[
        { icon: "globe", label: "train data", href: "https://railkit.in" },
        { icon: "doc", label: "docs", href: `${REPO}#readme` },
      ]}
      copyright="© 2026 Fog Mode"
      credit="Not affiliated with Indian Railways"
      handle={{ label: "Built on AWS", href: "#aws" }}
      sheet="#1663d6"
      paper="#f3f7fc"
      sheetInk="#ffffff"
      paperInk="#101a2b"
      seed={7}
      fontSans='"DM Sans", Arial, sans-serif'
    />
  );
}
