import express from "express";
import { getHeaderName, updateHeaderName } from "../controllers/applicationSettingController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = express.Router();

router.get("/header-name", getHeaderName);
router.put("/header-name", requireAuth, requireRole("superadmin"), updateHeaderName);

export default router;
