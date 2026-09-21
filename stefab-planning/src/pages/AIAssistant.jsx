import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, Send, User, Sparkles, ChevronRight, RefreshCw } from 'lucide-react';
import { PageHeader } from '../components/ui';
import { getMachines } from '../api/machines';
import { getInventoryOverview, getComponentInventory, getProductionRecommendations } from '../api/inventory';
import { getRegionalAnalytics, getSegmentAnalytics } from '../api/orders';
import { getForecastSummary } from '../api/forecast';
import { getDbRowCounts } from '../api/dashboard';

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

const cr = (v) => `₹${((v || 0) / 10000000).toFixed(1)} Cr`;
const fmt = (v) => Number(v || 0).toLocaleString('en-IN');

function suggestedPurchase(comp) {
  const safeDays = comp.lead_time_days * 1.5;
  const gapDays = Math.max(0, safeDays - comp.days_of_supply);
  return Math.max(0, Math.round(gapDays * comp.avg_daily_usage));
}

function getAIResponse(query, ctx) {
  const q = query.toLowerCase();
  const {
    machines = [], recommendations = [], inventory = [], components = [],
    regional = [], segments = [], forecast = [],
  } = ctx;

  const byModel = {};
  (machines || []).forEach(m => { byModel[m.model_code] = m; });

  if (q.includes('produce') || q.includes('production') || q.includes('next month')) {
    const inc = recommendations.filter(r => r.action === 'Increase Production');
    if (inc.length === 0) return 'Based on the live production recommendations, **no models currently need a production increase** — inventory coverage is adequate across the line.';
    const list = inc.map(r => `• **${r.machine_name}**: +${r.recommended_production} units (Priority: ${r.priority}, ${r.coverage_pct}% coverage vs ${r.forecast_demand} forecast demand)`).join('\n');
    const total = inc.reduce((s, r) => s + r.recommended_production, 0);
    const top = [...inc].sort((a, b) => (a.priority === 'Critical') - (b.priority === 'Critical') || b.recommended_production - a.recommended_production)[0];
    return `Based on live inventory and demand forecast, here are the **production recommendations for the next quarter**:\n\n${list}\n\nTotal recommended production: **${total.toLocaleString('en-IN')} units** across ${inc.length} model${inc.length > 1 ? 's' : ''}. The highest priority is **${top.machine_name}** (${top.priority}).`;
  }

  if (q.includes('stockout') || q.includes('risk') || q.includes('critical')) {
    const risky = inventory.filter(s => s.status === 'Critical' || s.status === 'Low');
    if (risky.length === 0) return `Good news — no machine models are currently at **stockout risk**. All ${inventory.length} active models have healthy coverage.`;
    return `I've identified **${risky.length} model${risky.length > 1 ? 's' : ''}** with stockout or low-stock risk from the live inventory table:\n\n${risky.map(s => `• **${s.machine_name}**: ${s.current_stock} units in stock (${s.coverage_pct}% coverage, status: ${s.status}) — lead time ${s.lead_time_days} days`).join('\n')}\n\nThe most critical: **${risky[0].machine_name}** at ${risky[0].coverage_pct}% coverage. Recommend starting production runs immediately to avoid stockouts against the ${risky[0].forecast_demand_q3}-unit quarterly forecast.`;
  }

  if (q.includes('region') || q.includes('demand') || q.includes('highest')) {
    if (regional.length === 0) return 'No regional data in the database yet — import order history to enable regional analysis.';
    const top = [...regional].sort((a, b) => b.revenue - a.revenue)[0];
    const breakdown = [...regional].sort((a, b) => b.weight - a.weight)
      .map(r => `• ${r.region}: ${Math.round(r.weight * 100)}% share · +${r.growth_pct}% growth · Top: ${r.top_segment}`).join('\n');
    return `**${top.region}** leads with **${cr(top.revenue)} revenue** (+${top.growth_pct}% YoY, top segment: ${top.top_segment}).\n\n**Regional Breakdown (24M):**\n${breakdown}\n\nTotal units ordered across all regions: **${fmt(regional.reduce((s, r) => s + r.total_units, 0))}**.`;
  }

  if (q.includes('inventory') || q.includes('order') || q.includes('component')) {
    const toOrder = components.filter(c => c.reorder_needed)
      .map(c => ({ ...c, suggested: suggestedPurchase(c) }))
      .filter(c => c.suggested > 0)
      .sort((a, b) => b.suggested * b.unit_cost - a.suggested * a.unit_cost);
    if (toOrder.length === 0) return `No components currently need reordering — every tracked component is at or above its safe-stock buffer.`;
    const totalValue = toOrder.reduce((s, c) => s + c.suggested * c.unit_cost, 0);
    const critical = toOrder.filter(c => c.status.toLowerCase().includes('critical'));
    return `Based on live component inventory, here are the **purchase recommendations**:\n\n**${critical.length ? 'Critical' : 'Priority'} Orders (place this week):**\n${toOrder.slice(0, 6).map(c => `• ${c.name} (${c.supplier}): ${c.suggested} ${c.unit} · ${cr(c.suggested * c.unit_cost)} · lead ${c.lead_time_days} days · ${c.days_of_supply}d of supply left`).join('\n')}\n\nTotal suggested purchase value: **${cr(totalValue)}**.`;
  }

  if (q.includes('q3') || q.includes('plan') || q.includes('quarter')) {
    if (forecast.length === 0 && recommendations.length === 0) return 'No persisted forecast or production data yet. Open the Demand Forecast page to run the Prophet models first.';
    const totalUnits = forecast.reduce((s, f) => s + f.forecast_total, 0);
    const revenue = forecast.reduce((s, f) => s + f.forecast_total * f.unit_price, 0);
    const inc = recommendations.filter(r => r.action === 'Increase Production');
    const maint = recommendations.filter(r => r.action === 'Maintain');
    const topModels = [...forecast].sort((a, b) => b.forecast_total - a.forecast_total).slice(0, 5)
      .map(f => `• ${f.machine_name}: ${fmt(f.forecast_total)} units over ${f.months?.[0]?.month || 'next 3 months'}–${f.months?.[f.months.length - 1]?.month || ''}`).join('\n');
    return `**Next-Quarter Production Plan (live forecast)**\n\n📊 **Forecast Volume:** ${fmt(totalUnits)} units across ${forecast.length} models\n💰 **Revenue Projection:** ${cr(revenue)}\n\n**Top Models by Volume:**\n${topModels}\n\n**Production Actions:**\n• Ramp up: ${inc.length} model${inc.length === 1 ? '' : 's'} (${inc.map(r => r.machine_code).join(', ') || 'none'})\n• Maintain: ${maint.length} model${maint.length === 1 ? '' : 's'}${maint.length ? ` (${maint.map(r => r.machine_code).join(', ')})` : ''}\n\nStart the highest-priority ramp-ups first to protect delivery against the forecast.`;
  }

  if (q.includes('axs15') || q.includes('washer') || q.includes('forecast for')) {
    let target = machines.find(m => m.model_code === 'AXS15') || machines.find(m => m.name && m.name.toLowerCase().includes('washer'));
    if (q.includes('forecast for')) {
      const words = q.replace('what is the forecast for', '').replace('forecast for', '').trim().toUpperCase().split(/\s+/)[0];
      const found = machines.find(m => m.model_code === words || (m.name || '').toUpperCase().includes(words));
      if (found) target = found;
    }
    if (!target) return `I couldn't find that machine in the database. Available models: ${machines.map(m => m.model_code).join(', ')}.`;
    const inv = inventory.find(i => i.machine_code === target.model_code);
    const fc = forecast.find(f => f.machine_code === target.model_code);
    const lines = [`**${target.name} — Live Forecast Report**`];
    if (fc) {
      lines.push(`\n📈 **Next-Quarter Forecast:** ${fc.months.map(m => `${m.month}: ${m.predicted_qty} units`).join(' · ')}`);
      lines.push(`🎯 **Forecast Confidence:** ${fc.confidence_pct}% (${fc.model_used})`);
    } else {
      lines.push(`\n📈 No persisted forecast yet — select this model on the Demand Forecast page to run the Prophet model.`);
    }
    if (inv) {
      lines.push(`\n**Current Status:**\n• Stock: ${inv.current_stock} units | In Production: ${inv.in_production} units\n• Coverage: ${inv.coverage_pct}% · Status: ${inv.status}`);
    }
    lines.push(`\n**Unit Economics:**\n• Price: ₹${fmt(target.unit_price)}\n• Production Cost: ₹${fmt(target.production_cost)}\n• Gross Margin: ${Math.round(((target.unit_price - target.production_cost) / target.unit_price) * 100)}%`);
    return lines.join('\n');
  }

  if (q.includes('segment') || q.includes('customer') || q.includes('growing')) {
    if (segments.length === 0) return 'No customer segment data yet — import order history to enable this analysis.';
    const sorted = [...segments].sort((a, b) => b.growth_pct - a.growth_pct);
    const top = sorted[0];
    const total = segments.reduce((s, x) => s + x.total_units, 0);
    const list = sorted.map(s => `• ${s.name}: +${s.growth_pct}% YoY · ${cr(s.revenue)} revenue · ${Math.round((s.total_units / total) * 100)}% of units`).join('\n');
    return `**Customer Segment Growth Analysis (24M)**\n\n🏆 **${top.name}: +${top.growth_pct}% YoY** — fastest-growing segment (${Math.round((top.total_units / total) * 100)}% of all units, ${cr(top.revenue)})\n\n**All Segments:**\n${list}\n\n**Recommendation:** Focus next-quarter sales on the fastest-growing segment — it offers the best demand momentum for the forecast.`;
  }

  if (q.includes('cost') || q.includes('saving') || q.includes('savings')) {
    const revenue = regional.reduce((s, r) => s + r.revenue, 0);
    if (revenue === 0) return 'No order revenue in the database yet — import order history to estimate savings.';
    const savings = revenue * 0.1;
    const risky = inventory.filter(s => s.status === 'Critical').length;
    const over = inventory.filter(s => s.status === 'Healthy' && s.coverage_pct > 120).length;
    return `**Cost Savings Opportunities — live analysis**\n\n💰 **Realised Revenue (24M):** ${cr(revenue)}\n💡 **Estimated Planning Savings (≈10%):** ${cr(savings)}\n\nWhere the savings come from:\n1. **Reduced overproduction** — ${over} model${over === 1 ? ' is' : 's are'} overstocked above 120% coverage\n2. **Stockout avoidance** — ${risky} critical model${risky === 1 ? '' : 's'} at <50% coverage tie up expedite costs\n3. **Better demand alignment** — Prophet forecast vs realised orders\n\nRevisit bulk procurement and supplier terms next to lock in material-level discounts.`;
  }

  const totalUnits = forecast.reduce((s, f) => s + f.forecast_total, 0);
  const inc = recommendations.filter(r => r.action === 'Increase Production').length;
  const maint = recommendations.filter(r => r.action === 'Maintain').length;
  const critical = inventory.filter(s => s.status === 'Critical').length;
  const low = inventory.filter(s => s.status === 'Low').length;
  return `I've analyzed your query against the **live database**. Here's the current state:\n\n**Summary for: "${query}"**\n\n• **Forecast Volume:** ${forecast.length ? `${fmt(totalUnits)} units over the next 3 months across ${forecast.length} models` : 'no persisted forecasts yet'}\n• **Production Status:** ${inc} model${inc === 1 ? '' : 's'} to ramp up, ${maint} to maintain\n• **Inventory Health:** ${critical} critical, ${low} low-stock alerts\n• **Orders in DB:** ${fmt(ctx.orderCount)}\n\nTry asking about a specific machine model, region, segment, or component for a deeper answer.`;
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
  const [ctx, setCtx] = useState(null);
  const [messages, setMessages] = useState([
    {
      id: 1,
      role: 'ai',
      content: `Hello! I'm the **Stefab AI Planning Assistant**, powered by the Prophet forecasting engine.\n\nI have **live access** to:\n• Machine models and order history\n• Demand forecasts and production recommendations\n• Current inventory and component stock levels\n• Regional and customer segment analytics\n\nHow can I help you optimize production and demand planning today?`,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    }
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  // Load the live planning data the assistant reasons over
  useEffect(() => {
    (async () => {
      try {
        const [machinesRes, recs, inv, comps, regional, segments, forecast, counts] = await Promise.all([
          getMachines({ per_page: 50 }),
          getProductionRecommendations().catch(() => []),
          getInventoryOverview().catch(() => []),
          getComponentInventory().catch(() => []),
          getRegionalAnalytics(24).catch(() => []),
          getSegmentAnalytics(24).catch(() => []),
          getForecastSummary().catch(() => []),
          getDbRowCounts().catch(() => null),
        ]);
        setCtx({
          machines: machinesRes.items || [],
          recommendations: recs || [],
          inventory: inv || [],
          components: comps || [],
          regional: regional || [],
          segments: segments || [],
          forecast: forecast || [],
          orderCount: counts?.row_counts?.orders || 0,
        });
      } catch (e) {
        // Non-fatal: assistant answers with whatever loaded
      }
    })();
  }, []);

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

    // Small delay for a natural feel while the snapshot is already in memory
    await new Promise(r => setTimeout(r, 400 + Math.random() * 400));
    setIsTyping(false);

    const response = ctx ? getAIResponse(userMsg, ctx) : 'Still loading live data — please try again in a moment.';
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
      content: `Chat cleared. I'm answering from **live database data** — how can I help you with demand and production planning?`,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    }]);
  };

  const accuracy = ctx?.forecast?.length
    ? `${Math.round(ctx.forecast.reduce((s, f) => s + f.confidence_pct, 0) / ctx.forecast.length)}%`
    : '—';
  const lastTrained = ctx?.forecast?.length
    ? new Date(Math.max(...ctx.forecast.map(f => new Date(f.generated_at).getTime()))).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : '—';

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      <PageHeader
        title="AI Planning Assistant"
        subtitle="Conversational AI with live access to the planning database"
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
              Answers are generated from live database data (orders, inventory, forecasts)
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
              <div className={`w-2 h-2 rounded-full ${ctx ? 'bg-emerald-500 pulse-dot' : 'bg-amber-400 pulse-dot'}`} />
              <p className="text-xs font-bold text-navy-900">AI Engine Status</p>
            </div>
            <div className="space-y-2 text-xs">
              {[
                { label: 'Model', value: 'Prophet v2' },
                { label: 'Avg Confidence', value: accuracy },
                { label: 'Orders in DB', value: fmt(ctx?.orderCount) },
                { label: 'Machines', value: `${ctx?.machines?.length || 0} models` },
                { label: 'Last Forecast', value: lastTrained },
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