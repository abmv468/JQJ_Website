import { redirect } from "next/navigation";
import AccountClient from "./AccountClient";
import { experienceHref, parseShopEdit } from "@/lib/shop-experience";
import { createClient } from "@/lib/supabase/server";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: { experience?: string | string[] };
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const experience = parseShopEdit(
      typeof searchParams.experience === "string"
        ? searchParams.experience
        : null,
    );
    const next = experienceHref("/account", experience);
    redirect(`/auth/login?next=${encodeURIComponent(next)}`);
  }

  return <AccountClient />;
}
