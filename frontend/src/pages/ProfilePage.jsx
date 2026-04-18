import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { 
  ArrowLeft, CheckCircle, Clock, MessageSquare, Award, 
  Loader2, Heart, BookOpen, Star, Sparkles, TrendingUp, AlertCircle,
  Flame, Zap
} from "lucide-react";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const BADGE_CONFIG = {
  calm_debater: { name: "Calm Debater", desc: "90%+ respectful rating over 10+ debates", icon: Heart, color: "from-pink-400 to-rose-500" },
  fact_based: { name: "Fact-Based", desc: "90%+ good arguments over 10+ debates", icon: BookOpen, color: "from-blue-400 to-sky-500" },
  popular: { name: "Popular", desc: "90%+ would-debate-again over 10+ debates", icon: Star, color: "from-yellow-400 to-amber-500" },
  veteran: { name: "Veteran", desc: "50+ debates completed", icon: Award, color: "from-purple-400 to-violet-500" },
  marathon: { name: "Marathon", desc: "10+ hours of total debate time", icon: Clock, color: "from-green-400 to-emerald-500" },
  early_adopter: { name: "Early Adopter", desc: "One of the first verified users", icon: Sparkles, color: "from-amber-400 to-orange-500" }
};

export default function ProfilePage() {
  const { userId } = useParams();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (userId) fetchProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const fetchProfile = async () => {
    try {
      const response = await axios.get(`${API}/users/${userId}/profile`);
      setProfile(response.data);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to load profile");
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

  const calcPercent = (count, total) => {
    if (!total) return 0;
    return Math.round((count / total) * 100);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-zinc-400 animate-spin" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center px-6">
        <div className="glass p-12 rounded-3xl text-center max-w-md">
          <AlertCircle className="w-16 h-16 text-zinc-600 mx-auto mb-4" strokeWidth={1.5} />
          <h1 className="text-2xl font-medium text-white mb-2">Profile not found</h1>
          <p className="text-zinc-400 mb-6">{error || "This user doesn't exist"}</p>
          <Link to="/">
            <button className="text-white underline" data-testid="back-home-btn">Back to home</button>
          </Link>
        </div>
      </div>
    );
  }

  const totalRatings = profile.total_ratings || 0;
  const ratingStats = [
    {
      label: "Respectful",
      count: profile.respectful_count || 0,
      pct: calcPercent(profile.respectful_count || 0, totalRatings),
      icon: Heart,
      color: "text-pink-400"
    },
    {
      label: "Good Arguments",
      count: profile.good_arguments_count || 0,
      pct: calcPercent(profile.good_arguments_count || 0, totalRatings),
      icon: BookOpen,
      color: "text-blue-400"
    },
    {
      label: "Would Debate Again",
      count: profile.would_debate_again_count || 0,
      pct: calcPercent(profile.would_debate_again_count || 0, totalRatings),
      icon: Star,
      color: "text-yellow-400"
    }
  ];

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

          {/* Profile Header */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass p-8 rounded-3xl mb-6"
          >
            <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
              <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-zinc-700 to-zinc-900 flex items-center justify-center text-4xl font-medium text-white">
                {profile.username?.charAt(0).toUpperCase() || "?"}
              </div>

              <div className="flex-1 text-center md:text-left">
                <div className="flex items-center justify-center md:justify-start gap-2 mb-2 flex-wrap">
                  <h1 className="text-3xl md:text-4xl font-medium text-white">
                    {profile.username}
                  </h1>
                  {profile.is_verified && (
                    <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-[#0A84FF]/20 border border-[#0A84FF]/30">
                      <CheckCircle className="w-4 h-4 text-[#0A84FF]" strokeWidth={2} />
                      <span className="text-[#0A84FF] text-xs font-bold">Verified</span>
                    </div>
                  )}
                </div>
                {profile.created_at && (
                  <p className="text-zinc-500 text-sm">
                    Joined {new Date(profile.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long' })}
                  </p>
                )}
              </div>

              {/* Reputation */}
              <div className="text-center">
                <div className="relative w-28 h-28">
                  <svg className="w-28 h-28 -rotate-90">
                    <circle cx="56" cy="56" r="48" stroke="rgba(255,255,255,0.1)" strokeWidth="8" fill="none" />
                    <circle
                      cx="56"
                      cy="56"
                      r="48"
                      stroke="url(#reputation-gradient)"
                      strokeWidth="8"
                      fill="none"
                      strokeDasharray={2 * Math.PI * 48}
                      strokeDashoffset={2 * Math.PI * 48 * (1 - (profile.reputation || 0) / 100)}
                      strokeLinecap="round"
                      className="transition-all duration-700"
                    />
                    <defs>
                      <linearGradient id="reputation-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#0A84FF" />
                        <stop offset="100%" stopColor="#32D74B" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-bold text-white">{profile.reputation || 0}</span>
                    <span className="text-[10px] text-zinc-500 uppercase tracking-wider">Reputation</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Stats */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6"
          >
            <StatCard icon={Zap} label="Level" value={profile.level || 1} color="text-yellow-400" />
            <StatCard icon={Flame} label="Streak" value={`${profile.current_streak || 0}d`} color="text-orange-400" />
            <StatCard icon={MessageSquare} label="Debates" value={profile.total_debates || 0} color="text-blue-400" />
            <StatCard icon={Clock} label="Time" value={formatTime(profile.total_debate_time || 0)} color="text-green-400" />
            <StatCard icon={TrendingUp} label="Ratings" value={totalRatings} color="text-purple-400" />
          </motion.div>

          {/* Level progress bar */}
          {profile.level && profile.level < 100 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="glass p-5 rounded-2xl mb-6 border border-white/10"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-yellow-400" strokeWidth={1.5} />
                  <span className="text-sm text-white font-medium">Level {profile.level}</span>
                  <span className="text-xs text-zinc-500">→ Level {(profile.level || 1) + 1}</span>
                </div>
                <span className="text-xs text-zinc-400">{profile.level_progress_pct || 0}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${profile.level_progress_pct || 0}%` }}
                  transition={{ delay: 0.3, duration: 0.8, ease: "easeOut" }}
                  className="h-full bg-gradient-to-r from-yellow-400 via-amber-400 to-orange-400"
                />
              </div>
              <p className="text-xs text-zinc-500 mt-2">Earn 10 minutes of debate time to level up</p>
            </motion.div>
          )}

          {/* Badges */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="glass p-8 rounded-3xl mb-6"
          >
            <h2 className="text-xl font-medium text-white mb-4 flex items-center gap-2">
              <Award className="w-5 h-5 text-yellow-400" strokeWidth={1.5} />
              Badges
            </h2>
            {profile.badges && profile.badges.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {profile.badges.map((badgeId) => {
                  const badge = BADGE_CONFIG[badgeId];
                  if (!badge) return null;
                  const BadgeIcon = badge.icon;
                  return (
                    <div
                      key={badgeId}
                      className="glass p-4 rounded-2xl border border-white/10 flex items-center gap-3"
                    >
                      <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${badge.color} flex items-center justify-center`}>
                        <BadgeIcon className="w-6 h-6 text-white" strokeWidth={1.5} fill="currentColor" />
                      </div>
                      <div>
                        <h3 className="text-white font-medium">{badge.name}</h3>
                        <p className="text-xs text-zinc-500">{badge.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-zinc-500 text-sm">No badges yet. Keep debating to unlock achievements.</p>
            )}
          </motion.div>

          {/* Rating Breakdown */}
          {totalRatings > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="glass p-8 rounded-3xl"
            >
              <h2 className="text-xl font-medium text-white mb-6">Rating breakdown</h2>
              <div className="space-y-5">
                {ratingStats.map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div key={stat.label}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <Icon className={`w-4 h-4 ${stat.color}`} strokeWidth={1.5} />
                          <span className="text-sm text-white">{stat.label}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <span className="text-zinc-400">{stat.count}/{totalRatings}</span>
                          <span className="text-white font-medium">{stat.pct}%</span>
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${stat.pct}%` }}
                          transition={{ delay: 0.4, duration: 0.8, ease: "easeOut" }}
                          className={`h-full ${
                            stat.label === "Respectful" ? "bg-pink-400"
                            : stat.label === "Good Arguments" ? "bg-blue-400"
                            : "bg-yellow-400"
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="glass p-6 rounded-2xl flex items-center gap-4">
      <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center">
        <Icon className={`w-6 h-6 ${color}`} strokeWidth={1.5} />
      </div>
      <div>
        <p className="text-zinc-500 text-sm">{label}</p>
        <p className="text-2xl font-medium text-white">{value}</p>
      </div>
    </div>
  );
}
