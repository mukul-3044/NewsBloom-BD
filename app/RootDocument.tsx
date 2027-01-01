import type { Metadata, Viewport } from "next";
import "./style.css";
import { Hind_Siliguri, Manrope } from "next/font/google";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-hind-siliguri",
  preload: false,
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["500", "700", "800"],
  display: "swap",
  variable: "--font-manrope",
  preload: false,
});
import Script from "next/script";
import { LanguageProvider } from "./LanguageProvider";
import PwaRegister from "./PwaRegister";
import WebVitals from "./WebVitals";
import PushSubscribe from "./PushSubscribe";

const siteUrl = "https://www.newsbloombd.com";
const configuredGaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "G-G0G037KTLL";
const gaId = /^G-[A-Z0-9]+$/.test(configuredGaId) ? configuredGaId : null;
export const siteViewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#102f23",
  viewportFit: "cover",
};
export const siteMetadata: Metadata = {
  metadataBase: new URL(siteUrl),

  verification: process.env.GOOGLE_SITE_VERIFICATION?.trim()
    ? {
        google: process.env.GOOGLE_SITE_VERIFICATION.trim(),
      }
    : undefined,

  title: {
    default: "NEWSBLOOM BD | See Beyond the Headlines",
    template: "%s | NEWSBLOOM BD",
  },

  description:
    "NEWSBLOOM BD — বাংলাদেশের জাতীয়, আন্তর্জাতিক, রাজনীতি, কৃষি ও গ্রামীণ অর্থনীতি, ব্যবসা, খেলাধুলা, বিজ্ঞান, শিক্ষা ও বিশ্বের সর্বশেষ সংবাদ।",

  applicationName: "NEWSBLOOM BD",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "NEWSBLOOM BD",
  },

  keywords: [
    "NEWSBLOOM BD",
    "Bangladesh news",
    "বাংলাদেশ সংবাদ",
    "জাতীয় সংবাদ",
    "আন্তর্জাতিক সংবাদ",
    "কৃষি ও গ্রামীণ অর্থনীতি",
    "বাংলাদেশের সর্বশেষ সংবাদ",
  ],

  icons: {
    icon: "/newsbloom-bd-favicon.png",
    shortcut: "/newsbloom-bd-favicon.png",
    apple: "/newsbloom-bd-favicon.png",
  },

  openGraph: {
    type: "website",
    locale: "bn_BD",
    url: siteUrl,
    siteName: "NEWSBLOOM BD",
    title: "NEWSBLOOM BD | See Beyond the Headlines",
    description:
      "বাংলাদেশ ও বিশ্বের সর্বশেষ সংবাদ, তথ্য ও বিশ্লেষণ।",
    images: ["/newsbloom-bd-logo.png"],
  },

  twitter: {
    card: "summary_large_image",
    title: "NEWSBLOOM BD | See Beyond the Headlines",
    description:
      "বাংলাদেশ ও বিশ্বের সর্বশেষ সংবাদ, তথ্য ও বিশ্লেষণ।",
    images: ["/newsbloom-bd-logo.png"],
  },

  robots: {
    index: true,
    follow: true,

    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export default function RootDocument({
  children,
  language,
}: {
  children: React.ReactNode;
  language: "bn" | "en";
}) {
  return (
    <html lang={language} className={`${hindSiliguri.variable} ${manrope.variable}`}>
      <body>
        {gaId && <>
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){window.dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', ${JSON.stringify(gaId)});
          `}
        </Script>
        </>}
        <LanguageProvider initialLanguage={language}>
          {children}
        </LanguageProvider>
        <PwaRegister />
        <WebVitals />
        <PushSubscribe />
      </body>
    </html>
  );
}
