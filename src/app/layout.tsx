import type { Metadata } from "next";
import { Geist, Geist_Mono, Fraunces } from "next/font/google";
import "./globals.css";
import BotanicalFrame from "@/components/BotanicalFrame";
import SeasonalAtmosphere from "@/components/SeasonalAtmosphere";
import MomentWidget from "@/components/seasonal/MomentWidget";
import MomentBanner from "@/components/seasonal/MomentBanner";
import BirthdayMoment from "@/components/seasonal/BirthdayMoment";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Editorial serif used sparingly for the AIRA wordmark and section headings —
// everything else stays on Geist Sans for readability.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "AIRA",
  description: "Personal AI assistant",
};

const THEME_SCRIPT = `
(function () {
  try {
    var t = localStorage.getItem("aira-theme");
    if (t === "light" || t === "dark") {
      document.documentElement.setAttribute("data-theme", t);
    }
    var accent = localStorage.getItem("aira-accent");
    if (accent && accent !== "lavender") {
      var isDark = t === "dark" || (t !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      var presets = {
        periwinkle: { light: ["#4a5aa0", "#6e7fbf"], dark: ["#9aaee8", "#b9c6f0"] },
        mauve: { light: ["#6b4a5f", "#8c6e82"], dark: ["#c79cb8", "#dcb9cf"] },
        champagne: { light: ["#a6824f", "#cbb088"], dark: ["#cbb088", "#e3cba0"] }
      };
      var preset = presets[accent];
      if (preset) {
        var pair = isDark ? preset.dark : preset.light;
        var root = document.documentElement.style;
        root.setProperty("--accent-sage", pair[0]);
        root.setProperty("--accent-lavender", pair[1]);
        root.setProperty("--accent-gradient", "linear-gradient(135deg, " + pair[0] + ", " + pair[1] + ")");
      }
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <SeasonalAtmosphere />
        <BotanicalFrame />
        <div className="relative z-10 flex min-h-full flex-1 flex-col">{children}</div>
        <MomentBanner />
        <BirthdayMoment />
        <MomentWidget />
      </body>
    </html>
  );
}
