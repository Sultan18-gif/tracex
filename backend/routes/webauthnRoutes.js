const express = require("express");
const crypto = require("crypto");

const firebaseModule = global.__tracexFirebase || {};

const {
  db,
  adminAuth,
  configurationError,
  configurationSource,
  FIREBASE_INIT_VERSION,
} = firebaseModule;

const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require("@simplewebauthn/server");

const router = express.Router();

/* =====================================================
   BASIC TEST
===================================================== */

router.get("/test", (req, res) => {
  res.set("Cache-Control", "no-store");

  res.json({
    message: "WebAuthn route is working",
  });
});

/* =====================================================
   FIREBASE STATUS DIAGNOSTICS
===================================================== */

router.get("/firebase-status", (req, res) => {
  res.set(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate"
  );
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");

  res.status(200).json({
    timestamp: new Date().toISOString(),

    diagnosticVersion: "FIREBASE-DIAGNOSTIC-V1",

    firebaseModulePath: "server-entrypoint",
    firebaseModuleKeys: Object.keys(firebaseModule),
    firebaseResolveError: null,

    firebaseInitVersion: FIREBASE_INIT_VERSION || null,

    firestoreAvailable: Boolean(db),
    firebaseAuthAvailable: Boolean(adminAuth),
    dbType: typeof db,
    credentialSource: configurationSource || null,
    firebaseServiceAccountBase64Present: Boolean(
      process.env.FIREBASE_SERVICE_ACCOUNT_KEY_BASE64
    ),
    firebaseServiceAccountJsonPresent: Boolean(
      process.env.FIREBASE_SERVICE_ACCOUNT_KEY
    ),
    firebaseAdminKeyPresent: Boolean(
      process.env.FIREBASE_ADMIN_KEY
    ),
    runtimeEnvironment: process.env.VERCEL_ENV || "local",
    configurationError: configurationError || null,
  });
});

/* =====================================================
   WEB AUTHN CONFIGURATION
===================================================== */

const rpName = "TraceX";

function parseOrigin(value, source) {
  try {
    const url = new URL(value);

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error("unsupported protocol");
    }

    return url.origin;
  } catch {
    const error = new Error(`${source} must be a valid HTTP(S) origin.`);
    error.statusCode = 400;
    throw error;
  }
}

function getWebAuthnContext(req) {
  const forwardedHost =
    req.get("x-forwarded-host") ||
    req.get("host");

  const forwardedProto =
    (req.get("x-forwarded-proto") || req.protocol || "https")
      .split(",")[0]
      .trim();

  const requestOriginValue =
    req.get("origin") ||
    req.get("referer") ||
    null;

  const requestOrigin = requestOriginValue
    ? parseOrigin(requestOriginValue, "Request origin")
    : null;

  const configuredOrigin = process.env.PUBLIC_APP_URL?.trim()
    ? parseOrigin(process.env.PUBLIC_APP_URL, "PUBLIC_APP_URL")
    : null;

  if (
    configuredOrigin &&
    requestOrigin &&
    configuredOrigin !== requestOrigin
  ) {
    const error = new Error(
      "This WebAuthn request did not come from the configured application origin."
    );
    error.statusCode = 400;
    throw error;
  }

  const origin =
    configuredOrigin ||
    requestOrigin ||
    parseOrigin(
      forwardedHost
        ? `${forwardedProto}://${forwardedHost}`
        : "http://localhost:5173",
      "Request host"
    );

  const rpID = process.env.WEBAUTHN_RP_ID?.trim() ||
    new URL(origin).hostname;

  return {
    origin,
    rpID,
  };
}

/* =====================================================
   FIRESTORE COLLECTION
===================================================== */

const usersCollection = () => {
  if (!db) {
    const error = new Error(
      configurationError ||
      "Firestore is unavailable. Firebase Admin initialization failed."
    );

    error.statusCode = 503;
    throw error;
  }

  return db.collection("webauthn_users");
};

/* =====================================================
   USER DOCUMENT ID
===================================================== */

const getUserDocumentId = (email) =>
  crypto
    .createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex");

