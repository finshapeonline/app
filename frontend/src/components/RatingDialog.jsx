import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Heart, BookOpen, Star, CheckCircle, X } from "lucide-react";
import { Button } from "./ui/button";
import axios from "axios";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function RatingDialog({ open, onClose, ratedUserId, ratedUsername, roomId }) {
  const [ratings, setRatings] = useState({
    respectful: false,
    good_arguments: false,
    would_debate_again: false
  });
  const [submitting, setSubmitting] = useState(false);

  const handleToggle = (key) => {
    setRatings(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = async () => {
    if (!ratedUserId || !roomId) {
      onClose();
      return;
    }

    setSubmitting(true);
    try {
      await axios.post(`${API}/ratings`, {
        rated_user_id: ratedUserId,
        room_id: roomId,
        respectful: ratings.respectful,
        good_arguments: ratings.good_arguments,
        would_debate_again: ratings.would_debate_again
      }, { withCredentials: true });
      
      toast.success("Thanks for your feedback!");
      onClose();
    } catch (error) {
      const msg = error.response?.data?.detail || "Failed to submit rating";
      toast.error(msg);
      if (msg === "Already rated this debate" || error.response?.status === 403) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = () => {
    onClose();
  };

  const ratingOptions = [
    { 
      key: "respectful", 
      label: "Respectful", 
      description: "They kept the debate civil",
      icon: Heart,
      color: "text-pink-400",
      bg: "bg-pink-500/10 border-pink-500/30",
      activeBg: "bg-pink-500/25 border-pink-500/60"
    },
    { 
      key: "good_arguments", 
      label: "Good Arguments", 
      description: "Their points were well-reasoned",
      icon: BookOpen,
      color: "text-blue-400",
      bg: "bg-blue-500/10 border-blue-500/30",
      activeBg: "bg-blue-500/25 border-blue-500/60"
    },
    { 
      key: "would_debate_again", 
      label: "Would Debate Again", 
      description: "I'd want to match with them again",
      icon: Star,
      color: "text-yellow-400",
      bg: "bg-yellow-500/10 border-yellow-500/30",
      activeBg: "bg-yellow-500/25 border-yellow-500/60"
    }
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 20 }}
            className="glass p-8 rounded-3xl max-w-md w-full relative"
          >
            <button
              onClick={handleSkip}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-white/10 transition-colors"
              data-testid="skip-rating-btn"
            >
              <X className="w-5 h-5 text-zinc-400" strokeWidth={1.5} />
            </button>

            <div className="text-center mb-6">
              <h2 className="text-2xl font-medium text-white mb-2">Rate your debate</h2>
              <p className="text-zinc-400 text-sm">
                How was your conversation with{" "}
                <span className="text-white font-medium">{ratedUsername || "this user"}</span>?
              </p>
            </div>

            <div className="space-y-3 mb-6">
              {ratingOptions.map((option) => {
                const Icon = option.icon;
                const isActive = ratings[option.key];
                return (
                  <motion.button
                    key={option.key}
                    data-testid={`rating-${option.key}`}
                    onClick={() => handleToggle(option.key)}
                    whileTap={{ scale: 0.98 }}
                    className={`w-full p-4 rounded-2xl border transition-all flex items-center gap-4 ${
                      isActive ? option.activeBg : option.bg
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                      isActive ? "bg-white/20" : "bg-white/5"
                    }`}>
                      <Icon className={`w-5 h-5 ${option.color}`} strokeWidth={1.5} fill={isActive ? "currentColor" : "none"} />
                    </div>
                    <div className="flex-1 text-left">
                      <h3 className="font-medium text-white">{option.label}</h3>
                      <p className="text-xs text-zinc-400">{option.description}</p>
                    </div>
                    {isActive && (
                      <CheckCircle className="w-5 h-5 text-white" strokeWidth={2} />
                    )}
                  </motion.button>
                );
              })}
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={handleSkip}
                className="flex-1 border-white/10 bg-transparent text-white hover:bg-white/10 rounded-full py-5"
              >
                Skip
              </Button>
              <Button
                data-testid="submit-rating-btn"
                onClick={handleSubmit}
                disabled={submitting}
                className="flex-1 bg-white text-black hover:bg-zinc-200 rounded-full py-5 font-medium"
              >
                {submitting ? "Submitting..." : "Submit"}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
