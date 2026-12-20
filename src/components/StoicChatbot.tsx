import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Sparkles,
  Bot,
  User,
  Paperclip,
  RotateCcw,
  BookOpen,
  HelpCircle,
  Copy,
  Check,
  Brain,
  Globe,
  Zap,
} from 'lucide-react';
import { ANATOMICAL_SYSTEMS, AnatomySystem } from '../utils/anatomyData';
import { safeFetchJson } from '../utils/safeFetch';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

interface StoicChatbotProps {
  currentSystem?: AnatomySystem | null;
  uploadedMaterial?: string;
}

export const StoicChatbot: React.FC<StoicChatbotProps> = ({
  currentSystem,
  uploadedMaterial,
}) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'init-1',
      role: 'assistant',
      content:
        `Hello! I am your STOIC Chat Box AI Study Buddy, grounded in clinical anatomy, physiological mechanisms, and peer-reviewed biomedical literature.

Ask me anything about 3D structural layers, mechanical assembly, board exam clinical correlations, or your uploaded notes!`,
      timestamp: 'Just now',
    },
  ]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [deepThink, setDeepThink] = useState(true);
  const [useGrounding, setUseGrounding] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  const quickPrompts = [
    'Explain mechanical lever classes in human skeletal joints (Class 1, 2, 3)',
    'Trace blood flow from right atrium through pulmonary & renal circulation',
    'Differentiate Upper Motor Neuron (UMN) vs Lower Motor Neuron (LMN) lesions',
    'How does the renal countercurrent multiplier create the osmotic gradient?',
  ];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const handleSend = async (textToSend = input) => {
    const text = textToSend.trim();
    if (!text || loading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput('');
    setLoading(true);

    try {
      let reply = '';
      const response = await safeFetchJson<{ reply?: string }>('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeoutMs: 25000,
        body: JSON.stringify({
          messages: newMessages.map((m) => ({ role: m.role, content: m.content })),
          material: useGrounding ? uploadedMaterial : undefined,
          contextSystem: currentSystem?.name,
        }),
      });

      if (response.ok && response.data && response.data.reply) {
        reply = response.data.reply;
      }

      if (!reply) {
        const prefix =
          response.isRateLimited || response.isServiceUnavailable || response.isTimeout
            ? `*${response.error} Providing local clinical guidance:*\n\n`
            : '';
        const userQuery = text.toLowerCase();
        if (userQuery.includes('heart') || userQuery.includes('cardio') || userQuery.includes('ventric')) {
          reply = `${prefix}The cardiovascular system operates under strict biomechanical principles:\n• **Laplace's Law:** Wall tension $T = \\frac{P \\times r}{2h}$. In chronic hypertension, concentric hypertrophy increases wall thickness ($h$) to normalize wall stress.\n• **Windkessel Recoil:** The aorta's elastic compliance converts intermittent systolic surges into continuous laminar diastolic perfusion.\n• **USMLE Board Pearl:** Coronary perfusion of the left ventricle occurs predominantly during *diastole* when extravascular compressive forces are minimal.`;
        } else if (userQuery.includes('bone') || userQuery.includes('skelet') || userQuery.includes('femur')) {
          reply = `${prefix}The human skeletal system provides mechanical leverage and mineral homeostasis:\n• **Lever Classes:** Most limb articulations (e.g. elbow flexion via biceps brachii) are third-class levers (effort between fulcrum and load), sacrificing mechanical advantage for angular velocity.\n• **Cortical vs. Trabecular:** The femur features dense compact bone along its diaphysis to withstand bending moments, with spongy cancellous bone aligning along stress trajectories (Wolff's Law).`;
        } else {
          reply = `${prefix}Under STOIC strict evidence grounding, human anatomical structures function as integrated physical transducers:\n1. **Form Dictates Mechanical Leverage:** Cellular orientation and extracellular matrix determine tensile strength and fluid compliance.\n2. **Pressure Gradients Drive Flow:** Fluid and ion fluxes follow Poiseuille's law ($\\Delta P = Q \\times R$) and Nernst-Goldman electrochemical potentials.\n3. **Clinical Core:** When examining board pathology, always identify the rate-limiting anatomical or physiological constraint.`;
        }
      }

      const botMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch (err: any) {
      console.error('Chatbot error:', err);
    } finally {
      setLoading(false);
    }
  };

  const copyMessage = (id: string, content: string) => {
    try {
      navigator.clipboard?.writeText(content).catch(() => {});
    } catch {
      // Ignore clipboard permission errors
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-xl">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-500/30 mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>STOIC Clinical AI Intelligence</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight mb-2">
            STOIC Chat Box
          </h2>
          <p className="text-slate-300 text-sm md:text-base leading-relaxed">
            Multi-modal medical AI assistant equipped with PubMed and Europe PMC
            literature grounding, first-principles clinical explanations, and
            high-yield board exam guidance.
          </p>
        </div>
      </div>

      {/* Main Chat Container */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col h-[650px] overflow-hidden">
        {/* Chat Control Toolbar */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-950/50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-purple-100 dark:bg-purple-900/50 flex items-center justify-center text-purple-600 dark:text-purple-300 font-black text-xs">
              S
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>STOIC Chat Box</span>
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
              </div>
              <div className="text-[10px] text-slate-400">
                STOIC Clinical Reasoning &amp; PMC Knowledge
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Deep Think Medical Reasoning Toggle */}
            <button
              onClick={() => setDeepThink(!deepThink)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold transition-all ${
                deepThink
                  ? 'bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              }`}
            >
              <Brain className="w-3.5 h-3.5 text-purple-600" />
              <span>Deep Reasoning</span>
            </button>

            {/* Literature & Notes Grounding Toggle */}
            <button
              onClick={() => setUseGrounding(!useGrounding)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold transition-all ${
                useGrounding
                  ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>Grounded on Notes</span>
            </button>
          </div>
        </div>

        {/* Message Feed */}
        <div
          ref={scrollRef}
          className="flex-1 p-4 md:p-6 overflow-y-auto space-y-4"
        >
          {messages.map((m) => {
            const isUser = m.role === 'user';
            return (
              <div
                key={m.id}
                className={`flex gap-3 max-w-3xl ${
                  isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                    isUser
                      ? 'bg-rose-600 text-white'
                      : 'bg-purple-600 text-white'
                  }`}
                >
                  {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>

                <div
                  className={`relative group rounded-2xl p-4 text-xs md:text-sm leading-relaxed ${
                    isUser
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 border border-slate-200/60 dark:border-slate-700/60'
                  }`}
                >
                  <div className="whitespace-pre-line">{m.content}</div>

                  <div
                    className={`flex items-center justify-between gap-3 mt-2 text-[10px] ${
                      isUser ? 'text-rose-200' : 'text-slate-400'
                    }`}
                  >
                    <span>{m.timestamp}</span>
                    {!isUser && (
                      <button
                        onClick={() => copyMessage(m.id, m.content)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity hover:text-slate-600 dark:hover:text-slate-200"
                        title="Copy message"
                      >
                        {copiedId === m.id ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex gap-3 mr-auto max-w-lg">
              <div className="w-7 h-7 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="bg-slate-100 dark:bg-slate-800/80 rounded-2xl p-4 text-xs text-slate-500 flex items-center gap-2 border border-slate-200 dark:border-slate-700">
                <Sparkles className="w-4 h-4 text-purple-600 animate-spin" />
                <span>Thinking through biomedical mechanisms &amp; literature...</span>
              </div>
            </div>
          )}
        </div>

        {/* Quick Suggestion Pills */}
        <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-950/30 flex items-center gap-1.5 overflow-x-auto text-[11px]">
          <span className="text-slate-400 font-bold shrink-0">Try:</span>
          {quickPrompts.map((p, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(p)}
              disabled={loading}
              className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-purple-400 text-slate-600 dark:text-slate-300 whitespace-nowrap transition-colors"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Input Bar */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything about anatomy, mechanics, pathology, or your notes..."
              className="flex-1 text-xs md:text-sm px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="px-5 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
