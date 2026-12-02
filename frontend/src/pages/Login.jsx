
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";

import { startAuthentication } from "@simplewebauthn/browser";

import { auth } from "../firebase";
import { API_BASE_URL, apiRequest } from "../api";

import * as faceapi from "@vladmandic/face-api";

import "../styles/theme.css";
import "../styles/TraceXLogin.css";
/* =========================================================
   FACE API CONFIGURATION
   ========================================================= */

const FACE_MODEL_URL =
  "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/model";

let faceModelsLoaded = false;
let faceModelsPromise = null;

/* =========================================================
   LOAD FACE MODELS
   ========================================================= */

async function loadFaceModels() {
  if (faceModelsLoaded) {
    return;
  }

  if (faceModelsPromise) {
    return faceModelsPromise;
  }

  faceModelsPromise = (async () => {
    await faceapi.nets.tinyFaceDetector.loadFromUri(
      FACE_MODEL_URL
    );

    await faceapi.nets.faceLandmark68Net.loadFromUri(
      FACE_MODEL_URL
    );

    await faceapi.nets.faceRecognitionNet.loadFromUri(
      FACE_MODEL_URL
    );

    faceModelsLoaded = true;
  })();

  try {
    await faceModelsPromise;
  } catch (error) {
    faceModelsPromise = null;
    faceModelsLoaded = false;
    throw error;
  }
}

function getCameraErrorMessage(cameraError) {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "Camera access requires a secure connection. Open TraceX over HTTPS or localhost, then try again.";
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    return "This browser does not support camera access. Open TraceX in a current version of Chrome, Edge, Firefox, or Safari.";
  }

  switch (cameraError?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera access is blocked. Use the lock icon beside the address bar to allow Camera for this site, then select Retry Camera.";
    case "NotFoundError":
      return "No camera was found. Connect or enable a webcam, then select Retry Camera.";
    case "NotReadableError":
    case "TrackStartError":
      return "Your camera is being used by another app. Close that app, then select Retry Camera.";
    case "OverconstrainedError":
      return "A compatible camera could not be selected. Check your camera settings, then select Retry Camera.";
    default:
      return cameraError?.message || "Unable to start the camera. Check your camera settings, then select Retry Camera.";
  }
}


/* =========================================================
   DESCRIPTOR VALIDATION
   ========================================================= */

function isValidFaceDescriptor(value) {
  if (!value) {
    return false;
  }

  if (
    !(Array.isArray(value) ||
      value instanceof Float32Array)
  ) {
    return false;
  }

  if (value.length !== 128) {
    return false;
  }

  return Array.from(value).every(
    (number) =>
      typeof number === "number" &&
      Number.isFinite(number)
  );
}


/* =========================================================
   AVERAGE FACE DESCRIPTORS
   ========================================================= */

function averageDescriptors(descriptors) {
  const validDescriptors = descriptors.filter(
    isValidFaceDescriptor
  );

  if (validDescriptors.length === 0) {
    throw new Error(
      "No valid face descriptors were captured."
    );
  }

  const result = new Float32Array(128);

  for (let i = 0; i < 128; i++) {
    let total = 0;

    for (const descriptor of validDescriptors) {
      total += Number(descriptor[i]);
    }

    result[i] =
      total / validDescriptors.length;
  }

  return result;
}


/* =========================================================
   ACTIVE LIVENESS CHALLENGE

   The browser measures landmark geometry while a person completes a changing
   posture sequence. A successful posture sequence is not identity proof on
   its own: identity is verified by the server-side face-template comparison.
   ========================================================= */

const LIVENESS_STEPS = [
  { pose: "straight", instruction: "Look straight at the camera." },
  { pose: "left", instruction: "Slowly turn your face to the left." },
  { pose: "right", instruction: "Now slowly turn your face to the right." },
];

function pointCenter(points) {
  const total = points.reduce(
    (sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }),
    { x: 0, y: 0 }
  );
  return { x: total.x / points.length, y: total.y / points.length };
}

