"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  Receipt,
  Settings,
  Users,
  Wallet,
  HandCoins,
} from "lucide-react";
const links = [
  ["/", "Overview", LayoutDashboard],
  ["/students", "Students", GraduationCap],
  ["/fees", "Fee vouchers", Receipt],
  ["/inventory", "Books & copies", BookOpen],
  ["/staff", "Teachers & staff", Users],
  ["/salaries", "Salaries", Wallet],
  ["/expenses", "Expenses", HandCoins],
  ["/settings", "Settings", Settings],
] as const;
export function Navigation() {
  const path = usePathname();
  return (
    <nav aria-label="Main navigation" className="nav-links">
      {links.map(([href, label, Icon]) => (
        <Link
          href={href}
          key={href}
          className={
            (href === "/" ? path === href : path.startsWith(href))
              ? "selected"
              : ""
          }
        >
          <Icon size={19} aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}
