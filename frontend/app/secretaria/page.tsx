'use client';
import { useEffect, useState, useCallback } from 'react';
import api from '../../lib/api';

interface Budget {
  id: number;
  patient_name: string;
  patient_phone?: string | null;
  patient_email?: string | null;
  procedure_name: string;
  total_amount: number;
  surgery_value?: number | null;
  status: string;
  pipeline_stage_id?: number | null;
  stage_entered_at?: string | null;
  card_sla_hours?: number | null;
  observations?: string | null;
  created_at?: string | null;
  doctor_id?: number | null;
}

interface Task {
  id: number;
  budget_id: number;
  title: string;
  due_date: string | null;
  done: boolean;
}

const fmtBRL = (v: number | null | undefined) => (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function SecretariaPage() {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pendentes'); // pendentes | todos | atrasados
  const [searchQ, setSearchQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes] = await Promise.all([
        api.get('/budgets/?skip=0&limit=500'),
      ]);
      setBudgets(bRes.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Calcular pendências
  const now = Date.now();
  const pendentes = budgets.filter(b => {
    if (b.status === 'won' || b.status === 'lost') return false;
    return true;
  });
  const atrasados = pendentes.filter(b => {
    if (!b.stage_entered_at || !b.card_sla_hours || b.card_sla_hours > 99999) return false;
    const ea = (b.stage_entered_at.endsWith('Z') || b.stage_entered_at.includes('+')) ? b.stage_entered_at : b.stage_entered_at + 'Z';
    return now > new Date(ea).getTime() + b.card_sla_hours * 60 * 1000;
  });
  const semContato = pendentes.filter(b => !b.observations && !b.patient_phone);

  const displayBudgets = (() => {
    let list = filter === 'atrasados' ? atrasados : filter === 'pendentes' ? pendentes : budgets;
    const q = searchQ.toLowerCase();
    if (q) list = list.filter(b => b.patient_name.toLowerCase().includes(q) || (b.procedure_name || '').toLowerCase().includes(q));
    return list;
  })();

  if (loading) return <div className="p-8 text-center text-sm text-slate-400">Carregando painel da secretária...</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-medium text-slate-700">👩‍💼 Painel da Secretária</h1>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
          <p className="text-xs text-slate-500 uppercase">Orçamentos Pendentes</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{pendentes.length}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-orange-200 p-4">
          <p className="text-xs text-orange-600 uppercase">SLA Atrasado 🔥</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{atrasados.length}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-yellow-200 p-4">
          <p className="text-xs text-yellow-600 uppercase">Sem Contato Registrado</p>
          <p className="text-2xl font-bold text-yellow-600 mt-1">{semContato.length}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-emerald-200 p-4">
          <p className="text-xs text-emerald-600 uppercase">Total Ativo</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{budgets.length}</p>
        </div>
      </div>

      {/* Alertas */}
      {atrasados.length > 0 && (
        <div className="bg-orange-50 border border-orange-300 rounded-xl p-4">
          <p className="text-sm font-semibold text-orange-800 mb-2">🔥 {atrasados.length} paciente(s) com prazo expirado — entre em contato!</p>
          <div className="space-y-1">
            {atrasados.slice(0, 5).map(b => (
              <p key={b.id} className="text-xs text-orange-700">
                • <strong>{b.patient_name}</strong> — {b.procedure_name}
                {b.patient_phone && <> · <a href={`https://wa.me/55${b.patient_phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="text-emerald-600 hover:underline">💬 WhatsApp</a></>}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="flex gap-1 bg-slate-100 rounded-xl p-1">
          {[
            { key: 'pendentes', label: 'Pendentes' },
            { key: 'atrasados', label: 'Atrasados' },
            { key: 'todos', label: 'Todos' },
          ].map(f => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition ${
                filter === f.key ? 'bg-white shadow text-slate-800' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <input
          value={searchQ}
          onChange={e => setSearchQ(e.target.value)}
          placeholder="Buscar paciente..."
          className="flex-1 min-w-[180px] border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white"
        />
      </div>

      {/* Tabela */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500 uppercase tracking-wide">
              <th className="py-3 px-4">Paciente</th>
              <th className="py-3 px-4">Procedimento</th>
              <th className="py-3 px-4">Valor</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">SLA</th>
              <th className="py-3 px-4">Contato</th>
              <th className="py-3 px-4">Observações</th>
              <th className="py-3 px-4">Ações</th>
            </tr>
          </thead>
          <tbody>
            {displayBudgets.map(b => {
              const isSlaExpired = (() => {
                if (!b.stage_entered_at || !b.card_sla_hours || b.card_sla_hours > 99999) return false;
                const ea = (b.stage_entered_at.endsWith('Z') || b.stage_entered_at.includes('+')) ? b.stage_entered_at : b.stage_entered_at + 'Z';
                return now > new Date(ea).getTime() + b.card_sla_hours * 60 * 1000;
              })();
              return (
                <tr key={b.id} className={`border-b border-slate-100 ${isSlaExpired ? 'bg-orange-50' : 'hover:bg-slate-50'}`}>
                  <td className="py-3 px-4 font-medium">{b.patient_name}</td>
                  <td className="py-3 px-4 text-slate-600">{b.procedure_name}</td>
                  <td className="py-3 px-4 text-orange-600 font-semibold">{fmtBRL(b.surgery_value ?? b.total_amount)}</td>
                  <td className="py-3 px-4">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      b.status === 'won' ? 'bg-emerald-100 text-emerald-700' :
                      b.status === 'lost' ? 'bg-rose-100 text-rose-700' :
                      'bg-slate-100 text-slate-600'
                    }`}>{b.status}</span>
                  </td>
                  <td className="py-3 px-4">
                    {isSlaExpired
                      ? <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded">🚨 ATRASADO</span>
                      : <span className="text-xs text-green-600">OK</span>
                    }
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex gap-2">
                      {b.patient_phone && (
                        <a
                          href={`https://wa.me/55${b.patient_phone.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-emerald-600 hover:underline"
                        >💬 WA</a>
                      )}
                      {b.patient_email && (
                        <a href={`mailto:${b.patient_email}`} className="text-xs text-blue-600 hover:underline">✉️</a>
                      )}
                      {!b.patient_phone && !b.patient_email && <span className="text-xs text-slate-300">—</span>}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500 max-w-[200px] truncate">{b.observations || '—'}</td>
                  <td className="py-3 px-4">
                    <a
                      href={`/budgets/${b.id}/edit`}
                      className="text-xs text-blue-600 hover:text-blue-800 font-medium border border-blue-200 rounded-lg px-3 py-1 hover:bg-blue-50"
                    >
                      Editar
                    </a>
                  </td>
                </tr>
              );
            })}
            {displayBudgets.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-sm text-slate-400">
                  Nenhum orçamento encontrado com os filtros atuais.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
