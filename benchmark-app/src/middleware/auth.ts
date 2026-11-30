import type { MiddlewareHandler } from "hono";
import { fail } from "../lib/http.ts";

export type AppEnv = {
  Variables: {
    userId: string;
  };
};

export const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  const userId = c.req.header("x-user-id")?.trim();
  if (!userId) {
    return fail(c, 401, "UNAUTHORIZED", "Missing x-user-id session header");
  }
  c.set("userId", userId);
  await next();
};