async function requireFirebaseUser(req, email) {
  if (!adminAuth) {
    const error = new Error(
      "Firebase Authentication is unavailable. Configure Firebase Admin credentials."
    );
    error.statusCode = 503;
    throw error;
  }

  const authorization = req.get("authorization") || "";

  if (!authorization.startsWith("Bearer ")) {
    const error = new Error(
      "Sign in again before registering Windows Hello."
    );
    error.statusCode = 401;
    throw error;
  }

  const token = authorization.slice("Bearer ".length).trim();

  if (!token) {
    const error = new Error(
      "Sign in again before registering Windows Hello."
    );
    error.statusCode = 401;
    throw error;
  }

  let user;

  try {
    user = await adminAuth.verifyIdToken(token);
  } catch (verificationError) {
    const error = new Error(
      "Your Firebase session has expired. Sign in again before registering Windows Hello."
    );
    error.statusCode = 401;
    throw error;
  }
  const tokenEmail = String(user.email || "").trim().toLowerCase();

  if (!tokenEmail || tokenEmail !== email.trim().toLowerCase()) {
    const error = new Error(
      "The signed-in Firebase account does not match this email address."
    );
    error.statusCode = 403;
    throw error;
  }

  return user;
}

/* =====================================================
   LOAD USER
===================================================== */

async function loadUser(email, create = false) {
  const normalizedEmail = email.trim().toLowerCase();

  const reference = usersCollection().doc(
    getUserDocumentId(normalizedEmail)
  );

  const snapshot = await reference.get();

  if (snapshot.exists) {
    return {
      reference,
      user: snapshot.data(),
    };
  }

  if (!create) {
    return {
      reference,
      user: null,
    };
  }

  const user = {
    email: normalizedEmail,
    userId: crypto.randomBytes(32).toString("base64url"),
    passkeys: [],
  };

  await reference.set(user);

  return {
    reference,
    user,
  };
}

/* =====================================================
   ERROR HANDLER
===================================================== */

function sendWebAuthnError(
  res,
  error,
  fallbackMessage,
  fallbackStatus = 500
) {
  console.error(fallbackMessage, error);

  res
    .status(error.statusCode || fallbackStatus)
    .json({
      error:
        error.statusCode === 503
          ? error.message
          : fallbackMessage,
    });
}

/* =====================================================
   FIRESTORE-SAFE OPTIONS
===================================================== */

function makeFirestoreSafeOptions(options) {
  return JSON.parse(JSON.stringify(options));
}

/* =====================================================
   REGISTRATION OPTIONS
===================================================== */

router.post("/register/options", async (req, res) => {
  try {
    const { rpID } = getWebAuthnContext(req);
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        error: "Email is required",
      });
    }

    const firebaseUser = await requireFirebaseUser(req, email);
    const { reference, user } = await loadUser(email, true);

    if (user.firebaseUid && user.firebaseUid !== firebaseUser.uid) {
      return res.status(403).json({
        error: "This Windows Hello profile belongs to another Firebase account.",
      });
    }

    const options = await generateRegistrationOptions({
      rpName,
      rpID,

      userID: Buffer.from(user.userId, "base64url"),
      userName: email,

      attestationType: "none",

      excludeCredentials: (user.passkeys || []).map(
        (passkey) => ({
          id: passkey.id,
          transports: passkey.transports,
        })
      ),

      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
        authenticatorAttachment: "platform",
      },
    });

    await reference.set(
      {
        firebaseUid: firebaseUser.uid,
        currentRegistrationOptions:
          makeFirestoreSafeOptions(options),
      },
      {
        merge: true,
      }
    );

    res.json(options);
  } catch (error) {
    sendWebAuthnError(
      res,
      error,
      "Unable to create registration options"
    );
  }
});

/* =====================================================
   REGISTRATION VERIFICATION
===================================================== */

