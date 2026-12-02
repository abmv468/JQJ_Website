import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/(auth)/auth/confirm/route";

const auth = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  exchangeCodeForSession: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ auth }),
}));

function request(params: Record<string, string>) {
  return new Request(
    `http://localhost:3000/auth/confirm?${new URLSearchParams(params)}`,
  );
}

function location(response: Response) {
  const value = response.headers.get("location");
  if (!value) throw new Error("Missing confirmation redirect");
  return new URL(value);
}

describe("confirmation return destinations", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    auth.verifyOtp.mockResolvedValue({ error: null });
    auth.exchangeCodeForSession.mockResolvedValue({ error: null });
  });

  it("retains the selected experience after token and code verification", async () => {
    const next = "/checkout?experience=women";
    const token = location(
      await GET(request({ token_hash: "test-token", type: "email", next })),
    );
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: "test-token",
      type: "email",
    });
    expect(token.pathname).toBe("/auth/verify");
    expect(token.searchParams.get("status")).toBe("success");
    expect(token.searchParams.get("next")).toBe(next);

    const code = location(await GET(request({ code: "test-code", next })));
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("test-code");
    expect(code.searchParams.get("status")).toBe("success");
    expect(code.searchParams.get("next")).toBe(next);
  });

  it("keeps safe destinations on failure and rejects external destinations", async () => {
    auth.verifyOtp.mockResolvedValue({ error: new Error("invalid token") });
    const failed = location(
      await GET(
        request({
          token_hash: "test-token",
          type: "email",
          next: "/account?experience=men",
        }),
      ),
    );
    expect(failed.searchParams.get("status")).toBe("error");
    expect(failed.searchParams.get("next")).toBe("/account?experience=men");

    const unsafe = location(await GET(request({ next: "//example.com" })));
    expect(unsafe.searchParams.get("status")).toBe("invalid");
    expect(unsafe.searchParams.get("next")).toBe("/account");
  });
});
