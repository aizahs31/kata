import type { Metadata } from "next";
import { Roboto, Roboto_Mono, Rubik } from "next/font/google";
import "./globals.css";

const roboto = Roboto({ variable: "--font-roboto", subsets: ["latin"], weight: ["400", "500", "700"] });
const robotoMono = Roboto_Mono({ variable: "--font-roboto-mono", subsets: ["latin"] });
const rubik = Rubik({ variable: "--font-rubik", subsets: ["latin"], weight: ["500", "700"] });

export const metadata: Metadata = {
  title: { default: "kata: coding dojo practice", template: "%s · kata" },
  description: "Practise coding dojo belt test questions with locked block code, 10 tests each and an AI review after every run.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${roboto.variable} ${robotoMono.variable} ${rubik.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
