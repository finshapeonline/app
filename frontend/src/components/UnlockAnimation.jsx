import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, ChevronRight, Zap, Trophy } from "lucide-react";
import { Button } from "./ui/button";
import { useAuth } from "../context/AuthContext";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function UnlockAnimation({ open, onContinue, unlockId = "advanced_modes" }) {
  const { checkAuth } = useAuth();

  const handleContinue = async () => {
    try {
      await axios.post(`${API}/unlocks/acknowledge`, { unlock_id: unlockId }, { withCredentials: true });
      await checkAuth();
    } catch (e) {
      // swallow - still close
    }
    onContinue();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 backdrop-blur-xl p-4"
        >
          {/* Ambient glow background */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2, duration: 1 }}
            className="absolute inset-0 pointer-events-none"
            style={{
              background: "radial-gradient(circle at 50% 50%, rgba(255,159,10,0.25) 0%, rgba(10,132,255,0.15) 40%, transparent 70%)"
            }}
          />

          {/* Stars */}
          {[...Array(18)].map((_, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, scale: 0 }}
              animate={{ 
                opacity: [0, 1, 0.5],
                scale: [0, 1, 0.8],
                y: [0, -20, -40]
              }}
              transition={{ 
                delay: 0.3 + i * 0.08,
                duration: 2.5,
                repeat: Infinity,
                repeatDelay: 1
              }}
              className="absolute"
              style={{
                left: `${20 + (i * 4)}%`,
                top: `${20 + ((i * 7) % 60)}%`,
                pointerEvents: "none"
              }}
            >
              <Sparkles className="w-4 h-4 text-yellow-300" strokeWidth={1.5} fill="currentColor" />
            </motion.div>
          ))}

          <motion.div
            initial={{ scale: 0.5, opacity: 0, y: 40 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: "spring", duration: 0.8, bounce: 0.4 }}
            className="relative z-10 text-center max-w-lg w-full"
          >
            {/* Animated Trophy */}
            <motion.div
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.3, type: "spring", duration: 0.8, bounce: 0.5 }}
              className="relative mx-auto mb-8 w-32 h-32"
            >
              <motion.div
                animate={{ 
                  rotate: [0, 360],
                  scale: [1, 1.05, 1]
                }}
                transition={{ 
                  rotate: { duration: 8, repeat: Infinity, ease: "linear" },
                  scale: { duration: 2, repeat: Infinity }
                }}
                className="absolute inset-0 rounded-full"
                style={{
                  background: "conic-gradient(from 0deg, #FF9F0A, #FFD60A, #32D74B, #0A84FF, #FF9F0A)",
                  filter: "blur(20px)",
                  opacity: 0.6
                }}
              />
              <div className="relative w-full h-full rounded-full bg-gradient-to-br from-yellow-400 via-amber-500 to-orange-500 flex items-center justify-center shadow-2xl">
                <Trophy className="w-16 h-16 text-white" strokeWidth={1.5} fill="currentColor" />
              </div>
            </motion.div>

            {/* Text */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
            >
              <p className="text-sm uppercase tracking-[0.3em] text-yellow-400 font-medium mb-3">
                Achievement Unlocked
              </p>
              <h1 className="text-4xl md:text-5xl font-medium tracking-tighter text-white mb-4">
                Advanced Debates
              </h1>
              <p className="text-zinc-400 text-lg mb-2 leading-relaxed max-w-md mx-auto">
                You've hit 30 minutes of debate time.
              </p>
              <p className="text-zinc-500 text-sm mb-10 max-w-md mx-auto">
                You can now choose <span className="text-yellow-400 font-medium">Serious Debate</span> intensity and <span className="text-yellow-400 font-medium">Experienced</span> skill level.
              </p>
            </motion.div>

            {/* Feature unlocks */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.9 }}
              className="flex items-center justify-center gap-3 mb-10"
            >
              <div className="glass px-4 py-2 rounded-full flex items-center gap-2 border border-yellow-500/30">
                <Zap className="w-4 h-4 text-yellow-400" strokeWidth={1.5} />
                <span className="text-sm text-white">Serious Mode</span>
              </div>
              <div className="glass px-4 py-2 rounded-full flex items-center gap-2 border border-amber-500/30">
                <Trophy className="w-4 h-4 text-amber-400" strokeWidth={1.5} />
                <span className="text-sm text-white">Experienced</span>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.1 }}
            >
              <Button
                data-testid="unlock-continue-btn"
                onClick={handleContinue}
                className="bg-white text-black hover:bg-zinc-200 rounded-full px-10 py-6 text-lg font-medium transition-all duration-300 hover:scale-105"
              >
                Continue
                <ChevronRight className="w-5 h-5 ml-2" strokeWidth={1.5} />
              </Button>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
