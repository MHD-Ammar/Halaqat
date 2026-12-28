/**
 * Navigation Items Configuration
 *
 * Centralized navigation items for both mobile bottom nav and desktop sidebar.
 * Includes role-based access control with FLATTENED route structure.
 * Uses titleKey for i18n support.
 */

import {
  Users,
  BookOpen,
  LayoutDashboard,
  ClipboardCheck,
  UserCog,
  Settings,
  Gamepad2,
  Inbox,
  type LucideIcon,
} from "lucide-react";

export type UserRole =
  | "ADMIN"
  | "TEACHER"
  | "SUPERVISOR"
  | "STUDENT"
  | "EXAMINER";

export interface NavItem {
  titleKey: string;
  href: string;
  icon: LucideIcon;
  /** Roles allowed to see this nav item. If empty/undefined, all roles can see it */
  roles?: UserRole[];
  /** Only for the platform owner, who approves new mosques */
  platformOwnerOnly?: boolean;
}

/**
 * All navigation items with role requirements
 * Routes are now FLATTENED (no /dashboard prefix)
 * Note: Landing page (/) is only for unauthenticated users
 */
export const NAV_ITEMS: NavItem[] = [
  {
    titleKey: "overview",
    href: "/overview",
    icon: LayoutDashboard,
    roles: ["ADMIN", "SUPERVISOR", "TEACHER"],
  },
  {
    titleKey: "circles",
    href: "/circles",
    icon: BookOpen,
    roles: ["ADMIN"],
  },
  {
    titleKey: "students",
    href: "/students",
    icon: Users,
    roles: ["ADMIN"],
  },
  {
    titleKey: "myCircle",
    href: "/my-circle",
    icon: BookOpen,
    roles: ["TEACHER"],
  },
  {
    titleKey: "circleQuests",
    href: "/my-circle/quests",
    icon: Gamepad2,
    roles: ["TEACHER"],
  },
  {
    titleKey: "myStudents",
    href: "/my-students",
    icon: Users,
    roles: ["TEACHER"],
  },
  {
    titleKey: "exams",
    href: "/exams",
    icon: ClipboardCheck,
    roles: ["EXAMINER"],
  },
  {
    titleKey: "usersManagement",
    href: "/admin/users",
    icon: UserCog,
    roles: ["ADMIN"],
  },
  {
    titleKey: "settings",
    href: "/admin/settings",
    icon: Settings,
    roles: ["ADMIN"],
  },
  {
    titleKey: "gamification",
    href: "/admin/gamification",
    icon: Gamepad2,
    roles: ["ADMIN"],
  },
  {
    titleKey: "mosqueRequests",
    href: "/platform/mosque-requests",
    icon: Inbox,
    platformOwnerOnly: true,
  },
];

/**
 * Filter nav items by user role
 * Returns items that match the user's role or have no role restrictions
 */
export function getNavItemsForRole(role?: string, platformOwner = false): NavItem[] {
  return itemsForRole(role).filter((item) => !item.platformOwnerOnly || platformOwner);
}

function itemsForRole(role?: string): NavItem[] {
  // If no role, return items without role restrictions (basic items)
  if (!role) {
    return NAV_ITEMS.filter((item) => !item.roles || item.roles.length === 0);
  }

  return NAV_ITEMS.filter((item) => {
    // If no roles specified, item is available to everyone
    if (!item.roles || item.roles.length === 0) {
      return true;
    }
    // Check if user's role is in the allowed roles
    return item.roles.includes(role as UserRole);
  });
}
