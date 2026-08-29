import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, Send, User, Sparkles, ChevronRight, RefreshCw } from 'lucide-react';
import { PageHeader } from '../components/ui';
import { MACHINES, forecastData, inventoryStatus, aiInsights, productionRecommendations } from '../data/mockData';

const SUGGESTED_PROMPTS = [
  'What should we produce next month?',
  'Which models are at stockout risk?',
  'Which region has highest demand?',
  'What inventory should we order?',
  'Show me the production plan for Q3.',
  'What is the forecast for AXS15?',
  'Which customer segment is growing fastest?',
  'What are the biggest cost saving opportunities?',
];

function getAIResponse(query) {
  const q = query.toLowerCase();

  if (q.includes('produce') || q.includes('production') || q.includes('next month')) {
    const critical = productionRecommendations.filter(r => r.action === 'Increase Production');
    const list = critical.map(r => `• **${MACHINES.find(m => m.id === r.machineId)?.name}**: +${r.recommendedProduction} units (Priority: ${r.priority})`).join('\n');
    return `Based on my analysis of current inventory and Q3 demand forecast, here are the production recommendations for August 2026:\n\n${list}\n\n**Key Drivers:**\n• Hospital sector expansion in South India\n• Hotel group bulk procurement for H2\n• Commercial laundry market recovery post-monsoon\n\nTotal recommended production: **${critical.reduce((s, r) => s + r.recommendedProduction, 0)} units** across ${critical.length} models. The highest priority is **AXE20 Washer Extractor** with stockout risk in 4 weeks.`;
  }

  if (q.includes('stockout') || q.includes('risk') || q.includes('critical')) {
    const critical = inventoryStatus.filter(s => s.status === 'Critical' || s.status === 'Low');
    return `I've identified **${critical.length} models** with stockout or low stock risk:\n\n${critical.map(s => {
      const m = MACHINES.find(m => m.id === s.machineId);
      return `• **${m?.name}**: ${s.currentStock} units in stock (Status: ${s.status}) — Lead time: ${s.leadTime} days`;
    }).join('\n')}\n\n**Most Critical: D80 Industrial Dryer** — Only 5 units in stock with 22-day lead time and 50-unit Q3 forecast. Recommend immediate production start.\n\n**Action Required:** Issue production orders for D80 and AXE20 before August 3, 2026 to avoid stockout risk by September.`;
  }

  if (q.includes('region') || q.includes('demand') || q.includes('highest')) {
    return `**South India** is the highest-demand region with **32% of total orders** and **+18% YoY growth** — the strongest growth rate across all regions.\n\n**Regional Breakdown (24M totals):**\n• 🔵 South India: 32% share · +18% growth · Top: Hospitals\n• 🟠 North India: 28% share · +12% growth · Top: Hotels\n• 🔴 West India: 18% share · +14% growth · Top: Industrial\n• 🟣 East India: 15% share · +8% growth · Top: Commercial Laundries\n• 🟢 Export: 7% share · +22% growth · Top: Textile\n\n**Key Insight:** The hospital procurement cycle in South India (AIIMS, Apollo, Manipal network expansions) is the primary driver of Washer Extractor demand. Recommend dedicating 40% of AXS15 & AXE20 production for South India allocation.`;
  }

  if (q.includes('inventory') || q.includes('order') || q.includes('component')) {
    return `Based on the Q3 production plan and current component inventory, here are the **immediate purchase recommendations:**\n\n**Critical Orders (Order this week):**\n• ⚡ Electric Motors (Siemens India): 87 units · ₹33.6L · Lead: 14 days\n• 🔩 Steel Sheets (SAIL/Tata): 38.5 tons · ₹32.7L · Lead: 7 days\n• 📟 VFDs (ABB India): 42 units · ₹20.9L · Lead: 12 days\n\n**Standard Orders:**\n• Bearings (SKF India): 430 units · ₹19.8L · Lead: 5 days\n• Electrical Panels (Schneider): 56 units · ₹6.7L · Lead: 10 days\n• Solenoid Valves (Parker): 145 units · ₹9.9L · Lead: 6 days\n\n**Total Purchase Value: ₹1.24 Cr**\n\nConsolidating the steel order across all models could qualify for 6.2% bulk discount, saving approximately ₹4.8L.`;
  }

  if (q.includes('q3') || q.includes('plan') || q.includes('quarter')) {
    const total = forecastData.slice(0, 3).reduce((s, d) => s + d.total, 0);
    return `**Q3 FY 2026-27 Production Plan Summary (Aug–Oct 2026)**\n\n📊 **Forecast:** ${total} total units across all models\n💰 **Revenue Projection:** ₹12.84 Cr\n🎯 **Production Efficiency Target:** 87.4%\n\n**Top Models by Volume:**\n${forecastData[0] && MACHINES.slice(0, 5).map(m => `• ${m.name}: ${forecastData.slice(0, 3).reduce((s, d) => s + d[m.id], 0)} units`).join('\n')}\n\n**Key Milestones:**\n• Aug 3: Start AXS15, AXE20, D80 production runs\n• Aug 5: Begin FI180 & TW300 (long lead items)\n• Aug 24: First delivery batch — D50, HX25, FP10\n• Sep 9: FI180 completion for hospital orders\n• Oct 2: TW300 completion for textile mill delivery\n\nAll timelines are achievable with current component inventory, provided purchase orders are placed by August 3.`;
  }

  if (q.includes('axs15') || q.includes('washer')) {
    const machine = MACHINES.find(m => m.id === 'AXS15');
    const forecast3M = forecastData.slice(0, 3).map(d => d.AXS15);
    return `**AXS15 Washer Extractor — AI Forecast Report**\n\n📈 **3-Month Forecast:**\n• August 2026: ${forecast3M[0]} units\n• September 2026: ${forecast3M[1]} units\n• October 2026: ${forecast3M[2]} units\n\n🎯 **Forecast Confidence:** 91% (Prophet Model)\n\n**Demand Drivers:**\n• Hospital sector growth +22% YoY\n• AIIMS network procurement (3 units confirmed)\n• South India hotel expansion adding 4-6 units/month\n\n**Current Status:**\n• Stock: 12 units | In Production: 15 units\n• Recommended Production: +35 units\n• Status: 🟡 Action Required — ramp production\n\n**Unit Economics:**\n• Price: ₹${machine?.unitPrice.toLocaleString('en-IN')}\n• Production Cost: ₹${machine?.productionCost.toLocaleString('en-IN')}\n• Gross Margin: ${Math.round(((machine?.unitPrice - machine?.productionCost) / machine?.unitPrice) * 100)}%`;
  }

  if (q.includes('segment') || q.includes('customer') || q.includes('growing')) {
    return `**Customer Segment Growth Analysis (24M)**\n\n🏥 **Hospitals: +22% YoY** — Fastest growing segment (28% share)\nKey driver: Government hospital modernization programs, private hospital chains (Apollo, Fortis, Manipal)\n\n🏨 **Hotels: +14% YoY** — Second fastest (22% share)\nKey driver: Post-COVID hospitality recovery, new hotel openings in South & North India\n\n🔬 **Export: +22% YoY** — Highest growth rate (7% share, but rising)\nKey driver: Middle East and Southeast Asia market entry\n\n🧵 **Textile: +12% YoY** — Steady growth (10% share)\nKey driver: Apparel export industry expansion\n\n**Recommendation:** Focus Q3 sales efforts on Hospital segment — it has the highest per-unit value (₹2.9L avg) and fastest growth. Target procurement managers at Tier-2 city government hospitals where Stefab has competitive advantage on price and service.`;
  }

  if (q.includes('cost') || q.includes('saving') || q.includes('savings')) {
    return `**Cost Savings Opportunities — AI Analysis**\n\n💰 **Total Identified Savings: ₹72L (Q3 FY 2026-27)**\n\n1. **Bulk Steel Procurement — ₹48L**\n   Consolidate Q3 steel requirements (92T) for 6.2% bulk discount from SAIL\n\n2. **Reduced Overproduction — ₹14L**\n   Better demand alignment reduces excess inventory holding costs\n\n3. **Optimized Supplier Terms — ₹7.5L**\n   Renegotiate payment terms with SKF (bearings) for 2.5% early payment discount\n\n4. **Production Scheduling — ₹2.5L**\n   Batch similar models to reduce machine changeover time by 18%\n\n**Compared to Last Quarter:**\n• Savings increased by 22.5% (from ₹58.8L to ₹72L)\n• Primary gain: D80 production optimization reduced waste by 8%\n\n**Next Action:** Approve bulk steel PO of ₹32.7L to lock in current pricing before September price revision.`;
  }

  return `I've analyzed your query against the current demand forecast, inventory levels, and production plan data.\n\n**Summary for: "${query}"**\n\nBased on our AI model (Prophet, 94.2% accuracy), here are the key findings relevant to your question:\n\n• **Demand Outlook:** Q3 forecast shows ${forecastData.slice(0, 3).reduce((s, d) => s + d.total, 0)} units total across all models, up from 352 units in Q2\n• **Production Status:** ${productionRecommendations.filter(r => r.action === 'Increase Production').length} models need increased production, ${productionRecommendations.filter(r => r.action === 'Maintain').length} to maintain\n• **Inventory Health:** ${inventoryStatus.filter(s => s.status === 'Critical').length} critical, ${inventoryStatus.filter(s => s.status === 'Low').length} low stock alerts\n• **Key Risk:** D80 and AXE20 stockout risk within 4 weeks without immediate action\n\nWould you like me to provide more specific analysis? Try asking about a specific machine model, region, or component.`;
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-4 py-3">
      {[0, 0.2, 0.4].map((delay, i) => (
        <motion.div
          key={i}
          className="w-2 h-2 rounded-full bg-gray-400"
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 0.6, delay, repeat: Infinity }}
        />
      ))}
    </div>
  );
}

