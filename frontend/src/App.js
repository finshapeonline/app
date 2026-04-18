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
import VerifyEmailPage from "./pages/VerifyEmailPage";
import ProfilePage from "./pages/ProfilePage";
import HistoryPage from "./pages/HistoryPage";
import RulesPage from "./pages/RulesPage";
import EmailVerificationBanner from "./components/EmailVerificationBanner";
import { Toaster } from "./components/ui/sonner";

function App() {
  return (
    <AuthProvider>
      <div className="App">
        <BrowserRouter>
          <EmailVerificationBanner />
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
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/profile/:userId" element={<ProfilePage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/rules" element={<RulesPage />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-center" />
      </div>
    </AuthProvider>
  );
}

export default App;
