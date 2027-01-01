import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  getAllowedOwnerEmail,
  getSupabasePublicEnv,
  isSupabaseConfigured,
} from "@/lib/env";

function isLocalNoAuthEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.ALLOW_LOCAL_NO_AUTH?.toLowerCase() === "true"
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Webhooks use timing-safe x-webhook-secret auth, never browser cookies
  if (pathname.startsWith("/api/webhooks/")) {
    return NextResponse.next();
  }

  // 2. Public manifest / auth signout endpoints
  if (
    pathname === "/manifest.webmanifest" ||
    pathname.startsWith("/api/auth/")
  ) {
    return NextResponse.next();
  }

  const isApiRoute = pathname.startsWith("/api/");
  const isLoginPage = pathname === "/login";

  // 3. Handle unconfigured .env.local gracefully (Zero-Block Build-First Mode)
  if (!isSupabaseConfigured()) {
    if (isLocalNoAuthEnabled()) {
      if (isLoginPage) {
        return NextResponse.redirect(new URL("/", request.url));
      }
      return NextResponse.next();
    }

    if (isLoginPage) {
      return NextResponse.next();
    }

    if (isApiRoute) {
      return NextResponse.json(
        {
          error:
            "Chưa đăng nhập hoặc chưa cấu hình Supabase Auth trong .env.local (xem SETUP_AND_TEST.md).",
        },
        { status: 401 }
      );
    }

    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("setup", "required");
    return NextResponse.redirect(loginUrl);
  }

  // 4. Refresh & verify Supabase SSR session
  let response = NextResponse.next({
    request,
  });

  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } =
    getSupabasePublicEnv();

  const supabase = createServerClient(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({
            request,
          });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    if (isLoginPage) {
      return response;
    }
    if (isApiRoute) {
      return NextResponse.json(
        { error: "Chưa đăng nhập (401). Vui lòng đăng nhập." },
        { status: 401 }
      );
    }
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  // 5. Enforce Single-Owner Email Allowlist strictly
  const allowedOwnerEmail = getAllowedOwnerEmail();
  if (allowedOwnerEmail && user.email.toLowerCase() !== allowedOwnerEmail) {
    await supabase.auth.signOut();

    if (isApiRoute) {
      return NextResponse.json(
        {
          error:
            "Truy cập bị từ chối (403): Email không nằm trong ALLOWED_OWNER_EMAIL.",
        },
        { status: 403 }
      );
    }

    const forbiddenUrl = new URL("/login", request.url);
    forbiddenUrl.searchParams.set("error", "forbidden");
    const redirectResponse = NextResponse.redirect(forbiddenUrl);
    for (const cookie of response.cookies.getAll()) {
      redirectResponse.cookies.set(cookie);
    }
    return redirectResponse;
  }

  // 6. Authenticated owner visiting /login -> redirect to Dashboard
  if (isLoginPage) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
