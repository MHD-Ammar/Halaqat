import { notFound } from "next/navigation";

/** Any address inside a language that no page answers shows the app's own "not found" page */
export default function UnknownPage() {
  notFound();
}
