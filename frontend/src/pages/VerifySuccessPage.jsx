import { useEffect, useState } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle, XCircle, Loader2, ArrowRight } from "lucide-react";
import { Button } from "../components/ui/button";
import { useAuth } from "../context/AuthContext";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function VerifySuccessPage() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session_id");
  const navigate = useNavigate();
  const { checkAuth } = useAuth();

  const [status, setStatus] = useState("checking"); // checking, success, failed, expired
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    if (!sessionId) {
      setStatus("failed");
      return;
    }
    pollStatus(0);
  }, [sessionId]);

  const pollStatus = async (attempt) => {
    const MAX_ATTEMPTS = 10;
    const INTERVAL = 2000;

    if (attempt >= MAX_ATTEMPTS) {
      setStatus("failed");
      return;
    }

    setAttempts(attempt + 1);

    try {
      const response = await axios.get(`${API}/payments/checkout/status/${sessionId}`);
      const data = response.data;

      if (data.payment_status === "paid") {
        setStatus("success");
        // Refresh user data
        await checkAuth();
        return;
      } else if (data.status === "expired") {
        setStatus("expired");
        return;
      }

      // Still pending, poll again
      setTimeout(() => pollStatus(attempt + 1), INTERVAL);
    } catch (error) {
      console.error("Failed to check status:", error);
      setTimeout(() => pollStatus(attempt + 1), INTERVAL);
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
          {status === "checking" && (
            <>
              <Loader2 className="w-16 h-16 text-zinc-400 animate-spin mx-auto mb-6" />
              <h1 className="text-2xl font-medium text-white mb-2">Confirming Payment</h1>
              <p className="text-zinc-400">
                Please wait while we verify your payment...
              </p>
              <p className="text-xs text-zinc-600 mt-4">
                Attempt {attempts} of 10
              </p>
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
              <h1 className="text-2xl font-medium text-white mb-2">You're Verified!</h1>
              <p className="text-zinc-400 mb-8">
                Your verified badge is now active. Welcome to the exclusive club.
              </p>
              <Button
                onClick={() => navigate("/")}
                data-testid="continue-home-btn"
                className="w-full bg-white text-black hover:bg-zinc-200 rounded-full py-6 font-medium"
              >
                Continue to SideSpeak
                <ArrowRight className="w-5 h-5 ml-2" strokeWidth={1.5} />
              </Button>
            </>
          )}

          {(status === "failed" || status === "expired") && (
            <>
              <div className="w-20 h-20 rounded-full bg-red-500/20 flex items-center justify-center mx-auto mb-6">
                <XCircle className="w-10 h-10 text-red-400" strokeWidth={1.5} />
              </div>
              <h1 className="text-2xl font-medium text-white mb-2">
                {status === "expired" ? "Session Expired" : "Payment Check Failed"}
              </h1>
              <p className="text-zinc-400 mb-8">
                {status === "expired"
                  ? "Your checkout session expired. Please try again."
                  : "We couldn't confirm your payment. If you were charged, please contact support."}
              </p>
              <Link to="/">
                <Button className="w-full bg-white/10 hover:bg-white/20 text-white rounded-full py-6 border border-white/10">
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
