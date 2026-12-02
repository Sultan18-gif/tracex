
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

require("dotenv").config();

const { initializeApp, cert, getApps, getApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const FIREBASE_INIT_VERSION = "TRACEX-FIREBASE-V7";
// Firebase web API keys identify a project; they are not secrets and are
// already present in the browser Firebase configuration. This server-side
// lookup is used to validate Firebase ID tokens in Vercel's bundled runtime.
const FIREBASE_WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY || "AIzaSyBjWAlMRN60z7ex97LOXVSLHXZUBHx77C8";
let db = null;
let adminAuth = null;
let configurationError = null;
let configurationSource = null;

try {
  const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_KEY_BASE64?.trim();
  const json = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim() || process.env.FIREBASE_ADMIN_KEY?.trim();
  let serviceAccount;

  if (encoded) {
    configurationSource = "FIREBASE_SERVICE_ACCOUNT_KEY_BASE64";
    serviceAccount = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  } else if (json) {
    configurationSource = process.env.FIREBASE_SERVICE_ACCOUNT_KEY ? "FIREBASE_SERVICE_ACCOUNT_KEY" : "FIREBASE_ADMIN_KEY";
    serviceAccount = JSON.parse(json);
  } else {
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();
    if (!projectId || !clientEmail || !privateKey) throw new Error("Firebase Admin credentials are missing.");
    configurationSource = "FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY";
    serviceAccount = { type: "service_account", project_id: projectId, client_email: clientEmail, private_key: privateKey.replace(/\\n/g, "\n") };
  }

  if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error("Firebase service account is incomplete.");
  }

  const firebaseApp = getApps().length ? getApp() : initializeApp({ credential: cert(serviceAccount) });
  db = getFirestore(firebaseApp);
  adminAuth = {
    verifyIdToken: async (idToken) => {
      const response = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_WEB_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        }
      );

      if (!response.ok) {
        throw new Error("Firebase ID token verification failed.");
      }

      const payload = await response.json();
      const user = payload.users?.[0];
      if (!user?.localId || !user.email) {
        throw new Error("Firebase ID token did not identify a user.");
      }

      return { uid: user.localId, email: user.email };
    },
  };
  console.info("Firebase Admin initialized", { projectId: serviceAccount.project_id, credentialSource: configurationSource });
} catch (error) {
  configurationError = error instanceof Error ? error.message : String(error);
  console.error("Firebase Admin initialization failed:", configurationError);
}

const app = express();

// Keep one initialized Firebase Admin instance in the entrypoint bundle.
// Route modules read this singleton instead of requiring a second file at
// runtime, which is important for Vercel's Express function packaging.
app.locals.firebase = {
  db,
  adminAuth,
  configurationError,
  configurationSource,
  FIREBASE_INIT_VERSION,
};
global.__tracexFirebase = app.locals.firebase;
const { requireAuth } = require("./middleware/authMiddleware");
module.exports = app;

// Vercel terminates TLS before invoking the Express service. Trusting the
// first proxy lets WebAuthn derive the real HTTPS origin when no explicit
// PUBLIC_APP_URL is configured.
app.set("trust proxy", 1);

/* =========================================================
   MIDDLEWARE
========================================================= */

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

app.use(express.json());

/* =========================================================
   HEALTH CHECK
========================================================= */

app.get("/api/health", async (req, res) => {
  if (!db) {
    return res.status(503).json({
      message: "Crypto Fraud Investigation Backend is running",
      firebase: "not_configured",
      error: "Firebase Admin credentials are not configured on this deployment.",
    });
  }

  try {
    await db
      .collection("_health_check")
      .limit(1)
      .get();

    return res.json({
      message: "Crypto Fraud Investigation Backend is running",
      firebase: "connected",
    });
  } catch (error) {
    console.error("Firestore health check failed:", error);

    return res.status(503).json({
      message: "Crypto Fraud Investigation Backend is running",
      firebase: "unavailable",
      error: error.code || "firestore_request_failed",
    });
  }
});

/* =========================================================
   FIREBASE-DEPENDENT ROUTES
========================================================= */

app.use(
  [
    "/api/wallets",
    "/api/cases",
    "/api/vasps",
    "/api/reports",
  ],
  (req, res, next) => {
    if (db) {
      return next();
    }

    return res.status(503).json({
      error:
        "Firestore is unavailable. Configure a valid Firebase service-account key.",
      details: configurationError,
    });
  }
);

/* =========================================================
   LOAD ROUTES
========================================================= */

const walletRoutes =
  require("./routes/walletRoutes");

const transactionRoutes =
  require("./routes/transactionRoutes");

const caseRoutes =
  require("./routes/caseRoutes");

const reportRoutes =
  require("./routes/reportRoutes");

const vaspRoutes =
  require("./routes/vaspRoutes");

/* =========================================================
   WEBAUTHN ROUTE
========================================================= */

const webauthnRoutes =
  require("./routes/webauthnRoutes");

const veyraRoutes =
  require("./routes/veyraRoutes");
const biometricRoutes =
  require("./routes/biometricRoutes");

/* =========================================================
   MOUNT API ROUTES
========================================================= */

app.use("/api/wallets", requireAuth, walletRoutes);
app.use("/api/transactions", requireAuth, transactionRoutes);
app.use("/api/cases", requireAuth, caseRoutes);
app.use("/api/reports", requireAuth, reportRoutes);
app.use("/api/vasps", requireAuth, vaspRoutes);
app.use("/api/webauthn", webauthnRoutes);
app.use("/api/veyra", requireAuth, veyraRoutes);
app.use("/api/biometrics", biometricRoutes);

console.log("WebAuthn routes mounted successfully");

/* =========================================================
   SERVE REACT FRONTEND
========================================================= */

const frontendDist = path.resolve(
  __dirname,
  "../frontend/dist"
);

if (fs.existsSync(frontendDist)) {
  console.log(`Serving frontend from: ${frontendDist}`);

  app.use(express.static(frontendDist));

  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) {
      return next();
    }

    res.sendFile(
      path.join(frontendDist, "index.html"),
      (error) => {
        if (error) {
          next(error);
        }
      }
    );
  });
} else {
  console.warn(`Frontend build not found: ${frontendDist}`);

  console.warn(
    "Run 'npm run build' inside the frontend directory before starting the production server."
  );
}

/* =========================================================
   404 HANDLER
========================================================= */

app.use((req, res) => {
  res.status(404).json({
    error: "Route not found",
    path: req.originalUrl,
  });
});

/* =========================================================
   ERROR HANDLER
========================================================= */

app.use((error, req, res, next) => {
  console.error("Unhandled server error:", error);

  res.status(500).json({
    error: "Internal server error",
    message: error.message || "Unknown server error",
  });
});

/* =========================================================
   START SERVER
========================================================= */

const PORT = process.env.PORT || 5001;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log("");
    console.log("==========================================");
    console.log(" TraceX Crypto Fraud Investigation");
    console.log("==========================================");
    console.log(` Server: http://localhost:${PORT}`);
    console.log(` Frontend: http://localhost:${PORT}`);
    console.log(` API: http://localhost:${PORT}/api`);
    console.log("==========================================");
    console.log("");
  });
}

// Vercel's Express runtime invokes this exported app; local development still
// starts the HTTP listener above when this file is run directly.
module.exports = app;
