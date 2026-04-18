import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle, XCircle, Loader2, ArrowRight, Mail } from "lucide-react";
import { Button } from "../components/ui/button";
import { useAuth } from "../context/AuthContext";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const { checkAuth } = useAuth();
  const [status, setStatus] = useState("verifying"); // verifying, success, failed
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("failed");
      setErrorMsg("No verification token provided");
      return;
    }
    verifyEmail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const verifyEmail = async () => {
    try {
      await axios.post(`${API}/auth/verify-email`, { token });
      setStatus("success");
      // Refresh user data so email_verified updates
      try { await checkAuth(); } catch (e) { /* ignore */ }
    } catch (error) {
      setStatus("failed");
      setErrorMsg(error.response?.data?.detail || "Verification failed");
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden">
      <div className="landing-bg" />
      <div className="relative z-10 min-h-screen flex items-center justify-center px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass p-12 rounded-3xl max-w-md w-full text-center"
        >
          {status === "verifying" && (
            <>
              <Loader2 className="w-16 h-16 text-zinc-400 animate-spin mx-auto mb-6" />
              <h1 className="text-2xl font-medium text-white mb-2">Verifying your email</h1>
              <p className="text-zinc-400">Just a moment...</p>
            </>
          )}

          {status === "success" && (
            <>
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", duration: 0.6 }}
                className="w-20 h-20 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center mx-auto mb-6"
              >
                <CheckCircle className="w-10 h-10 text-white" strokeWidth={2} />
              </motion.div>
              <h1 className="text-2xl font-medium text-white mb-2">Email Verified!</h1>
              <p className="text-zinc-400 mb-8">
                You can now rate other debaters and earn reputation.
              </p>
              <Link to="/">
                <Button
                  data-testid="continue-home-btn"
                  className="w-full bg-white text-black hover:bg-zinc-200 rounded-full py-6 font-medium"
                >
                  Continue to SideSpeak
                  <ArrowRight className="w-5 h-5 ml-2" strokeWidth={1.5} />
                </Button>
              </Link>
            </>
          )}

          {status === "failed" && (
            <>
              <div className="w-20 h-20 rounded-full bg-red-500/20 flex items-center justify-center mx-auto mb-6">
                <XCircle className="w-10 h-10 text-red-400" strokeWidth={1.5} />
              </div>
              <h1 className="text-2xl font-medium text-white mb-2">Verification Failed</h1>
              <p className="text-zinc-400 mb-8">
                {errorMsg}. The link may have expired. Request a new one from your account.
              </p>
              <Link to="/">
                <Button className="w-full bg-white/10 hover:bg-white/20 text-white rounded-full py-6 border border-white/10">
                  <Mail className="w-4 h-4 mr-2" strokeWidth={1.5} />
                  Back to Home
                </Button>
              </Link>
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}
