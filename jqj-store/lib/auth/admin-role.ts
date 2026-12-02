/**
 * Admin role for this store.
 * Authorization is the server-configured admin mailbox (`ADMIN_EMAIL`).
 * There is no roles table, and user-editable metadata is not consulted.
 */
export function readAdminRoleEmail(env?: {
  ADMIN_EMAIL?: string | null;
}): string | null {
  const email = (env ?? process.env).ADMIN_EMAIL?.trim().toLowerCase() ?? "";
  return email.length > 0 ? email : null;
}

export function isAdminRole(
  email: string | null | undefined,
  adminEmail: string | null = readAdminRoleEmail(),
): boolean {
  if (!email || !adminEmail) return false;
  return email.trim().toLowerCase() === adminEmail;
}
