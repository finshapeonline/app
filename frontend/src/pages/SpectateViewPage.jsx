import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Eye, MessageSquare, X, Loader2 } from "lucide-react";
import { io } from "socket.io-client";
import { ScrollArea } from "../components/ui/scroll-area";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const SOCKET_PATH = "/api/socket.io";

export default function SpectateViewPage() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const socketRef = useRef(null);

  const [debateInfo, setDebateInfo] = useState(null);
  const [messages, setMessages] = useState([]);
  const [showChat, setShowChat] = useState(true);
  const [spectatorCount, setSpectatorCount] = useState(0);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!roomId) {
      navigate("/spectate");
      return;
    }

    // Initialize socket
    socketRef.current = io(BACKEND_URL, { 
      path: SOCKET_PATH,
      transports: ['websocket', 'polling']
    });

    socketRef.current.on("connect", () => {
      setConnected(true);
      socketRef.current.emit("join_spectate", { room_id: roomId });
    });

    socketRef.current.on("spectate_joined", (data) => {
      setDebateInfo(data.debate_info);
      toast.success("Joined as spectator");
    });

    socketRef.current.on("spectator_count", (data) => {
      setSpectatorCount(data.count);
    });

    socketRef.current.on("chat_message", (data) => {
      setMessages(prev => [...prev, data]);
    });

    socketRef.current.on("debate_ended", () => {
      toast.info("The debate has ended");
      navigate("/spectate");
    });

    socketRef.current.on("error", (error) => {
      toast.error(error.message || "Failed to join debate");
      navigate("/spectate");
    });

    socketRef.current.on("disconnect", () => {
      setConnected(false);
    });

    return () => {
      if (socketRef.current) {
        socketRef.current.emit("leave_spectate", { room_id: roomId });
        socketRef.current.disconnect();
      }
    };
  }, [roomId, navigate]);

  return (
    <div className="min-h-screen bg-black relative">
      {/* Header */}
      <div className="fixed top-0 left-0 right-0 z-50 p-4">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <Link
            to="/spectate"
            className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors glass px-4 py-2 rounded-full"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
            Back
          </Link>

          <div className="flex items-center gap-4">
            <div className="status-badge connected">
              <Eye className="w-4 h-4" strokeWidth={1.5} />
              Spectating
            </div>
            
            <div className="glass px-4 py-2 rounded-full flex items-center gap-2">
              <Eye className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
              <span className="text-white font-medium">{spectatorCount}</span>
              <span className="text-zinc-400 text-sm">watching</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="pt-20 pb-8 px-4 md:px-8 min-h-screen flex items-center">
        {!connected ? (
          <div className="flex items-center justify-center w-full">
            <Loader2 className="w-8 h-8 text-zinc-400 animate-spin" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full max-w-7xl mx-auto">
            {/* Video Feeds */}
            <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left Feed */}
              <motion.div 
                className="video-feed"
                style={{ borderColor: "rgba(10, 132, 255, 0.3)" }}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="w-20 h-20 rounded-full bg-[#0A84FF]/20 flex items-center justify-center mb-4">
                    <span className="text-3xl text-[#0A84FF] font-medium">L</span>
                  </div>
                  <p className="text-zinc-400 text-sm">Left debater</p>
                </div>
                <div className="absolute bottom-4 left-4 z-20">
                  <span className="px-3 py-1.5 rounded-full text-sm font-medium bg-[#0A84FF]/20 text-[#0A84FF] border border-[#0A84FF]/40">
                    Left
                  </span>
                </div>
              </motion.div>

              {/* Right Feed */}
              <motion.div 
                className="video-feed"
                style={{ borderColor: "rgba(255, 69, 58, 0.3)" }}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.1 }}
              >
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="w-20 h-20 rounded-full bg-[#FF453A]/20 flex items-center justify-center mb-4">
                    <span className="text-3xl text-[#FF453A] font-medium">R</span>
                  </div>
                  <p className="text-zinc-400 text-sm">Right debater</p>
                </div>
                <div className="absolute bottom-4 left-4 z-20">
                  <span className="px-3 py-1.5 rounded-full text-sm font-medium bg-[#FF453A]/20 text-[#FF453A] border border-[#FF453A]/40">
                    Right
                  </span>
                </div>
              </motion.div>
            </div>

            {/* Chat Panel */}
            <motion.div
              className="glass rounded-3xl flex flex-col h-[60vh] lg:h-auto"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
            >
              <div className="flex items-center justify-between p-4 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-zinc-400" strokeWidth={1.5} />
                  <h3 className="font-medium">Chat</h3>
                </div>
                <span className="text-xs text-zinc-500">Spectator mode</span>
              </div>

              {debateInfo?.topic && (
                <div className="p-4 border-b border-white/10 bg-white/5">
                  <span className="text-xs text-zinc-500 uppercase tracking-wide">Topic</span>
                  <p className="text-white text-sm mt-1">{debateInfo.topic.topic}</p>
                </div>
              )}

              <ScrollArea className="flex-1 p-4">
                <div className="space-y-3">
                  {messages.length === 0 ? (
                    <p className="text-center text-zinc-500 text-sm py-8">
                      Watching the conversation...
                    </p>
                  ) : (
                    messages.map((msg, idx) => (
                      <div
                        key={idx}
                        className="px-4 py-2 rounded-2xl bg-zinc-800/50 max-w-full"
                      >
                        <p className="text-sm text-white">{msg.message}</p>
                        <span className="text-xs text-zinc-500 mt-1 block">
                          {new Date(msg.timestamp).toLocaleTimeString([], { 
                            hour: '2-digit', 
                            minute: '2-digit' 
                          })}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>

              <div className="p-4 border-t border-white/10">
                <p className="text-zinc-500 text-sm text-center">
                  You're watching in spectator mode
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </div>
    </div>
  );
}
