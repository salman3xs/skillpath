import type { ReactNode } from "react";
import { Logo } from "@/lib/brand";
import { Shell } from "@/lib/ui";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Shell>
      <Logo />
      {children}
    </Shell>
  );
}