function detectPose(landmarks) {
  const leftEye = pointCenter(landmarks.getLeftEye());
  const rightEye = pointCenter(landmarks.getRightEye());
  const nosePoints = landmarks.getNose();
  const nose = nosePoints[nosePoints.length - 1];
  const mouth = pointCenter(landmarks.getMouth());
  const eyeCenter = { x: (leftEye.x + rightEye.x) / 2, y: (leftEye.y + rightEye.y) / 2 };
  const eyeDistance = Math.max(1, Math.abs(rightEye.x - leftEye.x));
  const yaw = (nose.x - eyeCenter.x) / eyeDistance;
  const pitch = (nose.y - eyeCenter.y) / Math.max(1, Math.abs(mouth.y - eyeCenter.y));

  if (Math.abs(yaw) <= 0.12 && pitch >= 0.3 && pitch <= 0.72) return "straight";
  if (yaw > 0.16) return "left";
  if (yaw < -0.16) return "right";
  if (pitch < 0.28) return "up";
  if (pitch > 0.76) return "down";
  return "unknown";
}

async function saveFaceDescriptor(descriptor, liveness) {
  if (!isValidFaceDescriptor(descriptor)) {
    throw new Error("The captured face profile is invalid.");
  }

  return apiRequest("/biometrics/face-profile/enroll", {
    method: "POST",
    body: JSON.stringify({ descriptor: Array.from(descriptor), liveness }),
  });
}


/* =========================================================
   FACE RECOGNITION COMPONENT
   ========================================================= */

