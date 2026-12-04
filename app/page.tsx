import { redirect } from "next/navigation";

// The dashboard sends anyone signed out to the login page.
export default function Home() {
  redirect("/dashboard");
}
