const {
  initializeApp,
  cert,
  getApps,
  getApp,
} = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

/* Server-only Firebase Admin setup. Browser Firebase settings live separately
 * in frontend/src/firebase.js and do not have privileged Firestore access. */
const FIREBASE_INIT_VERSION = "TRACEX-FIREBASE-V6";

let db = null;
let adminAuth = null;
let configurationError = null;
let configurationSource = null;

function parseServiceAccount(value, variableName, encoded = false) {
  try {
    return JSON.parse(
      encoded ? Buffer.from(value, "base64").toString("utf8") : value
    );
  } catch (error) {
    const format = encoded ? "base64-encoded JSON" : "JSON";
    throw new Error(`${variableName} must contain valid ${format}: ${error.message}`);
  }
}

function buildServiceAccountFromFields() {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();

  if (!projectId && !clientEmail && !privateKey) return null;

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY must all be set."
    );
  }

  return {
    type: "service_account",
    project_id: projectId,
    client_email: clientEmail,
    private_key: privateKey.replace(/\\n/g, "\n"),
  };
}

function loadServiceAccount() {
  const base64 = process.env.FIREBASE_SERVICE_ACCOUNT_KEY_BASE64?.trim();
  if (base64) {
    configurationSource = "FIREBASE_SERVICE_ACCOUNT_KEY_BASE64";
    return parseServiceAccount(base64, configurationSource, true);
  }

  for (const variableName of [
    "FIREBASE_SERVICE_ACCOUNT_KEY",
    "FIREBASE_ADMIN_KEY",
  ]) {
    const value = process.env[variableName]?.trim();
    if (value) {
      configurationSource = variableName;
      return parseServiceAccount(value, variableName);
    }
  }

  const fieldAccount = buildServiceAccountFromFields();
  if (fieldAccount) {
    configurationSource = "FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY";
    return fieldAccount;
  }

  throw new Error(
    "Firebase Admin credentials are missing. Set FIREBASE_SERVICE_ACCOUNT_KEY_BASE64, FIREBASE_SERVICE_ACCOUNT_KEY, FIREBASE_ADMIN_KEY, or the three FIREBASE_* field variables."
  );
}

function validateServiceAccount(serviceAccount) {
  if (!serviceAccount || serviceAccount.type !== "service_account") {
    throw new Error("Firebase service account must have type service_account.");
  }

  for (const property of ["project_id", "client_email", "private_key"]) {
    if (!serviceAccount[property]) {
      throw new Error(`Firebase service account is missing ${property}.`);
    }
  }
}

try {
  const serviceAccount = loadServiceAccount();
  validateServiceAccount(serviceAccount);

  const app = getApps().length
    ? getApp()
    : initializeApp({ credential: cert(serviceAccount) });

  db = getFirestore(app);
  adminAuth = getAuth(app);

  console.info("Firebase Admin initialized", {
    projectId: serviceAccount.project_id,
    credentialSource: configurationSource,
    version: FIREBASE_INIT_VERSION,
  });
} catch (error) {
  configurationError = error instanceof Error ? error.message : String(error);
  console.error("Firebase Admin initialization failed:", configurationError);
}

module.exports = {
  db,
  adminAuth,
  configurationError,
  configurationSource,
  FIREBASE_INIT_VERSION,
};
