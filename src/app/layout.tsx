import type { Metadata } from "next";
import {
  Courier_Prime,
  IBM_Plex_Mono,
  Inter,
  Noto_Serif,
} from "next/font/google";
import { cookies } from "next/headers";
import { I18nProvider } from "@/components/providers/I18nProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { BRAND_CONFIG } from "@/config/brand";
import { normalizeLocale } from "@/i18n";
import type { UiTheme } from "@/lib/domain/enums";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-screenplay-mono",
  display: "swap",
});

const courierPrime = Courier_Prime({
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-courier-prime",
  display: "swap",
});

const notoSerif = Noto_Serif({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${BRAND_CONFIG.productName} — Professional Screenwriting Workspace`,
  description:
    "Human-first, zero-AI screenwriting and story development platform.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const initialLocale = normalizeLocale(
    cookieStore.get(BRAND_CONFIG.localeCookieName)?.value
  );
  const rawTheme = cookieStore.get(BRAND_CONFIG.themeCookieName)?.value;
  const initialTheme: UiTheme = rawTheme === "dark" ? "dark" : "light";

  return (
    <html
      lang={initialLocale}
      data-theme={initialTheme}
      className={`${inter.variable} ${ibmPlexMono.variable} ${courierPrime.variable} ${notoSerif.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased">
        <ThemeProvider initialTheme={initialTheme}>
          <I18nProvider initialLocale={initialLocale}>{children}</I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
