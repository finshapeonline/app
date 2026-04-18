import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { 
  ArrowLeft, Heart, Mic, ShieldAlert, Shield, Target, BookOpen,
  Eye, Ban, AlertTriangle, Flag, Handshake, Gavel, Scale
} from "lucide-react";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const ICONS = {
  Heart, Mic, ShieldAlert, Shield, Target, BookOpen, Eye, Ban, 
  AlertTriangle, Flag, Handshake, Gavel, Scale
};

export default function RulesPage() {
  const [rules, setRules] = useState([]);

  useEffect(() => {
    axios.get(`${API}/rules`).then(r => setRules(r.data)).catch(() => {});
  }, []);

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
            <div className="flex items-center gap-4 mb-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500/30 to-red-500/30 border border-white/10 flex items-center justify-center">
                <Scale className="w-7 h-7 text-white" strokeWidth={1.5} />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-medium text-white tracking-tighter">Community Rules</h1>
                <p className="text-zinc-400 text-sm">The only way debate stays valuable.</p>
              </div>
            </div>

            <div className="glass p-6 rounded-3xl mb-8 border-l-4 border-l-[#0A84FF]">
              <p className="text-zinc-300 leading-relaxed">
                SideSpeak only works if people on opposite sides actually talk to each other — not scream past each other. 
                These rules aren't suggestions. Break them and you get reported, warned, banned, or stripped of your verified status.
                Read them. Follow them. Report violators.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rules.map((rule, index) => {
                const Icon = ICONS[rule.icon] || Shield;
                return (
                  <motion.div
                    key={rule.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="glass p-6 rounded-2xl border border-white/10 hover:border-white/20 transition-colors"
                  >
                    <div className="flex items-start gap-4">
                      <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0">
                        <Icon className="w-5 h-5 text-white" strokeWidth={1.5} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-xs text-zinc-500 font-mono">#{String(index + 1).padStart(2, '0')}</span>
                          <h3 className="text-white font-medium">{rule.title}</h3>
                        </div>
                        <p className="text-zinc-400 text-sm leading-relaxed">{rule.description}</p>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            <div className="mt-10 p-6 rounded-3xl border border-red-500/20 bg-red-500/5 text-center">
              <p className="text-zinc-300 mb-2 font-medium">
                Disagreement is welcome. Cruelty isn't.
              </p>
              <p className="text-zinc-500 text-sm">
                By using SideSpeak you agree to these rules. We reserve the right to update them at any time.
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
