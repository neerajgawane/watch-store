import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export default async function AdminPage() {
  const user = await getSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== "ADMIN") {
    redirect("/");
  }

  return <AdminDashboardClient adminName={user.name} />;
}
