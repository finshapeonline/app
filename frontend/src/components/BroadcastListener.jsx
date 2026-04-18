import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const SOCKET_PATH = "/api/socket.io";

/**
 * Global listener for admin broadcast messages.
 * Mounted once at app root - listens for admin_broadcast socket events
 * and shows them as toasts to all connected users.
 */
export default function BroadcastListener() {
  const socketRef = useRef(null);

  useEffect(() => {
    socketRef.current = io(BACKEND_URL, {
      path: SOCKET_PATH,
      transports: ['websocket', 'polling']
    });

    socketRef.current.on("admin_broadcast", (data) => {
      toast(data.message, {
        description: `From ${data.from || 'Admin'}`,
        duration: 10000,
        icon: "📢"
      });
    });

    return () => {
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, []);

  return null;
}
