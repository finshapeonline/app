import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Eye, Users, Play, Loader2, MessageSquare } from "lucide-react";
import { Button } from "../components/ui/button";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function SpectatePage() {
  const navigate = useNavigate();
  const [debates, setDebates] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDebates();
    const interval = setInterval(fetchDebates, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchDebates = async () => {
    try {
      const response = await axios.get(`${API}/live-debates`);
      setDebates(response.data);
    } catch (error) {
      console.error("Failed to fetch debates:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSpectate = (roomId) => {
    navigate(`/spectate/${roomId}`);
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
              <div className="w-14 h-14 rounded-2xl bg-purple-500/20 flex items-center justify-center">
                <Eye className="w-7 h-7 text-purple-400" strokeWidth={1.5} />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-medium text-white">Live Debates</h1>
                <p className="text-zinc-400">Watch ongoing political discussions</p>
              </div>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 text-zinc-400 animate-spin" />
              </div>
            ) : debates.length === 0 ? (
              <div className="glass p-12 rounded-3xl text-center">
                <Users className="w-16 h-16 text-zinc-600 mx-auto mb-4" strokeWidth={1.5} />
                <h2 className="text-xl font-medium text-white mb-2">No live debates right now</h2>
                <p className="text-zinc-400 mb-6">
                  Check back later or start your own debate!
                </p>
                <Link to="/">
                  <Button className="bg-white text-black hover:bg-zinc-200 rounded-full px-8 py-4">
                    Start Debating
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="grid gap-4">
                {debates.map((debate, index) => (
                  <motion.div
                    key={debate.room_id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="glass p-6 rounded-3xl"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-3">
                          <span className="px-3 py-1 rounded-full text-xs font-medium bg-green-500/20 text-green-400 border border-green-500/30">
                            LIVE
                          </span>
                          <div className="flex items-center gap-2 text-zinc-400 text-sm">
                            <Eye className="w-4 h-4" strokeWidth={1.5} />
                            <span>{debate.spectator_count} watching</span>
                          </div>
                        </div>

                        {debate.topic && (
                          <div className="mb-4">
                            <span className="text-xs text-zinc-500 uppercase tracking-wide">Topic</span>
                            <p className="text-white font-medium mt-1">{debate.topic.topic}</p>
                            <span className="text-xs text-zinc-500">{debate.topic.category}</span>
                          </div>
                        )}

                        <div className="flex items-center gap-4">
                          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${
                            debate.user_stance === 'left' 
                              ? 'bg-[#0A84FF]/20 text-[#0A84FF]' 
                              : 'bg-[#FF453A]/20 text-[#FF453A]'
                          }`}>
                            <span className="text-sm font-medium">
                              {debate.user_stance === 'left' ? 'Left' : 'Right'}
                            </span>
                            <span className="text-xs opacity-70">vs</span>
                            <span className="text-sm font-medium">
                              {debate.user_stance === 'left' ? 'Right' : 'Left'}
                            </span>
                          </div>
                          <span className="text-zinc-500 text-sm">
                            {debate.user_country}
                          </span>
                        </div>
                      </div>

                      <Button
                        data-testid={`spectate-btn-${debate.room_id}`}
                        onClick={() => handleSpectate(debate.room_id)}
                        className="bg-white/10 hover:bg-white/20 text-white rounded-full px-6 py-3 border border-white/10"
                      >
                        <Play className="w-4 h-4 mr-2" strokeWidth={1.5} />
                        Watch
                      </Button>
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
