import { NextResponse } from "next/server";
import { getAllowedOwnerEmail, isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export interface AuthenticatedOwner {
  id: string;
  email: string;
  isLocalBypass?: boolean;
}

export function isLocalNoAuthEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.ALLOW_LOCAL_NO_AUTH?.toLowerCase() === "true"
  );
}

export async function getAuthenticatedOwner(): Promise<{
  owner: AuthenticatedOwner | null;
  status: "ok" | "unauthenticated" | "forbidden" | "unconfigured";
}> {
  if (!isSupabaseConfigured()) {
    if (isLocalNoAuthEnabled()) {
      return {
        owner: {
          id: "local-dev-owner",
          email: getAllowedOwnerEmail() || "local-owner@bankpulse.dev",
          isLocalBypass: true,
        },
        status: "ok",
      };
    }
    return { owner: null, status: "unconfigured" };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { owner: null, status: "unconfigured" };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user || !user.email) {
    return { owner: null, status: "unauthenticated" };
  }

  const allowedOwnerEmail = getAllowedOwnerEmail();
  if (allowedOwnerEmail && user.email.toLowerCase() !== allowedOwnerEmail) {
    await supabase.auth.signOut();
    return { owner: null, status: "forbidden" };
  }

  return {
    owner: {
      id: user.id,
      email: user.email,
    },
    status: "ok",
  };
}

/**
 * Guard helper for internal API routes (/api/transactions, /api/chat, /api/accounts, etc.).
 * Returns `null` when authorized, or a `NextResponse` (401 / 403) when rejected.
 */
export async function requireApiOwnerAuth(): Promise<NextResponse | null> {
  const { status } = await getAuthenticatedOwner();

  if (status === "ok") {
    return null;
  }

  if (status === "forbidden") {
    return NextResponse.json(
      {
        error:
          "Truy cập bị từ chối (403): Email đăng nhập không trùng khớp với ALLOWED_OWNER_EMAIL.",
      },
      { status: 403 }
    );
  }

  return NextResponse.json(
    {
      error:
        status === "unconfigured"
          ? "Chưa cấu hình xác thực Supabase trong .env.local (hoặc chưa đăng nhập)."
          : "Chưa đăng nhập (401). Vui lòng đăng nhập tài khoản chủ sở hữu.",
    },
    { status: 401 }
  );
}
