'use client';
import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import api from '../../lib/api';

interface Budget {
  id: number;
  patient_name: string;
  procedure_name: string;
  total_amount: number;
  status: string;
  pipeline_id?: number | null;
  pipeline_stage_id?: number | null;
  patient_email?: string | null;
  patient_phone?: string | null;
  lost_reason?: string | null;
  created_at?: string | null;
  doctor_name?: string;
}

interface Stage {
  id: number;
  name: string;
  color: string;
}

interface Pipeline {
  id: number;
  name: string;
}

function fmtBRL(value: number) {
  return value?.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) ?? 'R$ 0,00';
}

function fmtDate(iso?: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('pt-BR');
}

export default function ArchivedPage() {
  const router = useRouter();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [loading, setLoading] = useState(true);
  const [editId, setEditId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<Partial<Budget>>({});
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) { router.push('/login'); return; }
      const [archivedRes, pipelinesRes] = await Promise.all([
        api.get('/budgets/archived'),
        api.get('/pipelines/'),
      ]);
      setBudgets(archivedRes.data);
      setPipelines(pipelinesRes.data);
      // Load stages for all pipelines
      if (pipelinesRes.data.length > 0) {
        const stagesRes = await api.get(`/pipelines/${pipelinesRes.data[0].id}/stages`);
        setStages(stagesRes.data);
      }
    } catch {
      router.push('/login');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { load(); }, [load]);

  async function unarchive(id: number) {
    await api.patch(`/budgets/${id}/unarchive`);
    setBudgets((prev) => prev.filter((b) => b.id !== id));
  }

  async function deleteBudget(id: number) {
    if (!confirm('Excluir permanentemente? Esta ação não pode ser desfeita.')) return;
    try {
      await api.delete(`/budgets/${id}`);
      setBudgets((prev) => prev.filter((b) => b.id !== id));
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Erro ao excluir.');
    }
  }

  function startEdit(b: Budget) {
    setEditId(b.id);
    setEditForm({
      patient_name: b.patient_name,
      procedure_name: b.procedure_name,
      patient_phone: b.patient_phone ?? '',
      patient_email: b.patient_email ?? '',
    });
  }

  async function saveEdit() {
    if (!editId) return;
    setSaving(true);
    try {
      const res = await api.put(`/budgets/${editId}`, editForm);
      setBudgets((prev) => prev.map((b) => b.id === editId ? { ...b, ...res.data } : b));
      setEditId(null);
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  const filtered = budgets.filter((b) =>
    b.patient_name?.toLowerCase().includes(search.toLowerCase()) ||
    b.procedure_name?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main className="flex-1 p-6">
      <div className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-lg font-medium text-slate-700">📦 Cards Arquivados</h1>
              <p className="text-sm text-slate-500 mt-0.5">Cards removidos do pipeline. Você pode restaurar, editar ou excluir a qualquer momento.</p>
            </div>
            <span className="bg-slate-200 text-slate-700 text-sm font-semibold px-3 py-1 rounded-full">
              {budgets.length} arquivados
            </span>
          </div>

          <input
            type="text"
            placeholder="🔍 Buscar por paciente ou procedimento..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full mb-4 border border-slate-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
          />

          {loading ? (
            <div className="text-center py-20 text-slate-400">Carregando...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20 text-slate-300 text-lg">Nenhum card arquivado encontrado</div>
          ) : (
            <div className="grid gap-3">
              {filtered.map((budget) => (
                <div key={budget.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
                  {editId === budget.id ? (
                    /* ── Edit Form ── */
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-semibold text-slate-500 block mb-1">Paciente</label>
                          <input
                            value={editForm.patient_name ?? ''}
                            onChange={(e) => setEditForm((p) => ({ ...p, patient_name: e.target.value }))}
                            className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 block mb-1">Procedimento</label>
                          <input
                            value={editForm.procedure_name ?? ''}
                            onChange={(e) => setEditForm((p) => ({ ...p, procedure_name: e.target.value }))}
                            className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 block mb-1">Telefone</label>
                          <input
                            value={editForm.patient_phone ?? ''}
                            onChange={(e) => setEditForm((p) => ({ ...p, patient_phone: e.target.value }))}
                            className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 block mb-1">E-mail</label>
                          <input
                            value={editForm.patient_email ?? ''}
                            onChange={(e) => setEditForm((p) => ({ ...p, patient_email: e.target.value }))}
                            className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
                          />
                        </div>
                      </div>
                      <div className="flex gap-2 justify-end">
                        <button onClick={() => setEditId(null)} className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50">
                          Cancelar
                        </button>
                        <button onClick={saveEdit} disabled={saving} className="px-3 py-1.5 text-sm bg-orange-500 hover:bg-orange-600 text-white rounded-lg font-semibold disabled:opacity-50">
                          {saving ? 'Salvando...' : '💾 Salvar'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* ── Card View ── */
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-slate-900 truncate">{budget.patient_name}</p>
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            budget.status === 'WON' ? 'bg-emerald-100 text-emerald-700' :
                            budget.status === 'LOST' ? 'bg-rose-100 text-rose-700' :
                            'bg-slate-100 text-slate-600'
                          }`}>{budget.status}</span>
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">{budget.procedure_name}</p>
                        <div className="flex gap-4 mt-1 flex-wrap">
                          <p className="text-sm font-bold text-orange-600">{fmtBRL(budget.total_amount)}</p>
                          {budget.patient_phone && (
                            <a href={`https://wa.me/55${budget.patient_phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="text-xs text-emerald-600 hover:underline">💬 WA</a>
                          )}
                          {budget.patient_email && (
                            <a href={`mailto:${budget.patient_email}`} className="text-xs text-blue-600 hover:underline">✉️ E-mail</a>
                          )}
                          <span className="text-xs text-slate-400">Criado: {fmtDate(budget.created_at)}</span>
                        </div>
                        {budget.lost_reason && (
                          <p className="text-xs text-rose-500 mt-1">❌ {budget.lost_reason}</p>
                        )}
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          onClick={() => unarchive(budget.id)}
                          className="flex items-center gap-1 px-3 py-1.5 text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold rounded-lg transition"
                        >
                          ♻️ Desarquivar
                        </button>
                        <button
                          onClick={() => startEdit(budget)}
                          className="flex items-center gap-1 px-3 py-1.5 text-xs bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold rounded-lg transition"
                        >
                          ✏️ Editar
                        </button>
                        <button
                          onClick={() => deleteBudget(budget.id)}
                          className="flex items-center gap-1 px-3 py-1.5 text-xs bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold rounded-lg transition"
                        >
                          🗑️ Excluir
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
    </main>
  );
}
