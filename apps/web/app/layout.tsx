import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Docs to S3",
  description: "Export Google Drive documents to Amazon S3",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
