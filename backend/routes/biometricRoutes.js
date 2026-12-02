const express = require("express");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();
const { db } = global.__tracexFirebase || {};

const DESCRIPTOR_LENGTH = 128;
const MAX_DISTANCE = 0.5;
const REQUIRED_POSES = ["straight", "left", "right"];
const LIVENESS_MAX_AGE_MS = 2 * 60 * 1000;

function failUnavailable(res) {
  if (db) return false;
  res.status(503).json({ error: "Biometric profile storage is unavailable." });
  return true;
}

function validDescriptor(value) {
  return Array.isArray(value) &&
    value.length === DESCRIPTOR_LENGTH &&
    value.every((entry) => typeof entry === "number" && Number.isFinite(entry));
}

function validLivenessEvidence(value) {
  if (!Array.isArray(value) || value.length < REQUIRED_POSES.length) return false;
  const completed = value.slice(0, REQUIRED_POSES.length);
  const startsAt = Date.parse(completed[0]?.observedAt || "");
  const endsAt = Date.parse(completed.at(-1)?.observedAt || "");

  return Number.isFinite(startsAt) &&
    Number.isFinite(endsAt) &&
    endsAt >= startsAt &&
    endsAt <= Date.now() + 30 * 1000 &&
    endsAt - startsAt >= 2 * 1000 &&
    Date.now() - endsAt <= LIVENESS_MAX_AGE_MS &&
    completed.every((entry, index) => entry?.pose === REQUIRED_POSES[index]);
}

function faceDistance(first, second) {
  const total = first.reduce((sum, value, index) => {
    const delta = value - second[index];
    return sum + delta * delta;
  }, 0);
  return Math.sqrt(total);
}

function profileReference(uid) {
  return db.collection("biometric_profiles").doc(uid);
}

// The browser never reads a saved face template. It submits a live descriptor
// over the authenticated HTTPS session and receives only a verification result.
router.get("/face-profile", requireAuth, async (req, res) => {
  try {
    if (failUnavailable(res)) return;
    const snapshot = await profileReference(req.user.uid).get();
    return res.json({ registered: snapshot.exists && validDescriptor(snapshot.data()?.faceTemplate) });
  } catch (error) {
    console.error("Unable to read biometric profile:", error);
    return res.status(500).json({ error: "Unable to read biometric profile." });
  }
});

router.post("/face-profile/enroll", requireAuth, async (req, res) => {
  try {
    if (failUnavailable(res)) return;
    const { descriptor, liveness } = req.body || {};
    if (!validDescriptor(descriptor)) {
      return res.status(400).json({ error: "A valid 128-value face template is required." });
    }
    if (!validLivenessEvidence(liveness)) {
      return res.status(400).json({ error: "Complete every active liveness posture before enrollment." });
    }

    await profileReference(req.user.uid).set({
      firebaseUid: req.user.uid,
      email: String(req.user.email || "").toLowerCase(),
      faceTemplate: descriptor,
      enrolledAt: new Date().toISOString(),
      livenessMethod: "active-pose-challenge-v1",
      livenessUpdatedAt: new Date().toISOString(),
    }, { merge: true });

    return res.status(201).json({ registered: true, message: "Face profile enrolled securely." });
  } catch (error) {
    console.error("Unable to enroll biometric profile:", error);
    return res.status(500).json({ error: "Unable to enroll biometric profile." });
  }
});

router.post("/face-profile/verify", requireAuth, async (req, res) => {
  try {
    if (failUnavailable(res)) return;
    const { descriptor, liveness } = req.body || {};
    if (!validDescriptor(descriptor)) {
      return res.status(400).json({ error: "A valid live face template is required." });
    }
    if (!validLivenessEvidence(liveness)) {
      return res.status(400).json({ error: "Complete every active liveness posture before verification." });
    }

    const snapshot = await profileReference(req.user.uid).get();
    const profile = snapshot.data();
    if (!snapshot.exists || !validDescriptor(profile?.faceTemplate)) {
      return res.status(404).json({ error: "No face profile is registered for this account." });
    }

    const distance = faceDistance(profile.faceTemplate, descriptor);
    const verified = distance <= MAX_DISTANCE;
    await snapshot.ref.set({ lastVerificationAt: new Date().toISOString() }, { merge: true });

    return res.status(verified ? 200 : 401).json({
      verified,
      ...(verified ? {} : { error: "Face verification did not match this account." }),
    });
  } catch (error) {
    console.error("Unable to verify biometric profile:", error);
    return res.status(500).json({ error: "Unable to verify biometric profile." });
  }
});

router.delete("/face-profile", requireAuth, async (req, res) => {
  try {
    if (failUnavailable(res)) return;
    await profileReference(req.user.uid).delete();
    return res.status(204).end();
  } catch (error) {
    console.error("Unable to remove biometric profile:", error);
    return res.status(500).json({ error: "Unable to remove biometric profile." });
  }
});

module.exports = router;
