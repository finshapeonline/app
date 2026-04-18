import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { 
  ChevronRight, Globe, Users, Shield, ArrowLeft, 
  Trophy, Eye, CheckCircle, User, LogOut, Sparkles,
  TrendingUp, Heart, Leaf, Cpu, Scale, Zap, Target,
  GraduationCap, Lock, History, ScrollText
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Switch } from "../components/ui/switch";
import { Label } from "../components/ui/label";
import { useAuth } from "../context/AuthContext";
import UnlockAnimation from "../components/UnlockAnimation";
import axios from "axios";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const TOPIC_ICONS = {
  economy: TrendingUp,
  immigration: Globe,
  healthcare: Heart,
  climate: Leaf,
  technology: Cpu,
  social: Users,
  defense: Shield,
  rights: Scale
};

export default function LandingPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, isVerified, logout } = useAuth();
  
  const [step, setStep] = useState("welcome");
  const [politicalData, setPoliticalData] = useState(null);
  const [topicCategories, setTopicCategories] = useState([]);
  const [selectedContinent, setSelectedContinent] = useState(null);
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [selectedStance, setSelectedStance] = useState(null);
  const [selectedTopics, setSelectedTopics] = useState([]);
  const [selectedIntensity, setSelectedIntensity] = useState(null);
  const [selectedSkill, setSelectedSkill] = useState(null);
  const [queueStatus, setQueueStatus] = useState({ left_queue: 0, right_queue: 0 });
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [showUnlockAnim, setShowUnlockAnim] = useState(false);

  // Unlock logic
  const UNLOCK_THRESHOLD_SECONDS = 1800; // 30 min
  const totalDebateTime = user?.total_debate_time || 0;
  const isEligibleForAdvanced = isAuthenticated && totalDebateTime >= UNLOCK_THRESHOLD_SECONDS;
  const unlockProgress = Math.min(100, Math.round((totalDebateTime / UNLOCK_THRESHOLD_SECONDS) * 100));
  const minutesRemaining = Math.max(0, Math.ceil((UNLOCK_THRESHOLD_SECONDS - totalDebateTime) / 60));
  const alreadyAcknowledged = (user?.unlocks_shown || []).includes("advanced_modes");

  useEffect(() => {
    fetchPoliticalData();
    fetchTopicCategories();
    fetchQueueStatus();
    const interval = setInterval(fetchQueueStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  // Trigger unlock animation when user enters preferences step and just became eligible
  useEffect(() => {
    if (step === "preferences" && isEligibleForAdvanced && !alreadyAcknowledged) {
      setShowUnlockAnim(true);
    }
  }, [step, isEligibleForAdvanced, alreadyAcknowledged]);

  const fetchPoliticalData = async () => {
    try {
      const response = await axios.get(`${API}/political-data`);
      setPoliticalData(response.data);
    } catch (error) {
      console.error("Failed to fetch political data:", error);
    }
  };

  const fetchTopicCategories = async () => {
    try {
      const response = await axios.get(`${API}/topic-categories`);
      setTopicCategories(response.data);
    } catch (error) {
      console.error("Failed to fetch topic categories:", error);
    }
  };

  const fetchQueueStatus = async () => {
    try {
      const response = await axios.get(`${API}/queue-status`);
      setQueueStatus(response.data);
    } catch (error) {
      console.error("Failed to fetch queue status:", error);
    }
  };

  const handleStartChat = () => {
    if (selectedCountry && selectedStance && selectedIntensity && selectedSkill) {
      navigate("/chat", {
        state: {
          country: selectedCountry,
          stance: selectedStance,
          continent: selectedContinent,
          topics: selectedTopics,
          intensity: selectedIntensity,
          skill: selectedSkill,
          verifiedOnly: verifiedOnly,
          user: user
        }
      });
    }
  };

  const handleBack = () => {
    if (step === "continent") setStep("welcome");
    else if (step === "country") {
      setStep("continent");
      setSelectedCountry(null);
    }
    else if (step === "stance") {
      setStep("country");
      setSelectedStance(null);
    }
    else if (step === "topics") {
      setStep("stance");
    }
    else if (step === "preferences") {
      setStep("topics");
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success("Logged out");
  };

  const toggleTopic = (topicId) => {
    setSelectedTopics(prev => 
      prev.includes(topicId) 
        ? prev.filter(t => t !== topicId)
        : [...prev, topicId]
    );
  };

  const handleVerifyPurchase = async () => {
    setIsPurchasing(true);
    try {
      const origin = window.location.origin;
      const response = await axios.post(`${API}/payments/checkout/session`, {
        origin_url: origin
      }, { withCredentials: true });
      
      // Redirect to Stripe
      if (response.data.url) {
        window.location.href = response.data.url;
      }
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.detail || "Failed to start checkout");
      setIsPurchasing(false);
    }
  };

  const continents = politicalData ? Object.entries(politicalData).map(([key, value]) => ({
    id: key,
    name: value.name,
    countries: value.countries
  })) : [];

  return (
    <div className="min-h-screen relative overflow-hidden">
      <div className="landing-bg" />
      
      {/* Top Navigation */}
      <div className="fixed top-0 left-0 right-0 z-50 p-4">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <Link to="/" className="text-xl font-medium text-white">
            SideSpeak
          </Link>
          
          <div className="flex items-center gap-3">
            <Link
              to="/rules"
              data-testid="rules-nav-btn"
              className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors glass px-4 py-2 rounded-full"
            >
              <ScrollText className="w-4 h-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">Rules</span>
            </Link>

            <Link
              to="/spectate"
              data-testid="spectate-nav-btn"
              className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors glass px-4 py-2 rounded-full"
            >
              <Eye className="w-4 h-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">Watch</span>
            </Link>
            
            <Link
              to="/leaderboard"
              data-testid="leaderboard-nav-btn"
              className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors glass px-4 py-2 rounded-full"
            >
              <Trophy className="w-4 h-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">Leaderboard</span>
            </Link>

            {isAuthenticated && (
              <Link
                to="/history"
                data-testid="history-nav-btn"
                className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors glass px-4 py-2 rounded-full"
              >
                <History className="w-4 h-4" strokeWidth={1.5} />
                <span className="hidden sm:inline">History</span>
              </Link>
            )}

            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                <Link
                  to={`/profile/${user?.id}`}
                  data-testid="my-profile-link"
                  className="glass px-4 py-2 rounded-full flex items-center gap-2 hover:bg-white/10 transition-colors"
                >
                  <span className="text-white font-medium">{user?.username}</span>
                  {isVerified && (
                    <CheckCircle className="w-4 h-4 text-[#0A84FF]" strokeWidth={2} />
                  )}
                </Link>
                {!isVerified && (
                  <Button
                    data-testid="get-verified-btn"
                    onClick={() => setShowVerifyModal(true)}
                    className="bg-gradient-to-r from-yellow-500 to-amber-500 text-black hover:from-yellow-400 hover:to-amber-400 rounded-full px-4 py-2 text-sm font-medium"
                  >
                    <Sparkles className="w-4 h-4 mr-1" strokeWidth={1.5} />
                    Get Verified
                  </Button>
                )}
                {user?.role === "admin" && (
                  <Link to="/admin" data-testid="admin-dashboard-nav-btn">
                    <Button
                      className="bg-gradient-to-r from-red-500 to-rose-600 text-white hover:from-red-400 hover:to-rose-500 rounded-full px-4 py-2 text-sm font-medium shadow-lg shadow-red-500/20 border border-red-400/30"
                    >
                      <Shield className="w-4 h-4 mr-1.5" strokeWidth={2} />
                      Admin
                    </Button>
                  </Link>
                )}
                <button
                  data-testid="logout-btn"
                  onClick={handleLogout}
                  className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <LogOut className="w-5 h-5" strokeWidth={1.5} />
                </button>
              </div>
            ) : (
              <Link to="/auth">
                <Button
                  data-testid="signin-btn"
                  className="bg-white/10 hover:bg-white/20 text-white rounded-full px-6 py-2 border border-white/10"
                >
                  <User className="w-4 h-4 mr-2" strokeWidth={1.5} />
                  Sign In
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>
      
      {/* Main Content */}
      <div className="relative z-10 min-h-screen flex flex-col items-center justify-center px-6 py-24">
        <AnimatePresence mode="wait">
          {step === "welcome" && (
            <motion.div
              key="welcome"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5 }}
              className="text-center max-w-2xl"
            >
              <motion.h1 
                className="text-5xl md:text-6xl font-medium tracking-tighter text-white mb-6"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
              >
                SideSpeak
              </motion.h1>
              <motion.p 
                className="text-lg md:text-xl text-zinc-400 mb-12 leading-relaxed"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
              >
                Connect with someone from the other side. Anonymous video debates across political lines.
              </motion.p>

              <motion.div 
                className="grid grid-cols-3 gap-6 mb-12"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
              >
                <div className="flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-full glass flex items-center justify-center">
                    <Globe className="w-5 h-5 text-zinc-300" strokeWidth={1.5} />
                  </div>
                  <span className="text-sm text-zinc-500">Global</span>
                </div>
                <div className="flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-full glass flex items-center justify-center">
                    <Users className="w-5 h-5 text-zinc-300" strokeWidth={1.5} />
                  </div>
                  <span className="text-sm text-zinc-500">Anonymous</span>
                </div>
                <div className="flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-full glass flex items-center justify-center">
                    <Shield className="w-5 h-5 text-zinc-300" strokeWidth={1.5} />
                  </div>
                  <span className="text-sm text-zinc-500">Moderated</span>
                </div>
              </motion.div>

              <motion.div 
                className="flex justify-center gap-8 mb-12"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-3 h-3 rounded-full bg-[#0A84FF]" />
                  <span className="text-sm text-zinc-400">{queueStatus.left_queue} Left waiting</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-3 h-3 rounded-full bg-[#FF453A]" />
                  <span className="text-sm text-zinc-400">{queueStatus.right_queue} Right waiting</span>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
              >
                <Button
                  data-testid="get-started-btn"
                  onClick={() => setStep("continent")}
                  className="bg-white text-black hover:bg-zinc-200 rounded-full px-10 py-6 text-lg font-medium transition-all duration-300 hover:scale-105"
                >
                  Get Started
                  <ChevronRight className="w-5 h-5 ml-2" strokeWidth={1.5} />
                </Button>
              </motion.div>
            </motion.div>
          )}

          {step === "continent" && (
            <motion.div
              key="continent"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5 }}
              className="w-full max-w-4xl"
            >
              <button
                data-testid="back-btn"
                onClick={handleBack}
                className="flex items-center gap-2 text-zinc-400 hover:text-white mb-8 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                Back
              </button>

              <h2 className="text-3xl md:text-4xl font-medium tracking-tight text-white mb-4">
                Select your continent
              </h2>
              <p className="text-zinc-400 mb-8">Where are you located?</p>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {continents.map((continent) => (
                  <motion.button
                    key={continent.id}
                    data-testid={`continent-${continent.id}`}
                    onClick={() => {
                      setSelectedContinent(continent);
                      setStep("country");
                    }}
                    className="glass p-6 rounded-2xl text-left hover:bg-white/10 transition-all duration-300 group"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <span className="text-lg font-medium text-white group-hover:text-white">
                      {continent.name}
                    </span>
                    <span className="block text-sm text-zinc-500 mt-1">
                      {continent.countries.length} countries
                    </span>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}

          {step === "country" && selectedContinent && (
            <motion.div
              key="country"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5 }}
              className="w-full max-w-4xl"
            >
              <button
                data-testid="back-btn"
                onClick={handleBack}
                className="flex items-center gap-2 text-zinc-400 hover:text-white mb-8 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                Back
              </button>

              <h2 className="text-3xl md:text-4xl font-medium tracking-tight text-white mb-4">
                Select your country
              </h2>
              <p className="text-zinc-400 mb-8">{selectedContinent.name}</p>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {selectedContinent.countries.map((country) => (
                  <motion.button
                    key={country.id}
                    data-testid={`country-${country.id}`}
                    onClick={() => {
                      setSelectedCountry(country);
                      setStep("stance");
                    }}
                    className="glass p-5 rounded-2xl text-center hover:bg-white/10 transition-all duration-300"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <span className="text-base font-medium text-white">
                      {country.name}
                    </span>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}

          {step === "stance" && selectedCountry && (
            <motion.div
              key="stance"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5 }}
              className="w-full max-w-3xl"
            >
              <button
                data-testid="back-btn"
                onClick={handleBack}
                className="flex items-center gap-2 text-zinc-400 hover:text-white mb-8 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                Back
              </button>

              <h2 className="text-3xl md:text-4xl font-medium tracking-tight text-white mb-4 text-center">
                Choose your side
              </h2>
              <p className="text-zinc-400 mb-12 text-center">
                You'll be matched with someone from the opposing view
              </p>

              <div className="grid grid-cols-2 gap-6 mb-8">
                <motion.button
                  data-testid="stance-left"
                  onClick={() => setSelectedStance("left")}
                  className={`stance-card left ${selectedStance === "left" ? "selected" : ""}`}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="relative z-10">
                    <div className="w-16 h-16 rounded-full bg-[#0A84FF]/30 flex items-center justify-center mb-4 mx-auto">
                      <span className="text-3xl text-[#0A84FF]">L</span>
                    </div>
                    <h3 className="text-2xl font-medium text-[#0A84FF] mb-2">Left</h3>
                    <p className="text-sm text-zinc-400">Progressive, Liberal</p>
                  </div>
                </motion.button>

                <motion.button
                  data-testid="stance-right"
                  onClick={() => setSelectedStance("right")}
                  className={`stance-card right ${selectedStance === "right" ? "selected" : ""}`}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="relative z-10">
                    <div className="w-16 h-16 rounded-full bg-[#FF453A]/30 flex items-center justify-center mb-4 mx-auto">
                      <span className="text-3xl text-[#FF453A]">R</span>
                    </div>
                    <h3 className="text-2xl font-medium text-[#FF453A] mb-2">Right</h3>
                    <p className="text-sm text-zinc-400">Conservative, Traditional</p>
                  </div>
                </motion.button>
              </div>

              {/* Verified Only Toggle */}
              {isVerified && (
                <div className="flex items-center justify-center gap-3 mb-8 glass p-4 rounded-2xl">
                  <Switch
                    id="verified-only"
                    checked={verifiedOnly}
                    onCheckedChange={setVerifiedOnly}
                    data-testid="verified-only-toggle"
                  />
                  <Label htmlFor="verified-only" className="text-zinc-300 cursor-pointer flex items-center gap-2">
                    Match with verified users only
                    <CheckCircle className="w-4 h-4 text-[#0A84FF]" strokeWidth={2} />
                  </Label>
                </div>
              )}

              <div className="text-center">
                <Button
                  data-testid="continue-to-topics-btn"
                  onClick={() => selectedStance && setStep("topics")}
                  disabled={!selectedStance}
                  className={`rounded-full px-10 py-6 text-lg font-medium transition-all duration-300 ${
                    selectedStance
                      ? "bg-white text-black hover:bg-zinc-200 hover:scale-105"
                      : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
                  }`}
                >
                  Continue
                  <ChevronRight className="w-5 h-5 ml-2" strokeWidth={1.5} />
                </Button>
              </div>
            </motion.div>
          )}

          {step === "topics" && (
            <motion.div
              key="topics"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5 }}
              className="w-full max-w-4xl"
            >
              <button
                data-testid="back-btn"
                onClick={handleBack}
                className="flex items-center gap-2 text-zinc-400 hover:text-white mb-8 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                Back
              </button>

              <h2 className="text-3xl md:text-4xl font-medium tracking-tight text-white mb-4 text-center">
                Pick your topics
              </h2>
              <p className="text-zinc-400 mb-12 text-center">
                Select topics you'd like to debate (optional - choose any)
              </p>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                {topicCategories.map((topic) => {
                  const Icon = TOPIC_ICONS[topic.id] || Target;
                  const isSelected = selectedTopics.includes(topic.id);
                  return (
                    <motion.button
                      key={topic.id}
                      data-testid={`topic-${topic.id}`}
                      onClick={() => toggleTopic(topic.id)}
                      className={`p-6 rounded-2xl border transition-all duration-300 ${
                        isSelected
                          ? "bg-white/15 border-white/40 text-white"
                          : "glass hover:bg-white/10 text-zinc-300"
                      }`}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <Icon className="w-8 h-8 mx-auto mb-3" strokeWidth={1.5} />
                      <p className="text-sm font-medium text-center">{topic.name}</p>
                    </motion.button>
                  );
                })}
              </div>

              <div className="text-center">
                <Button
                  data-testid="continue-to-preferences-btn"
                  onClick={() => setStep("preferences")}
                  className="bg-white text-black hover:bg-zinc-200 rounded-full px-10 py-6 text-lg font-medium transition-all duration-300 hover:scale-105"
                >
                  {selectedTopics.length === 0 ? "Skip & Continue" : `Continue with ${selectedTopics.length} topic${selectedTopics.length > 1 ? 's' : ''}`}
                  <ChevronRight className="w-5 h-5 ml-2" strokeWidth={1.5} />
                </Button>
              </div>
            </motion.div>
          )}

          {step === "preferences" && (
            <motion.div
              key="preferences"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5 }}
              className="w-full max-w-3xl"
            >
              <button
                data-testid="back-btn"
                onClick={handleBack}
                className="flex items-center gap-2 text-zinc-400 hover:text-white mb-8 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                Back
              </button>

              <h2 className="text-3xl md:text-4xl font-medium tracking-tight text-white mb-8 text-center">
                How do you want to debate?
              </h2>

              {/* Intensity */}
              <div className="mb-8">
                <Label className="text-sm uppercase tracking-wider text-zinc-500 mb-4 block">Intensity</Label>
                <div className="grid grid-cols-2 gap-4">
                  <motion.button
                    data-testid="intensity-casual"
                    onClick={() => setSelectedIntensity("casual")}
                    className={`p-6 rounded-2xl border transition-all ${
                      selectedIntensity === "casual"
                        ? "bg-white/15 border-white/40 text-white"
                        : "glass hover:bg-white/10 text-zinc-300"
                    }`}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <Heart className="w-8 h-8 mx-auto mb-3 text-pink-400" strokeWidth={1.5} />
                    <h3 className="font-medium mb-1">Casual</h3>
                    <p className="text-xs text-zinc-500">Friendly chat & discussion</p>
                  </motion.button>
                  <motion.button
                    data-testid="intensity-serious"
                    onClick={() => {
                      if (isEligibleForAdvanced) setSelectedIntensity("serious");
                      else if (!isAuthenticated) toast.info("Sign in and debate for 30 min to unlock Serious Mode");
                      else toast.info(`${minutesRemaining} more min of debate time to unlock`);
                    }}
                    className={`relative p-6 rounded-2xl border transition-all ${
                      !isEligibleForAdvanced
                        ? "glass opacity-60 cursor-not-allowed text-zinc-500"
                        : selectedIntensity === "serious"
                          ? "bg-white/15 border-white/40 text-white"
                          : "glass hover:bg-white/10 text-zinc-300"
                    }`}
                    whileHover={isEligibleForAdvanced ? { scale: 1.02 } : {}}
                    whileTap={isEligibleForAdvanced ? { scale: 0.98 } : {}}
                  >
                    {!isEligibleForAdvanced && (
                      <div className="absolute top-3 right-3">
                        <Lock className="w-4 h-4 text-zinc-500" strokeWidth={1.5} />
                      </div>
                    )}
                    <Zap className={`w-8 h-8 mx-auto mb-3 ${isEligibleForAdvanced ? "text-yellow-400" : "text-zinc-600"}`} strokeWidth={1.5} />
                    <h3 className="font-medium mb-1">Serious Debate</h3>
                    <p className="text-xs text-zinc-500">
                      {isEligibleForAdvanced ? "Formal arguments & logic" : isAuthenticated ? `${minutesRemaining} min to unlock` : "Sign in to unlock"}
                    </p>
                    {isAuthenticated && !isEligibleForAdvanced && (
                      <div className="mt-3 h-1 rounded-full bg-white/5 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-yellow-500 to-amber-500"
                          style={{ width: `${unlockProgress}%` }}
                        />
                      </div>
                    )}
                  </motion.button>
                </div>
              </div>

              {/* Skill */}
              <div className="mb-10">
                <Label className="text-sm uppercase tracking-wider text-zinc-500 mb-4 block">Skill Level</Label>
                <div className="grid grid-cols-2 gap-4">
                  <motion.button
                    data-testid="skill-beginner"
                    onClick={() => setSelectedSkill("beginner")}
                    className={`p-6 rounded-2xl border transition-all ${
                      selectedSkill === "beginner"
                        ? "bg-white/15 border-white/40 text-white"
                        : "glass hover:bg-white/10 text-zinc-300"
                    }`}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <GraduationCap className="w-8 h-8 mx-auto mb-3 text-green-400" strokeWidth={1.5} />
                    <h3 className="font-medium mb-1">Beginner</h3>
                    <p className="text-xs text-zinc-500">New to debating</p>
                  </motion.button>
                  <motion.button
                    data-testid="skill-experienced"
                    onClick={() => {
                      if (isEligibleForAdvanced) setSelectedSkill("experienced");
                      else if (!isAuthenticated) toast.info("Sign in and debate for 30 min to unlock Experienced");
                      else toast.info(`${minutesRemaining} more min of debate time to unlock`);
                    }}
                    className={`relative p-6 rounded-2xl border transition-all ${
                      !isEligibleForAdvanced
                        ? "glass opacity-60 cursor-not-allowed text-zinc-500"
                        : selectedSkill === "experienced"
                          ? "bg-white/15 border-white/40 text-white"
                          : "glass hover:bg-white/10 text-zinc-300"
                    }`}
                    whileHover={isEligibleForAdvanced ? { scale: 1.02 } : {}}
                    whileTap={isEligibleForAdvanced ? { scale: 0.98 } : {}}
                  >
                    {!isEligibleForAdvanced && (
                      <div className="absolute top-3 right-3">
                        <Lock className="w-4 h-4 text-zinc-500" strokeWidth={1.5} />
                      </div>
                    )}
                    <Trophy className={`w-8 h-8 mx-auto mb-3 ${isEligibleForAdvanced ? "text-amber-400" : "text-zinc-600"}`} strokeWidth={1.5} />
                    <h3 className="font-medium mb-1">Experienced</h3>
                    <p className="text-xs text-zinc-500">
                      {isEligibleForAdvanced ? "Seasoned debater" : isAuthenticated ? `${minutesRemaining} min to unlock` : "Sign in to unlock"}
                    </p>
                    {isAuthenticated && !isEligibleForAdvanced && (
                      <div className="mt-3 h-1 rounded-full bg-white/5 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 to-orange-500"
                          style={{ width: `${unlockProgress}%` }}
                        />
                      </div>
                    )}
                  </motion.button>
                </div>
              </div>

              <div className="text-center">
                <Button
                  data-testid="start-chat-btn"
                  onClick={handleStartChat}
                  disabled={!selectedIntensity || !selectedSkill}
                  className={`rounded-full px-10 py-6 text-lg font-medium transition-all duration-300 ${
                    selectedIntensity && selectedSkill
                      ? "bg-white text-black hover:bg-zinc-200 hover:scale-105"
                      : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
                  }`}
                >
                  Start Debating
                  <ChevronRight className="w-5 h-5 ml-2" strokeWidth={1.5} />
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Unlock Animation */}
      <UnlockAnimation
        open={showUnlockAnim}
        onContinue={() => setShowUnlockAnim(false)}
        unlockId="advanced_modes"
      />

      {/* Verification Modal */}
      <AnimatePresence>
        {showVerifyModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            onClick={() => setShowVerifyModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="glass p-8 rounded-3xl max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-center">
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-yellow-400 to-amber-500 flex items-center justify-center mx-auto mb-6">
                  <CheckCircle className="w-10 h-10 text-black" strokeWidth={2} />
                </div>
                <h2 className="text-2xl font-medium text-white mb-2">Get Verified</h2>
                <p className="text-zinc-400 mb-6">
                  Unlock exclusive features for just $5 (one-time)
                </p>

                <div className="space-y-3 text-left mb-8">
                  <div className="flex items-center gap-3 text-zinc-300">
                    <CheckCircle className="w-5 h-5 text-green-400" strokeWidth={1.5} />
                    <span>Verified badge next to your name</span>
                  </div>
                  <div className="flex items-center gap-3 text-zinc-300">
                    <CheckCircle className="w-5 h-5 text-green-400" strokeWidth={1.5} />
                    <span>Appear on the leaderboard</span>
                  </div>
                  <div className="flex items-center gap-3 text-zinc-300">
                    <CheckCircle className="w-5 h-5 text-green-400" strokeWidth={1.5} />
                    <span>Match with verified users only</span>
                  </div>
                  <div className="flex items-center gap-3 text-zinc-300">
                    <CheckCircle className="w-5 h-5 text-green-400" strokeWidth={1.5} />
                    <span>Track your debate stats</span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <Button
                    onClick={() => setShowVerifyModal(false)}
                    variant="outline"
                    className="flex-1 border-white/10 bg-transparent text-white hover:bg-white/10 rounded-full py-5"
                  >
                    Maybe Later
                  </Button>
                  <Button
                    data-testid="confirm-verify-btn"
                    onClick={handleVerifyPurchase}
                    disabled={isPurchasing}
                    className="flex-1 bg-gradient-to-r from-yellow-500 to-amber-500 text-black hover:from-yellow-400 hover:to-amber-400 rounded-full py-5 font-medium"
                  >
                    {isPurchasing ? "Redirecting..." : "Pay $5 with Stripe"}
                  </Button>
                </div>
                <p className="text-xs text-zinc-500 mt-4">
                  Secure payment via Stripe
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
