import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { XCircle, ArrowLeft } from "lucide-react";
import { Button } from "../components/ui/button";

export default function VerifyCancelPage() {
  return (
    <div className="min-h-screen relative overflow-hidden">
      <div className="landing-bg" />
      
      <div className="relative z-10 min-h-screen flex items-center justify-center px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass p-12 rounded-3xl max-w-md w-full text-center"
        >
          <div className="w-20 h-20 rounded-full bg-zinc-800/50 flex items-center justify-center mx-auto mb-6">
            <XCircle className="w-10 h-10 text-zinc-400" strokeWidth={1.5} />
          </div>
          <h1 className="text-2xl font-medium text-white mb-2">Payment Cancelled</h1>
          <p className="text-zinc-400 mb-8">
            No worries! You can get verified anytime from your profile.
          </p>
          <Link to="/">
            <Button
              data-testid="back-home-btn"
              className="w-full bg-white text-black hover:bg-zinc-200 rounded-full py-6 font-medium"
            >
              <ArrowLeft className="w-5 h-5 mr-2" strokeWidth={1.5} />
              Back to Home
            </Button>
          </Link>
        </motion.div>
      </div>
    </div>
  );
}
