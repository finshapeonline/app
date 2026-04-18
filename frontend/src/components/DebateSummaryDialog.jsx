import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  X, Sparkles, MessageSquare, Flame, Handshake, Meh, Loader2,
  Clock, Target, AlertTriangle
} from "lucide-react";
import { Button } from "./ui/button";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const TONE_CONFIG = {
  calm: { label: "Calm", icon: Handshake, color: "text-green-400", bg: "bg-green-500/10 border-green-500/30" },
  respectful: { label: "Respectful", icon: Handshake, color: "text-blue-400", bg: "bg-blue-500/10 border-blue-500/30" },
  heated: { label: "Heated", icon: Flame, color: "text-orange-400", bg: "bg-orange-500/10 border-orange-500/30" },
  mixed: { label: "Mixed", icon: Meh, color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/30" }
};

export default function DebateSummaryDialog({ open, onClose, roomId }) {
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState("loading"); // loading, ready, generating, error, none
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    if (open && roomId) {
      setSummary(null);
      setStatus("loading");
      setAttempts(0);
      poll(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, roomId]);

  const poll = async (attempt) => {
    const MAX = 15;
    if (attempt >= MAX) {
      setStatus("error");
      return;
    }
    setAttempts(attempt + 1);
    try {
      const response = await axios.get(`${API}/debate/${roomId}/summary`);
      const data = response.data;

      if (data.status === "ready") {
        setSummary(data);
        setStatus("ready");
      } else if (data.status === "error") {
        setStatus("error");
      } else if (data.status === "insufficient_data") {
        setStatus("none");
      } else {
        // generating / loading - keep polling
        setTimeout(() => poll(attempt + 1), 2500);
      }
    } catch (error) {
      if (error.response?.status === 404) {
        // Session not archived yet, wait
        setTimeout(() => poll(attempt + 1), 2500);
      } else {
        setStatus("error");
      }
    }
  };

  if (!open) return null;

  const ToneIcon = summary?.summary?.tone ? (TONE_CONFIG[summary.summary.tone]?.icon || Meh) : Meh;
  const toneConfig = summary?.summary?.tone ? TONE_CONFIG[summary.summary.tone] : null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0 }}
          className="glass rounded-3xl max-w-lg w-full relative max-h-[90vh] overflow-hidden flex flex-col"
        >
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full hover:bg-white/10 transition-colors z-10"
            data-testid="close-summary-btn"
          >
            <X className="w-5 h-5 text-zinc-400" strokeWidth={1.5} />
          </button>

          <div className="p-8 overflow-y-auto">
            {status === "loading" || status === "generating" ? (
              <div className="text-center py-8">
                <div className="relative w-20 h-20 mx-auto mb-6">
                  <div className="absolute inset-0 rounded-full bg-gradient-to-br from-blue-500/30 to-purple-500/30 blur-xl animate-pulse" />
                  <div className="relative w-full h-full rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center">
                    <Sparkles className="w-8 h-8 text-white" strokeWidth={1.5} fill="currentColor" />
                  </div>
                </div>
                <h2 className="text-xl font-medium text-white mb-2">Analyzing your debate</h2>
                <p className="text-zinc-400 text-sm mb-4">
                  AI is reading the conversation and pulling out the key moments...
                </p>
                <Loader2 className="w-5 h-5 text-zinc-400 animate-spin mx-auto" />
                <p className="text-xs text-zinc-600 mt-2">Attempt {attempts}/15</p>
              </div>
            ) : status === "none" ? (
              <div className="text-center py-8">
                <MessageSquare className="w-12 h-12 text-zinc-600 mx-auto mb-4" strokeWidth={1.5} />
                <h2 className="text-lg font-medium text-white mb-2">Not enough chat to summarize</h2>
                <p className="text-zinc-400 text-sm">
                  Send a few messages during your next debate to get an AI summary.
                </p>
              </div>
            ) : status === "error" ? (
              <div className="text-center py-8">
                <AlertTriangle className="w-12 h-12 text-zinc-600 mx-auto mb-4" strokeWidth={1.5} />
                <h2 className="text-lg font-medium text-white mb-2">Summary unavailable</h2>
                <p className="text-zinc-400 text-sm">
                  We couldn't generate a summary for this debate.
                </p>
              </div>
            ) : summary?.summary ? (
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center">
                    <Sparkles className="w-5 h-5 text-white" strokeWidth={1.5} fill="currentColor" />
                  </div>
                  <div>
                    <h2 className="text-xl font-medium text-white">Debate Summary</h2>
                    <p className="text-xs text-zinc-500">AI-generated recap</p>
                  </div>
                </div>

                {/* One-liner */}
                <div className="mt-6 p-5 rounded-2xl bg-white/5 border border-white/10 mb-6">
                  <p className="text-white leading-relaxed">"{summary.summary.one_line_summary}"</p>
                </div>

                {/* Stats bar */}
                <div className="grid grid-cols-3 gap-3 mb-6">
                  <div className="text-center glass rounded-xl py-3 px-2">
                    <MessageSquare className="w-4 h-4 text-zinc-500 mx-auto mb-1" strokeWidth={1.5} />
                    <p className="text-xs text-zinc-500">Messages</p>
                    <p className="text-sm font-bold text-white">{summary.message_count || 0}</p>
                  </div>
                  <div className="text-center glass rounded-xl py-3 px-2">
                    <Clock className="w-4 h-4 text-zinc-500 mx-auto mb-1" strokeWidth={1.5} />
                    <p className="text-xs text-zinc-500">Duration</p>
                    <p className="text-sm font-bold text-white">
                      {Math.floor((summary.duration_seconds || 0) / 60)}m
                    </p>
                  </div>
                  {toneConfig && (
                    <div className={`text-center rounded-xl py-3 px-2 border ${toneConfig.bg}`}>
                      <ToneIcon className={`w-4 h-4 ${toneConfig.color} mx-auto mb-1`} strokeWidth={1.5} />
                      <p className="text-xs text-zinc-500">Tone</p>
                      <p className={`text-sm font-bold ${toneConfig.color}`}>{toneConfig.label}</p>
                    </div>
                  )}
                </div>

                {/* Main Topics */}
                {summary.summary.main_topics?.length > 0 && (
                  <div className="mb-5">
                    <h3 className="text-xs uppercase tracking-wider text-zinc-500 mb-3 flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Main Topics
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {summary.summary.main_topics.map((t, i) => (
                        <span
                          key={i}
                          className="px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-300 text-xs"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Disagreements */}
                {summary.summary.disagreements?.length > 0 && (
                  <div className="mb-4">
                    <h3 className="text-xs uppercase tracking-wider text-zinc-500 mb-3 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Points of Disagreement
                    </h3>
                    <ul className="space-y-2">
                      {summary.summary.disagreements.map((d, i) => (
                        <li
                          key={i}
                          className="p-3 rounded-xl bg-red-500/5 border border-red-500/20 text-zinc-300 text-sm"
                        >
                          {d}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {(status === "ready" || status === "error" || status === "none") && (
            <div className="p-5 border-t border-white/10">
              <Button
                onClick={onClose}
                data-testid="summary-done-btn"
                className="w-full bg-white text-black hover:bg-zinc-200 rounded-full py-5 font-medium"
              >
                Got it
              </Button>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
