import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Fraunces, Source_Sans_3 } from "next/font/google";
import "./globals.css";

// The chapter website's fonts (uchicagoktp.com): Source Sans 3 for text (Greek is
// for the ΚΘΠ letters) and Fraunces for titles.
const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin", "greek"],
});
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz"],
});

export const metadata: Metadata = {
  title: "KTP Hub",
  description: "Our chapter's events and announcements, with notifications.",
  appleWebApp: { capable: true, title: "KTP Hub", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  // The phone's bar color: KTP blue, or the dark page color in dark mode.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#194483" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0c0d" },
  ],
  // Lets the tab bar sit above the iPhone home indicator (safe-area padding).
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sourceSans.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans text-[17px] leading-normal">
        <ClerkProvider
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          appearance={{
            variables: { colorPrimary: "#234c8b" },
            // Clerk's forms ease in like the app's pages.
            elements: { rootBox: "animate-page-in motion-reduce:animate-none" },
          }}
          localization={{
            signUp: {
              start: {
                // The app knows members by the email on the chapter roster.
                subtitle: "In the chapter? Use the email the chapter has on file. Anyone else can join as a guest.",
              },
            },
          }}
        >
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
