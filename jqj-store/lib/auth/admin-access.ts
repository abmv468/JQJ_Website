import { isAdminRole } from "@/lib/auth/admin-role";
import { sanitizeNextPath } from "@/lib/auth/sanitize-next-path";

/**
 * Where to send a request for an admin page.
 * Returns null when the signed-in user holds the admin role.
 * Signed-out visitors go to login. Signed-in shoppers leave the admin route.
 */
export function adminAccessRedirect(input: {
  pathname: string;
  email?: string | null;
  adminEmail?: string | null;
}): string | null {
  if (!input.pathname.startsWith("/admin")) return null;
  if (isAdminRole(input.email, input.adminEmail)) return null;

  const email = input.email?.trim() ?? "";
  if (!email) {
    const next = sanitizeNextPath(input.pathname, "/admin");
    return `/auth/login?next=${encodeURIComponent(next)}`;
  }

  return "/";
}
