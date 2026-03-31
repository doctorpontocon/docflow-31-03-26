"use client";
import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../lib/api';

interface Checklist {
  id: number;
  name: string;
  procedure_name?: string | null;
  is_default: boolean;
}

interface ChecklistItem {
  id: number;
  checklist_id: number;
  title: string;
  is_required: boolean;
  sort_order: number;
}

type ChecklistForm = {
  name: string;
  procedure_name: string;
  is_default: boolean;
};

type ItemForm = {
  title: string;
  sort_order: number;
  is_required: boolean;
};

export default function ChecklistsPanel({ showHeader = true }: { showHeader?: boolean }) {
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [checklistForm, setChecklistForm] = useState<ChecklistForm>({
    name: '',
    procedure_name: '',
    is_default: false,
  });
  const [itemForm, setItemForm] = useState<ItemForm>({
    title: '',
    sort_order: 0,
    is_required: true,
  });
  const [editingItemId, setEditingItemId] = useState<number | null>(null);

  const loadChecklists = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/checklists/');
      setChecklists(res.data);
      setActiveId(res.data[0]?.id ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadItems = useCallback(async (checklistId: number) => {
    const res = await api.get(`/checklists/${checklistId}/items`);
    setItems(res.data);
  }, []);

  useEffect(() => {
    loadChecklists().catch(() => setChecklists([]));
  }, [loadChecklists]);

  useEffect(() => {
    if (activeId) {
      loadItems(activeId).catch(() => setItems([]));
    }
  }, [activeId, loadItems]);

  const orderedItems = useMemo(
    () => [...items].sort((a, b) => a.sort_order - b.sort_order),
    [items]
  );

  async function createChecklist() {
    if (!checklistForm.name.trim()) return;
    setSaving(true);
    try {
      await api.post('/checklists/', {
        name: checklistForm.name,
        procedure_name: checklistForm.procedure_name || null,
        is_default: checklistForm.is_default,
      });
      setChecklistForm({ name: '', procedure_name: '', is_default: false });
      await loadChecklists();
    } finally {
      setSaving(false);
    }
  }

  async function deleteChecklist(id: number) {
    if (!confirm('Remover checklist?')) return;
    try {
      await api.delete(`/checklists/${id}`);
      await loadChecklists();
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Nao foi possivel remover o checklist.');
    }
  }

  async function saveItem() {
    if (!activeId || !itemForm.title.trim()) return;
    setSaving(true);
    try {
      if (editingItemId) {
        await api.put(`/checklists/${activeId}/items/${editingItemId}`, itemForm);
      } else {
        await api.post(`/checklists/${activeId}/items`, { ...itemForm, checklist_id: activeId });
      }
      setItemForm({ title: '', sort_order: 0, is_required: true });
      setEditingItemId(null);
      await loadItems(activeId);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(item: ChecklistItem) {
    setItemForm({ title: item.title, sort_order: item.sort_order, is_required: item.is_required });
    setEditingItemId(item.id);
  }

  async function deleteItem(itemId: number) {
    if (!activeId) return;
    if (!confirm('Remover item?')) return;
    try {
      await api.delete(`/checklists/${activeId}/items/${itemId}`);
      await loadItems(activeId);
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Nao foi possivel remover o item.');
    }
  }

  if (loading) return <div className="p-8 text-center">Carregando checklists...</div>;

  return (
    <div className="space-y-6">
      {showHeader && (
        <div className="rounded-3xl border border-white/60 bg-white/70 shadow-xl shadow-orange-100/40 backdrop-blur px-6 py-5">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Checklist Cirurgico</p>
          <h1 className="text-3xl font-semibold text-slate-900 font-display">Checklists de preparo</h1>
          <p className="text-sm text-slate-500">Organize itens obrigatorios por tipo de procedimento.</p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[320px_1fr] gap-6">
        <div className="rounded-3xl border border-white/70 bg-white/80 p-5 shadow">
          <h2 className="text-sm font-semibold text-slate-500 uppercase">Checklists</h2>
          <div className="mt-3 space-y-2">
            {checklists.map((checklist) => (
              <button
                key={checklist.id}
                onClick={() => setActiveId(checklist.id)}
                className={`w-full text-left rounded-2xl px-4 py-3 text-sm font-medium border transition ${
                  checklist.id === activeId
                    ? 'border-orange-400 bg-orange-50 text-orange-700'
                    : 'border-slate-200 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>{checklist.name}</span>
                  {checklist.is_default && (
                    <span className="text-[10px] uppercase tracking-wide text-orange-500">Padrao</span>
                  )}
                </div>
                {checklist.procedure_name && (
                  <p className="text-xs text-slate-400 mt-1">{checklist.procedure_name}</p>
                )}
              </button>
            ))}
          </div>

          <div className="mt-6 border-t border-slate-200 pt-4 space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase">Novo checklist</p>
            <input
              value={checklistForm.name}
              onChange={(e) => setChecklistForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Nome do checklist"
              className="w-full border rounded-xl px-3 py-2 text-sm"
            />
            <input
              value={checklistForm.procedure_name}
              onChange={(e) => setChecklistForm((p) => ({ ...p, procedure_name: e.target.value }))}
              placeholder="Procedimento (opcional)"
              className="w-full border rounded-xl px-3 py-2 text-sm"
            />
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={checklistForm.is_default}
                onChange={(e) => setChecklistForm((p) => ({ ...p, is_default: e.target.checked }))}
              />
              Definir como padrao
            </label>
            <button
              onClick={createChecklist}
              disabled={saving}
              className="w-full bg-slate-900 text-white text-sm font-semibold px-4 py-2 rounded-xl"
            >
              {saving ? 'Salvando...' : 'Criar checklist'}
            </button>
          </div>

          {activeId && (
            <button
              onClick={() => deleteChecklist(activeId)}
              className="mt-4 w-full text-xs text-rose-500 hover:text-rose-600"
            >
              Remover checklist selecionado
            </button>
          )}
        </div>

        <div className="rounded-3xl border border-white/70 bg-white/80 p-6 shadow">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Itens do checklist</h2>
              <p className="text-sm text-slate-500">Marque itens obrigatorios para liberar etapas do funil.</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-5">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-slate-500 uppercase">Novo item</p>
              <input
                value={itemForm.title}
                onChange={(e) => setItemForm((s) => ({ ...s, title: e.target.value }))}
                placeholder="Titulo do item"
                className="w-full border rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="number"
                value={itemForm.sort_order}
                onChange={(e) => setItemForm((s) => ({ ...s, sort_order: Number(e.target.value) || 0 }))}
                className="w-full border rounded-xl px-3 py-2 text-sm"
                placeholder="Ordem"
              />
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={itemForm.is_required}
                  onChange={(e) => setItemForm((s) => ({ ...s, is_required: e.target.checked }))}
                />
                Item obrigatorio
              </label>
              <button
                onClick={saveItem}
                disabled={saving}
                className="w-full bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2 rounded-xl"
              >
                {saving ? 'Salvando...' : editingItemId ? 'Atualizar item' : 'Criar item'}
              </button>
            </div>

            <div className="space-y-3">
              {orderedItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-400">Ordem {item.sort_order}</p>
                    {item.is_required && (
                      <span className="text-[10px] uppercase tracking-wide text-orange-500">Obrigatorio</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => startEdit(item)}
                      className="text-xs text-slate-500 hover:text-slate-700"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => deleteItem(item.id)}
                      className="text-xs text-rose-500 hover:text-rose-600"
                    >
                      Remover
                    </button>
                  </div>
                </div>
              ))}
              {orderedItems.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
                  Nenhum item cadastrado.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
