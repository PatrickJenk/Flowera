'use client';
import { cx } from '@flowera/ui';
import { Menu, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { ICONS } from './icons';
import { LogoutButton } from './logout-button';

export interface NavSection {
  title?: string;
  items: Array<{ href: string; label: string; icon: string; exact?: boolean }>;
}

interface AppShellProps {
  homeHref: string;
  contextLabel: string;
  contextName: string;
  sections: NavSection[];
  user: { displayName: string; detail: string };
  switchHref?: string;
  brandColor?: string;
  /** Logo des Mandanten (gleicher Origin); wird auf weissem Grund angezeigt. */
  contextLogoUrl?: string | null;
  children: ReactNode;
}

/** Grundlayout mit Sidebar-Navigation; auf kleinen Bildschirmen als ausklappbares Menü. */
export function AppShell({
  homeHref,
  contextLabel,
  contextName,
  sections,
  user,
  switchHref,
  brandColor,
  contextLogoUrl,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const style = brandColor
    ? ({ '--color-primary': brandColor, '--color-primary-hover': `color-mix(in srgb, ${brandColor} 82%, black)` } as CSSProperties)
    : undefined;

  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  const sidebar = (
    <nav aria-label="Hauptnavigation" className="flex h-full flex-col bg-sidebar text-sidebar-text">
      <div className="px-5 pt-5 pb-4">
        <Link href={homeHref} className="block w-32">
          <Image src="/brand/flowera-logo-negativ.svg" alt="Flowera" width={350} height={120} priority className="h-auto w-full" />
        </Link>
        <div className="mt-4 rounded-md bg-white/5 px-3 py-2.5">
          {contextLogoUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- geschützte API-Ressource (Session), keine Bildoptimierung
            <img src={contextLogoUrl} alt={`Logo ${contextName}`} className="mb-2 h-10 max-w-full rounded bg-white object-contain p-1" />
          )}
          <p className="text-[11px] font-medium tracking-wide text-slate-400 uppercase">{contextLabel}</p>
          <p className="truncate text-sm font-semibold text-white" title={contextName}>
            {contextName}
          </p>
          {switchHref && (
            <Link href={switchHref} className="mt-1 inline-block text-xs text-sidebar-active underline-offset-2 hover:underline">
              Wechseln
            </Link>
          )}
        </div>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {sections.map((section, index) => (
          <div key={section.title ?? index}>
            {section.title && (
              <p className="px-2 pb-1.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{section.title}</p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = ICONS[item.icon] ?? ICONS.dashboard!;
                const active = isActive(item.href, item.exact);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={cx(
                        'flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors',
                        active ? 'bg-white/10 text-white' : 'hover:bg-white/5 hover:text-white',
                      )}
                    >
                      <Icon className={cx('size-4', active && 'text-sidebar-active')} aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 px-5 py-4">
        <p className="truncate text-sm font-medium text-white">{user.displayName}</p>
        <p className="truncate text-xs text-slate-400">{user.detail}</p>
        <LogoutButton className="mt-3 inline-flex items-center gap-2 text-sm text-sidebar-text hover:text-white" />
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[16rem_1fr]" style={style}>
      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-screen">{sidebar}</aside>
      <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-3 lg:hidden">
        <Link href={homeHref} className="w-24">
          <Image src="/brand/flowera-logo.svg" alt="Flowera" width={350} height={120} className="h-auto w-full" />
        </Link>
        <button
          type="button"
          className="rounded-md p-2 text-ink hover:bg-surface-muted"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          <span className="sr-only">{open ? 'Menü schliessen' : 'Menü öffnen'}</span>
        </button>
      </div>
      {open && (
        <div id="mobile-nav" className="fixed inset-0 top-[57px] z-40 lg:hidden">
          {sidebar}
        </div>
      )}
      <main id="inhalt" className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
