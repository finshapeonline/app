import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Info, AlertTriangle, AlertOctagon, X } from "lucide-react";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const SEVERITY_CONFIG = {
  info: {
    icon: Info,
    bg: "bg-blue-500/10 border-blue-500/30",
    iconColor: "text-blue-400"
  },
  warning: {
    icon: AlertTriangle,
    bg: "bg-yellow-500/10 border-yellow-500/30",
    iconColor: "text-yellow-400"
  },
  critical: {
    icon: AlertOctagon,
    bg: "bg-red-500/10 border-red-500/30",
    iconColor: "text-red-400"
  }
};

export default function AnnouncementBanner() {
  const [announcement, setAnnouncement] = useState(null);
  const [dismissedId, setDismissedId] = useState(null);

  useEffect(() => {
    fetchAnnouncement();
    const stored = localStorage.getItem("dismissed_announcement_id");
    if (stored) setDismissedId(stored);
    const interval = setInterval(fetchAnnouncement, 60000);
    return () => clearInterval(interval);
  }, []);

  const fetchAnnouncement = async () => {
    try {
      const response = await axios.get(`${API}/announcements/active`);
      setAnnouncement(response.data);
    } catch (e) {
      // ignore
    }
  };

  const handleDismiss = () => {
    if (announcement) {
      localStorage.setItem("dismissed_announcement_id", announcement.id);
      setDismissedId(announcement.id);
    }
  };

  if (!announcement || dismissedId === announcement.id) return null;

  const config = SEVERITY_CONFIG[announcement.severity] || SEVERITY_CONFIG.info;
  const Icon = config.icon;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className={`fixed top-0 left-0 right-0 z-[60] border-b ${config.bg} backdrop-blur-xl px-4 py-3`}
      >
        <div className="max-w-5xl mx-auto flex items-center gap-3">
          <Icon className={`w-5 h-5 ${config.iconColor} flex-shrink-0`} strokeWidth={1.5} />
          <p className="text-sm text-white flex-1">{announcement.message}</p>
          <button
            data-testid="dismiss-announcement"
            onClick={handleDismiss}
            className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 flex-shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
