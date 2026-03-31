'use client';
import { useState, useEffect, useCallback } from 'react';
import api from '../../lib/api';

interface Meta {
  id: number;
  title: string;
  target_value: number;
  current_value: number;
  metric_type: string;
  period: string;
  start_date: string;
  end_date: string;
}

const METRIC_TYPES = [
  { value: 'receita', label: 'Receita (R$)' },
  { value: 'conversao', label: 'Taxa de Conversão (%)' },
  { value: 'novos_leads', label: 'Novos Leads' },
  { value: 'fechamentos', label: 'Fechamentos' },
  { value: 'ticket_medio', label: 'Ticket Médio (R$)' },
  { value: 'agendamentos', label: 'Agendamentos' },
  { value: 'contatos', label: 'Contatos realizados' },
];

const PERIODS = [
  { value: 'semanal', label: 'Semanal' },
  { value: 'mensal', label: 'Mensal' },
  { value: 'trimestral', label: 'Trimestral' },
  { value: 'anual', label: 'Anual' },
];

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function MetasPage() {
  const [metas, setMetas] = useState<Meta[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', target_value: '', metric_type: 'receita', period: 'mensal', start_date: '', end_date: '' });
  const [kpis, setKpis] = useState<any>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [metasRes, kpiRes] = await Promise.all([
        api.get('/kpis/metrics?days=30').catch(() => ({ data: null })),
        api.get('/kpis/metrics?days=30').catch(() => ({ data: null })),
      ]);
      setKpis(kpiRes.data);

      // Metas salvas em localStorage (para MVP sem backend dedicado)
      const raw = localStorage.getItem('docflow_metas');
      if (raw) {
        const saved: Meta[] = JSON.parse(raw);
        // Atualizar current_value com dados reais do KPI
        const updated = saved.map(m => {
          let current = m.current_value;
          if (kpiRes.data) {
            if (m.metric_type === 'receita') current = kpiRes.data.total_revenue || 0;
            if (m.metric_type === 'fechamentos') current = kpiRes.data.won_budgets || 0;
            if (m.metric_type === 'novos_leads') current = kpiRes.data.total_budgets || 0;
            if (m.metric_type === 'conversao') current = kpiRes.data.conversion_rate || 0;
            if (m.metric_type === 'ticket_medio') current = kpiRes.data.avg_ticket || 0;
          }
          return { ...m, current_value: current };
        });
        setMetas(updated);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const saveMeta = () => {
    if (!form.title.trim() || !form.target_value) return;
    const newMeta: Meta = {
      id: Date.now(),
      title: form.title,
      target_value: parseFloat(form.target_value),
      current_value: 0,
      metric_type: form.metric_type,
      period: form.period,
      start_date: form.start_date || new Date().toISOString().split('T')[0],
      end_date: form.end_date || '',
    };
    const updated = [...metas, newMeta];
    setMetas(updated);
    localStorage.setItem('docflow_metas', JSON.stringify(updated));
    setForm({ title: '', target_value: '', metric_type: 'receita', period: 'mensal', start_date: '', end_date: '' });
    setShowForm(false);
  };

  const deleteMeta = (id: number) => {
    const updated = metas.filter(m => m.id !== id);
    setMetas(updated);
    localStorage.setItem('docflow_metas', JSON.stringify(updated));
  };

  const getProgress = (m: Meta) => {
    if (m.target_value <= 0) return 0;
    return Math.min(100, (m.current_value / m.target_value) * 100);
  };

  const formatValue = (value: number, type: string) => {
    if (type === 'receita' || type === 'ticket_medio') return fmtBRL(value);
    if (type === 'conversao') return `${value.toFixed(1)}%`;
    return String(Math.round(value));
  };

  if (loading) return <div className="p-8 text-center text-sm text-slate-400">Carregando metas...</div>;

  const totalMetas = metas.length;
  const metasAtingidas = metas.filter(m => getProgress(m) >= 100).length;
  const metasEmAndamento = metas.filter(m => getProgress(m) > 0 && getProgress(m) < 100).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-medium text-slate-700">🎯 Metas</h1>
        <button
          onClick={() => setShowForm(!showForm)}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-sm"
        >
          + Nova Meta
        </button>
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
          <p className="text-xs text-slate-500 uppercase">Total de Metas</p>
          <p className="text-2xl font-bold text-slate-800 mt-1">{totalMetas}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-emerald-200 p-4">
          <p className="text-xs text-emerald-600 uppercase">Atingidas ✓</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{metasAtingidas}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-blue-200 p-4">
          <p className="text-xs text-blue-600 uppercase">Em Andamento</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{metasEmAndamento}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-orange-200 p-4">
          <p className="text-xs text-orange-600 uppercase">Não Iniciadas</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{totalMetas - metasAtingidas - metasEmAndamento}</p>
        </div>
      </div>

      {/* Formulário Nova Meta */}
      {showForm && (
        <div className="bg-white rounded-xl shadow-sm border border-blue-200 p-5">
          <h2 className="text-sm font-semibold text-slate-700 mb-3">Definir Nova Meta</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Título da Meta</label>
              <input value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="Ex.: Receita de Março" className="w-full border rounded-xl px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Métrica</label>
              <select value={form.metric_type} onChange={e => setForm(p => ({ ...p, metric_type: e.target.value }))} className="w-full border rounded-xl px-3 py-2 text-sm">
                {METRIC_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Valor Alvo</label>
              <input type="number" min={0} step={0.01} value={form.target_value} onChange={e => setForm(p => ({ ...p, target_value: e.target.value }))} placeholder="Ex.: 100000" className="w-full border rounded-xl px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Período</label>
              <select value={form.period} onChange={e => setForm(p => ({ ...p, period: e.target.value }))} className="w-full border rounded-xl px-3 py-2 text-sm">
                {PERIODS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Data Início</label>
              <input type="date" value={form.start_date} onChange={e => setForm(p => ({ ...p, start_date: e.target.value }))} className="w-full border rounded-xl px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Data Fim</label>
              <input type="date" value={form.end_date} onChange={e => setForm(p => ({ ...p, end_date: e.target.value }))} className="w-full border rounded-xl px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button onClick={saveMeta} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-5 py-2 rounded-xl">Salvar Meta</button>
            <button onClick={() => setShowForm(false)} className="border border-slate-300 text-sm px-5 py-2 rounded-xl text-slate-600 hover:bg-slate-50">Cancelar</button>
          </div>
        </div>
      )}

      {/* Lista de Metas */}
      <div className="space-y-3">
        {metas.length === 0 && (
          <div className="bg-white rounded-xl border border-dashed border-slate-200 p-8 text-center">
            <p className="text-sm text-slate-400">Nenhuma meta definida ainda. Clique em "+ Nova Meta" para começar.</p>
          </div>
        )}
        {metas.map(m => {
          const progress = getProgress(m);
          const isAchieved = progress >= 100;
          const barColor = isAchieved ? 'bg-emerald-500' : progress > 60 ? 'bg-blue-500' : progress > 30 ? 'bg-yellow-500' : 'bg-orange-500';
          return (
            <div key={m.id} className={`bg-white rounded-xl shadow-sm border p-5 ${isAchieved ? 'border-emerald-300 bg-emerald-50/30' : 'border-slate-200'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    {isAchieved && <span className="text-emerald-500 text-sm">✅</span>}
                    <h3 className="text-sm font-semibold text-slate-800">{m.title}</h3>
                    <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full uppercase">
                      {METRIC_TYPES.find(t => t.value === m.metric_type)?.label || m.metric_type}
                    </span>
                    <span className="text-[10px] bg-blue-50 text-blue-500 px-2 py-0.5 rounded-full uppercase">{m.period}</span>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-slate-500 mb-2">
                    <span>Atual: <strong className="text-slate-800">{formatValue(m.current_value, m.metric_type)}</strong></span>
                    <span>Meta: <strong className="text-slate-800">{formatValue(m.target_value, m.metric_type)}</strong></span>
                    {m.start_date && <span>De: {new Date(m.start_date + 'T00:00:00').toLocaleDateString('pt-BR')}</span>}
                    {m.end_date && <span>Até: {new Date(m.end_date + 'T00:00:00').toLocaleDateString('pt-BR')}</span>}
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${Math.min(100, progress)}%` }} />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{progress.toFixed(1)}% concluído</p>
                </div>
                <button onClick={() => deleteMeta(m.id)} className="text-slate-300 hover:text-rose-500 text-sm" title="Remover meta">🗑️</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
