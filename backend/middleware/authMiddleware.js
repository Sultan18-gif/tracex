const { adminAuth } = global.__tracexFirebase || {};

// The investigator account is the only account allowed to change or remove
// persisted investigation records. It can be overridden for a different
// deployment without exposing the value to the browser.
const INVESTIGATOR_EMAIL = String(
  process.env.INVESTIGATOR_EMAIL || "investigator@gmail.com"
)
  .trim()
  .toLowerCase();

/**
 * Verify a Firebase ID token.
 *
 * This only verifies that the user is authenticated.
 */
async function requireAuth(req, res, next) {
  try {
    if (!adminAuth) {
      return res.status(503).json({
        error: "Firebase Authentication is unavailable.",
      });
    }

    const authHeader = req.headers.authorization || "";

    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Authentication required.",
      });
    }

    const idToken = authHeader.substring(7).trim();

    if (!idToken) {
      return res.status(401).json({
        error: "Authentication token is missing.",
      });
    }

    const decodedToken = await adminAuth.verifyIdToken(idToken);

    req.user = decodedToken;

    next();
  } catch (error) {
    console.error("Firebase authentication failed:", error);

    return res.status(401).json({
      error: "Invalid or expired authentication token.",
    });
  }
}


/**
 * Verify that the authenticated Firebase user has
 * the editor custom claim.
 */
async function requireEditor(req, res, next) {
  try {
    if (!adminAuth) {
      return res.status(503).json({
        error: "Firebase Authentication is unavailable.",
      });
    }

    const authHeader = req.headers.authorization || "";

    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Authentication required.",
      });
    }

    const idToken = authHeader.substring(7).trim();

    if (!idToken) {
      return res.status(401).json({
        error: "Authentication token is missing.",
      });
    }

    const decodedToken = await adminAuth.verifyIdToken(idToken);

    if (decodedToken.role !== "editor") {
      return res.status(403).json({
        error: "Editor permission required.",
      });
    }

    req.user = decodedToken;

    next();
  } catch (error) {
    console.error("Editor authentication failed:", error);

    return res.status(401).json({
      error: "Invalid or expired authentication token.",
    });
  }
}

/**
 * Allow only the designated Firebase Authentication account to edit or delete
 * records. This verifies an ID token on the server; the client cannot grant
 * itself access merely by changing its UI or email field.
 */
async function requireInvestigator(req, res, next) {
  try {
    if (!adminAuth) {
      return res.status(503).json({
        error: "Firebase Authentication is unavailable.",
      });
    }

    const authHeader = req.headers.authorization || "";

    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Authentication required.",
      });
    }

    const idToken = authHeader.substring(7).trim();

    if (!idToken) {
      return res.status(401).json({
        error: "Authentication token is missing.",
      });
    }

    const decodedToken = await adminAuth.verifyIdToken(idToken);
    const email = String(decodedToken.email || "").trim().toLowerCase();

    if (email !== INVESTIGATOR_EMAIL) {
      return res.status(403).json({
        error: "Access denied. Only the investigator account can edit or delete records.",
      });
    }

    req.user = decodedToken;
    next();
  } catch (error) {
    console.error("Investigator authentication failed:", error.message);

    return res.status(401).json({
      error: "Invalid or expired authentication token.",
    });
  }
}


/**
 * Protect mutations while leaving GET requests available.
 *
 * GET     -> allowed
 * POST    -> editor
 * PUT     -> editor
 * PATCH   -> editor
 * DELETE  -> editor
 */
async function protectMutations(req, res, next) {
  const method = req.method.toUpperCase();

  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return next();
  }

  return requireEditor(req, res, next);
}


module.exports = {
  requireAuth,
  requireEditor,
  requireInvestigator,
  protectMutations,
};
