import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Mic, MicOff, Video, VideoOff, SkipForward, Flag, 
  MessageSquare, X, Send, ArrowLeft, Loader2, Eye,
  CheckCircle, Lightbulb
} from "lucide-react";
import { io } from "socket.io-client";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ScrollArea } from "../components/ui/scroll-area";
import { toast } from "sonner";
import ReportDialog from "../components/ReportDialog";
import RatingDialog from "../components/RatingDialog";
import DebateSummaryDialog from "../components/DebateSummaryDialog";
import { useAuth } from "../context/AuthContext";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const SOCKET_PATH = "/api/socket.io";

const ICE_SERVERS = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ]
};

export default function ChatRoom() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, isVerified } = useAuth();
  const { country, stance, continent, verifiedOnly, topics, intensity, skill } = location.state || {};

  const [connectionStatus, setConnectionStatus] = useState("connecting");
  const [partnerInfo, setPartnerInfo] = useState(null);
  const [roomId, setRoomId] = useState(null);
  const [mySid, setMySid] = useState(null);
  const [topic, setTopic] = useState(null);
  const [spectatorCount, setSpectatorCount] = useState(0);

  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);

  const [showChat, setShowChat] = useState(false);
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState("");
  const [showReportDialog, setShowReportDialog] = useState(false);

  // Rating state
  const [showRatingDialog, setShowRatingDialog] = useState(false);
  const [ratingTarget, setRatingTarget] = useState(null); // { userId, username, roomId }

  // Debate summary state
  const [showSummary, setShowSummary] = useState(false);
  const [summaryRoomId, setSummaryRoomId] = useState(null);

  const socketRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const chatScrollRef = useRef(null);

  useEffect(() => {
    if (!country || !stance) {
      navigate("/");
    }
  }, [country, stance, navigate]);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true
        });
        
        if (!mounted) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        setLocalStream(stream);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        socketRef.current = io(BACKEND_URL, { 
          path: SOCKET_PATH,
          transports: ['websocket', 'polling']
        });

        socketRef.current.on("connect", () => {
          console.log("Socket connected");
          setConnectionStatus("searching");
        });

        socketRef.current.on("connection_established", (data) => {
          setMySid(data.sid);
          
          // Authenticate socket if logged in
          if (isAuthenticated && user) {
            socketRef.current.emit("authenticate_socket", { user_id: user.id });
          }
          
          // Join matchmaking
          socketRef.current.emit("join_matchmaking", {
            country: country.name,
            stance: stance,
            verified_only: verifiedOnly || false,
            user_id: user?.id,
            username: user?.username,
            is_verified: isVerified,
            topics: topics || [],
            intensity: intensity || "casual",
            skill: skill || "beginner"
          });
        });

        socketRef.current.on("waiting_for_match", (data) => {
          setConnectionStatus("searching");
          toast.info(`Looking for someone to debate... Position: ${data.position}`);
        });

        socketRef.current.on("match_found", async (data) => {
          console.log("Match found:", data);
          setConnectionStatus("connected");
          setRoomId(data.room_id);
          setTopic(data.topic);
          setPartnerInfo({
            stance: data.partner_stance,
            country: data.partner_country,
            username: data.partner_username,
            user_id: data.partner_user_id,
            is_verified: data.partner_is_verified,
            intensity: data.partner_intensity,
            skill: data.partner_skill
          });
          
          toast.success(`Matched with someone from ${data.partner_country}!`);
          await initWebRTC(data.is_initiator, stream);
        });

        socketRef.current.on("partner_disconnected", () => {
          handlePartnerLeft("Partner disconnected");
        });

        socketRef.current.on("partner_skipped", () => {
          handlePartnerLeft("Partner skipped");
        });

        socketRef.current.on("chat_message", (data) => {
          setMessages(prev => [...prev, data]);
        });

        socketRef.current.on("spectator_count", (data) => {
          setSpectatorCount(data.count);
        });

        socketRef.current.on("webrtc_offer", async (data) => {
          if (peerConnectionRef.current) {
            await peerConnectionRef.current.setRemoteDescription(
              new RTCSessionDescription(data.offer)
            );
            const answer = await peerConnectionRef.current.createAnswer();
            await peerConnectionRef.current.setLocalDescription(answer);
            socketRef.current.emit("webrtc_answer", {
              answer: answer,
              room_id: data.room_id
            });
          }
        });

        socketRef.current.on("webrtc_answer", async (data) => {
          if (peerConnectionRef.current) {
            await peerConnectionRef.current.setRemoteDescription(
              new RTCSessionDescription(data.answer)
            );
          }
        });

        socketRef.current.on("webrtc_ice_candidate", async (data) => {
          if (peerConnectionRef.current && data.candidate) {
            try {
              await peerConnectionRef.current.addIceCandidate(
                new RTCIceCandidate(data.candidate)
              );
            } catch (e) {
              console.error("Error adding ICE candidate:", e);
            }
          }
        });

        socketRef.current.on("disconnect", () => {
          setConnectionStatus("disconnected");
        });

        socketRef.current.on("error", (error) => {
          console.error("Socket error:", error);
          toast.error(error.message || "Connection error");
        });

      } catch (error) {
        console.error("Failed to initialize:", error);
        toast.error("Failed to access camera/microphone. Please grant permissions.");
        setConnectionStatus("disconnected");
      }
    };

    init();

    return () => {
      mounted = false;
      cleanup();
    };
  }, [country, stance, verifiedOnly, topics, intensity, skill, user, isAuthenticated, isVerified]);

  const initWebRTC = async (isInitiator, stream) => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }

    const pc = new RTCPeerConnection(ICE_SERVERS);
    peerConnectionRef.current = pc;

    stream.getTracks().forEach(track => {
      pc.addTrack(track, stream);
    });

    pc.ontrack = (event) => {
      console.log("Remote track received");
      setRemoteStream(event.streams[0]);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = event.streams[0];
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current?.connected) {
        socketRef.current.emit("webrtc_ice_candidate", {
          candidate: event.candidate,
          room_id: roomId
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.log("ICE connection state:", pc.iceConnectionState);
    };

    if (isInitiator) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current.emit("webrtc_offer", {
        offer: offer,
        room_id: roomId
      });
    }
  };

  const handlePartnerLeft = (reason) => {
    toast.info(reason);
    
    const endedRoomId = roomId;
    const hadMessages = messages.length > 0;
    
    // Trigger rating dialog if both users are logged in
    if (isAuthenticated && partnerInfo?.user_id && endedRoomId) {
      setRatingTarget({
        userId: partnerInfo.user_id,
        username: partnerInfo.username,
        roomId: endedRoomId
      });
      setShowRatingDialog(true);
    }
    
    // Show summary if chat had content
    if (endedRoomId && hadMessages) {
      setSummaryRoomId(endedRoomId);
      setShowSummary(true);
    }
    
    setPartnerInfo(null);
    setRemoteStream(null);
    setMessages([]);
    setTopic(null);
    setSpectatorCount(0);
    setConnectionStatus("searching");
    
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    if (socketRef.current?.connected) {
      socketRef.current.emit("join_matchmaking", {
        country: country.name,
        stance: stance,
        verified_only: verifiedOnly || false,
        user_id: user?.id,
        username: user?.username,
        is_verified: isVerified,
        topics: topics || [],
        intensity: intensity || "casual",
        skill: skill || "beginner"
      });
    }
  };

  const cleanup = () => {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }
    if (socketRef.current) {
      socketRef.current.disconnect();
    }
  };

  const handleSkip = () => {
    if (socketRef.current?.connected) {
      const endedRoomId = roomId;
      const hadMessages = messages.length > 0;
      
      // Trigger rating dialog if both users are logged in
      if (isAuthenticated && partnerInfo?.user_id && endedRoomId) {
        setRatingTarget({
          userId: partnerInfo.user_id,
          username: partnerInfo.username,
          roomId: endedRoomId
        });
        setShowRatingDialog(true);
      }
      
      // Show summary
      if (endedRoomId && hadMessages) {
        setSummaryRoomId(endedRoomId);
        setShowSummary(true);
      }
      
      socketRef.current.emit("skip_partner", { room_id: endedRoomId });
      setMessages([]);
      setRemoteStream(null);
      setPartnerInfo(null);
      setTopic(null);
      setSpectatorCount(0);
      setConnectionStatus("searching");
      
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
        peerConnectionRef.current = null;
      }
    }
  };

  const toggleMute = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsMuted(!isMuted);
    }
  };

  const toggleVideo = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsVideoOff(!isVideoOff);
    }
  };

  const sendMessage = (e) => {
    e.preventDefault();
    if (!messageInput.trim() || !socketRef.current?.connected) return;

    socketRef.current.emit("send_chat_message", {
      message: messageInput.trim(),
      room_id: roomId
    });
    setMessageInput("");
  };

  const handleLeave = () => {
    cleanup();
    navigate("/");
  };

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  const stanceColor = stance === "left" ? "#0A84FF" : "#FF453A";
  const partnerStanceColor = partnerInfo?.stance === "left" ? "#0A84FF" : "#FF453A";

  return (
    <div className="min-h-screen bg-black relative">
      {/* Header */}
      <div className="fixed top-0 left-0 right-0 z-50 p-4">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <button
            data-testid="leave-btn"
            onClick={handleLeave}
            className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors glass px-4 py-2 rounded-full"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
            Leave
          </button>

          <div className="flex items-center gap-3">
            {/* Spectator Count */}
            {spectatorCount > 0 && (
              <div className="glass px-3 py-1.5 rounded-full flex items-center gap-2">
                <Eye className="w-4 h-4 text-purple-400" strokeWidth={1.5} />
                <span className="text-white font-medium">{spectatorCount}</span>
              </div>
            )}

            <div className={`status-badge ${connectionStatus}`}>
              {connectionStatus === "connecting" && (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Connecting...
                </>
              )}
              {connectionStatus === "searching" && (
                <>
                  <div className="searching-indicator">
                    <span style={{ background: stanceColor }} />
                    <span style={{ background: stanceColor }} />
                    <span style={{ background: stanceColor }} />
                  </div>
                  Searching...
                </>
              )}
              {connectionStatus === "connected" && (
                <>
                  <span className="w-2 h-2 rounded-full bg-[#32D74B]" />
                  Connected
                </>
              )}
              {connectionStatus === "disconnected" && (
                <>
                  <span className="w-2 h-2 rounded-full bg-[#FF453A]" />
                  Disconnected
                </>
              )}
            </div>
          </div>

          {partnerInfo && (
            <div className="glass px-4 py-2 rounded-full text-sm flex items-center gap-2">
              <span className="text-zinc-400">Debating:</span>
              {partnerInfo.username && (
                <span className="text-white font-medium flex items-center gap-1">
                  {partnerInfo.username}
                  {partnerInfo.is_verified && (
                    <CheckCircle className="w-4 h-4 text-[#0A84FF]" strokeWidth={2} />
                  )}
                </span>
              )}
              <span 
                className="font-medium"
                style={{ color: partnerStanceColor }}
              >
                {partnerInfo.stance === "left" ? "Left" : "Right"}
              </span>
              <span className="text-zinc-500">from {partnerInfo.country}</span>
            </div>
          )}
        </div>
      </div>

      {/* Topic Banner */}
      {topic && connectionStatus === "connected" && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 glass px-6 py-3 rounded-2xl max-w-2xl text-center"
        >
          <div className="flex items-center gap-3">
            <Lightbulb className="w-5 h-5 text-yellow-400 flex-shrink-0" strokeWidth={1.5} />
            <div>
              <span className="text-xs text-zinc-500 uppercase tracking-wide">{topic.category}</span>
              <p className="text-white text-sm">{topic.topic}</p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Video Grid */}
      <div className="pt-32 pb-32 px-4 md:px-8 min-h-screen flex items-center">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 w-full max-w-6xl mx-auto">
          {/* Local Video */}
          <motion.div 
            className="video-feed relative"
            style={{ 
              borderColor: stance === "left" 
                ? "rgba(10, 132, 255, 0.3)" 
                : "rgba(255, 69, 58, 0.3)"
            }}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
          >
            {/* Spectator indicator on local video */}
            {spectatorCount > 0 && (
              <div className="absolute top-4 right-4 z-30 glass px-3 py-1.5 rounded-full flex items-center gap-2">
                <Eye className="w-4 h-4 text-purple-400" strokeWidth={1.5} />
                <span className="text-white text-sm font-medium">{spectatorCount}</span>
              </div>
            )}
            
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={isVideoOff ? "opacity-0" : ""}
            />
            {isVideoOff && (
              <div className="absolute inset-0 flex items-center justify-center bg-zinc-900 z-10">
                <div 
                  className="w-24 h-24 rounded-full flex items-center justify-center text-4xl font-medium"
                  style={{ 
                    background: stance === "left" 
                      ? "rgba(10, 132, 255, 0.2)" 
                      : "rgba(255, 69, 58, 0.2)",
                    color: stanceColor
                  }}
                >
                  {user?.username?.charAt(0).toUpperCase() || "You"}
                </div>
              </div>
            )}
            <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2">
              <span 
                className="px-3 py-1.5 rounded-full text-sm font-medium flex items-center gap-1"
                style={{ 
                  background: stance === "left" 
                    ? "rgba(10, 132, 255, 0.2)" 
                    : "rgba(255, 69, 58, 0.2)",
                  color: stanceColor,
                  border: `1px solid ${stanceColor}40`
                }}
              >
                {user?.username || "You"} ({stance === "left" ? "Left" : "Right"})
                {isVerified && (
                  <CheckCircle className="w-4 h-4 text-[#0A84FF]" strokeWidth={2} />
                )}
              </span>
            </div>
          </motion.div>

          {/* Remote Video */}
          <motion.div 
            className="video-feed"
            style={{ 
              borderColor: partnerInfo?.stance === "left" 
                ? "rgba(10, 132, 255, 0.3)" 
                : partnerInfo?.stance === "right"
                  ? "rgba(255, 69, 58, 0.3)"
                  : "rgba(255, 255, 255, 0.1)"
            }}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            {remoteStream ? (
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                {connectionStatus === "searching" ? (
                  <>
                    <div className="searching-indicator mb-4" style={{ color: stanceColor }}>
                      <span />
                      <span />
                      <span />
                    </div>
                    <p className="text-zinc-400">Looking for an opponent...</p>
                  </>
                ) : (
                  <p className="text-zinc-500">Waiting for partner...</p>
                )}
              </div>
            )}
            {partnerInfo && (
              <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2">
                {partnerInfo.user_id ? (
                  <Link
                    to={`/profile/${partnerInfo.user_id}`}
                    className="px-3 py-1.5 rounded-full text-sm font-medium flex items-center gap-1 hover:opacity-80 transition-opacity"
                    style={{ 
                      background: partnerInfo.stance === "left" 
                        ? "rgba(10, 132, 255, 0.2)" 
                        : "rgba(255, 69, 58, 0.2)",
                      color: partnerStanceColor,
                      border: `1px solid ${partnerStanceColor}40`
                    }}
                  >
                    {partnerInfo.username || (partnerInfo.stance === "left" ? "Left" : "Right")} - {partnerInfo.country}
                    {partnerInfo.is_verified && (
                      <CheckCircle className="w-4 h-4 text-[#0A84FF]" strokeWidth={2} />
                    )}
                  </Link>
                ) : (
                  <span 
                    className="px-3 py-1.5 rounded-full text-sm font-medium flex items-center gap-1"
                    style={{ 
                      background: partnerInfo.stance === "left" 
                        ? "rgba(10, 132, 255, 0.2)" 
                        : "rgba(255, 69, 58, 0.2)",
                      color: partnerStanceColor,
                      border: `1px solid ${partnerStanceColor}40`
                    }}
                  >
                    {partnerInfo.username || (partnerInfo.stance === "left" ? "Left" : "Right")} - {partnerInfo.country}
                    {partnerInfo.is_verified && (
                      <CheckCircle className="w-4 h-4 text-[#0A84FF]" strokeWidth={2} />
                    )}
                  </span>
                )}
              </div>
            )}
          </motion.div>
        </div>
      </div>

      {/* Chat Panel */}
      <AnimatePresence>
        {showChat && (
          <motion.div
            className="chat-panel"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.3 }}
          >
            <div className="flex items-center justify-between p-4 border-b border-white/10">
              <h3 className="font-medium">Chat</h3>
              <button
                data-testid="close-chat-btn"
                onClick={() => setShowChat(false)}
                className="p-2 rounded-full hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <ScrollArea className="flex-1 p-4" ref={chatScrollRef}>
              <div className="space-y-3">
                {messages.length === 0 ? (
                  <p className="text-center text-zinc-500 text-sm py-8">
                    No messages yet. Say hello!
                  </p>
                ) : (
                  messages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`max-w-[85%] px-4 py-2 ${
                        msg.sender_sid === mySid
                          ? "chat-bubble-self ml-auto"
                          : "chat-bubble-other"
                      }`}
                    >
                      <p className="text-sm">{msg.message}</p>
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

            <form onSubmit={sendMessage} className="p-4 border-t border-white/10">
              <div className="flex gap-2">
                <Input
                  data-testid="chat-input"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 bg-white/5 border-white/10 rounded-full px-4 focus:ring-1 focus:ring-white/30"
                  disabled={connectionStatus !== "connected"}
                />
                <Button
                  data-testid="send-message-btn"
                  type="submit"
                  disabled={!messageInput.trim() || connectionStatus !== "connected"}
                  className="rounded-full p-3 bg-white/10 hover:bg-white/20 border border-white/10"
                >
                  <Send className="w-4 h-4" strokeWidth={1.5} />
                </Button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Control Bar */}
      <div className="control-bar">
        <button
          data-testid="mute-btn"
          onClick={toggleMute}
          className={`control-btn ${isMuted ? "" : "active"}`}
          title={isMuted ? "Unmute" : "Mute"}
        >
          {isMuted ? (
            <MicOff className="w-5 h-5" strokeWidth={1.5} />
          ) : (
            <Mic className="w-5 h-5" strokeWidth={1.5} />
          )}
        </button>

        <button
          data-testid="video-btn"
          onClick={toggleVideo}
          className={`control-btn ${isVideoOff ? "" : "active"}`}
          title={isVideoOff ? "Turn on camera" : "Turn off camera"}
        >
          {isVideoOff ? (
            <VideoOff className="w-5 h-5" strokeWidth={1.5} />
          ) : (
            <Video className="w-5 h-5" strokeWidth={1.5} />
          )}
        </button>

        <button
          data-testid="chat-btn"
          onClick={() => setShowChat(!showChat)}
          className={`control-btn ${showChat ? "active" : ""}`}
          title="Chat"
        >
          <MessageSquare className="w-5 h-5" strokeWidth={1.5} />
        </button>

        <button
          data-testid="skip-btn"
          onClick={handleSkip}
          disabled={connectionStatus !== "connected"}
          className="control-btn skip"
          title="Skip to next person"
        >
          <SkipForward className="w-5 h-5" strokeWidth={1.5} />
          Skip
        </button>

        <button
          data-testid="report-btn"
          onClick={() => setShowReportDialog(true)}
          disabled={connectionStatus !== "connected"}
          className="control-btn danger"
          title="Report user"
        >
          <Flag className="w-5 h-5" strokeWidth={1.5} />
        </button>
      </div>

      <ReportDialog
        open={showReportDialog}
        onOpenChange={setShowReportDialog}
        roomId={roomId}
      />

      <RatingDialog
        open={showRatingDialog}
        onClose={() => setShowRatingDialog(false)}
        ratedUserId={ratingTarget?.userId}
        ratedUsername={ratingTarget?.username}
        roomId={ratingTarget?.roomId}
      />

      <DebateSummaryDialog
        open={showSummary}
        onClose={() => setShowSummary(false)}
        roomId={summaryRoomId}
      />
    </div>
  );
}
