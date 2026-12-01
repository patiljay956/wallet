import type { User } from "../generated/prisma/client.js";

declare global {
  namespace Express {
    interface Request {
      // Set by requireAuth. passwordHash is omitted by the Prisma client.
      user?: Omit<User, "passwordHash">;
    }

    namespace Multer {
      interface File {
        // Set by storeUploads, which runs on every upload route before the
        // controller: the stored ref "<folder>/<file>".
        url: string;
      }
    }
  }
}

export {};
