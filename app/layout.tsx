
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "نافذة العالم | أخبار العراق والعالم",
    template: "%s | نافذة العالم",
  },
  description:
    "نافذة العالم منصة إخبارية عربية تقدم آخر أخبار العراق والعالم والسياسة والاقتصاد والتكنولوجيا، مع تقارير وتحليلات ومعلومات موثوقة.",
  applicationName: "نافذة العالم",
  keywords: [
    "أخبار العراق",
    "أخبار العالم",
    "أخبار اليوم",
    "الاقتصاد",
    "السياسة",
    "التكنولوجيا",
    "نافذة العالم",
  ],
  openGraph: {
    type: "website",
    locale: "ar_IQ",
    siteName: "نافذة العالم",
    title: "نافذة العالم | العالم بين يديك",
    description:
      "أخبار موثوقة.. رؤية أوسع.. معرفة بلا حدود.",
  },
  twitter: {
    card: "summary_large_image",
    title: "نافذة العالم | العالم بين يديك",
    description:
      "أخبار موثوقة.. رؤية أوسع.. معرفة بلا حدود.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body className="antialiased">{children}</body>
    </html>
  );
}
