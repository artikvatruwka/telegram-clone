import { usersRepo } from "@chat/db";
import { getServerSession, type NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { getDb } from "../server/db";
import { verifyLogin } from "./verify-login";

const SESSION_MAX_AGE = 7 * 24 * 60 * 60;

export const authOptions: NextAuthOptions = {
  secret: process.env.AUTH_SECRET,
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE },
  jwt: { maxAge: SESSION_MAX_AGE },
  providers: [
    Credentials({
      credentials: { username: {}, password: {} },
      async authorize(credentials) {
        try {
          const user = await verifyLogin(credentials, (username) =>
            usersRepo.findByUsername(getDb(), username),
          );
          return user ? { id: user.id, name: user.displayName, username: user.username } : null;
        } catch (error) {
          console.error("login check failed", error);
          throw new Error("internal");
        }
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      const current = user as { username?: string | undefined } | undefined;
      if (current?.username !== undefined) token.username = current.username;
      return token;
    },
    session({ session, token }) {
      if (token.sub !== undefined) session.user.id = token.sub;
      session.user.username = token.username;
      return session;
    },
  },
};

export function auth() {
  return getServerSession(authOptions);
}
