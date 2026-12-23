"use client";

import Link from "next/link";
import { useState } from "react";
import { MenuIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { NavCategory } from "@/server/catalog";

export function MobileNav({ categories }: { categories: NavCategory[] }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Open menu"
        >
          <MenuIcon />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-80 overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Shop</SheetTitle>
        </SheetHeader>
        {/* Each link fills its row and is 36px tall, so it's easy to tap. */}
        <nav aria-label="Mobile" className="flex flex-col gap-4 px-4 pb-8">
          {categories.map((category) => (
            <div key={category.id}>
              <Link
                href={`/c/${category.slug}`}
                onClick={close}
                className="block py-2 font-medium"
              >
                {category.name}
              </Link>
              {category.children.length > 0 && (
                <ul className="flex flex-col border-l pl-3">
                  {category.children.map((child) => (
                    <li key={child.id}>
                      <Link
                        href={`/c/${child.slug}`}
                        onClick={close}
                        className="block py-2 text-sm text-muted-foreground hover:text-foreground"
                      >
                        {child.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
