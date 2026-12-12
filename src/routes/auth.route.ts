import { Router } from "express";

import {
  getCurrentUser,
  login,
  logout,
  logoutAll,
  refresh,
} from "../controllers/auth.controller.js";
import { LoginSchema, RefreshTokenSchema } from "../lib/validation/auth.js";
import { requireAuth } from "../middleware/require-auth.js";
import { validate } from "../middleware/validate.js";

export const authRouter = Router();

authRouter.post("/login", validate({ body: LoginSchema }), login);

authRouter.post(
  "/refresh",
  validate({ body: RefreshTokenSchema }),
  refresh,
);

authRouter.post(
  "/logout",
  validate({ body: RefreshTokenSchema }),
  logout,
);

authRouter.post("/logout-all", requireAuth, logoutAll);

authRouter.get("/me", requireAuth, getCurrentUser);
