import "@/styles/base/theme.scss";
import "@/styles/base/foundations.css";
import "@/styles/base/branding.css";
import "@/styles/base/controls.css";
import "@/styles/base/feedback.css";
import "@/styles/layout/summaries.css";
import "@/styles/base/dialogs.css";
import "@/styles/base/forms.css";
import "@/styles/layout/pages.css";
import "@/styles/layout/tables.css";
import "@/styles/layout/navigation.css";
import "@/styles/availability/legend.css";
import "@/styles/availability/grid.css";
import "@/styles/availability/editor.css";
import "@/styles/availability/preview.css";
import "@/styles/organizer/ranked-times.css";
import "@/styles/organizer/finalize.css";
import "@/styles/organizer/time-table.css";
import "@/styles/organizer/picker.css";
import "@/styles/organizer/blocked-times.css";
import "@/styles/calendar/toolbar.css";
import "@/styles/calendar/grid.css";
import "@/styles/calendar/cells.css";
import "@/styles/calendar/paint.css";
import "@/styles/calendar/overlays.css";
import "@/styles/calendar/legend.css";
import "@/styles/participants/table.css";
import "@/styles/participants/filters.css";
import "@/styles/participants/notifications.css";
import "@/styles/participants/people.css";
import "@/styles/participants/responsive.css";
import "@/styles/participants/email.css";
import "@/styles/participants/import-sheet.css";
import { AuthProvider } from "@/components/auth/AuthContext";
import SiteFooter from "@/components/layout/SiteFooter";

export const metadata = {
  metadataBase: new URL("https://releviz.com"),
  title: "Releviz",
  description:
    "Create a group scheduling poll, collect availability, and find the best time to meet.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico", type: "image/x-icon", sizes: "64x64" },
      { url: "/brand/releviz-mark.png", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "180x180" }],
  },
  openGraph: {
    title: "Releviz",
    description:
      "Create a group scheduling poll, collect availability, and find the best time to meet.",
    url: "/",
    siteName: "Releviz",
    type: "website",
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "Releviz",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Releviz",
    description:
      "Create a group scheduling poll, collect availability, and find the best time to meet.",
    images: ["/twitter-image.png"],
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f9fa" },
    { media: "(prefers-color-scheme: dark)", color: "#212529" },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <div className="site-shell">
            <div className="site-content">{children}</div>
            <SiteFooter />
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
