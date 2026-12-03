import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { adminAccessRedirect } from "@/lib/auth/admin-access";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: {
            name: string;
            value: string;
            options?: Record<string, unknown>;
          }[],
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  let email: string | undefined;
  try {
    const { data } = await supabase.auth.getUser();
    email = data.user?.email ?? undefined;
  } catch {
    email = undefined;
  }

  const redirectTo = adminAccessRedirect({
    pathname: request.nextUrl.pathname,
    email,
  });

  if (redirectTo) {
    const redirectUrl = request.nextUrl.clone();
    const parsed = new URL(redirectTo, request.nextUrl.origin);
    redirectUrl.pathname = parsed.pathname;
    redirectUrl.search = parsed.search;
    const redirectResponse = NextResponse.redirect(redirectUrl);
    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  }

  return response;
}
