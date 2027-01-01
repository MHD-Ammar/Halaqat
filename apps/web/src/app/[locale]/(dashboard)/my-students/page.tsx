"use client";

/** The teacher's students: the circles they teach (one screen for both, components/students/students-list) */

import { StudentsList } from "@/components/students/students-list";

export default function MyStudentsPage() {
  return <StudentsList view="teacher" />;
}
