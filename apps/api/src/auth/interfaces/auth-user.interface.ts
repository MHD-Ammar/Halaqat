/**
 * The signed-in caller as a request carries it (`@CurrentUser()`): a staff
 * account or a student, as the JWT strategy loads it
 */

import { UserRole } from "@halaqat/types";

export interface AuthUser {
  id: string;
  role: UserRole;
  mosqueId: string | null;
  /** Staff only */
  email?: string;
  fullName?: string;
  /** Students only: the student's id again (the portal's routes read it) and name */
  studentId?: string;
  name?: string;
}
