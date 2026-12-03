import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface User {
    username?: string;
  }
  interface Session {
    user: { id: string; username?: string | undefined; name?: string | null | undefined };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    username?: string | undefined;
  }
}
