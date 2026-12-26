"use client";

/**
 * Role-Based Redirect Component
 *
 * Redirects users to their role-specific dashboard home page.
 * - ADMIN -> /overview
 * - TEACHER -> /my-circle
 * - EXAMINER -> /exams
 * - STUDENT -> /student-portal
 */

import { useEffect } from "react";

import { useAuth } from "@/hooks";
import { useRouter, usePathname } from "@/i18n/routing";
import { homePathForRole } from "@/lib/role-home";

/**
 * RoleRedirect component - renders nothing, just handles redirect logic
 * Use this in pages that should redirect based on role
 */
export function RoleRedirect() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    // Wait until auth is loaded
    if (isLoading || !user) return;

    // Get the correct home path for this role
    const homePath = homePathForRole(user.role);

    // Only redirect if we're on the root dashboard path
    // (This prevents redirect loops)
    if (pathname === "/" || pathname === "") {
      router.replace(homePath);
    }
  }, [user, isLoading, router, pathname]);

  return null;
}

export default RoleRedirect;