function MessageBubble({ msg }) {
  const isAI = msg.role === 'ai';
  const lines = msg.content.split('\n');

  const renderLine = (line, i) => {
    if (line.startsWith('**') && line.endsWith('**') && !line.slice(2, -2).includes('**')) {
      return <p key={i} className="font-bold text-gray-900 mt-2 first:mt-0">{line.slice(2, -2)}</p>;
    }
    // Parse inline bold
    const parts = line.split(/\*\*(.*?)\*\*/g);
    if (parts.length > 1) {
      return (
        <p key={i} className={line.startsWith('•') ? 'mt-1' : ''}>
          {parts.map((part, j) =>
            j % 2 === 1 ? <strong key={j}>{part}</strong> : part
          )}
        </p>
      );
    }
    if (!line) return <br key={i} />;
    return <p key={i} className={line.startsWith('•') ? 'mt-0.5' : ''}>{line}</p>;
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex gap-3 ${isAI ? 'justify-start' : 'justify-end'}`}
    >
      {isAI && (
        <div className="w-8 h-8 gradient-navy rounded-xl flex items-center justify-center flex-shrink-0 mt-1">
          <Bot size={16} className="text-white" />
        </div>
      )}
      <div className={isAI ? 'chat-bubble-ai max-w-[85%]' : 'chat-bubble-user'}>
        {isAI ? (
          <div className="text-sm text-gray-700 leading-relaxed space-y-0.5">
            {lines.map((line, i) => renderLine(line, i))}
          </div>
        ) : (
          <p className="text-sm">{msg.content}</p>
        )}
        <p className={`text-xs mt-2 ${isAI ? 'text-gray-400' : 'text-white/60'}`}>{msg.time}</p>
      </div>
      {!isAI && (
        <div className="w-8 h-8 gradient-navy rounded-xl flex items-center justify-center flex-shrink-0 mt-1">
          <User size={16} className="text-white" />
        </div>
      )}
    </motion.div>
  );
}

export default function AIAssistant() {
  const [messages, setMessages] = useState([
    {
      id: 1,
      role: 'ai',
      content: `Hello! I'm the **Stefab AI Planning Assistant**, powered by Prophet forecasting engine.\n\nI have access to:\n• 24 months of historical sales data\n• Q3 demand forecasts for all 10 machine models\n• Current inventory and production status\n• Regional and customer segment analytics\n• Component inventory and supplier data\n\nHow can I help you optimize production and demand planning today?`,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    }
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const sendMessage = async (text) => {
    const userMsg = text || input.trim();
    if (!userMsg) return;
    setInput('');

    const now = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    setMessages(prev => [...prev, { id: Date.now(), role: 'user', content: userMsg, time: now }]);
    setIsTyping(true);

    await new Promise(r => setTimeout(r, 1200 + Math.random() * 800));
    setIsTyping(false);

    const response = getAIResponse(userMsg);
    setMessages(prev => [...prev, {
      id: Date.now() + 1,
      role: 'ai',
      content: response,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    }]);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const clearChat = () => {
    setMessages([{
      id: 1,
      role: 'ai',
      content: `Chat cleared. How can I help you with demand and production planning?`,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    }]);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      <PageHeader
        title="AI Planning Assistant"
        subtitle="Conversational AI powered by Prophet forecasting engine with access to all planning data"
        icon={Bot}
        actions={
          <button onClick={clearChat} className="btn-secondary text-xs">
            <RefreshCw size={14} />
            Clear Chat
          </button>
        }
      />

      <div className="flex-1 flex gap-5 min-h-0">
        {/* Chat Window */}
        <div className="flex-1 card flex flex-col min-h-0">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map(msg => (
              <MessageBubble key={msg.id} msg={msg} />
            ))}
            {isTyping && (
              <div className="flex gap-3">
                <div className="w-8 h-8 gradient-navy rounded-xl flex items-center justify-center flex-shrink-0">
                  <Bot size={16} className="text-white" />
                </div>
                <div className="bg-white border border-gray-100 shadow-sm rounded-2xl rounded-tl-none">
                  <TypingIndicator />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="border-t border-gray-100 p-4">
            <div className="flex gap-3">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about production planning, demand forecast, inventory..."
                className="flex-1 text-sm border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-navy-900/20 focus:border-navy-300 transition-all bg-gray-50 placeholder:text-gray-400"
              />
              <button
                onClick={() => sendMessage()}
                disabled={!input.trim()}
                className={`px-4 py-3 rounded-xl font-medium text-sm transition-all duration-200 flex items-center gap-2 ${
                  input.trim()
                    ? 'gradient-navy text-white shadow-sm hover:shadow-md hover:-translate-y-0.5'
                    : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                }`}
              >
                <Send size={16} />
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-2 text-center">
              AI responses are generated from mock forecast data for demonstration purposes
            </p>
          </div>
        </div>

        {/* Right Panel: Suggested Prompts */}
        <div className="w-72 flex-shrink-0 flex flex-col gap-4">
          <div className="card p-4">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles size={15} className="text-teal-500" />
              <p className="text-sm font-bold text-gray-900">Suggested Questions</p>
            </div>
            <div className="space-y-2">
              {SUGGESTED_PROMPTS.map((prompt, i) => (
                <motion.button
                  key={i}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => sendMessage(prompt)}
                  className="w-full text-left text-sm text-gray-600 p-2.5 rounded-lg hover:bg-navy-50 hover:text-navy-900 border border-transparent hover:border-navy-100 transition-all duration-150 flex items-center gap-2"
                >
                  <ChevronRight size={13} className="text-teal-500 flex-shrink-0" />
                  {prompt}
                </motion.button>
              ))}
            </div>
          </div>

          {/* AI Status Card */}
          <div className="card p-4 bg-gradient-to-br from-navy-50 to-teal-50 border border-navy-100">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-2 h-2 rounded-full bg-emerald-500 pulse-dot" />
              <p className="text-xs font-bold text-navy-900">AI Engine Status</p>
            </div>
            <div className="space-y-2 text-xs">
              {[
                { label: 'Model', value: 'Prophet v2' },
                { label: 'Accuracy', value: '94.2%' },
                { label: 'Data Points', value: '4,320+' },
                { label: 'Last Trained', value: 'Aug 1, 2026' },
                { label: 'Models', value: '10 machines' },
              ].map(item => (
                <div key={item.label} className="flex justify-between">
                  <span className="text-gray-500">{item.label}</span>
                  <span className="font-semibold text-gray-900">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
