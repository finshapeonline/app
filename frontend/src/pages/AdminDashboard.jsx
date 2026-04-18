import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { 
  ArrowLeft, Shield, Users, FileText, BarChart3, 
  CheckCircle, XCircle, Clock, AlertTriangle, Loader2,
  LogOut
} from "lucide-react";
import { Button } from "../components/ui/button";
import { useAuth } from "../context/AuthContext";
import axios from "axios";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

axios.defaults.withCredentials = true;

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState("stats");
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || user.role !== "admin") {
      navigate("/auth");
      return;
    }
    fetchData();
  }, [user, navigate]);

  const fetchData = async () => {
    try {
      const [statsRes, reportsRes, usersRes] = await Promise.all([
        axios.get(`${API}/admin/stats`),
        axios.get(`${API}/admin/reports`),
        axios.get(`${API}/admin/users`)
      ]);
      setStats(statsRes.data);
      setReports(reportsRes.data);
      setUsers(usersRes.data);
    } catch (error) {
      console.error("Failed to fetch admin data:", error);
      if (error.response?.status === 403) {
        toast.error("Admin access required");
        navigate("/");
      }
    } finally {
      setLoading(false);
    }
  };

  const updateReportStatus = async (reportId, status) => {
    try {
      await axios.patch(`${API}/admin/reports/${reportId}`, { status });
      toast.success("Report updated");
      fetchData();
    } catch (error) {
      toast.error("Failed to update report");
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
    { id: "reports", label: "Reports", icon: FileText },
    { id: "users", label: "Users", icon: Users }
  ];

  return (
    <div className="min-h-screen bg-black">
      {/* Header */}
      <div className="border-b border-white/10 bg-zinc-900/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link
                to="/"
                className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
              </Link>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center">
                  <Shield className="w-5 h-5 text-red-400" strokeWidth={1.5} />
                </div>
                <div>
                  <h1 className="text-lg font-medium text-white">Admin Dashboard</h1>
                  <p className="text-sm text-zinc-500">Manage SideSpeak</p>
                </div>
              </div>
            </div>
            <Button
              onClick={handleLogout}
              variant="outline"
              className="border-white/10 bg-transparent text-white hover:bg-white/10"
            >
              <LogOut className="w-4 h-4 mr-2" strokeWidth={1.5} />
              Logout
            </Button>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 mt-4">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                data-testid={`admin-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                  activeTab === tab.id
                    ? "bg-white/10 text-white"
                    : "text-zinc-400 hover:text-white hover:bg-white/5"
                }`}
              >
                <tab.icon className="w-4 h-4" strokeWidth={1.5} />
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {activeTab === "stats" && stats && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <StatCard
              label="Total Users"
              value={stats.total_users}
              icon={Users}
              color="blue"
            />
            <StatCard
              label="Verified Users"
              value={stats.verified_users}
              icon={CheckCircle}
              color="green"
            />
            <StatCard
              label="Active Debates"
              value={stats.active_debates}
              icon={BarChart3}
              color="purple"
            />
            <StatCard
              label="Pending Reports"
              value={stats.pending_reports}
              icon={AlertTriangle}
              color="yellow"
            />
          </motion.div>
        )}

        {activeTab === "reports" && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {reports.length === 0 ? (
              <div className="glass p-12 rounded-3xl text-center">
                <FileText className="w-12 h-12 text-zinc-600 mx-auto mb-4" strokeWidth={1.5} />
                <p className="text-zinc-400">No reports yet</p>
              </div>
            ) : (
              reports.map((report) => (
                <div
                  key={report.id}
                  className="glass p-6 rounded-2xl"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <StatusBadge status={report.status} />
                        <span className="text-sm text-zinc-500">
                          {new Date(report.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <h3 className="text-white font-medium mb-1">{report.reason}</h3>
                      {report.details && (
                        <p className="text-zinc-400 text-sm">{report.details}</p>
                      )}
                      <p className="text-zinc-500 text-xs mt-2">
                        Session: {report.reported_session_id}
                      </p>
                    </div>
                    {report.status === "pending" && (
                      <div className="flex gap-2">
                        <Button
                          data-testid={`resolve-report-${report.id}`}
                          onClick={() => updateReportStatus(report.id, "resolved")}
                          size="sm"
                          className="bg-green-500/20 text-green-400 hover:bg-green-500/30"
                        >
                          <CheckCircle className="w-4 h-4 mr-1" strokeWidth={1.5} />
                          Resolve
                        </Button>
                        <Button
                          data-testid={`dismiss-report-${report.id}`}
                          onClick={() => updateReportStatus(report.id, "dismissed")}
                          size="sm"
                          className="bg-zinc-700/50 text-zinc-300 hover:bg-zinc-700"
                        >
                          <XCircle className="w-4 h-4 mr-1" strokeWidth={1.5} />
                          Dismiss
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </motion.div>
        )}

        {activeTab === "users" && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass rounded-3xl overflow-hidden"
          >
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className="text-left p-4 text-zinc-500 font-medium">User</th>
                    <th className="text-left p-4 text-zinc-500 font-medium">Email</th>
                    <th className="text-center p-4 text-zinc-500 font-medium">Verified</th>
                    <th className="text-center p-4 text-zinc-500 font-medium">Debates</th>
                    <th className="text-right p-4 text-zinc-500 font-medium">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className="border-b border-white/5 hover:bg-white/5">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center text-sm font-medium">
                            {u.username?.charAt(0).toUpperCase() || "?"}
                          </div>
                          <span className="text-white font-medium">{u.username}</span>
                          {u.role === "admin" && (
                            <span className="px-2 py-0.5 rounded text-xs bg-red-500/20 text-red-400">
                              Admin
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-zinc-400">{u.email}</td>
                      <td className="p-4 text-center">
                        {u.is_verified ? (
                          <CheckCircle className="w-5 h-5 text-[#0A84FF] mx-auto" strokeWidth={1.5} />
                        ) : (
                          <XCircle className="w-5 h-5 text-zinc-600 mx-auto" strokeWidth={1.5} />
                        )}
                      </td>
                      <td className="p-4 text-center text-white">{u.total_debates || 0}</td>
                      <td className="p-4 text-right text-zinc-500 text-sm">
                        {new Date(u.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </div>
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
        <div className={`w-12 h-12 rounded-xl ${colors[color]} flex items-center justify-center`}>
          <Icon className="w-6 h-6" strokeWidth={1.5} />
        </div>
        <div>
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

  const icons = {
    pending: Clock,
    resolved: CheckCircle,
    dismissed: XCircle,
    reviewed: CheckCircle
  };

  const Icon = icons[status] || Clock;

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium border ${styles[status] || styles.pending}`}>
      <Icon className="w-3 h-3" strokeWidth={1.5} />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}
