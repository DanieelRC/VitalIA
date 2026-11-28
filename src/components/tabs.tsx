"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import clsx from "clsx";

export function Tabs({ base, items }: { base: string; items: { href: string; label: string }[] }) {
  const path = usePathname();
  const nav = useRef<HTMLElement>(null);
  // En el teléfono las pestañas se desplazan de lado: la activa siempre queda a la vista (sin mover la página)
  useEffect(() => {
    const n = nav.current, a = n?.querySelector<HTMLElement>("[aria-current=page]");
    if (n && a) n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2;
  }, [path]);
  return (
    <nav ref={nav} className="no-print -mx-4 mb-6 flex gap-1.5 overflow-x-auto overscroll-x-contain px-4 pb-1 text-sm [mask-image:linear-gradient(to_right,transparent,#000_16px,#000_calc(100%-24px),transparent)] [scrollbar-width:none] sm:mx-0 sm:px-0 sm:[mask-image:none]">
      {items.map((t) => {
        const href = base + t.href;
        const active = t.href === "" ? path === base : path.startsWith(href);
        return (
          <Link key={t.href} href={href} aria-current={active ? "page" : undefined}
            className={clsx("inline-flex min-h-10 items-center whitespace-nowrap rounded-full px-3.5 transition-[background-color,color] duration-200 sm:min-h-0 sm:py-1.5", active ? "bg-text font-semibold text-bg" : "text-muted hover:bg-surface-2 hover:text-text")}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
