import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";

const sans = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"] });

const serif = localFont({
  variable: "--font-source-serif",
  src: [
    { path: "../../public/fonts/SourceSerif4-Regular.ttf", weight: "400" },
    { path: "../../public/fonts/SourceSerif4-Bold.ttf", weight: "700" },
  ],
});

export const metadata: Metadata = {
  title: "Mutual NDA creator",
  description: "Fill in a Mutual Non-Disclosure Agreement and download it as a PDF.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
