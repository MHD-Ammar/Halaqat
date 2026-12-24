/**
 * The page each role starts on after logging in, and where a logged-in user
 * lands from the home page or an auth page.
 */
export function homePathForRole(role: string | undefined | null): string {
  switch (role) {
    case "STUDENT":
      return "/student-portal";
    case "TEACHER":
      return "/my-circle";
    case "EXAMINER":
      return "/exams";
    default:
      return "/overview";
  }
}
