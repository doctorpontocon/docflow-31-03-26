'use client';
import { useEffect, useState } from 'react';
import api from '../../lib/api';

interface WonBudget {
  id: number;
  patient_name: string;
  procedure_name: string;
  doctor_name: string;
  total_amount: number;
  hospital_name?: string;
  patient_phone?: string;
  updated_at?: string;
}

interface FollowupEvent {
  id: number;
  budget_id?: number;
  title: string;
  patient_name?: string;
  procedure_name?: string;
  doctor_name?: string;
  hospital?: string;
  scheduled_at: string;
  notes?: string;
  status: string;
  event_type: string;
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function fmtDateTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' às ' +
    d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export default function PosOperatorioPage() {
  const [wonBudgets, setWonBudgets] = useState<WonBudget[]>([]);
  const [followups, setFollowups] = useState<FollowupEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [scheduling, setScheduling] = useState<number | null>(null); // budget_id
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ scheduled_at: '', notes: '' });
  const [tab, setTab] = useState<'pending' | 'scheduled'>('pending');

  const load = () => {
    setLoading(true);
    Promise.all([
      api.get('/budgets/?skip=0&limit=500'),
      api.get('/calendar/followups'),
    ]).then(([budgetsRes, followupsRes]) => {
      // Filtra budgets com status WON (ou que estão em stage is_won)
      const all = budgetsRes.data || [];
      const won: WonBudget[] = all.filter((b: any) => b.status === 'won' && !b.is_archived);
      setWonBudgets(won);
      setFollowups(followupsRes.data || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  // IDs de budgets que já têm follow-up agendado
  const followupBudgetIds = new Set(followups.map(f => f.budget_id).filter(Boolean));

  // Budgets que ainda NÃO têm follow-up
  const pendingBudgets = wonBudgets.filter(b => !followupBudgetIds.has(b.id));

  // Budgets que já têm follow-up
  const scheduledBudgets = wonBudgets.filter(b => followupBudgetIds.has(b.id));

  const handleSchedule = async (budget: WonBudget) => {
    if (!form.scheduled_at) return alert('Selecione a data e hora do retorno.');
    setSaving(true);
    try {
      await api.post('/calendar/events', {
        title: `Retorno pós-op: ${budget.patient_name}`,
        patient_name: budget.patient_name,
        procedure_name: budget.procedure_name,
        doctor_name: budget.doctor_name,
        hospital: budget.hospital_name || '',
        scheduled_at: new Date(form.scheduled_at).toISOString(),
        notes: form.notes || `Retorno pós-operatório — ${budget.procedure_name}`,
        event_type: 'followup',
        budget_id: budget.id,
      });
      setScheduling(null);
      setForm({ scheduled_at: '', notes: '' });
      load();
    } catch (err: any) {
      alert('Erro: ' + (err?.response?.data?.detail || err.message));
    } finally {
      setSaving(false);
    }
  };

  const handleMarkDone = async (eventId: number) => {
    try {
      await api.patch(`/calendar/events/${eventId}`, { status: 'done' });
      load();
    } catch {}
  };

  const handleCancel = async (eventId: number) => {
    if (!confirm('Cancelar este retorno?')) return;
    try {
      await api.patch(`/calendar/events/${eventId}`, { status: 'cancelled' });
      load();
    } catch {}
  };

  if (loading) return <div className="p-8 text-center text-slate-400">Carregando...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-medium text-slate-700">🩺 Pós-Operatório — Acompanhamento</h1>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab('pending')}
          className={`px-4 py-2 rounded-xl text-sm font-medium transition ${tab === 'pending' ? 'bg-[var(--brand-ink)] text-white shadow' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}
        >
          Aguardando ({pendingBudgets.length})
        </button>
        <button
          onClick={() => setTab('scheduled')}
          className={`px-4 py-2 rounded-xl text-sm font-medium transition ${tab === 'scheduled' ? 'bg-emerald-600 text-white shadow' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}
        >
          Retornos Agendados ({followups.length})
        </button>
      </div>

      {/* ═══ TAB: Aguardando acompanhamento ═══ */}
      {tab === 'pending' && (
        <div className="space-y-3">
          {pendingBudgets.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-400 text-sm">
              Nenhum paciente aguardando acompanhamento pós-operatório.
            </div>
          ) : (
            pendingBudgets.map(b => (
              <div key={b.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-medium">FECHADO</span>
                      <span className="text-xs text-slate-400">#{b.id}</span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-800 truncate">{b.patient_name}</h3>
                    <p className="text-sm text-slate-500">{b.procedure_name} · Dr(a). {b.doctor_name}</p>
                    {b.hospital_name && <p className="text-xs text-slate-400 mt-0.5">🏥 {b.hospital_name}</p>}
                    {b.patient_phone && <p className="text-xs text-slate-400">📞 {b.patient_phone}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {scheduling === b.id ? (
                      <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-4 space-y-3 w-full md:w-auto">
                        <p className="text-sm font-semibold text-emerald-800">Agendar retorno pós-operatório</p>
                        <input
                          type="datetime-local"
                          value={form.scheduled_at}
                          onChange={e => setForm(prev => ({ ...prev, scheduled_at: e.target.value }))}
                          className="w-full border border-emerald-200 rounded-lg px-3 py-2 text-sm"
                          min={new Date().toISOString().slice(0, 16)}
                        />
                        <input
                          type="text"
                          placeholder="Observações (opcional)"
                          value={form.notes}
                          onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
                          className="w-full border border-emerald-200 rounded-lg px-3 py-2 text-sm"
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleSchedule(b)}
                            disabled={saving}
                            className="flex-1 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition disabled:opacity-50"
                          >
                            {saving ? 'Salvando...' : 'Confirmar Retorno'}
                          </button>
                          <button
                            onClick={() => { setScheduling(null); setForm({ scheduled_at: '', notes: '' }); }}
                            className="px-4 py-2 rounded-lg text-sm text-slate-500 border border-slate-200 hover:bg-slate-50 transition"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setScheduling(b.id)}
                        className="bg-emerald-600 text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-700 transition shadow-sm"
                      >
                        📅 Iniciar acompanhamento
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ═══ TAB: Retornos agendados ═══ */}
      {tab === 'scheduled' && (
        <div className="space-y-3">
          {followups.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-400 text-sm">
              Nenhum retorno agendado ainda.
            </div>
          ) : (
            followups.map(f => {
              const isPast = new Date(f.scheduled_at) < new Date();
              const isDone = f.status === 'done';
              const isCancelled = f.status === 'cancelled';
              return (
                <div
                  key={f.id}
                  className={`rounded-xl border p-5 shadow-sm ${isDone ? 'bg-emerald-50 border-emerald-200' : isCancelled ? 'bg-slate-50 border-slate-200 opacity-60' : 'bg-white border-slate-200'}`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${isDone ? 'bg-emerald-200 text-emerald-800' : isCancelled ? 'bg-slate-200 text-slate-600' : isPast ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
                          {isDone ? '✓ REALIZADO' : isCancelled ? 'CANCELADO' : isPast ? 'ATRASADO' : 'AGENDADO'}
                        </span>
                        {f.budget_id && <span className="text-xs text-slate-400">Orç. #{f.budget_id}</span>}
                      </div>
                      <h3 className="text-base font-semibold text-slate-800">{f.patient_name || f.title}</h3>
                      <p className="text-sm text-slate-500">{f.procedure_name} · Dr(a). {f.doctor_name}</p>
                      <p className="text-sm text-emerald-700 font-medium mt-1">
                        📅 {fmtDateTime(f.scheduled_at)}
                      </p>
                      {f.notes && <p className="text-xs text-slate-400 mt-1 italic">{f.notes}</p>}
                    </div>
                    {!isDone && !isCancelled && (
                      <div className="flex gap-2 shrink-0">
                        <button
                          onClick={() => handleMarkDone(f.id)}
                          className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition"
                        >
                          ✓ Marcar realizado
                        </button>
                        <button
                          onClick={() => handleCancel(f.id)}
                          className="px-4 py-2 rounded-lg text-sm text-red-500 border border-red-200 hover:bg-red-50 transition"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
