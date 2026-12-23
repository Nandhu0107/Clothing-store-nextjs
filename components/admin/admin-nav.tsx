"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgePercentIcon,
  FolderTreeIcon,
  ImageIcon,
  LayersIcon,
  LayoutDashboardIcon,
  type LucideIcon,
  PackageIcon,
  RulerIcon,
  SettingsIcon,
  StarIcon,
  ShoppingCartIcon,
  UndoIcon,
  UsersIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon; ready: boolean };

// `ready: false` items are shown so the roadmap is visible; they become links
// as each phase lands.
const NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboardIcon, ready: true },
  { href: "/admin/products", label: "Products", icon: PackageIcon, ready: true },
  { href: "/admin/categories", label: "Categories", icon: FolderTreeIcon, ready: true },
  { href: "/admin/collections", label: "Collections", icon: LayersIcon, ready: true },
  { href: "/admin/size-charts", label: "Size charts", icon: RulerIcon, ready: true },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCartIcon, ready: true },
  { href: "/admin/returns", label: "Returns", icon: UndoIcon, ready: true },
  { href: "/admin/customers", label: "Customers", icon: UsersIcon, ready: true },
  { href: "/admin/reviews", label: "Reviews", icon: StarIcon, ready: true },
  { href: "/admin/banners", label: "Banners", icon: ImageIcon, ready: true },
  { href: "/admin/coupons", label: "Coupons", icon: BadgePercentIcon, ready: true },
  { href: "/admin/settings", label: "Settings", icon: SettingsIcon, ready: true },
];

/** Reads the current path to highlight the active item; wrap in <Suspense>. */
export function AdminNav() {
  return <AdminNavLinks pathname={usePathname()} />;
}

/** The menu itself; `pathname: null` renders it with nothing highlighted. */
export function AdminNavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Admin" className="flex flex-col gap-1">
      {NAV.map(({ href, label, icon: Icon, ready }) => {
        const active =
          pathname !== null &&
          (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
        const className = cn(
          "flex items-center gap-3 rounded-md px-3 py-2 text-sm",
          active
            ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
            : "text-sidebar-foreground/80",
          ready ? "hover:bg-sidebar-accent" : "cursor-not-allowed opacity-50",
        );

        return ready ? (
          <Link
            key={href}
            href={href}
            className={className}
            aria-current={active ? "page" : undefined}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        ) : (
          <span key={href} className={className} aria-disabled>
            <Icon className="size-4" />
            {label}
            <span className="ml-auto text-[10px] tracking-wide uppercase">
              Soon
            </span>
          </span>
        );
      })}
    </nav>
  );
}
