import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

const COMPANY_NAME = "NSG Softwares";
const SITE_NAME = "CloudPanel";
const SITE_DESCRIPTION =
  "CloudPanel by NSG Softwares is a professional Windows cloud server management system — monitor server health in real time, manage partners, resellers, and customers, control subscriptions, and automate server operations from a single unified dashboard.";
const SITE_URL = "https://cloudpanel.nsgsoftwares.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} | ${COMPANY_NAME} — Windows Server Management System`,
    template: `%s — ${SITE_NAME} | ${COMPANY_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "CloudPanel",
    "NSG Softwares",
    "Windows server management system",
    "cloud server dashboard",
    "server monitoring software",
    "partner and reseller management",
    "subscription management platform",
    "server automation",
  ],
  authors: [{ name: COMPANY_NAME, url: "https://nsgsoftwares.com" }],
  creator: COMPANY_NAME,
  publisher: COMPANY_NAME,
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/logo_16.png", sizes: "16x16", type: "image/png" },
      { url: "/logo_32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [
      { url: "/logo_192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: ["/logo_32.png"],
  },
  openGraph: {
    type: "website",
    siteName: `${SITE_NAME} by ${COMPANY_NAME}`,
    title: `${SITE_NAME} — Windows Server Management System`,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    images: [
      {
        url: "/logo_192.png",
        width: 192,
        height: 192,
        alt: `${SITE_NAME} by ${COMPANY_NAME}`,
      },
    ],
  },
  twitter: {
    card: "summary",
    title: `${SITE_NAME} — Windows Server Management System`,
    description: SITE_DESCRIPTION,
    images: ["/logo_192.png"],
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
