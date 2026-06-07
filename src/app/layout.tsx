import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tomodachi Universal Pet",
  description: "A shared realtime community virtual pet powered by SpaceTimeDB."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
