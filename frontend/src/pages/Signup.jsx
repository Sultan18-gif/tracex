
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
} from "firebase/auth";
import { startRegistration } from "@simplewebauthn/browser";

import { auth } from "../firebase";
import { API_BASE_URL } from "../api";
import { FaceRecognition } from "./Login";
const TraceXLogo = "/tracex-symbol.png";
import "../styles/theme.css";
import "../styles/TraceXSignup.css";

function Signup() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const [accountCreated, setAccountCreated] = useState(false);
  const [fingerprintRegistered, setFingerprintRegistered] =
    useState(false);
  const [faceRegistered, setFaceRegistered] = useState(false);

  const [faceMode, setFaceMode] = useState(null);

  // Attach the signed-in Firebase user's ID token to protected backend requests.
  const getFirebaseAuthHeaders = async () => {
    const user = auth.currentUser;

    if (!user) {
      throw new Error(
        "Your account was created, but your Firebase session is unavailable. Please sign in again."
      );
    }

    const token = await user.getIdToken(true);

    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  };

  const handleSignup = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    const userEmail = email.trim().toLowerCase();

    if (!userEmail) {
      setError("Please enter your email address.");
      return;
    }

    if (!password) {
      setError("Please enter a password.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);

      await createUserWithEmailAndPassword(
        auth,
        userEmail,
        password
      );

      setAccountCreated(true);
      setSuccess(
        "Account created successfully. You can now register your biometric security."
      );
    } catch (error) {
      console.error("SIGNUP ERROR:", error);

      switch (error.code) {
        case "auth/email-already-in-use":
          setError("This email is already registered. Please use the Sign in link below, or register with a different email address.");
          break;

        case "auth/invalid-email":
          setError("Please enter a valid email address.");
          break;

        case "auth/weak-password":
          setError("Password must be at least 6 characters.");
          break;

        case "auth/network-request-failed":
          setError("Network error. Please check your internet connection.");
          break;

        default:
          setError(error.message || "Unable to create your account.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFingerprintRegistration = async () => {
    setError("");
    setSuccess("");

    if (!accountCreated) {
      setError("Create your TraceX account first.");
      return;
    }

    const userEmail = email.trim().toLowerCase();

    if (!userEmail) {
      setError("Email address is required.");
      return;
    }

    try {
      setLoading(true);

      const optionsResponse = await fetch(
        `${API_BASE_URL}/webauthn/register/options`,
        {
          method: "POST",
          headers: await getFirebaseAuthHeaders(),
          body: JSON.stringify({ email: userEmail }),
        }
      );

      const optionsText = await optionsResponse.text();
      let optionsData;

      try {
        optionsData = JSON.parse(optionsText);
      } catch {
        throw new Error(
          `Backend returned an invalid response (${optionsResponse.status}).`
        );
      }

      if (!optionsResponse.ok) {
        throw new Error(
          optionsData.error ||
            "Unable to start Windows Hello registration."
        );
      }

      const registrationResponse = await startRegistration({
        optionsJSON: optionsData,
      });

      const verifyResponse = await fetch(
        `${API_BASE_URL}/webauthn/register/verify`,
        {
          method: "POST",
          headers: await getFirebaseAuthHeaders(),
          body: JSON.stringify({
            email: userEmail,
            response: registrationResponse,
          }),
        }
      );

      const verifyText = await verifyResponse.text();
      let verifyData;

      try {
        verifyData = JSON.parse(verifyText);
      } catch {
        throw new Error(
          `Backend returned an invalid verification response (${verifyResponse.status}).`
        );
      }

      if (!verifyResponse.ok || !verifyData.verified) {
        throw new Error(
          verifyData.error || "Windows Hello registration failed."
        );
      }

      setFingerprintRegistered(true);
      setSuccess("Windows Hello / fingerprint registered successfully.");
    } catch (error) {
      console.error("FINGERPRINT REGISTRATION ERROR:", error);

      if (error.name === "NotAllowedError") {
        setError("Windows Hello was cancelled or not completed.");
      } else if (error.name === "InvalidStateError") {
        setError("Windows Hello is already registered for this account.");
      } else if (error.message === "Failed to fetch") {
        setError(
          "Cannot connect to the TraceX backend. Make sure the backend is running."
        );
      } else {
        setError(error.message || "Windows Hello registration failed.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFaceRegistration = () => {
    setError("");
    setSuccess("");

    if (!accountCreated) {
      setError("Create your TraceX account first.");
      return;
    }

    setFaceMode("register");
  };

  const handleFaceSuccess = (result) => {
    if (!result) return;

    if (result.type === "register") {
      setFaceMode(null);
      setFaceRegistered(true);
      setError("");
      setSuccess("Face recognition registered successfully.");
    }
  };

  const handleFaceClose = () => {
    setFaceMode(null);
  };

  const handleCompleteRegistration = () => {
    setError("");

    if (!accountCreated) {
      setError("Create your account first.");
      return;
    }

    if (!fingerprintRegistered) {
      setError("Please register Windows Hello / fingerprint first.");
      return;
    }

    if (!faceRegistered) {
      setError("Please register face recognition first.");
      return;
    }

    setSuccess(
      "Registration completed successfully. Redirecting to login..."
    );

    setTimeout(() => {
      navigate("/login");
    }, 1500);
  };

  return (
    <main className="tx-signup-page">
      <div className="tx-signup-grid" />
      <div className="tx-signup-glow tx-signup-glow-one" />
      <div className="tx-signup-glow tx-signup-glow-two" />

      <div className="tx-signup-shell">

        {/* BRAND HEADER */}
        <header className="tx-signup-brand">
          <div className="tx-signup-brand-mark">
            <img
              src="/tracex-symbol.png"
              alt="TraceX symbol"
              className="tx-signup-brand-symbol"
            />
          </div>

          <div className="tx-signup-brand-copy">
            <h1>Trace<span>X</span></h1>
            <p>BLOCKCHAIN INTELLIGENCE PLATFORM</p>
          </div>

          <div className="tx-signup-system-status">
            <span className="tx-status-dot" />
            SECURE REGISTRATION
          </div>
        </header>

        {/* MAIN CONTENT */}
        <section className="tx-signup-layout">

          {/* LEFT INFORMATION PANEL */}
          <aside className="tx-signup-intro">
            <div className="tx-signup-eyebrow">
              <span />
              INVESTIGATOR ACCESS PORTAL
            </div>

            <h2>
              Enter the world of
              <span> blockchain intelligence.</span>
            </h2>

            <p className="tx-signup-intro-description">
              Create your investigator account and access the tools
              designed to analyze suspicious wallets, investigate
              blockchain transactions and identify potential fraud.
            </p>

            <div className="tx-signup-visual">
              <div className="tx-orbit tx-orbit-one" />
              <div className="tx-orbit tx-orbit-two" />
              <div className="tx-orbit tx-orbit-three" />

              <div className="tx-visual-core">
                <div className="tx-visual-core-inner tx-network-logo">
  <img
    src={TraceXLogo}
    alt="TraceX Logo"
    className="tx-central-logo"
  />
</div>
              </div>

              <span className="tx-visual-node node-one" />
              <span className="tx-visual-node node-two" />
              <span className="tx-visual-node node-three" />
              <span className="tx-visual-node node-four" />

              <div className="tx-visual-label label-one">
                WALLET ANALYSIS
              </div>
              <div className="tx-visual-label label-two">
                NETWORK INTELLIGENCE
              </div>
            </div>

            <div className="tx-signup-benefits">
              <div>
                <span className="tx-benefit-icon">01</span>
                <div>
                  <strong>Blockchain Investigation</strong>
                  <small>Explore suspicious wallet activity.</small>
                </div>
              </div>

              <div>
                <span className="tx-benefit-icon">02</span>
                <div>
                  <strong>Intelligent Risk Analysis</strong>
                  <small>Identify potential fraud indicators.</small>
                </div>
              </div>

              <div>
                <span className="tx-benefit-icon">03</span>
                <div>
                  <strong>Secure Investigator Access</strong>
                  <small>Protect your account with biometrics.</small>
                </div>
              </div>
            </div>
          </aside>

          {/* SIGNUP CARD */}
          <section className="tx-signup-card">

            <div className="tx-signup-card-top">
              <div>
                <div className="tx-signup-card-label">
                  GET STARTED
                </div>

                <h2>Create your account</h2>

                <p>
                  Register to access the TraceX investigation suite.
                </p>
              </div>

              {accountCreated && (
                <div className="tx-account-created-tag">
                  <span />
                  CREATED
                </div>
              )}
            </div>

            {/* PROGRESS */}
            <div className="tx-signup-progress">
              <div className={accountCreated ? "completed" : "active"}>
                <span>1</span>
                <small>Account</small>
              </div>

              <i className={accountCreated ? "completed" : ""} />

              <div className={fingerprintRegistered ? "completed" : ""}>
                <span>2</span>
                <small>Biometrics</small>
              </div>

              <i className={faceRegistered ? "completed" : ""} />

              <div
                className={
                  fingerprintRegistered && faceRegistered
                    ? "completed"
                    : ""
                }
              >
                <span>3</span>
                <small>Complete</small>
              </div>
            </div>

            {/* ACCOUNT FORM */}
            {!accountCreated && (
              <form className="tx-signup-form" onSubmit={handleSignup}>
                <div className="tx-form-section-title">
                  <span>01</span>
                  ACCOUNT INFORMATION
                </div>

                <div className="tx-signup-field">
                  <label htmlFor="signup-email">Email address</label>

                  <div className="tx-input-container">
                    <span className="tx-input-icon">@</span>
                    <input
                      id="signup-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="investigator@example.com"
                      autoComplete="email"
                      required
                      disabled={loading}
                    />
                  </div>
                </div>

                <div className="tx-signup-field">
                  <label htmlFor="signup-password">Password</label>

                  <div className="tx-input-container">
                    <span className="tx-input-icon">⌑</span>
                    <input
                      id="signup-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a password"
                      autoComplete="new-password"
                      minLength={6}
                      required
                      disabled={loading}
                    />
                  </div>

                  <small className="tx-field-hint">
                    Use at least 6 characters.
                  </small>
                </div>

                <div className="tx-signup-field">
                  <label htmlFor="signup-confirm-password">
                    Confirm password
                  </label>

                  <div className="tx-input-container">
                    <span className="tx-input-icon">⌑</span>
                    <input
                      id="signup-confirm-password"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) =>
                        setConfirmPassword(e.target.value)
                      }
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      required
                      disabled={loading}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="tx-create-account-btn"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <span className="tx-button-spinner" />
                      Creating account...
                    </>
                  ) : (
                    <>
                      Create investigator account
                      <span>→</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* ACCOUNT CREATED */}
            {accountCreated && (
              <div className="tx-account-confirmation">
                <div className="tx-confirmation-check">✓</div>

                <div>
                  <strong>Account created successfully</strong>
                  <span>{email}</span>
                </div>
              </div>
            )}

            {/* MESSAGES */}
            {error && (
              <div className="tx-signup-message error">
                <span>!</span>
                {error}
              </div>
            )}

            {success && (
              <div className="tx-signup-message success">
                <span>✓</span>
                {success}
              </div>
            )}

            {/* BIOMETRIC AUTHENTICATION */}
            <div className="tx-biometric-section">
              <div className="tx-biometric-heading">
                <div>
                  <span className="tx-section-number">02</span>
                  <h3>Biometric security</h3>
                  <p>
                    Add another layer of protection to your account.
                  </p>
                </div>

                <div className="tx-biometric-shield">⌑</div>
              </div>

              {/* FINGERPRINT */}
              <button
                type="button"
                className={`tx-biometric-option ${
                  fingerprintRegistered ? "registered" : ""
                }`}
                onClick={handleFingerprintRegistration}
                disabled={loading || fingerprintRegistered}
              >
                <div className="tx-biometric-icon fingerprint">
                  <svg viewBox="0 0 48 48" aria-hidden="true">
                    <path d="M24 7c-9 0-16 7-16 16" />
                    <path d="M24 13c-6 0-10 4-10 10 0 7-1 12-4 17" />
                    <path d="M24 19c-3 0-5 2-5 5 0 9-1 14-4 19" />
                    <path d="M24 7c9 0 16 7 16 16 0 7-1 13-4 19" />
                    <path d="M24 13c6 0 10 4 10 10 0 7 1 12 4 17" />
                    <path d="M24 25c0 8-1 13-3 18" />
                  </svg>
                </div>

                <div className="tx-biometric-copy">
                  <strong>
                    {fingerprintRegistered
                      ? "Windows Hello registered"
                      : "Fingerprint / Windows Hello"}
                  </strong>

                  <small>
                    {fingerprintRegistered
                      ? "Your device credential is registered."
                      : accountCreated
                      ? "Use your device's biometric authentication."
                      : "Create your account to enable this option."}
                  </small>
                </div>

                <span className="tx-biometric-action">
                  {fingerprintRegistered ? "✓" : "→"}
                </span>
              </button>

              {/* FACE RECOGNITION */}
              <button
                type="button"
                className={`tx-biometric-option ${
                  faceRegistered ? "registered" : ""
                }`}
                onClick={handleFaceRegistration}
                disabled={loading || faceRegistered}
              >
                <div className="tx-biometric-icon face">
                  <svg viewBox="0 0 48 48" aria-hidden="true">
                    <rect x="7" y="7" width="34" height="34" rx="11" />
                    <path d="M17 20v2M31 20v2" />
                    <path d="M17 29c2 3 4 4 7 4s5-1 7-4" />
                    <path d="M12 15l-4-4M36 15l4-4" />
                  </svg>
                </div>

                <div className="tx-biometric-copy">
                  <strong>
                    {faceRegistered
                      ? "Face recognition registered"
                      : "Face recognition"}
                  </strong>

                  <small>
                    {faceRegistered
                      ? "Face profile registration completed."
                      : accountCreated
                      ? "Register using your camera."
                      : "Create your account to enable this option."}
                  </small>
                </div>

                <span className="tx-biometric-action">
                  {faceRegistered ? "✓" : "→"}
                </span>
              </button>

              {/* COMPLETE */}
              <button
                type="button"
                className="tx-complete-registration-btn"
                onClick={handleCompleteRegistration}
                disabled={
                  loading ||
                  !accountCreated ||
                  !fingerprintRegistered ||
                  !faceRegistered
                }
              >
                <span>✓</span>
                Complete registration
                <span className="tx-complete-arrow">→</span>
              </button>

              <p className="tx-biometric-note">
                Both biometric steps must be completed before registration
                can be finalized.
              </p>
            </div>

            {/* SIGN IN */}
            <div className="tx-signup-signin">
              Already have an account?
              <button
                type="button"
                onClick={() => navigate("/")}
                disabled={loading || !!faceMode}
              >
                Sign in
              </button>
            </div>

            {/* SECURITY FOOTER */}
            <div className="tx-signup-security">
              <span className="tx-security-lock">◆</span>
              <span>
                Firebase authentication · Device-based security
              </span>
            </div>
          </section>
        </section>

        <footer className="tx-signup-footer">
          <span>© {new Date().getFullYear()} TraceX</span>
          <span>BLOCKCHAIN INTELLIGENCE. DIGITAL TRUST.</span>
          <span>SECURE ACCESS PORTAL</span>
        </footer>
      </div>

      {faceMode === "register" && (
        <FaceRecognition
          email={email.trim().toLowerCase()}
          mode="register"
          onSuccess={handleFaceSuccess}
          onClose={handleFaceClose}
        />
      )}
    </main>
  );
}

export default Signup;
