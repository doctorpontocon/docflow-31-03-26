'use client';
import { useEffect, useState } from 'react';
import api from '../../lib/api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, PieChart, Pie, Cell, Legend, LineChart, Line } from 'recharts';

interface KPIs {
  total_budgets: number;
  won_budgets: number;
  lost_budgets: number;
  conversion_rate: number;
  total_revenue: number;
  lost_revenue: number;
  avg_ticket: number;
  avg_negotiation_days: number;
}

interface LeadSource {
  origem: string;
  total: number;
}

interface TrendPoint {
  periodo: string;
  receita: number;
  receita_perdida: number;
  fechados: number;
  perdidos: number;
  conversao: number;
}

interface OverdueLead {
  id: number;
  patient_name: string;
  procedure_name: string;
}

const COLORS = ['#22c55e', '#ef4444', '#f59e0b', '#3b82f6'];
const LEAD_COLORS = ['#3b82f6', '#8b5cf6', '#f59e0b', '#10b981', '#ef4444', '#6b7280'];

export default function KPIsPage() {
  const [kpis, setKpis]             = useState<KPIs | null>(null);
  const [leadSources, setLeadSources] = useState<LeadSource[]>([]);
  const [days, setDays]             = useState(30);
  const [loading, setLoading]       = useState(true);
  const [trend, setTrend]           = useState<TrendPoint[]>([]);
  const [trendLines, setTrendLines] = useState({ receita: true, receita_perdida: true, conversao: true });
  const [overdueLeads, setOverdueLeads] = useState<OverdueLead[]>([]);
  const [lostReasons, setLostReasons] = useState<{ motivo: string; total: number }[]>([]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get(`/kpis/metrics?days=${days}`),
      api.get(`/kpis/lead-sources?days=${days}`),
      api.get('/kpis/trend'),
      api.get(`/kpis/lost-reasons?days=${days}`).catch(() => ({ data: [] })),
    ])
      .then(([r1, r2, r3, r4]) => {
        setKpis(r1.data);
        setLeadSources(r2.data);
        setTrend(r3.data);
        setLostReasons(r4.data || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));

    // Buscar leads com SLA expirado
    api.get('/budgets/?skip=0&limit=200').then(r => {
      const now = Date.now();
      const overdue = (r.data || []).filter((b: any) => {
        if (!b.stage_entered_at || !b.card_sla_hours || b.card_sla_hours > 99999 || b.is_archived) return false;
        const ea = b.stage_entered_at.endsWith('Z') || b.stage_entered_at.includes('+') ? b.stage_entered_at : b.stage_entered_at + 'Z';
        return now > new Date(ea).getTime() + b.card_sla_hours * 60 * 1000;
      }).map((b: any) => ({ id: b.id, patient_name: b.patient_name, procedure_name: b.procedure_name }));
      setOverdueLeads(overdue);
    }).catch(() => {});
  }, [days]);

  if (loading || !kpis) return <div className="p-8 text-center">Carregando KPIs...</div>;

  const barData = [
    { name: 'Total',      valor: kpis.total_budgets },
    { name: 'Fechados',   valor: kpis.won_budgets   },
    { name: 'Perdidos',   valor: kpis.lost_budgets  },
  ];

  const pieData = [
    { name: 'Ganhos',   value: kpis.won_budgets   },
    { name: 'Perdidos', value: kpis.lost_budgets  },
    { name: 'Abertos',  value: kpis.total_budgets - kpis.won_budgets - kpis.lost_budgets },
  ];

  const cards = [
    { label: 'Total Orçamentos', value: kpis.total_budgets,                             color: 'text-gray-800' },
    { label: 'Fechados (Won)',   value: kpis.won_budgets,                               color: 'text-green-600' },
    { label: 'Perdidos',         value: kpis.lost_budgets,                              color: 'text-red-600'   },
    { label: 'Conversão',        value: `${kpis.conversion_rate.toFixed(1)}%`,          color: 'text-blue-600'  },
    { label: 'Receita',          value: `R$ ${kpis.total_revenue.toLocaleString('pt-BR')}`, color: 'text-green-600' },
    { label: 'Receita Perdida',  value: `R$ ${kpis.lost_revenue.toLocaleString('pt-BR')}`, color: 'text-red-600'   },
    { label: 'Ticket Médio',     value: `R$ ${kpis.avg_ticket.toLocaleString('pt-BR')}`,   color: 'text-gray-800'  },
    { label: 'Tempo Médio (dias)', value: kpis.avg_negotiation_days?.toFixed(1) || '0',     color: 'text-indigo-600' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-medium text-slate-700">KPIs — Indicadores de Performance</h1>
        <select
          value={days}
          onChange={e => setDays(Number(e.target.value))}
          className="border rounded p-2 text-sm"
        >
          <option value={7}>Últimos 7 dias</option>
          <option value={30}>Últimos 30 dias</option>
          <option value={90}>Últimos 90 dias</option>
          <option value={365}>Último ano</option>
        </select>
      </div>

      {/* Alerta de leads esfriando */}
      {overdueLeads.length > 0 && (
        <div className="bg-orange-50 border border-orange-300 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-lg">🔥</span>
            <p className="text-sm font-semibold text-orange-800">
              {overdueLeads.length} lead{overdueLeads.length > 1 ? 's' : ''} esfriando — SLA expirado!
            </p>
          </div>
          <div className="space-y-1">
            {overdueLeads.slice(0, 5).map(lead => (
              <p key={lead.id} className="text-xs text-orange-700">
                • <strong>{lead.patient_name}</strong> — {lead.procedure_name || 'Sem procedimento'}. Sugestão: entre em contato agora!
              </p>
            ))}
            {overdueLeads.length > 5 && (
              <p className="text-xs text-orange-500">...e mais {overdueLeads.length - 5} leads atrasados.</p>
            )}
          </div>
        </div>
      )}

      {/* Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map(c => (
          <div key={c.label} className="bg-white rounded-lg shadow p-5">
            <p className="text-xs text-gray-500 uppercase tracking-wide">{c.label}</p>
            <p className={`text-2xl font-bold mt-1 ${c.color}`}>{c.value}</p>
          </div>
        ))}
      </div>

      {/* Gráfico de Tendência 30/60/90 dias */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="font-semibold">Evolução de Resultados — 90 dias</h2>
            <p className="text-xs text-gray-400 mt-0.5">Comparativo por janela de 30 dias</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            {([
              { key: 'receita',          label: 'Receita',        color: 'bg-green-500' },
              { key: 'receita_perdida',  label: 'Rec. Perdida',   color: 'bg-red-500'   },
              { key: 'conversao',        label: 'Conversão',      color: 'bg-blue-500'  },
            ] as { key: keyof typeof trendLines; label: string; color: string }[]).map(({ key, label, color }) => (
              <button
                key={key}
                onClick={() => setTrendLines(prev => ({ ...prev, [key]: !prev[key] }))}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-all ${
                  trendLines[key]
                    ? 'text-white border-transparent ' + color
                    : 'bg-white text-gray-400 border-gray-200 line-through'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${trendLines[key] ? 'bg-white' : 'bg-gray-300'}`} />
                {label}
              </button>
            ))}
          </div>
        </div>
        {trend.length === 0 ? (
          <div className="flex items-center justify-center h-[280px] text-sm text-gray-400">Sem dados suficientes para o período</div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={trend} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="periodo" tick={{ fontSize: 12 }} />
              <YAxis
                yAxisId="left"
                tickFormatter={(v: number) => v >= 1000 ? `R$${(v / 1000).toFixed(0)}k` : `R$${v}`}
                tick={{ fontSize: 11 }}
              />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} unit="%" />
              <Tooltip
                formatter={(value: number, name: string) => {
                  if (name === 'Receita' || name === 'Rec. Perdida') {
                    return [`R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, name];
                  }
                  if (name === 'Conversão') return [`${value}%`, name];
                  return [value, name];
                }}
              />
              <Legend />
              {trendLines.receita && (
                <Line yAxisId="left"  type="monotone" dataKey="receita"         name="Receita"      stroke="#22c55e" strokeWidth={2.5} dot={{ r: 5 }} activeDot={{ r: 7 }} />
              )}
              {trendLines.receita_perdida && (
                <Line yAxisId="left"  type="monotone" dataKey="receita_perdida" name="Rec. Perdida" stroke="#ef4444" strokeWidth={2.5} dot={{ r: 5 }} activeDot={{ r: 7 }} />
              )}
              {trendLines.conversao && (
                <Line yAxisId="right" type="monotone" dataKey="conversao"       name="Conversão"    stroke="#3b82f6" strokeWidth={2}   dot={{ r: 4 }} strokeDasharray="5 3" />
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="font-semibold mb-4">Orçamentos por Status</h2>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={barData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="valor" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="font-semibold mb-4">Origem do Paciente</h2>
          {leadSources.length === 0 ? (
            <div className="flex items-center justify-center h-[250px] text-sm text-gray-400">
              Nenhum dado de origem no período
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={leadSources} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" tick={{ fontSize: 12 }} allowDecimals={false} />
                <YAxis type="category" dataKey="origem" tick={{ fontSize: 12 }} width={100} />
                <Tooltip formatter={(v: number) => [`${v} paciente(s)`, 'Total']} />
                <Bar dataKey="total" radius={[0, 4, 4, 0]}>
                  {leadSources.map((_, idx) => (
                    <Cell key={idx} fill={LEAD_COLORS[idx % LEAD_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="font-semibold mb-4">Distribuição</h2>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie data={pieData} cx="50%" cy="50%" outerRadius={80} dataKey="value" label>
                {pieData.map((_, idx) => <Cell key={idx} fill={COLORS[idx % COLORS.length]} />)}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="font-semibold mb-4">Motivos de Não-Fechamento</h2>
          {lostReasons.length === 0 ? (
            <div className="flex items-center justify-center h-[250px] text-sm text-gray-400">
              Nenhum orçamento perdido no período
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={lostReasons} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" tick={{ fontSize: 12 }} allowDecimals={false} />
                <YAxis type="category" dataKey="motivo" tick={{ fontSize: 12 }} width={120} />
                <Tooltip formatter={(v: number) => [`${v} orçamento(s)`, 'Total']} />
                <Bar dataKey="total" radius={[0, 4, 4, 0]}>
                  {lostReasons.map((_, idx) => (
                    <Cell key={idx} fill={['#ef4444', '#f97316', '#eab308', '#6b7280', '#8b5cf6', '#3b82f6'][idx % 6]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* KPIs de Metas */}
      {(() => {
        let metasData: any[] = [];
        try { metasData = JSON.parse(localStorage.getItem('docflow_metas') || '[]'); } catch {}
        const totalMetas = metasData.length;
        const metasAtingidas = metasData.filter((m: any) => m.target_value > 0 && m.current_value >= m.target_value).length;
        const taxaAtingimento = totalMetas > 0 ? ((metasAtingidas / totalMetas) * 100).toFixed(1) : '0';

        return totalMetas > 0 ? (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="font-semibold mb-4">Metas — Progresso</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                <p className="text-xs text-slate-500 uppercase">Total de Metas</p>
                <p className="text-2xl font-bold text-slate-800">{totalMetas}</p>
              </div>
              <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-200">
                <p className="text-xs text-emerald-600 uppercase">Metas Atingidas</p>
                <p className="text-2xl font-bold text-emerald-600">{metasAtingidas}</p>
              </div>
              <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
                <p className="text-xs text-blue-600 uppercase">Taxa de Atingimento</p>
                <p className="text-2xl font-bold text-blue-600">{taxaAtingimento}%</p>
              </div>
            </div>
          </div>
        ) : null;
      })()}


    </div>
  );
}
