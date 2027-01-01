"use client";

/** The admin's students: the whole mosque (one screen for both, components/students/students-list) */

import { StudentsList } from "@/components/students/students-list";

export default function StudentsPage() {
  return <StudentsList view="mosque" />;
}
