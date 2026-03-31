"use client";
import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../lib/api';

interface Pipeline {
  id: number;
  name: string;
  is_default: boolean;
}

interface Stage {
  id: number;
  pipeline_id: number;
  name: string;
  order: number;
  color: string;
  sla_hours: number | null;
  is_won: boolean;
  is_lost: boolean;
  requires_checklist_complete: boolean;
}

type PipelineForm = {
  name: string;
  is_default: boolean;
};

type StageForm = {
  name: string;
  order: number;
  color: string;
  sla_hours: number | null;
  is_won: boolean;
  is_lost: boolean;
  requires_checklist_complete: boolean;
};

export default function PipelinesPanel({ showHeader = true }: { showHeader?: boolean }) {
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pipelineForm, setPipelineForm] = useState<PipelineForm>({ name: '', is_default: false });
  const [stageForm, setStageForm] = useState<StageForm>({
    name: '',
    order: 0,
    color: '#f97316',
    sla_hours: 48,
    is_won: false,
    is_lost: false,
    requires_checklist_complete: false,
  });
  const [editingStageId, setEditingStageId] = useState<number | null>(null);

  const loadPipelines = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/pipelines/');
      setPipelines(res.data);
      const selected = res.data.find((p: Pipeline) => p.is_default) ?? res.data[0];
      setActiveId(selected?.id ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadStages = useCallback(async (pipelineId: number) => {
    const res = await api.get(`/pipelines/${pipelineId}/stages`);
    setStages(res.data);
  }, []);

  useEffect(() => {
    loadPipelines().catch(() => setPipelines([]));
  }, [loadPipelines]);

  useEffect(() => {
    if (activeId) {
      loadStages(activeId).catch(() => setStages([]));
    }
  }, [activeId, loadStages]);

  const orderedStages = useMemo(
    () => [...stages].sort((a, b) => a.order - b.order),
    [stages]
  );

  async function createPipeline() {
    if (!pipelineForm.name.trim()) return;
    setSaving(true);
    try {
      await api.post('/pipelines/', pipelineForm);
      setPipelineForm({ name: '', is_default: false });
      await loadPipelines();
    } finally {
      setSaving(false);
    }
  }

  async function deletePipeline(id: number) {
    if (!confirm('Tem certeza que deseja remover este funil?')) return;
    try {
      await api.delete(`/pipelines/${id}`);
      await loadPipelines();
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Nao foi possivel remover o funil.');
    }
  }

  async function saveStage() {
    if (!activeId || !stageForm.name.trim()) return;
    setSaving(true);
    try {
      if (editingStageId) {
        await api.put(`/pipelines/${activeId}/stages/${editingStageId}`, stageForm);
      } else {
        await api.post(`/pipelines/${activeId}/stages`, { ...stageForm, pipeline_id: activeId });
      }
      setStageForm({
        name: '',
        order: 0,
        color: '#f97316',
        sla_hours: 48,
        is_won: false,
        is_lost: false,
        requires_checklist_complete: false,
      });
      setEditingStageId(null);
      await loadStages(activeId);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(stage: Stage) {
    setStageForm({
      name: stage.name,
      order: stage.order,
      color: stage.color,
      sla_hours: stage.sla_hours,
      is_won: stage.is_won,
      is_lost: stage.is_lost,
      requires_checklist_complete: stage.requires_checklist_complete,
    });
    setEditingStageId(stage.id);
  }

  async function deleteStage(stageId: number) {
    if (!activeId) return;
    if (!confirm('Remover esta etapa?')) return;
    try {
      await api.delete(`/pipelines/${activeId}/stages/${stageId}`);
      await loadStages(activeId);
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Nao foi possivel remover a etapa.');
    }
  }

  if (loading) return <div className="p-8 text-center">Carregando funis...</div>;

  return (
    <div className="space-y-6">
      {showHeader && (
        <div className="rounded-3xl border border-white/60 bg-white/70 shadow-xl shadow-orange-100/40 backdrop-blur px-6 py-5">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">CRM Inteligente</p>
          <h1 className="text-3xl font-semibold text-slate-900 font-display">Gestão de funis</h1>
          <p className="text-sm text-slate-500">Crie funis, ajuste etapas e defina obrigatoriedades.</p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[320px_1fr] gap-6">
        <div className="rounded-3xl border border-white/70 bg-white/80 p-5 shadow">
          <h2 className="text-sm font-semibold text-slate-500 uppercase">Funis</h2>
          <div className="mt-3 space-y-2">
            {pipelines.map((pipeline) => (
              <button
                key={pipeline.id}
                onClick={() => setActiveId(pipeline.id)}
                className={`w-full text-left rounded-2xl px-4 py-3 text-sm font-medium border transition ${
                  pipeline.id === activeId
                    ? 'border-orange-400 bg-orange-50 text-orange-700'
                    : 'border-slate-200 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>{pipeline.name}</span>
                  {pipeline.is_default && (
                    <span className="text-[10px] uppercase tracking-wide text-teal-500">Padrão</span>
                  )}
                </div>
              </button>
            ))}
          </div>

          <div className="mt-6 border-t border-slate-200 pt-4 space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase">Novo funil</p>
            <input
              value={pipelineForm.name}
              onChange={(e) => setPipelineForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Nome do funil"
              className="w-full border rounded-xl px-3 py-2 text-sm"
            />
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={pipelineForm.is_default}
                onChange={(e) => setPipelineForm((p) => ({ ...p, is_default: e.target.checked }))}
              />
              Definir como padrao
            </label>
            <button
              onClick={createPipeline}
              disabled={saving}
              className="w-full bg-slate-900 text-white text-sm font-semibold px-4 py-2 rounded-xl"
            >
              {saving ? 'Salvando...' : 'Criar funil'}
            </button>
          </div>

          {activeId && (
            <button
              onClick={() => deletePipeline(activeId)}
              className="mt-4 w-full text-xs text-rose-500 hover:text-rose-600"
            >
              Remover funil selecionado
            </button>
          )}
        </div>

        <div className="rounded-3xl border border-white/70 bg-white/80 p-6 shadow">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Etapas do funil</h2>
              <p className="text-sm text-slate-500">Clique em uma etapa para editar ou use &quot;+ Nova&quot; para criar.</p>
            </div>
          </div>

          {/* ── Abas das etapas ── */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 mb-5">
            {orderedStages.map((stage) => (
              <button
                key={stage.id}
                onClick={() => startEdit(stage)}
                className={`flex items-center gap-2 px-4 py-2 rounded-t-xl text-sm font-medium border transition ${
                  editingStageId === stage.id
                    ? 'border-orange-400 bg-orange-50 text-orange-700 border-b-orange-400'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: stage.color }} />
                {stage.name}
                {stage.is_won && <span className="text-[9px] text-emerald-500 uppercase ml-1">✓</span>}
                {stage.is_lost && <span className="text-[9px] text-rose-500 uppercase ml-1">✗</span>}
              </button>
            ))}
            <button
              onClick={() => {
                setStageForm({ name: '', order: orderedStages.length, color: '#f97316', sla_hours: 48, is_won: false, is_lost: false, requires_checklist_complete: false });
                setEditingStageId(null);
              }}
              className={`px-4 py-2 rounded-t-xl text-sm font-semibold border transition ${
                !editingStageId
                  ? 'border-blue-400 bg-blue-50 text-blue-700'
                  : 'border-dashed border-slate-300 text-slate-400 hover:text-slate-600 hover:border-slate-400'
              }`}
            >
              + Nova
            </button>
          </div>

          {/* ── Formulário da etapa selecionada / nova ── */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5">
            <p className="text-xs font-semibold text-slate-500 uppercase mb-3">
              {editingStageId ? `Editar: ${stageForm.name}` : 'Criar nova etapa'}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nome da etapa</label>
                <input
                  value={stageForm.name}
                  onChange={(e) => setStageForm((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Ex.: Orçamento Enviado"
                  className="w-full border rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ordem</label>
                <input
                  type="number"
                  value={stageForm.order}
                  onChange={(e) => setStageForm((s) => ({ ...s, order: Number(e.target.value) || 0 }))}
                  className="w-full border rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">SLA (horas)</label>
                <input
                  type="number"
                  value={stageForm.sla_hours ?? ''}
                  onChange={(e) => setStageForm((s) => ({ ...s, sla_hours: Number(e.target.value) || null }))}
                  className="w-full border rounded-xl px-3 py-2 text-sm"
                  placeholder="Ex.: 48"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Cor</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={stageForm.color}
                    onChange={(e) => setStageForm((s) => ({ ...s, color: e.target.value }))}
                    className="h-9 w-12 border rounded-lg cursor-pointer"
                  />
                  <span className="text-xs text-slate-400">{stageForm.color}</span>
                </div>
              </div>
              <div className="flex flex-col justify-end gap-2">
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={stageForm.is_won} onChange={(e) => setStageForm((s) => ({ ...s, is_won: e.target.checked }))} />
                  Etapa de ganho (Fechou)
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={stageForm.is_lost} onChange={(e) => setStageForm((s) => ({ ...s, is_lost: e.target.checked }))} />
                  Etapa de perda (Não fechou)
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={stageForm.requires_checklist_complete} onChange={(e) => setStageForm((s) => ({ ...s, requires_checklist_complete: e.target.checked }))} />
                  Exigir checklist completo
                </label>
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <button
                onClick={saveStage}
                disabled={saving}
                className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-5 py-2 rounded-xl"
              >
                {saving ? 'Salvando...' : editingStageId ? 'Salvar alterações' : 'Criar etapa'}
              </button>
              {editingStageId && (
                <>
                  <button
                    onClick={() => { setEditingStageId(null); setStageForm({ name: '', order: orderedStages.length, color: '#f97316', sla_hours: 48, is_won: false, is_lost: false, requires_checklist_complete: false }); }}
                    className="px-5 py-2 text-sm border border-slate-300 rounded-xl text-slate-600 hover:bg-slate-100"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={() => deleteStage(editingStageId)}
                    className="px-5 py-2 text-sm text-rose-600 border border-rose-200 rounded-xl hover:bg-rose-50"
                  >
                    Remover etapa
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
