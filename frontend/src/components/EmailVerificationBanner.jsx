import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Mail, X, Loader2 } from "lucide-react";
import { Button } from "./ui/button";
import { useAuth } from "../context/AuthContext";
import axios from "axios";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function EmailVerificationBanner() {
  const { user, isAuthenticated } = useAuth();
  const [dismissed, setDismissed] = useState(false);
  const [sending, setSending] = useState(false);

  if (!isAuthenticated || !user || user.email_verified || dismissed) return null;

  const handleResend = async () => {
    setSending(true);
    try {
      await axios.post(`${API}/auth/resend-verification`, {
        origin_url: window.location.origin
      }, { withCredentials: true });
      toast.success("Verification email sent! Check your inbox.");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to send email");
    } finally {
      setSending(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className="fixed top-20 left-1/2 -translate-x-1/2 z-40 max-w-2xl w-[calc(100%-2rem)]"
      >
        <div className="glass px-5 py-3 rounded-full flex items-center gap-3 border border-yellow-500/30 bg-yellow-500/5">
          <div className="w-8 h-8 rounded-full bg-yellow-500/20 flex items-center justify-center flex-shrink-0">
            <Mail className="w-4 h-4 text-yellow-400" strokeWidth={1.5} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-white font-medium">Verify your email</p>
            <p className="text-xs text-zinc-400 truncate">
              To rate debaters, please confirm {user.email}
            </p>
          </div>
          <Button
            data-testid="resend-verification-btn"
            onClick={handleResend}
            disabled={sending}
            size="sm"
            className="bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 rounded-full flex-shrink-0"
          >
            {sending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Resend"}
          </Button>
          <button
            data-testid="dismiss-email-banner"
            onClick={() => setDismissed(true)}
            className="p-1 rounded-full text-zinc-500 hover:text-white hover:bg-white/10 flex-shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
