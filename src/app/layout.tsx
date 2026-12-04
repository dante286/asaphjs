import type { Metadata } from "next";
import { cookies } from "next/headers";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Asaph — collection management",
  description: "Every collection you keep, on one schema.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // From the cookie, not the session, so /auth and public pages get it too
  // without a database read. Every page is per-request already (the CSP nonce),
  // so reading a cookie here costs no static rendering. On a signed-in page,
  // `ThemeSync` corrects a missing or stale cookie from the saved preference.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <html lang="en" data-theme={theme}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
