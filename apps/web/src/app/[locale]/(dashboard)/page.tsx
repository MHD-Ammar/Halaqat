import { redirect } from "next/navigation";

/**
 * Dashboard Root Page
 *
 * Middleware handles role-based redirects for authenticated users.
 * Unauthenticated users are sent to login.
 */
export default function DashboardRootPage() {
  redirect("/login");
}
