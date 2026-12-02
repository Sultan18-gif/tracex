const express = require("express");

const router = express.Router();

const {
  getVASPs,
  getVASP,
  createVASP,
  updateVASP,
  deleteVASP,
} = require("../controllers/vaspController");

const {
  requireInvestigator,
} = require("../middleware/authMiddleware");

// ============================================================
// READ — All authenticated users can view VASPs
// ============================================================
router.get("/", getVASPs);

router.get("/:vaspId", getVASP);

// ============================================================
// WRITE — Only investigator@gmail.com
// ============================================================
router.post("/", requireInvestigator, createVASP);

router.put("/:vaspId", requireInvestigator, updateVASP);

router.delete("/:vaspId", requireInvestigator, deleteVASP);

module.exports = router;