export function FaceRecognition({
  email,
  mode,
  onSuccess,
  onClose,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const cancelledRef = useRef(false);
  const processingRef = useRef(false);
  const livenessRef = useRef([]);
  const descriptorRef = useRef([]);

  const [cameraReady, setCameraReady] =
    useState(false);

  const [modelsReady, setModelsReady] =
    useState(false);

  const [processing, setProcessing] =
    useState(false);

  const [status, setStatus] =
    useState("Preparing face recognition...");

  const [error, setError] =
    useState("");

  const [cameraAttempt, setCameraAttempt] =
    useState(0);

  const [capturedDescriptors, setCapturedDescriptors] =
    useState([]);


  /* =======================================================
     START CAMERA
     ======================================================= */

  useEffect(() => {
    cancelledRef.current = false;

    let mounted = true;

    const startCamera = async () => {
      try {
        livenessRef.current = [];
        descriptorRef.current = [];
        setCapturedDescriptors([]);
        setError("");
        setCameraReady(false);
        setStatus(
          "Loading face recognition models..."
        );

        await loadFaceModels();

        if (!mounted) {
          return;
        }

        setModelsReady(true);

        setStatus(
          "Requesting camera access..."
        );

        if (!window.isSecureContext) {
          const secureContextError = new Error("Camera access requires HTTPS or localhost.");
          secureContextError.name = "SecurityError";
          throw secureContextError;
        }

        if (!navigator.mediaDevices?.getUserMedia) {
          const unsupportedError = new Error("Camera access is not supported in this browser.");
          unsupportedError.name = "NotSupportedError";
          throw unsupportedError;
        }

        const stream =
          await navigator.mediaDevices.getUserMedia(
            {
              video: {
                facingMode: "user",
                width: {
                  ideal: 640,
                },
                height: {
                  ideal: 480,
                },
              },
              audio: false,
            }
          );

        if (!mounted) {
          stream
            .getTracks()
            .forEach((track) =>
              track.stop()
            );

          return;
        }

        streamRef.current = stream;

        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((track) => track.stop());
          throw new Error("The camera preview could not start. Please select Retry Camera.");
        }

        video.srcObject = stream;

        await video.play();

        setCameraReady(true);

        setStatus(
          `Active liveness step 1 of ${LIVENESS_STEPS.length}: ${LIVENESS_STEPS[0].instruction}`
        );
      } catch (cameraError) {
        console.error(
          "FACE CAMERA ERROR:",
          cameraError
        );

        if (!mounted) {
          return;
        }

        setCameraReady(false);
        setError(getCameraErrorMessage(cameraError));

        setStatus(
          "Face recognition could not start."
        );
      }
    };

    startCamera();

    return () => {
      mounted = false;
      cancelledRef.current = true;

      if (streamRef.current) {
        streamRef.current
          .getTracks()
          .forEach((track) =>
            track.stop()
          );

        streamRef.current = null;
      }

      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [mode, cameraAttempt]);

  const handleRetryCamera = () => {
    if (processing) return;
    setError("");
    setCameraReady(false);
    setStatus("Retrying camera access...");
    setCameraAttempt((attempt) => attempt + 1);
  };

  /* =======================================================
     REGISTER FACE
     Automatically captures 3 good samples.
     ======================================================= */

  useEffect(() => {
    if (
      mode !== "register" ||
      !cameraReady ||
      !modelsReady
    ) {
      return;
    }

    let cancelled = false;
    let timer = null;

    const captureFace = async () => {
      if (
        cancelled ||
        cancelledRef.current ||
        processingRef.current
      ) {
        return;
      }

      if (!videoRef.current) {
        return;
      }

      if (
        videoRef.current.readyState < 2
      ) {
        return;
      }

      try {
        const detection =
          await faceapi
            .detectSingleFace(
              videoRef.current,
              new faceapi.TinyFaceDetectorOptions(
                {
                  inputSize: 320,
                  scoreThreshold: 0.5,
                }
              )
            )
            .withFaceLandmarks()
            .withFaceDescriptor();

        if (cancelled) {
          return;
        }

        if (!detection) {
          setStatus(
            "Position your face inside the guide."
          );

          timer = setTimeout(
            captureFace,
            700
          );

          return;
        }

        if (!detection.descriptor) {
          setStatus(
            "Unable to read your face. Please try again."
          );

          timer = setTimeout(
            captureFace,
            700
          );

          return;
        }

        const livenessStep = LIVENESS_STEPS[livenessRef.current.length];
        const observedPose = detectPose(detection.landmarks);

        if (!livenessStep || observedPose !== livenessStep.pose) {
          setStatus(
            `Active liveness step ${livenessRef.current.length + 1} of ${LIVENESS_STEPS.length}: ${livenessStep?.instruction || "Keep your face in the guide."}`
          );
          timer = setTimeout(captureFace, 650);
          return;
        }

        livenessRef.current = [
          ...livenessRef.current,
          { pose: livenessStep.pose, observedAt: new Date().toISOString() },
        ];

        const descriptor =
          Array.from(
            detection.descriptor
          );

        setCapturedDescriptors(
          (previous) => {
            const updated = [...previous, descriptor];
            descriptorRef.current = updated;

            const sampleNumber =
              Math.min(
                updated.length,
                LIVENESS_STEPS.length
              );

            setStatus(
              `Liveness posture ${sampleNumber} of ${LIVENESS_STEPS.length} accepted.`
            );

            if (
              updated.length >= LIVENESS_STEPS.length
            ) {
              processingRef.current = true;
              setProcessing(true);

              try {
                const averaged =
                  averageDescriptors(
                    updated
                  );

                saveFaceDescriptor(averaged, livenessRef.current)
                  .then(() => {
                    setStatus("Face registered securely. Do not close this window.");
                    setTimeout(() => {
                      if (!cancelled && !cancelledRef.current) {
                        onSuccess?.({ type: "register" });
                      }
                    }, 700);
                  })
                  .catch((registrationError) => {
                    console.error("FACE REGISTRATION ERROR:", registrationError);
                    processingRef.current = false;
                    setProcessing(false);
                    setError(registrationError?.message || "Face registration failed.");
                  });
              } catch (registrationError) {
                console.error(
                  "FACE REGISTRATION ERROR:",
                  registrationError
                );

                processingRef.current =
                  false;

                setProcessing(false);

                setError(
                  registrationError
                    ?.message ||
                    "Face registration failed."
                );
              }

              return updated;
            }

            return updated;
          }
        );

        /*
         * Give the camera a short moment before
         * capturing the next sample.
         */

        if (
          !processingRef.current
        ) {
          timer = setTimeout(
            captureFace,
            850
          );
        }
      } catch (captureError) {
        console.error(
          "FACE CAPTURE ERROR:",
          captureError
        );

        if (!cancelled) {
          setStatus(
            "Face detection failed. Please keep your face visible."
          );

          timer = setTimeout(
            captureFace,
            800
          );
        }
      }
    };

    captureFace();

    return () => {
      cancelled = true;

      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [
    mode,
    cameraReady,
    modelsReady,
    onSuccess,
  ]);


  /* =======================================================
     AUTOMATIC FACE LOGIN
     ======================================================= */

  useEffect(() => {
    if (
      mode !== "login" ||
      !cameraReady ||
      !modelsReady
    ) {
      return;
    }

    let cancelled = false;
    let timer = null;

    const autoVerify = async () => {
      if (
        cancelled ||
        cancelledRef.current ||
        processingRef.current
      ) {
        return;
      }

      if (!videoRef.current) {
        return;
      }

      if (
        videoRef.current.readyState < 2
      ) {
        timer = setTimeout(
          autoVerify,
          700
        );

        return;
      }

      try {
        setStatus(
          `Active liveness step ${livenessRef.current.length + 1} of ${LIVENESS_STEPS.length}: ${LIVENESS_STEPS[livenessRef.current.length]?.instruction || "Verifying secure face match…"}`
        );

        const detection =
          await faceapi
            .detectSingleFace(
              videoRef.current,
              new faceapi.TinyFaceDetectorOptions(
                {
                  inputSize: 320,
                  scoreThreshold: 0.5,
                }
              )
            )
            .withFaceLandmarks()
            .withFaceDescriptor();

        if (
          cancelled ||
          cancelledRef.current
        ) {
          return;
        }

        if (!detection) {
          setStatus(
            "Position your face inside the guide."
          );

          timer = setTimeout(
            autoVerify,
            600
          );

          return;
        }

        if (!detection.descriptor) {
          setStatus(
            "Unable to read your face."
          );

          timer = setTimeout(
            autoVerify,
            700
          );

          return;
        }

        const livenessStep = LIVENESS_STEPS[livenessRef.current.length];
        const observedPose = detectPose(detection.landmarks);

        if (!livenessStep || observedPose !== livenessStep.pose) {
          setStatus(
            `Active liveness step ${livenessRef.current.length + 1} of ${LIVENESS_STEPS.length}: ${livenessStep?.instruction || "Keep your face in the guide."}`
          );
          timer = setTimeout(autoVerify, 650);
          return;
        }

        livenessRef.current = [
          ...livenessRef.current,
          { pose: livenessStep.pose, observedAt: new Date().toISOString() },
        ];
        descriptorRef.current = [...descriptorRef.current, Array.from(detection.descriptor)];

        if (livenessRef.current.length < LIVENESS_STEPS.length) {
          const nextStep = LIVENESS_STEPS[livenessRef.current.length];
          setStatus(
            `Liveness posture accepted. Next: ${nextStep.instruction}`
          );
          timer = setTimeout(autoVerify, 650);
          return;
        }

        processingRef.current = true;
        setProcessing(true);
        setStatus("Comparing your live face with the protected account template…");

        const averaged = averageDescriptors(descriptorRef.current);
        const verification = await apiRequest("/biometrics/face-profile/verify", {
          method: "POST",
          body: JSON.stringify({
            descriptor: Array.from(averaged),
            liveness: livenessRef.current,
          }),
        });

        if (!verification?.verified) {
          throw new Error("Face verification did not match this account.");
        }

        setStatus("Face verified successfully.");
        await new Promise((resolve) => setTimeout(resolve, 600));

        if (!cancelled && !cancelledRef.current) {
          onSuccess?.({ type: "login" });
        }
      } catch (verificationError) {
        console.error(
          "AUTOMATIC FACE LOGIN ERROR:",
          verificationError
        );

        processingRef.current = false;
        setProcessing(false);

        /*
         * If there is no valid profile, don't
         * continuously throw the same error.
         */

        if (verificationError?.message?.includes("No face profile")) {
          setError(
            verificationError.message
          );

          setStatus(
            "Face registration is required."
          );

          return;
        }

        setStatus(
          verificationError?.message ||
            "Face verification failed. Please try again."
        );

        timer = setTimeout(
          autoVerify,
          1000
        );
      }
    };

    autoVerify();

    return () => {
      cancelled = true;

      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [
    mode,
    cameraReady,
    modelsReady,
    onSuccess,
  ]);


  /* =======================================================
     CLOSE
     ======================================================= */

  const handleClose = () => {
    cancelledRef.current = true;

    if (streamRef.current) {
      streamRef.current
        .getTracks()
        .forEach((track) =>
          track.stop()
        );

      streamRef.current = null;
    }

    onClose?.();
  };


  /* =======================================================
     UI
     ======================================================= */

  return (
    <div className="face-auth-overlay">
      <div className="face-auth-card">

        {/* HEADER */}

        <div className="face-auth-header">
          <div>
            <h2>
              {mode === "register"
                ? "Register Face"
                : "Face Verification"}
            </h2>

            <p>
              {mode === "register"
                ? "Secure your TraceX account with face recognition."
                : "Verify your identity to continue."}
            </p>
          </div>

          <button
            type="button"
            className="face-auth-close"
            onClick={handleClose}
            disabled={processing}
          >
            ×
          </button>
        </div>


        {/* CAMERA */}

        <div className="face-camera-container">
          <video
            ref={videoRef}
            className="face-camera"
            autoPlay
            muted
            playsInline
          />

          <div className="face-guide">

            <div className="face-guide-corner top-left" />

            <div className="face-guide-corner top-right" />

            <div className="face-guide-corner bottom-left" />

            <div className="face-guide-corner bottom-right" />

            <div className="face-guide-text">
              {LIVENESS_STEPS[livenessRef.current.length]?.instruction || "Secure face comparison in progress"}
            </div>

          </div>
        </div>


        {/* STATUS */}

        <div className="face-auth-status">
          {status}
        </div>


        {/* ERROR */}

        {error && (
          <div className="login-error face-auth-error">
            <div className="login-error-icon">
              !
            </div>

            <div>
              {error}
            </div>
          </div>
        )}


        {/* ACTIONS */}

        <div className="face-auth-actions">

          {error && (
            <button
              type="button"
              className="login-primary-button"
              onClick={handleRetryCamera}
              disabled={processing}
            >
              Retry Camera
              <span>↻</span>
            </button>
          )}

          <button
            type="button"
            className="register-hello-button"
            onClick={handleClose}
            disabled={processing}
          >
            Cancel
          </button>

        </div>


        {/* SECURITY */}

        <div className="face-auth-security">
          <span className="security-dot" />

          Live face data is processed for this challenge; the protected account template is never shown in this browser.
        </div>

      </div>
    </div>
  );
}


/* =========================================================
   LOGIN COMPONENT
   ========================================================= */

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] =
    useState("");

  const [password, setPassword] =
    useState("");

  const [error, setError] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [helloLoading, setHelloLoading] =
    useState(false);

  const [faceMode, setFaceMode] =
    useState(null);

  const [biometricStep, setBiometricStep] =
    useState(null);


  /* =======================================================
     FINISH LOGIN
     ======================================================= */

  const finishLogin = () => {
    navigate("/dashboard");
  };


  /* =======================================================
     WINDOWS HELLO LOGIN
     ======================================================= */

  const handleWindowsHelloLogin =
    async () => {
      setError("");

      const userEmail =
        email.trim().toLowerCase();

      if (!userEmail) {
        setError(
          "Please enter your email address first."
        );

        return false;
      }

      try {
        setHelloLoading(true);

        const firebaseToken = await auth.currentUser?.getIdToken();
        if (!firebaseToken) {
          throw new Error("Your secure Firebase session is unavailable.");
        }

        setBiometricStep(
          "windows-hello"
        );

        console.log(
          "Starting Windows Hello authentication..."
        );


        /* ---------------------------------------------------
           GET AUTHENTICATION OPTIONS
           --------------------------------------------------- */

        const optionsResponse =
          await fetch(
            `${API_BASE_URL}/webauthn/login/options`,
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",
                Authorization: `Bearer ${firebaseToken}`,
              },

              body: JSON.stringify({
                email: userEmail,
              }),
            }
          );


        const optionsText =
          await optionsResponse.text();

        let optionsData;

        try {
          optionsData =
            JSON.parse(optionsText);
        } catch {
          throw new Error(
            `Backend returned an invalid Windows Hello response (${optionsResponse.status}).`
          );
        }


        if (!optionsResponse.ok) {
          throw new Error(
            optionsData?.error ||
              "Windows Hello credential is not registered."
          );
        }


        /* ---------------------------------------------------
           WINDOWS HELLO / FINGERPRINT PROMPT
           --------------------------------------------------- */

        const authenticationResponse =
          await startAuthentication({
            optionsJSON: optionsData,
          });


        /* ---------------------------------------------------
           VERIFY AUTHENTICATION
           --------------------------------------------------- */

        const verifyResponse =
          await fetch(
            `${API_BASE_URL}/webauthn/login/verify`,
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",
                Authorization: `Bearer ${firebaseToken}`,
              },

              body: JSON.stringify({
                email: userEmail,

                response:
                  authenticationResponse,
              }),
            }
          );


        const verifyText =
          await verifyResponse.text();

        let verifyData;

        try {
          verifyData =
            JSON.parse(verifyText);
        } catch {
          throw new Error(
            `Backend verification returned an invalid response (${verifyResponse.status}).`
          );
        }


        if (
          !verifyResponse.ok ||
          !verifyData?.verified
        ) {
          throw new Error(
            verifyData?.error ||
              "Windows Hello authentication failed."
          );
        }


        console.log(
          "Windows Hello authentication successful."
        );

        console.log(
          "Windows Hello verified."
        );

        return true;
      } catch (helloError) {
        console.error(
          "WINDOWS HELLO LOGIN ERROR:",
          helloError
        );


        if (
          helloError?.name ===
          "NotAllowedError"
        ) {
          setError(
            "Windows Hello was cancelled or unavailable. Face verification will be attempted."
          );
        } else if (
          helloError?.message ===
          "Failed to fetch"
        ) {
          setError(
            "Unable to connect to the TraceX backend. Face verification will be attempted."
          );
        } else {
          /*
           * We don't stop the entire login process here.
           *
           * The next step is automatic face verification.
           */

          console.warn(
            "Windows Hello unavailable. Continuing with face verification."
          );
        }

        return false;
      } finally {
        setHelloLoading(false);
      }
    };


  /* =======================================================
     MAIN SIGN IN
     ======================================================= */

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");

    const userEmail =
      email.trim().toLowerCase();


    /* -------------------------------------------------------
       VALIDATION
       ------------------------------------------------------- */

    if (!userEmail) {
      setError(
        "Please enter your email address."
      );

      return;
    }

    if (!password) {
      setError(
        "Please enter your password."
      );

      return;
    }


    try {
      setLoading(true);

      setBiometricStep(null);


      /* -----------------------------------------------------
         FIREBASE EMAIL + PASSWORD
         ----------------------------------------------------- */

      console.log(
        "Starting Firebase authentication..."
      );

      await signInWithEmailAndPassword(
        auth,
        userEmail,
        password
      );

      console.log(
        "Firebase authentication successful."
      );


      setLoading(false);


      /* -----------------------------------------------------
         FACE VERIFICATION

         Face verification is the required second step after a
         password sign-in. Previously a successful Windows Hello
         response navigated straight to the dashboard, which meant
         the face-recognition screen never appeared for users with a
         registered Windows Hello credential.
         ----------------------------------------------------- */

      console.log(
        "Starting automatic face verification..."
      );

      setBiometricStep("face");

      setError("");

      setFaceMode("login");

    } catch (loginError) {
      console.error(
        "LOGIN ERROR:",
        loginError
      );


      /* -----------------------------------------------------
         FIREBASE ERRORS
         ----------------------------------------------------- */

      if (
        loginError?.code ===
        "auth/invalid-credential"
      ) {
        setError(
          "Invalid email or password."
        );
      } else if (
        loginError?.code ===
        "auth/invalid-email"
      ) {
        setError(
          "Please enter a valid email address."
        );
      } else if (
        loginError?.code ===
        "auth/user-not-found"
      ) {
        setError(
          "No account was found with this email."
        );
      } else if (
        loginError?.code ===
        "auth/wrong-password"
      ) {
        setError(
          "Incorrect password."
        );
      } else if (
        loginError?.code ===
        "auth/network-request-failed"
      ) {
        setError(
          "Unable to reach Firebase. Check your internet connection and try again."
        );
      } else if (
        loginError?.code ===
        "auth/too-many-requests"
      ) {
        setError(
          "Too many login attempts. Please wait and try again."
        );
      } else {
        setError(
          loginError?.message ||
            "Login failed. Please try again."
        );
      }

    } finally {
      setLoading(false);
    }
  };


  /* =======================================================
     FACE SUCCESS
     ======================================================= */

  const handleFaceSuccess =
    async (result) => {
      console.log(
        "FACE VERIFICATION RESULT:",
        result
      );

      if (
        !result ||
        result.type !== "login"
      ) {
        return;
      }

      console.log(
        "Face verification successful."
      );


      setFaceMode(null);

      setBiometricStep(null);

      setError("");

      finishLogin();
    };


  /* =======================================================
     FACE CLOSE
     ======================================================= */

  const handleFaceClose =
    async () => {
      console.log(
        "Face verification cancelled."
      );

      setFaceMode(null);

      setBiometricStep(null);

      /*
       * The password may already have authenticated
       * Firebase. Since biometric verification wasn't
       * completed, sign the Firebase session back out.
       */

      try {
        await signOut(auth);
      } catch (signOutError) {
        console.error(
          "SIGN OUT ERROR:",
          signOutError
        );
      }

      setError(
        "Biometric verification was cancelled. Please sign in again."
      );
    };


  /* =======================================================
     CREATE ACCOUNT
     ======================================================= */

  const handleCreateAccount =
    () => {
      navigate("/signup");
    };


  /* =======================================================
     UI
     ======================================================= */

  return (
    <div
      className={
        "login-page cs-login-screen"
      }
    >

      {/* ===================================================
          BACKGROUND
          =================================================== */}

      <div className="login-background-grid" />


      {/* ===================================================
          MAIN CONTAINER
          =================================================== */}

      <div className="login-container">
        {/* TRACEX BRAND */}

        {/* PROJECT INFORMATION — LEFT SIDE */}
        <section className="tx-login-about">
          <span className="tx-login-eyebrow">
            BLOCKCHAIN INTELLIGENCE PLATFORM
          </span>

          <h2>
            Investigate Smarter.
            <br />
            <i/>Trace Every Connection.
          </h2>

          <p className="tx-login-description">
            TRACEX is a blockchain investigation platform designed to help identify
            suspicious cryptocurrency wallets, uncover fraud-linked transactions,
            and visualize connections across blockchain networks.
          </p>



          <div className="tx-login-note">
            <span className="tx-status-dot" />
            Blockchain Intelligence · Crypto Fraud Investigation
          </div>
        </section>

        {/* =================================================
            LOGIN CARD
            ================================================= */}

        <div
  className="login-card cs-login-card tx-login-panel"
  id="login"
>

          <div className="cs-login-bar" />


          {/* =================================================
              CARD HEADER
              ================================================= */}

          <div className="login-card-header">

            <h2>
              Welcome Back
            </h2>

            <p>
              Sign in to continue to your
              cryptocurrency investigation
              dashboard.
            </p>

          </div>


          {/* =================================================
              FORM
              ================================================= */}

          <form
            className="login-form cs-login-form"
            onSubmit={handleSubmit}
          >

            {/* ===============================================
                EMAIL
                =============================================== */}

            <div className="login-field form-group">

              <label htmlFor="login-email">
                Email Address
              </label>

              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(event) =>
                  setEmail(
                    event.target.value
                  )
                }
                placeholder="investigator@example.com"
                autoComplete="email"
                disabled={
                  loading ||
                  helloLoading ||
                  !!faceMode
                }
              />

            </div>


            {/* ===============================================
                PASSWORD
                =============================================== */}

            <div className="login-field form-group">

              <label htmlFor="login-password">
                Password
              </label>

              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(event) =>
                  setPassword(
                    event.target.value
                  )
                }
                placeholder="Enter your password"
                autoComplete="current-password"
                disabled={
                  loading ||
                  helloLoading ||
                  !!faceMode
                }
              />

            </div>


            {/* ===============================================
                ERROR
                =============================================== */}

            {error && (
              <div className="login-error cs-login-error">

                <div className="login-error-icon">
                  !
                </div>

                <div>
                  {error}
                </div>

              </div>
            )}


            {/* ===============================================
                SIGN IN
                =============================================== */}

            <button
              type="submit"
              className="login-primary-button cs-login-submit"
              disabled={
                loading ||
                helloLoading ||
                !!faceMode
              }
            >

              {(loading ||
                helloLoading) && (
                <span className="login-spinner" />
              )}

              {loading
                ? "Signing In..."
                : helloLoading
                ? "Waiting for Windows Hello..."
                : "Sign In"}

            </button>

          </form>


          {/* =================================================
              DIVIDER
              ================================================= */}

          <div className="login-divider">

            <span />

            <p>
              OR
            </p>

            <span />

          </div>


          {/* =================================================
              CREATE ACCOUNT
              ================================================= */}

          <button
            type="button"
            className="login-secondary-button"
            onClick={
              handleCreateAccount
            }
            disabled={
              loading ||
              helloLoading ||
              !!faceMode
            }
          >
            Create New Account
          </button>


          {/* =================================================
              BIOMETRIC STATUS
              ================================================= */}

          {biometricStep && (
            <div className="login-security-info">

              <div className="security-icon">
                {biometricStep ===
                "windows-hello"
                  ? "◉"
                  : "◌"}
              </div>

              <div>

                <strong>
                  {biometricStep ===
                  "windows-hello"
                    ? "Windows Hello / Fingerprint"
                    : "Face Verification"}
                </strong>

                <span>
                  {biometricStep ===
                  "windows-hello"
                    ? "Verify your identity using your registered Windows Hello credential."
                    : "Look directly at the camera to complete authentication."}
                </span>

              </div>

            </div>
          )}


          {/* =================================================
              SECURITY FOOTER
              ================================================= */}

          {!biometricStep && (
            <div className="login-security-info">

              <div className="security-icon">
                🔒
              </div>

              <div>

                <strong>
                  Multi-Layer Security
                </strong>

                <span>
                  Password + Windows Hello / fingerprint + face verification
                </span>

              </div>

            </div>
          )}

        </div>


        {/* =================================================
            FOOTER
            ================================================= */}

        <div className="login-footer cs-login-footer">

          <span>
            TraceX
          </span>

          <span>
            •
          </span>

          <span>
            Blockchain Intelligence Platform
          </span>

        </div>

      </div>



      {/* ===================================================
          AUTOMATIC FACE AUTHENTICATION
          =================================================== */}

      {faceMode === "login" && (
        <FaceRecognition
          email={email}
          mode="login"
          onSuccess={
            handleFaceSuccess
          }
          onClose={
            handleFaceClose
          }
        />
      )}

    </div>
  );
}
