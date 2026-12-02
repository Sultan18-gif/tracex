import { Outlet } from "react-router-dom";
import Navbar from "../components/Navbar";
import VeyraAssistant from "../components/VeyraAssistant";

export default function AppLayout() {
  return (
    <div className="cs-app-shell">
      <Navbar />

      <main className="cs-app-content">
        <Outlet />
      </main>
      <VeyraAssistant />
    </div>
  );
}
