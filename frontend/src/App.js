import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import LandingPage from "./pages/LandingPage";
import ChatRoom from "./pages/ChatRoom";
import AuthPage from "./pages/AuthPage";
import LeaderboardPage from "./pages/LeaderboardPage";
import SpectatePage from "./pages/SpectatePage";
import SpectateViewPage from "./pages/SpectateViewPage";
import AdminDashboard from "./pages/AdminDashboard";
import VerifySuccessPage from "./pages/VerifySuccessPage";
import VerifyCancelPage from "./pages/VerifyCancelPage";
import { Toaster } from "./components/ui/sonner";

function App() {
  return (
    <AuthProvider>
      <div className="App">
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/chat" element={<ChatRoom />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/spectate" element={<SpectatePage />} />
            <Route path="/spectate/:roomId" element={<SpectateViewPage />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/verify/success" element={<VerifySuccessPage />} />
            <Route path="/verify/cancel" element={<VerifyCancelPage />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-center" />
      </div>
    </AuthProvider>
  );
}

export default App;
