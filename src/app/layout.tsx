import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TruthLens — Evidence-Based Fact-Checking & Prompt Engineering Workbench",
  description:
    "AI-powered, evidence-grounded fact-checking workbench with multi-stage prompt engineering, independent verification, citation validation, and systematic evaluation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAF9F6] text-[#111827] antialiased selection:bg-indigo-100 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}
