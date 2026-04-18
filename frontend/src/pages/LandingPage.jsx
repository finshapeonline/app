import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, Globe, Users, Shield, ArrowLeft } from "lucide-react";
import { Button } from "../components/ui/button";
import { ScrollArea } from "../components/ui/scroll-area";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function LandingPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState("welcome"); // welcome, continent, country, stance
  const [politicalData, setPoliticalData] = useState(null);
  const [selectedContinent, setSelectedContinent] = useState(null);
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [selectedStance, setSelectedStance] = useState(null);
  const [queueStatus, setQueueStatus] = useState({ left_queue: 0, right_queue: 0 });

  useEffect(() => {
    fetchPoliticalData();
    fetchQueueStatus();
    const interval = setInterval(fetchQueueStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchPoliticalData = async () => {
    try {
      const response = await axios.get(`${API}/political-data`);
      setPoliticalData(response.data);
    } catch (error) {
      console.error("Failed to fetch political data:", error);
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
    if (selectedCountry && selectedStance) {
      navigate("/chat", {
        state: {
          country: selectedCountry,
          stance: selectedStance,
          continent: selectedContinent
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
  };

  const continents = politicalData ? Object.entries(politicalData).map(([key, value]) => ({
    id: key,
    name: value.name,
    countries: value.countries
  })) : [];

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Background */}
      <div className="landing-bg" />
      
      {/* Content */}
      <div className="relative z-10 min-h-screen flex flex-col items-center justify-center px-6 py-12">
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

              {/* Features */}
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

              {/* Queue Status */}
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

              <div className="grid grid-cols-2 gap-6 mb-12">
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

              <div className="text-center">
                <Button
                  data-testid="start-chat-btn"
                  onClick={handleStartChat}
                  disabled={!selectedStance}
                  className={`rounded-full px-10 py-6 text-lg font-medium transition-all duration-300 ${
                    selectedStance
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
    </div>
  );
}
