import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { 
  ArrowLeft, History, Clock, MessageSquare, CheckCircle, 
  Loader2, Zap, Heart, ExternalLink
} from "lucide-react";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function HistoryPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    fetchHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, authLoading]);

  const fetchHistory = async () => {
    try {
      const response = await axios.get(`${API}/users/me/history`, { withCredentials: true });
      setHistory(response.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    if (m > 0) return `${m}m ${sec}s`;
    return `${sec}s`;
  };

  const formatDate = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-zinc-400 animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen relative overflow-hidden">
        <div className="landing-bg" />
        <div className="relative z-10 min-h-screen flex items-center justify-center px-6">
          <div className="glass p-12 rounded-3xl text-center max-w-md">
            <History className="w-16 h-16 text-zinc-600 mx-auto mb-4" strokeWidth={1.5} />
            <h1 className="text-2xl font-medium text-white mb-2">Sign in to see history</h1>
            <p className="text-zinc-400 mb-6">Your debate history is saved when you're logged in.</p>
            <Link to="/auth" className="text-white underline">Sign in</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative overflow-hidden">
      <div className="landing-bg" />
      
      <div className="relative z-10 min-h-screen px-6 py-12">
        <div className="max-w-4xl mx-auto">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-zinc-400 hover:text-white mb-8 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
            Back to home
          </Link>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="flex items-center gap-4 mb-8">
              <div className="w-14 h-14 rounded-2xl bg-purple-500/20 flex items-center justify-center">
                <History className="w-7 h-7 text-purple-400" strokeWidth={1.5} />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-medium text-white">Your Debates</h1>
                <p className="text-zinc-400">Last 100 sessions</p>
              </div>
            </div>

            {history.length === 0 ? (
              <div className="glass p-12 rounded-3xl text-center">
                <MessageSquare className="w-16 h-16 text-zinc-600 mx-auto mb-4" strokeWidth={1.5} />
                <h2 className="text-xl font-medium text-white mb-2">No debates yet</h2>
                <p className="text-zinc-400 mb-6">
                  Start your first debate to see it here.
                </p>
                <Link to="/" className="text-white underline">Start debating</Link>
              </div>
            ) : (
              <div className="space-y-3">
                {history.map((item, index) => (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(index * 0.03, 0.5) }}
                    className="glass p-5 rounded-2xl border border-white/10 hover:border-white/20 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          {item.intensity === "serious" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs bg-yellow-500/20 text-yellow-400 border border-yellow-500/30">
                              <Zap className="w-3 h-3" strokeWidth={1.5} /> Serious
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs bg-pink-500/20 text-pink-400 border border-pink-500/30">
                              <Heart className="w-3 h-3" strokeWidth={1.5} /> Casual
                            </span>
                          )}
                          <span className="text-xs text-zinc-500">{formatDate(item.ended_at)}</span>
                        </div>

                        {item.topic?.topic && (
                          <p className="text-white text-sm mb-3 line-clamp-2">{item.topic.topic}</p>
                        )}

                        <div className="flex items-center gap-3 text-sm flex-wrap">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            item.my_stance === "left"
                              ? "bg-[#0A84FF]/20 text-[#0A84FF]"
                              : "bg-[#FF453A]/20 text-[#FF453A]"
                          }`}>
                            You: {item.my_stance === "left" ? "Left" : "Right"}
                          </span>
                          <span className="text-zinc-600 text-xs">vs</span>
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            item.partner_stance === "left"
                              ? "bg-[#0A84FF]/20 text-[#0A84FF]"
                              : "bg-[#FF453A]/20 text-[#FF453A]"
                          }`}>
                            {item.partner_username || (item.partner_stance === "left" ? "Left" : "Right")}
                          </span>
                          {item.partner_country && (
                            <span className="text-zinc-500 text-xs">· {item.partner_country}</span>
                          )}
                        </div>
                      </div>

                      <div className="text-right flex-shrink-0">
                        <div className="flex items-center gap-1 text-zinc-400 mb-2">
                          <Clock className="w-4 h-4" strokeWidth={1.5} />
                          <span className="text-sm font-medium">{formatDuration(item.duration_seconds)}</span>
                        </div>
                        {item.partner_user_id && (
                          <Link
                            to={`/profile/${item.partner_user_id}`}
                            className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-white transition-colors"
                          >
                            Profile <ExternalLink className="w-3 h-3" strokeWidth={1.5} />
                          </Link>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
