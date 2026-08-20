import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Agenda SSD — Recepção",
};

export default function DisplayLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
