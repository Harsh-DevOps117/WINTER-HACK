import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: { default: "Fog Mode — A calmer way home", template: "%s · Fog Mode" },
  description:
    "Two trains. One less worry. Monitor your train connection, get a heads-up when it is at risk, and find the next possible service.",
  robots: { index: false, follow: false },
  applicationName: "Fog Mode",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f8fc",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
