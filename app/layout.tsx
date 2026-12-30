import type { Metadata } from "next";
import { Cinzel, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
});

const plex = IBM_Plex_Mono({
  variable: "--font-plex",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Bloody OS",
  description: "A living desktop written in Blood, with PinHead as the resident helper for people and visiting agents.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${cinzel.variable} ${plex.variable} dark h-full antialiased`}>
      <body className="min-h-full bg-[#090103] font-sans text-[#f6e6e4]">{children}</body>
    </html>
  );
}
