
const express = require("express");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();
const { db } = global.__tracexFirebase || {};

const DESCRIPTOR_LENGTH = 128;
const MAX_DISTANCE = 0.5;

function failUnavailable(res) {
  if (db) return false;
  res.status(503).json({
    error: "Biometric profile storage is unavailable.",
  });
  return true;
}

function validDescriptor(value) {
  return (
    Array.isArray(value) &&
    value.length === DESCRIPTOR_LENGTH &&
    value.every(
      (entry) =>
        typeof entry === "number" &&
        Number.isFinite(entry)
    )
  );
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

// Check whether a face profile is registered.
router.get("/face-profile", requireAuth, async (req, res) => {
  try {
    if (failUnavailable(res)) return;

    const snapshot = await profileReference(req.user.uid).get();

    return res.json({
      registered:
        snapshot.exists &&
        validDescriptor(snapshot.data()?.faceTemplate),
    });
  } catch (error) {
    console.error("Unable to read biometric profile:", error);

    return res.status(500).json({
      error: "Unable to read biometric profile.",
    });
  }
});

// Register and save face descriptor.
router.post("/face-profile/enroll", requireAuth, async (req, res) => {
  try {
    if (failUnavailable(res)) return;

    const { descriptor } = req.body || {};

    if (!validDescriptor(descriptor)) {
      return res.status(400).json({
        error: "A valid 128-value face template is required.",
      });
    }

    await profileReference(req.user.uid).set(
      {
        firebaseUid: req.user.uid,
        email: String(req.user.email || "").toLowerCase(),
        faceTemplate: descriptor,
        enrolledAt: new Date().toISOString(),
      },
      { merge: true }
    );

    return res.status(201).json({
      registered: true,
      message: "Face profile enrolled securely.",
    });
  } catch (error) {
    console.error("Unable to enroll biometric profile:", error);

    return res.status(500).json({
      error: "Unable to enroll biometric profile.",
    });
  }
});

// Verify live face against saved face descriptor.
router.post("/face-profile/verify", requireAuth, async (req, res) => {
  try {
    if (failUnavailable(res)) return;

    const { descriptor } = req.body || {};

    if (!validDescriptor(descriptor)) {
      return res.status(400).json({
        error: "A valid live face template is required.",
      });
    }

    const snapshot = await profileReference(req.user.uid).get();
    const profile = snapshot.data();

    if (
      !snapshot.exists ||
      !validDescriptor(profile?.faceTemplate)
    ) {
      return res.status(404).json({
        error: "No face profile is registered for this account.",
      });
    }

    const distance = faceDistance(
      profile.faceTemplate,
      descriptor
    );

    const verified = distance <= MAX_DISTANCE;

    await snapshot.ref.set(
      {
        lastVerificationAt: new Date().toISOString(),
      },
      { merge: true }
    );

    return res.status(verified ? 200 : 401).json({
      verified,
      ...(verified
        ? {}
        : {
            error: "Face verification did not match this account.",
          }),
    });
  } catch (error) {
    console.error("Unable to verify biometric profile:", error);

    return res.status(500).json({
      error: "Unable to verify biometric profile.",
    });
  }
});

// Delete registered face profile.
router.delete("/face-profile", requireAuth, async (req, res) => {
  try {
    if (failUnavailable(res)) return;

    await profileReference(req.user.uid).delete();

    return res.status(204).end();
  } catch (error) {
    console.error("Unable to remove biometric profile:", error);

    return res.status(500).json({
      error: "Unable to remove biometric profile.",
    });
  }
});

module.exports = router;
