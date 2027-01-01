"use client";

/**
 * MainNav Component
 *
 * Responsive navigation component that renders:
 * - Bottom Navigation Bar on mobile (< md)
 * - Sidebar on desktop (>= md)
 *
 * Features role-based navigation filtering with i18n support.
 */

import { LogOut, MoreHorizontal, User, type LucideIcon } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { getNavItemsForRole } from "@/config/nav";
import { useAuth } from "@/hooks";
import { usePathname, Link, useRouter } from "@/i18n/routing";
import { cn } from "@/lib/utils";

const BAR_PLACES = 5;

/** One place in the phone's bottom bar */
function BottomNavLink({
  href,
  icon: Icon,
  label,
  active,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex flex-col items-center justify-center gap-1 px-3 py-2 min-w-[64px] transition-colors",
        active ? "text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="h-5 w-5" />
      <span className="text-xs font-medium">{label}</span>
    </Link>
  );
}

export function MainNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, isLoading } = useAuth();
  const t = useTranslations("Nav");
  const tCommon = useTranslations("Common");
  const tRoles = useTranslations("Roles");

  // Get nav items filtered by user role
  const navItems = getNavItemsForRole(user?.role, user?.isPlatformOwner === true);
  // The phone's bar holds five places: with more pages, four stay and the rest open from "More"
  const barItems = navItems.length > BAR_PLACES ? navItems.slice(0, BAR_PLACES - 1) : navItems;
  const moreItems = navItems.slice(barItems.length);
  const [moreOpen, setMoreOpen] = useState(false);
  // A page change by any way (the phone's Back button, a redirect) closes the sheet too
  useEffect(() => setMoreOpen(false), [pathname]);

  // Check if a nav item is active, accounting for sibling sub-routes
  // e.g. /my-circle should NOT be active when /my-circle/quests is open
  const isNavItemActive = (href: string) => {
    if (pathname === href) return true;
    if (!pathname.startsWith(href + "/")) return false;
    // If a more-specific child nav item matches the current path, this one is not active
    return !navItems.some(
      (other) =>
        other.href.startsWith(href + "/") &&
        (pathname === other.href || pathname.startsWith(other.href + "/"))
    );
  };
  const moreActive = moreItems.some((item) => isNavItemActive(item.href));

  // Loading state
  if (isLoading) {
    return (
      <>
        {/* Desktop Sidebar Skeleton */}
        <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 z-50">
          <div className="flex flex-col flex-grow bg-card border-e pt-5 overflow-y-auto">
            <div className="flex items-center flex-shrink-0 px-4 mb-8">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-6 w-24 ms-2" />
            </div>
            <nav className="flex-1 px-3 space-y-1">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </nav>
          </div>
        </aside>

        {/* Mobile Bottom Nav Skeleton */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-card border-t pb-safe">
          <div className="flex items-center justify-around h-16">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-16" />
            ))}
          </div>
        </nav>
      </>
    );
  }

  return (
    <>
      {/* Desktop Sidebar - Hidden on mobile */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 z-50">
        <div className="flex flex-col flex-grow bg-card border-e pt-5 overflow-y-auto">
          {/* Logo */}
          <div className="flex items-center justify-between flex-shrink-0 px-4 mb-8">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 relative flex items-center justify-center">
                <Image
                  src="/halaqat.png"
                  alt="Halaqat Logo"
                  width={32}
                  height={32}
                  className="object-contain"
                />
              </div>
              <span className="text-xl font-semibold text-foreground">
                Halaqat
              </span>
            </div>
            <LanguageSwitcher />
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 px-3 space-y-1">
            {navItems.map((item) => {
              const isActive = isNavItemActive(item.href);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href + item.titleKey}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {t(item.titleKey)}
                </Link>
              );
            })}
          </nav>

          {/* User Info & Logout (Dropdown) */}
          <div className="border-t p-4">
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className="w-full justify-start px-2 hover:bg-accent h-auto py-2"
                  >
                    <div className="flex items-center gap-3 w-full text-start">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-semibold text-sm shrink-0">
                        {user.name?.charAt(0).toUpperCase() || "U"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {user.name}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {tRoles(user.role)}
                        </p>
                      </div>
                    </div>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56" side="right" sideOffset={10}>
                  <DropdownMenuLabel>
                    {tCommon("myAccount")}
                    {user.email && (
                      <p className="text-xs font-normal text-muted-foreground truncate">
                        {user.email}
                      </p>
                    )}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => router.push("/profile")}>
                    <User className="me-2 h-4 w-4" />
                    {t("profile")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={logout}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut className="me-2 h-4 w-4" />
                    {tCommon("logout")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button
                variant="ghost"
                className="w-full justify-start text-muted-foreground hover:text-destructive"
                onClick={logout}
              >
                <LogOut className="h-4 w-4 me-3" />
                {tCommon("logout")}
              </Button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar - Hidden on desktop */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-card border-t pb-safe">
        <div className="flex items-center justify-around h-16">
          {barItems.map((item) => (
            <BottomNavLink
              key={item.href + item.titleKey}
              href={item.href}
              icon={item.icon}
              label={t(item.titleKey)}
              active={isNavItemActive(item.href)}
            />
          ))}
          {moreItems.length > 0 && (
            <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 px-3 py-2 min-w-[64px] transition-colors",
                    moreActive ? "text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <MoreHorizontal className="h-5 w-5" />
                  <span className="text-xs font-medium">{t("more")}</span>
                </button>
              </SheetTrigger>
              <SheetContent side="bottom" className="rounded-t-2xl pb-safe">
                <SheetHeader>
                  <SheetTitle>{t("more")}</SheetTitle>
                  <SheetDescription className="sr-only">{t("moreDesc")}</SheetDescription>
                </SheetHeader>
                <div className="mt-4 grid gap-1">
                  {moreItems.map((item) => {
                    const Icon = item.icon;
                    const active = isNavItemActive(item.href);
                    return (
                      <Link
                        key={item.href + item.titleKey}
                        href={item.href}
                        onClick={() => setMoreOpen(false)}
                        className={cn(
                          "flex h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                          active ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                        )}
                      >
                        <Icon className="h-5 w-5" />
                        {t(item.titleKey)}
                      </Link>
                    );
                  })}
                </div>
              </SheetContent>
            </Sheet>
          )}
        </div>
      </nav>
    </>
  );
}
