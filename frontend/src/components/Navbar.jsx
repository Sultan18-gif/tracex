import { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import Sidebar from "./Sidebar";
import { auth } from "../firebase";

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  // LOGOUT: Only the Sign out button calls this.
  const handleLogout = async () => {
    setProfileOpen(false);
    setMenuOpen(false);
    await signOut(auth);
    navigate("/login", { replace: true });
  };

  // BACK: Never logs out.
  const handleBack = () => {
    setProfileOpen(false);
    setMenuOpen(false);

    if (location.pathname === "/dashboard") return;

    if (window.history.length <= 1) {
      navigate("/dashboard", { replace: true });
      return;
    }

    const referrer = document.referrer;

    if (
      referrer &&
      referrer.startsWith(window.location.origin) &&
      new URL(referrer).pathname === "/"
    ) {
      navigate("/dashboard");
      return;
    }

    navigate(-1);
  };

  const navigation = [
    { name: "Dashboard", path: "/dashboard", icon: "⌂" },
    { name: "Wallet Investigation", path: "/wallet-investigation", icon: "⌕" },
    { name: "Transactions", path: "/transactions", icon: "⇄" },
    { name: "VASP Network", path: "/vasps", icon: "◇" },
    { name: "Network Graph", path: "/network", icon: "⌁" },
    { name: "Cases", path: "/cases", icon: "▣" },
    { name: "Reports", path: "/reports", icon: "▤" },
  ];

  const closeMenus = () => {
    setProfileOpen(false);
    setMenuOpen(false);
  };

  return (
    <>
      <header className="cs-navbar">

        {/* LEFT: BRAND AND BACK */}
        <div className="cs-navbar-left">

          <NavLink
            to="/dashboard"
            className="cs-navbar-brand"
            onClick={closeMenus}
          >
            TRACEX
          </NavLink>

          <button
            type="button"
            className="cs-back-button"
            onClick={handleBack}
            title="Go back"
            aria-label="Go back"
          >
            <span className="cs-back-icon">←</span>
            <span className="cs-back-text">Back</span>
          </button>

        </div>

        {/* DESKTOP NAVIGATION */}
        <nav
          className="cs-main-navigation"
          aria-label="Primary navigation"
        >
          {navigation.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `cs-main-nav-link ${
                  isActive ? "cs-main-nav-link-active" : ""
                }`
              }
              onClick={closeMenus}
            >
              <span className="cs-main-nav-icon">{item.icon}</span>
              <span className="cs-main-nav-label">{item.name}</span>
            </NavLink>
          ))}
        </nav>

        {/* RIGHT: STATUS, PROFILE AND MOBILE MENU */}
        <div className="cs-navbar-right">

          <div className="cs-system-status">
            <span className="cs-status-dot"></span>
            <span>System online</span>
          </div>

          {/* PROFILE */}
          <div className="cs-profile-wrapper">

            <button
              type="button"
              className="cs-profile-button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setMenuOpen(false);
              }}
              aria-label="Open user profile"
              aria-expanded={profileOpen}
            >
              <div className="cs-profile-avatar">SI</div>

              <div className="cs-profile-text">
                <span className="cs-profile-name">
                  Senior Investigator
                </span>
                <span className="cs-profile-role">
                  Investigation Unit
                </span>
              </div>

              <span className="cs-profile-chevron">
                {profileOpen ? "⌃" : "⌄"}
              </span>
            </button>

            {/* PROFILE DROPDOWN */}
            {profileOpen && (
              <div className="cs-profile-panel">

                <div className="cs-profile-panel-header">
                  <div className="cs-profile-avatar-large">SI</div>

                  <div>
                    <div className="cs-profile-panel-name">
                      Senior Investigator
                    </div>
                    <div className="cs-profile-panel-email">
                      investigator@agency.gov
                    </div>
                  </div>
                </div>

                <div className="cs-profile-line"></div>

                <div className="cs-profile-info">

                  <div className="cs-profile-info-row">
                    <span>Agency ID</span>
                    <strong>INV-001</strong>
                  </div>

                  <div className="cs-profile-info-row">
                    <span>Role</span>
                    <strong>Senior Investigator</strong>
                  </div>

                  <div className="cs-profile-info-row">
                    <span>Access</span>
                    <strong className="cs-access-level">
                      Full investigation
                    </strong>
                  </div>

                  <div className="cs-profile-info-row">
                    <span>Session</span>
                    <strong className="cs-session-status">
                      Active
                    </strong>
                  </div>

                </div>

                <div className="cs-profile-line"></div>

                <button
                  type="button"
                  className="cs-profile-logout"
                  onClick={handleLogout}
                >
                  <span>↪</span>
                  Sign out
                </button>

              </div>
            )}

          </div>

          {/* MOBILE HAMBURGER BUTTON */}


        </div>

      </header>

      {/* EXISTING SIDEBAR / MOBILE NAVIGATION */}
      <Sidebar
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />

    </>
  );
}
