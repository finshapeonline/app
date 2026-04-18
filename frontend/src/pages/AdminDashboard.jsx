import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { 
  ArrowLeft, Shield, Users, FileText, BarChart3, 
  CheckCircle, XCircle, Clock, AlertTriangle, Loader2,
  LogOut, Ban, AlertOctagon, MessageSquare, Eye, RotateCcw,
  Megaphone, Send, Info, AlertCircle
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { Label } from "../components/ui/label";
import { ScrollArea } from "../components/ui/scroll-area";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
} from "../components/ui/dialog";
import { useAuth } from "../context/AuthContext";
import axios from "axios";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;
axios.defaults.withCredentials = true;

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user, loading: authLoading, logout } = useAuth();
  const [activeTab, setActiveTab] = useState("stats");
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedReport, setSelectedReport] = useState(null);
  const [actionModal, setActionModal] = useState(null); // { type: 'warn'|'ban', user }
  const [actionForm, setActionForm] = useState({ reason: "", duration_days: 7 });
  const [submitting, setSubmitting] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  
  // Announcement state
  const [announceForm, setAnnounceForm] = useState({ message: "", severity: "info", expires_in_hours: 24 });
  const [activeAnnouncement, setActiveAnnouncement] = useState(null);
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [announcing, setAnnouncing] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== "admin") {
      navigate("/auth");
      return;
    }
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, authLoading]);

  const fetchData = async () => {
    try {
      const [statsRes, reportsRes, usersRes, annRes] = await Promise.all([
        axios.get(`${API}/admin/stats`),
        axios.get(`${API}/admin/reports`),
        axios.get(`${API}/admin/users`),
        axios.get(`${API}/announcements/active`).catch(() => ({ data: null }))
      ]);
      setStats(statsRes.data);
      setReports(reportsRes.data);
      setUsers(usersRes.data);
      setActiveAnnouncement(annRes.data);
    } catch (error) {
      console.error(error);
      if (error.response?.status === 403) {
        toast.error("Admin access required");
        navigate("/");
      }
    } finally {
      setLoading(false);
    }
  };

  const postAnnouncement = async () => {
    if (!announceForm.message.trim()) {
      toast.error("Message is required");
      return;
    }
    setAnnouncing(true);
    try {
      await axios.post(`${API}/admin/announcements`, announceForm);
      toast.success("Announcement posted");
      setAnnounceForm({ message: "", severity: "info", expires_in_hours: 24 });
      fetchData();
    } catch (error) {
      toast.error("Failed to post announcement");
    } finally {
      setAnnouncing(false);
    }
  };

  const removeAnnouncement = async () => {
    if (!activeAnnouncement) return;
    try {
      await axios.delete(`${API}/admin/announcements/${activeAnnouncement.id}`);
      toast.success("Announcement removed");
      fetchData();
    } catch (error) {
      toast.error("Failed to remove");
    }
  };

  const sendBroadcast = async () => {
    if (!broadcastMessage.trim()) return;
    setAnnouncing(true);
    try {
      await axios.post(`${API}/admin/broadcast`, { message: broadcastMessage });
      toast.success("Broadcast sent to all users");
      setBroadcastMessage("");
    } catch (error) {
      toast.error("Failed to send broadcast");
    } finally {
      setAnnouncing(false);
    }
  };

  const updateReportStatus = async (reportId, status) => {
    try {
      await axios.patch(`${API}/admin/reports/${reportId}`, { status });
      toast.success("Report updated");
      fetchData();
      setSelectedReport(null);
    } catch (error) {
      toast.error("Failed to update report");
    }
  };

  const handleAction = async () => {
    if (!actionForm.reason.trim()) {
      toast.error("Reason is required");
      return;
    }
    setSubmitting(true);
    try {
      const endpoint = actionModal.type === "warn" ? "warn" : "ban";
      const payload = {
        user_id: actionModal.user.id || actionModal.user.user_id,
        reason: actionForm.reason.trim(),
        report_id: actionModal.reportId || null
      };
      if (actionModal.type === "ban") {
        payload.duration_days = actionForm.duration_days || null;
      }
      await axios.post(`${API}/admin/users/${endpoint}`, payload);
      toast.success(`User ${actionModal.type === "warn" ? "warned" : "banned"}`);
      setActionModal(null);
      setActionForm({ reason: "", duration_days: 7 });
      fetchData();
      setSelectedReport(null);
    } catch (error) {
      toast.error(error.response?.data?.detail || "Action failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnban = async (userId) => {
    try {
      await axios.post(`${API}/admin/users/unban/${userId}`);
      toast.success("User unbanned");
      fetchData();
    } catch (error) {
      toast.error("Failed to unban");
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-zinc-400 animate-spin" />
      </div>
    );
  }

  const tabs = [
    { id: "stats", label: "Overview", icon: BarChart3 },
    { id: "reports", label: "Reports", icon: FileText, badge: stats?.pending_reports },
    { id: "users", label: "Users", icon: Users },
    { id: "announce", label: "Announce", icon: Megaphone }
  ];

  const filteredUsers = userSearch
    ? users.filter(u =>
        (u.username || "").toLowerCase().includes(userSearch.toLowerCase()) ||
        (u.email || "").toLowerCase().includes(userSearch.toLowerCase())
      )
    : users;

  return (
    <div className="min-h-screen bg-black">
      {/* Header */}
      <div className="border-b border-white/10 bg-zinc-900/50 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Link to="/" className="flex items-center gap-2 text-zinc-400 hover:text-white">
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
              </Link>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center">
                  <Shield className="w-5 h-5 text-red-400" strokeWidth={1.5} />
                </div>
                <div>
                  <h1 className="text-lg font-medium text-white">Admin Dashboard</h1>
                  <p className="text-xs text-zinc-500">{user?.email}</p>
                </div>
              </div>
            </div>
            <Button onClick={handleLogout} variant="outline" className="border-white/10 bg-transparent text-white hover:bg-white/10">
              <LogOut className="w-4 h-4 mr-2" strokeWidth={1.5} />
              Logout
            </Button>
          </div>

          <div className="flex gap-1 mt-4 flex-wrap">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                data-testid={`admin-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                  activeTab === tab.id ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white hover:bg-white/5"
                }`}
              >
                <tab.icon className="w-4 h-4" strokeWidth={1.5} />
                {tab.label}
                {tab.badge > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-xs rounded-full bg-red-500 text-white">{tab.badge}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {activeTab === "stats" && stats && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Total Users" value={stats.total_users} icon={Users} color="blue" />
            <StatCard label="Verified Users" value={stats.verified_users} icon={CheckCircle} color="green" />
            <StatCard label="Active Debates" value={stats.active_debates} icon={MessageSquare} color="purple" />
            <StatCard label="Pending Reports" value={stats.pending_reports} icon={AlertTriangle} color="yellow" />
          </motion.div>
        )}

        {activeTab === "reports" && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            {reports.length === 0 ? (
              <div className="glass p-12 rounded-3xl text-center">
                <FileText className="w-12 h-12 text-zinc-600 mx-auto mb-4" strokeWidth={1.5} />
                <p className="text-zinc-400">No reports yet</p>
              </div>
            ) : (
              reports.map((report) => (
                <div key={report.id} className="glass p-6 rounded-2xl">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-2 flex-wrap">
                        <StatusBadge status={report.status} />
                        {report.chat_logs?.length > 0 && (
                          <span className="px-2 py-1 rounded-full text-xs bg-white/5 text-zinc-400 flex items-center gap-1">
                            <MessageSquare className="w-3 h-3" strokeWidth={1.5} />
                            {report.chat_logs.length} msgs
                          </span>
                        )}
                        <span className="text-sm text-zinc-500">
                          {new Date(report.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <h3 className="text-white font-medium mb-1 capitalize">{report.reason.replace(/_/g, " ")}</h3>
                      {report.details && <p className="text-zinc-400 text-sm line-clamp-2">{report.details}</p>}
                      {report.action_taken && (
                        <p className="text-xs text-amber-400 mt-2">
                          Action: <span className="capitalize">{report.action_taken}</span>
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      <Button
                        data-testid={`view-report-${report.id}`}
                        onClick={() => setSelectedReport(report)}
                        size="sm"
                        className="bg-white/10 hover:bg-white/20 text-white"
                      >
                        <Eye className="w-4 h-4 mr-1" strokeWidth={1.5} />
                        Review
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </motion.div>
        )}

        {activeTab === "users" && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <div className="mb-4">
              <Input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users..."
                className="bg-white/5 border-white/10 text-white max-w-md"
                data-testid="user-search"
              />
            </div>
            <div className="glass rounded-3xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-white/10">
                      <th className="text-left p-4 text-zinc-500 font-medium text-sm">User</th>
                      <th className="text-left p-4 text-zinc-500 font-medium text-sm hidden md:table-cell">Email</th>
                      <th className="text-center p-4 text-zinc-500 font-medium text-sm">Status</th>
                      <th className="text-right p-4 text-zinc-500 font-medium text-sm">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="border-b border-white/5 hover:bg-white/5">
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center text-sm font-medium flex-shrink-0">
                              {u.username?.charAt(0).toUpperCase() || "?"}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-white font-medium truncate">{u.username}</span>
                                {u.role === "admin" && (
                                  <span className="px-2 py-0.5 rounded text-xs bg-red-500/20 text-red-400">Admin</span>
                                )}
                                {u.is_verified && (
                                  <CheckCircle className="w-4 h-4 text-[#0A84FF] flex-shrink-0" strokeWidth={2} />
                                )}
                              </div>
                              <p className="text-xs text-zinc-500 md:hidden truncate">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-4 text-zinc-400 hidden md:table-cell text-sm">{u.email}</td>
                        <td className="p-4 text-center">
                          {u.banned ? (
                            <span className="px-2 py-1 rounded-full text-xs bg-red-500/20 text-red-400">Banned</span>
                          ) : (u.warnings?.length > 0) ? (
                            <span className="px-2 py-1 rounded-full text-xs bg-yellow-500/20 text-yellow-400">
                              {u.warnings.length} warn
                            </span>
                          ) : (
                            <span className="px-2 py-1 rounded-full text-xs bg-green-500/10 text-green-400">Clean</span>
                          )}
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2 justify-end">
                            {u.role !== "admin" && !u.banned && (
                              <>
                                <Button
                                  data-testid={`warn-user-${u.id}`}
                                  onClick={() => setActionModal({ type: "warn", user: u })}
                                  size="sm"
                                  className="bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30"
                                >
                                  <AlertOctagon className="w-3.5 h-3.5" strokeWidth={1.5} />
                                </Button>
                                <Button
                                  data-testid={`ban-user-${u.id}`}
                                  onClick={() => setActionModal({ type: "ban", user: u })}
                                  size="sm"
                                  className="bg-red-500/20 text-red-400 hover:bg-red-500/30"
                                >
                                  <Ban className="w-3.5 h-3.5" strokeWidth={1.5} />
                                </Button>
                              </>
                            )}
                            {u.banned && (
                              <Button
                                data-testid={`unban-user-${u.id}`}
                                onClick={() => handleUnban(u.id)}
                                size="sm"
                                className="bg-green-500/20 text-green-400 hover:bg-green-500/30"
                              >
                                <RotateCcw className="w-3.5 h-3.5 mr-1" strokeWidth={1.5} />
                                Unban
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === "announce" && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            {/* Current Active Announcement */}
            {activeAnnouncement && (
              <div className="glass p-6 rounded-2xl border border-yellow-500/30">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <p className="text-xs text-zinc-500 uppercase tracking-wide mb-2">Currently live</p>
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`px-2 py-1 rounded-full text-xs capitalize ${
                        activeAnnouncement.severity === "critical" ? "bg-red-500/20 text-red-400" :
                        activeAnnouncement.severity === "warning" ? "bg-yellow-500/20 text-yellow-400" :
                        "bg-blue-500/20 text-blue-400"
                      }`}>
                        {activeAnnouncement.severity}
                      </span>
                      {activeAnnouncement.expires_at && (
                        <span className="text-xs text-zinc-500">
                          Expires {new Date(activeAnnouncement.expires_at).toLocaleString()}
                        </span>
                      )}
                    </div>
                    <p className="text-white">{activeAnnouncement.message}</p>
                  </div>
                  <Button
                    data-testid="remove-announcement"
                    onClick={removeAnnouncement}
                    variant="outline"
                    className="border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20"
                  >
                    <XCircle className="w-4 h-4 mr-1" strokeWidth={1.5} />
                    Remove
                  </Button>
                </div>
              </div>
            )}

            {/* Post Announcement */}
            <div className="glass p-6 rounded-2xl">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
                  <Megaphone className="w-5 h-5 text-blue-400" strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="text-lg font-medium text-white">Global Announcement</h2>
                  <p className="text-xs text-zinc-500">Shows as a banner at the top of every user's screen</p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <Label className="text-zinc-300 mb-2 block text-sm">Message</Label>
                  <Textarea
                    data-testid="announcement-message"
                    value={announceForm.message}
                    onChange={(e) => setAnnounceForm({ ...announceForm, message: e.target.value })}
                    placeholder="e.g., Scheduled maintenance tonight at 10PM UTC"
                    className="bg-white/5 border-white/10 text-white"
                    rows={2}
                  />
                </div>

                <div>
                  <Label className="text-zinc-300 mb-2 block text-sm">Severity</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "info", label: "Info", icon: Info, color: "text-blue-400" },
                      { id: "warning", label: "Warning", icon: AlertTriangle, color: "text-yellow-400" },
                      { id: "critical", label: "Critical", icon: AlertCircle, color: "text-red-400" }
                    ].map(s => {
                      const SIcon = s.icon;
                      return (
                        <button
                          key={s.id}
                          data-testid={`severity-${s.id}`}
                          onClick={() => setAnnounceForm({ ...announceForm, severity: s.id })}
                          className={`flex items-center justify-center gap-2 py-3 rounded-xl border transition-all ${
                            announceForm.severity === s.id
                              ? "bg-white/15 border-white/40 text-white"
                              : "glass text-zinc-400 hover:bg-white/5"
                          }`}
                        >
                          <SIcon className={`w-4 h-4 ${s.color}`} strokeWidth={1.5} />
                          {s.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <Label className="text-zinc-300 mb-2 block text-sm">Expires in</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {[1, 6, 24, 168].map(h => (
                      <button
                        key={h}
                        data-testid={`expires-${h}`}
                        onClick={() => setAnnounceForm({ ...announceForm, expires_in_hours: h })}
                        className={`py-3 rounded-xl border transition-all text-sm ${
                          announceForm.expires_in_hours === h
                            ? "bg-white/15 border-white/40 text-white"
                            : "glass text-zinc-400 hover:bg-white/5"
                        }`}
                      >
                        {h === 168 ? "1 week" : h === 24 ? "1 day" : `${h}h`}
                      </button>
                    ))}
                  </div>
                </div>

                <Button
                  data-testid="post-announcement"
                  onClick={postAnnouncement}
                  disabled={announcing || !announceForm.message.trim()}
                  className="w-full bg-white text-black hover:bg-zinc-200 rounded-full py-5 font-medium"
                >
                  <Megaphone className="w-4 h-4 mr-2" strokeWidth={1.5} />
                  {announcing ? "Posting..." : "Post Announcement"}
                </Button>
              </div>
            </div>

            {/* Broadcast toast (live) */}
            <div className="glass p-6 rounded-2xl">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center">
                  <Send className="w-5 h-5 text-purple-400" strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="text-lg font-medium text-white">Live Broadcast</h2>
                  <p className="text-xs text-zinc-500">Pop-up toast notification sent to all online users instantly</p>
                </div>
              </div>

              <div className="flex gap-2">
                <Input
                  data-testid="broadcast-message"
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  placeholder="Quick message for everyone online..."
                  className="bg-white/5 border-white/10 text-white flex-1"
                  onKeyDown={(e) => { if (e.key === "Enter" && broadcastMessage.trim()) sendBroadcast(); }}
                />
                <Button
                  data-testid="send-broadcast"
                  onClick={sendBroadcast}
                  disabled={announcing || !broadcastMessage.trim()}
                  className="bg-purple-500/30 text-purple-300 hover:bg-purple-500/50 rounded-full px-6"
                >
                  <Send className="w-4 h-4" strokeWidth={1.5} />
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {/* Report Detail Modal */}
      <Dialog open={!!selectedReport} onOpenChange={(o) => !o && setSelectedReport(null)}>
        <DialogContent className="bg-zinc-950/95 border-white/10 text-white max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-yellow-400" strokeWidth={1.5} />
              Report Review
            </DialogTitle>
            <DialogDescription className="text-zinc-400 capitalize">
              {selectedReport?.reason?.replace(/_/g, " ")}
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="flex-1 overflow-y-auto pr-2" style={{ maxHeight: "50vh" }}>
            {selectedReport && (
              <div className="space-y-4">
                <div className="glass p-4 rounded-xl">
                  <p className="text-xs text-zinc-500 uppercase tracking-wide mb-1">Details</p>
                  <p className="text-sm text-white">{selectedReport.details || "No additional details"}</p>
                </div>

                {selectedReport.room_info?.topic && (
                  <div className="glass p-4 rounded-xl">
                    <p className="text-xs text-zinc-500 uppercase tracking-wide mb-1">Debate topic</p>
                    <p className="text-sm text-white">{selectedReport.room_info.topic.topic}</p>
                  </div>
                )}

                {/* Chat Logs */}
                {selectedReport.chat_logs?.length > 0 ? (
                  <div>
                    <p className="text-xs text-zinc-500 uppercase tracking-wide mb-2 flex items-center gap-2">
                      <MessageSquare className="w-3 h-3" strokeWidth={1.5} />
                      Chat log ({selectedReport.chat_logs.length} messages)
                    </p>
                    <div className="glass rounded-xl p-4 space-y-2 max-h-60 overflow-y-auto">
                      {selectedReport.chat_logs.map((msg, i) => (
                        <div key={i} className="text-sm">
                          <span className={`font-medium ${msg.sender_stance === "left" ? "text-[#0A84FF]" : "text-[#FF453A]"}`}>
                            {msg.sender_username || msg.sender_stance?.toUpperCase() || "?"}:
                          </span>
                          <span className="text-zinc-300 ml-2">{msg.message}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="glass p-4 rounded-xl text-center text-zinc-500 text-sm">
                    No chat logs captured
                  </div>
                )}
              </div>
            )}
          </ScrollArea>

          <DialogFooter className="flex-col sm:flex-row gap-2 pt-4 border-t border-white/10 flex-shrink-0">
            {selectedReport?.status === "pending" && (
              <>
                {(selectedReport?.room_info?.participant_1?.user_id || selectedReport?.room_info?.participant_2?.user_id) && (
                  <>
                    <Button
                      onClick={() => {
                        const target = selectedReport.room_info.participant_1?.user_id !== selectedReport.reporter_user_id
                          ? selectedReport.room_info.participant_1
                          : selectedReport.room_info.participant_2;
                        setActionModal({
                          type: "warn",
                          user: { id: target.user_id, username: target.username },
                          reportId: selectedReport.id
                        });
                      }}
                      className="bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30"
                      data-testid="action-warn"
                    >
                      <AlertOctagon className="w-4 h-4 mr-1" strokeWidth={1.5} />
                      Warn
                    </Button>
                    <Button
                      onClick={() => {
                        const target = selectedReport.room_info.participant_1?.user_id !== selectedReport.reporter_user_id
                          ? selectedReport.room_info.participant_1
                          : selectedReport.room_info.participant_2;
                        setActionModal({
                          type: "ban",
                          user: { id: target.user_id, username: target.username },
                          reportId: selectedReport.id
                        });
                      }}
                      className="bg-red-500/20 text-red-400 hover:bg-red-500/30"
                      data-testid="action-ban"
                    >
                      <Ban className="w-4 h-4 mr-1" strokeWidth={1.5} />
                      Ban
                    </Button>
                  </>
                )}
                <Button
                  onClick={() => updateReportStatus(selectedReport.id, "dismissed")}
                  variant="outline"
                  className="border-white/10 bg-transparent text-white hover:bg-white/10"
                >
                  Dismiss
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Action Modal */}
      <Dialog open={!!actionModal} onOpenChange={(o) => !o && setActionModal(null)}>
        <DialogContent className="bg-zinc-950/95 border-white/10 text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {actionModal?.type === "warn" ? (
                <AlertOctagon className="w-5 h-5 text-yellow-400" strokeWidth={1.5} />
              ) : (
                <Ban className="w-5 h-5 text-red-400" strokeWidth={1.5} />
              )}
              {actionModal?.type === "warn" ? "Warn User" : "Ban User"}
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              {actionModal?.user?.username} ({actionModal?.user?.email || actionModal?.user?.id?.slice(0, 8)})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label className="text-zinc-300 mb-2 block">Reason</Label>
              <Textarea
                data-testid="action-reason"
                value={actionForm.reason}
                onChange={(e) => setActionForm({ ...actionForm, reason: e.target.value })}
                placeholder="Explain the violation..."
                className="bg-white/5 border-white/10 text-white"
                rows={3}
              />
            </div>

            {actionModal?.type === "ban" && (
              <div>
                <Label className="text-zinc-300 mb-2 block">Duration (days)</Label>
                <div className="grid grid-cols-4 gap-2">
                  {[1, 7, 30, 0].map((d) => (
                    <button
                      key={d}
                      data-testid={`duration-${d}`}
                      onClick={() => setActionForm({ ...actionForm, duration_days: d || null })}
                      className={`py-2 rounded-lg border transition-all ${
                        (d === 0 ? !actionForm.duration_days : actionForm.duration_days === d)
                          ? "bg-white/15 border-white/40 text-white"
                          : "glass text-zinc-400 hover:bg-white/5"
                      }`}
                    >
                      {d === 0 ? "Perm" : `${d}d`}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setActionModal(null)} className="border-white/10 bg-transparent text-white hover:bg-white/10">
              Cancel
            </Button>
            <Button
              data-testid="confirm-action-btn"
              onClick={handleAction}
              disabled={submitting}
              className={actionModal?.type === "warn" ? "bg-yellow-500/30 text-yellow-400 hover:bg-yellow-500/50" : "bg-red-500/30 text-red-400 hover:bg-red-500/50"}
            >
              {submitting ? "Processing..." : (actionModal?.type === "warn" ? "Issue Warning" : "Ban User")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({ label, value, icon: Icon, color }) {
  const colors = {
    blue: "bg-blue-500/20 text-blue-400",
    green: "bg-green-500/20 text-green-400",
    purple: "bg-purple-500/20 text-purple-400",
    yellow: "bg-yellow-500/20 text-yellow-400"
  };
  return (
    <div className="glass p-6 rounded-2xl">
      <div className="flex items-center gap-4">
        <div className={`w-12 h-12 rounded-xl ${colors[color]} flex items-center justify-center flex-shrink-0`}>
          <Icon className="w-6 h-6" strokeWidth={1.5} />
        </div>
        <div className="min-w-0">
          <p className="text-zinc-500 text-sm">{label}</p>
          <p className="text-3xl font-medium text-white">{value}</p>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = {
    pending: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
    resolved: "bg-green-500/20 text-green-400 border-green-500/30",
    dismissed: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30",
    reviewed: "bg-blue-500/20 text-blue-400 border-blue-500/30"
  };
  const icons = { pending: Clock, resolved: CheckCircle, dismissed: XCircle, reviewed: CheckCircle };
  const Icon = icons[status] || Clock;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium border ${styles[status] || styles.pending}`}>
      <Icon className="w-3 h-3" strokeWidth={1.5} />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}
