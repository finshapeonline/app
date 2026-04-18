import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Trophy, Clock, MessageSquare, CheckCircle, Loader2, Award, Heart, BookOpen, Star, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const BADGE_CONFIG = {
  calm_debater: { name: "Calm Debater", icon: Heart, color: "text-pink-400" },
  fact_based: { name: "Fact-Based", icon: BookOpen, color: "text-blue-400" },
  popular: { name: "Popular", icon: Star, color: "text-yellow-400" },
  veteran: { name: "Veteran", icon: Award, color: "text-purple-400" },
  marathon: { name: "Marathon", icon: Clock, color: "text-green-400" },
  early_adopter: { name: "Early Adopter", icon: Sparkles, color: "text-amber-400" }
};

export default function LeaderboardPage() {
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLeaderboard();
  }, []);

  const fetchLeaderboard = async () => {
    try {
      const response = await axios.get(`${API}/leaderboard`);
      setLeaderboard(response.data);
    } catch (error) {
      console.error("Failed to fetch leaderboard:", error);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };

  const getRankStyle = (rank) => {
    if (rank === 1) return "text-yellow-400 bg-yellow-400/10 border-yellow-400/30";
    if (rank === 2) return "text-zinc-300 bg-zinc-300/10 border-zinc-300/30";
    if (rank === 3) return "text-amber-600 bg-amber-600/10 border-amber-600/30";
    return "text-zinc-400 bg-zinc-800/50 border-zinc-700/30";
  };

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
              <div className="w-14 h-14 rounded-2xl bg-yellow-500/20 flex items-center justify-center">
                <Trophy className="w-7 h-7 text-yellow-400" strokeWidth={1.5} />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-medium text-white">Leaderboard</h1>
                <p className="text-zinc-400">Top verified debaters</p>
              </div>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 text-zinc-400 animate-spin" />
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="glass p-12 rounded-3xl text-center">
                <Trophy className="w-16 h-16 text-zinc-600 mx-auto mb-4" strokeWidth={1.5} />
                <h2 className="text-xl font-medium text-white mb-2">No verified users yet</h2>
                <p className="text-zinc-400">
                  Be the first to get verified and appear on the leaderboard!
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {leaderboard.map((entry, index) => (
                  <motion.div
                    key={entry.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(index * 0.03, 0.3) }}
                  >
                    <Link
                      to={`/profile/${entry.id}`}
                      data-testid={`leaderboard-row-${entry.id}`}
                      className={`glass flex items-center gap-4 px-4 md:px-6 py-4 rounded-2xl border transition-all hover:bg-white/5 hover:scale-[1.01] ${getRankStyle(entry.rank)}`}
                    >
                      {/* Rank */}
                      <div className="w-10 flex-shrink-0 text-center">
                        <span className={`text-lg md:text-xl font-bold ${entry.rank <= 3 ? "" : "text-zinc-500"}`}>
                          #{entry.rank}
                        </span>
                      </div>

                      {/* Avatar + Username */}
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-zinc-700 to-zinc-800 flex items-center justify-center text-white font-medium flex-shrink-0">
                          {entry.username.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-white truncate">{entry.username}</span>
                            <CheckCircle className="w-4 h-4 text-[#0A84FF] flex-shrink-0" strokeWidth={2} />
                          </div>
                          {/* Badges inline on mobile */}
                          <div className="flex items-center gap-1 mt-1 md:hidden">
                            {(entry.badges || []).slice(0, 4).map((badgeId) => {
                              const badge = BADGE_CONFIG[badgeId];
                              if (!badge) return null;
                              const BadgeIcon = badge.icon;
                              return (
                                <BadgeIcon key={badgeId} className={`w-3 h-3 ${badge.color}`} strokeWidth={1.5} title={badge.name} />
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Reputation */}
                      <div className="hidden sm:flex items-center gap-1 px-3 py-1 rounded-full bg-white/5 flex-shrink-0">
                        <span className="text-base font-bold text-white">{entry.reputation || 0}</span>
                        <span className="text-xs text-zinc-500">/100</span>
                      </div>

                      {/* Badges (desktop) */}
                      <div className="hidden md:flex items-center gap-1 flex-shrink-0 min-w-[120px] justify-center">
                        {(entry.badges || []).slice(0, 4).map((badgeId) => {
                          const badge = BADGE_CONFIG[badgeId];
                          if (!badge) return null;
                          const BadgeIcon = badge.icon;
                          return (
                            <div
                              key={badgeId}
                              className="w-7 h-7 rounded-full bg-white/5 border border-white/10 flex items-center justify-center"
                              title={badge.name}
                            >
                              <BadgeIcon className={`w-3.5 h-3.5 ${badge.color}`} strokeWidth={1.5} />
                            </div>
                          );
                        })}
                        {(!entry.badges || entry.badges.length === 0) && (
                          <span className="text-xs text-zinc-600">—</span>
                        )}
                      </div>

                      {/* Stats */}
                      <div className="flex flex-col items-end gap-1 flex-shrink-0 text-right">
                        <div className="flex items-center gap-1.5 text-xs sm:text-sm">
                          <MessageSquare className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.5} />
                          <span className="font-medium text-white">{entry.total_debates}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs">
                          <Clock className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.5} />
                          <span className="text-zinc-300">{formatTime(entry.total_debate_time)}</span>
                        </div>
                      </div>
                    </Link>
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
