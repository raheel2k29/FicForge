import { redirect } from "next/navigation";

export default function AuthorsIndexPage() {
  redirect("/browse?tab=authors");
}