router.post("/register/verify", async (req, res) => {
  try {
    const { origin, rpID } = getWebAuthnContext(req);
    const { email, response } = req.body;

    if (!email || !response) {
      return res.status(400).json({
        error: "Email and WebAuthn response are required",
      });
    }

    const firebaseUser = await requireFirebaseUser(req, email);
    const { reference, user } = await loadUser(email);

    if (!user || !user.currentRegistrationOptions) {
      return res.status(400).json({
        error: "Registration session not found",
      });
    }

    if (user.firebaseUid && user.firebaseUid !== firebaseUser.uid) {
      return res.status(403).json({
        error: "This Windows Hello profile belongs to another Firebase account.",
      });
    }

    const verification = await verifyRegistrationResponse({
      response,

      expectedChallenge:
        user.currentRegistrationOptions.challenge,

      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });

    if (!verification.verified) {
      return res.status(400).json({
        verified: false,
        error: "Windows Hello registration failed",
      });
    }

    const {
      credential,
      credentialDeviceType,
      credentialBackedUp,
    } = verification.registrationInfo;

    const passkey = {
      id: credential.id,

      publicKey: Buffer
        .from(credential.publicKey)
        .toString("base64"),

      counter: credential.counter,

      transports: response.response?.transports || [],

      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
    };

    await reference.set(
      {
        firebaseUid: firebaseUser.uid,
        passkeys: [
          ...(user.passkeys || []),
          passkey,
        ],

        currentRegistrationOptions: null,
      },
      {
        merge: true,
      }
    );

    res.json({
      verified: true,
      message: "Windows Hello registered successfully",
    });
  } catch (error) {
    sendWebAuthnError(
      res,
      error,
      error.message || "Windows Hello registration failed",
      400
    );
  }
});

/* =====================================================
   AUTHENTICATION OPTIONS
===================================================== */

router.post("/login/options", async (req, res) => {
  try {
    const { rpID } = getWebAuthnContext(req);
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        error: "Email is required",
      });
    }

    await requireFirebaseUser(req, email);

    const { reference, user } = await loadUser(email);

    if (!user || (user.passkeys || []).length === 0) {
      return res.status(404).json({
        error: "No Windows Hello credential registered",
      });
    }

    const options = await generateAuthenticationOptions({
      rpID,

      allowCredentials: (user.passkeys || []).map(
        (passkey) => ({
          id: passkey.id,
          transports: passkey.transports,
        })
      ),

      userVerification: "required",
    });

    await reference.set(
      {
        currentAuthenticationOptions:
          makeFirestoreSafeOptions(options),
      },
      {
        merge: true,
      }
    );

    res.json(options);
  } catch (error) {
    sendWebAuthnError(
      res,
      error,
      "Unable to create authentication options"
    );
  }
});

/* =====================================================
   AUTHENTICATION VERIFICATION
===================================================== */

router.post("/login/verify", async (req, res) => {
  try {
    const { origin, rpID } = getWebAuthnContext(req);
    const { email, response } = req.body;

    if (!email || !response) {
      return res.status(400).json({
        error: "Email and WebAuthn response are required",
      });
    }

    await requireFirebaseUser(req, email);

    const { reference, user } = await loadUser(email);

    if (!user || !user.currentAuthenticationOptions) {
      return res.status(400).json({
        error: "Authentication session not found",
      });
    }

    const passkey = (user.passkeys || []).find(
      (item) => item.id === response.id
    );

    if (!passkey) {
      return res.status(400).json({
        error: "Windows Hello credential not found",
      });
    }

    const verification = await verifyAuthenticationResponse({
      response,

      expectedChallenge:
        user.currentAuthenticationOptions.challenge,

      expectedOrigin: origin,
      expectedRPID: rpID,

      credential: {
        id: passkey.id,

        publicKey: Buffer.from(
          passkey.publicKey,
          "base64"
        ),

        counter: passkey.counter,
        transports: passkey.transports,
      },

      requireUserVerification: true,
    });

    if (!verification.verified) {
      return res.status(401).json({
        verified: false,
        error: "Windows Hello authentication failed",
      });
    }

    const updatedPasskeys = (user.passkeys || []).map(
      (savedPasskey) =>
        savedPasskey.id === passkey.id
          ? {
              ...savedPasskey,
              counter:
                verification.authenticationInfo.newCounter,
            }
          : savedPasskey
    );

    await reference.set(
      {
        passkeys: updatedPasskeys,
        currentAuthenticationOptions: null,
      },
      {
        merge: true,
      }
    );

    res.json({
      verified: true,
      message: "Windows Hello authentication successful",
    });
  } catch (error) {
    sendWebAuthnError(
      res,
      error,
      error.message || "Windows Hello authentication failed",
      401
    );
  }
});

module.exports = router;
