"use client";
import { useEffect, useMemo, useState } from 'react';
import api from '../../lib/api';

interface Summary {
  total_leads: number;
  leads_period: number;
  won: number;
  lost: number;
  conversion_rate: number;
  total_revenue: number;
  lost_revenue: number;
  avg_ticket: number;
}

const PERIODS = [
  { value: 'monthly', label: 'Mensal' },
  { value: 'quarterly', label: 'Trimestral' },
  { value: 'yearly', label: 'Anual' },
];

export default function ReportsPanel({ showHeader = true }: { showHeader?: boolean }) {
  const [period, setPeriod] = useState('monthly');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/reports/summary?period=${period}`)
      .then((res) => setSummary(res.data))
      .finally(() => setLoading(false));
  }, [period]);

  const cards = useMemo(() => {
    if (!summary) return [];
    return [
      { label: 'Leads no periodo', value: summary.leads_period, tone: 'text-slate-900' },
      { label: 'Ganhos', value: summary.won, tone: 'text-emerald-600' },
      { label: 'Perdidos', value: summary.lost, tone: 'text-rose-500' },
      { label: 'Conversao', value: `${summary.conversion_rate.toFixed(1)}%`, tone: 'text-orange-500' },
      { label: 'Receita', value: `R$ ${summary.total_revenue.toLocaleString('pt-BR')}`, tone: 'text-emerald-700' },
      { label: 'Receita perdida', value: `R$ ${summary.lost_revenue.toLocaleString('pt-BR')}`, tone: 'text-rose-500' },
      { label: 'Ticket medio', value: `R$ ${summary.avg_ticket.toLocaleString('pt-BR')}`, tone: 'text-slate-800' },
    ];
  }, [summary]);

  async function download(fmt: 'csv' | 'xlsx') {
    const res = await api.get(`/reports/export?period=${period}&fmt=${fmt}`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = fmt === 'csv' ? 'relatorio.csv' : 'relatorio.xlsx';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {showHeader && (
        <div className="rounded-3xl border border-white/60 bg-white/70 shadow-xl shadow-orange-100/40 backdrop-blur px-6 py-5">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Relatorios</p>
          <h1 className="text-3xl font-semibold text-slate-900 font-display">Performance comercial</h1>
          <p className="text-sm text-slate-500">Acompanhe conversao, receita e evolucao do funil.</p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-500">Periodo</span>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white"
          >
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => download('csv')}
            className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold hover:border-slate-400"
          >
            Exportar CSV
          </button>
          <button
            onClick={() => download('xlsx')}
            className="px-4 py-2 rounded-xl bg-orange-500 text-white text-sm font-semibold hover:bg-orange-600"
          >
            Exportar Excel
          </button>
        </div>
      </div>

      {loading && <div className="text-center text-slate-400">Carregando relatorios...</div>}

      {!loading && summary && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {cards.map((card) => (
            <div key={card.label} className="rounded-2xl border border-white/70 bg-white/80 p-4 shadow">
              <p className="text-xs uppercase tracking-wide text-slate-400">{card.label}</p>
              <p className={`mt-2 text-xl font-semibold ${card.tone}`}>{card.value}</p>
            </div>
          ))}
        </div>
      )}

      {!loading && summary && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl border border-white/70 bg-white/80 p-6 shadow">
            <h2 className="text-lg font-semibold text-slate-900">Resumo executivo</h2>
            <p className="text-sm text-slate-500 mt-1">
              {summary.leads_period} leads movimentados, {summary.won} ganhos e {summary.lost} perdidos.
            </p>
            <div className="mt-4 space-y-2 text-sm text-slate-600">
              <p>Conversao atual: <strong className="text-orange-500">{summary.conversion_rate.toFixed(1)}%</strong></p>
              <p>Receita total: <strong className="text-emerald-600">R$ {summary.total_revenue.toLocaleString('pt-BR')}</strong></p>
              <p>Receita perdida: <strong className="text-rose-500">R$ {summary.lost_revenue.toLocaleString('pt-BR')}</strong></p>
            </div>
          </div>
          <div className="rounded-3xl border border-white/70 bg-white/80 p-6 shadow">
            <h2 className="text-lg font-semibold text-slate-900">Proximos passos</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>• Reforce o follow-up em etapas com SLA alto.</li>
              <li>• Revise motivos de perda para ajustar proposta.</li>
              <li>• Combine checklists obrigatorios para liberar etapas criticas.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
