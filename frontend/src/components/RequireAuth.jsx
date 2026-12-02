import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";

/**
 * Client-side route gate. Firebase still verifies every protected API request
 * on the server; this component prevents dashboard UI from rendering while a
 * visitor has no active Firebase session.
 */
export default function RequireAuth() {
  const location = useLocation();
  const [state, setState] = useState({ checking: true, signedIn: false });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setState({ checking: false, signedIn: Boolean(user) });
    });

    return unsubscribe;
  }, []);

  if (state.checking) {
    return <main className="tx-auth-check" aria-live="polite">Checking secure session…</main>;
  }

  if (!state.signedIn) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
