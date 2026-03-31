"use client";
import { useCallback, useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import api from '../../lib/api';

interface Pipeline {
  id: number;
  name: string;
  is_default: boolean;
}

interface Stage {
  id: number;
  name: string;
  order: number;
  color: string;
  sla_hours: number | null;
  is_won: boolean;
  is_lost: boolean;
  requires_checklist_complete: boolean;
  pipeline_id: number;
}

interface Budget {
  id: number;
  patient_name: string;
  procedure_name: string;
  total_amount: number;
  status: string;
  probability_score: number;
  pipeline_id?: number | null;
  pipeline_stage_id?: number | null;
  patient_email?: string | null;
  patient_phone?: string | null;
  lost_reason?: string | null;
  lost_reason_details?: string | null;
  checklist_id?: number | null;
  stage_entered_at?: string | null;
  card_sla_hours?: number | null;
  is_archived?: boolean;
  surgery_value?: number | null;
  doctor_id?: number | null;
  observations?: string | null;
  created_at?: string | null;
}

interface CrmTask {
  id: number;
  title: string;
  done: boolean;
  due_date?: string | null;
}

interface CrmNote {
  id: number;
  text: string;
  note_type: string;
  created_at: string;
}

interface BudgetDetail extends Budget {
  tasks: CrmTask[];
  notes: CrmNote[];
}

interface SPINResult {
  objection_detected: string;
  spin_diagnosis: string;
  whatsapp_messages: string[];
  spin_questions: string[];
  suggested_next_action: string;
}

interface Checklist {
  id: number;
  name: string;
  procedure_name?: string | null;
  is_default: boolean;
}

interface ChecklistItem {
  id: number;
  title: string;
  is_required: boolean;
  sort_order: number;
}

interface DealChecklistStatus {
  checklist_item_id: number;
  done: boolean;
}

function fmtBRL(v: number) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function noteTypeLabel(t: string) {
  const MAP: Record<string, string> = {
    note: '📝 Anotacao',
    call: '📞 Ligacao',
    email: '✉️ E-mail',
    whatsapp: '💬 WhatsApp',
    meeting: '🤝 Reuniao',
  };
  return MAP[t] ?? t;
}

function StageChip({ stage }: { stage: Stage }) {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold"
      style={{ background: `${stage.color}20`, color: stage.color }}
    >
      <span className="h-2 w-2 rounded-full" style={{ background: stage.color }} />
      {stage.name}
    </span>
  );
}

/* ─── SLA Timer — relógio regressivo por card ─────────────────── */
function SlaTimer({
  enteredAt,
  slaHours,
  budgetId,
  patientName,
  notified,
  onNotify,
}: {
  enteredAt: string | null | undefined;
  slaHours: number | null | undefined;
  budgetId: number;
  patientName: string;
  notified: Set<number>;
  onNotify: (id: number) => void;
}) {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (!enteredAt || !slaHours || slaHours > 99999) return;
    // Força interpretação como UTC — SQLite salva sem sufixo 'Z', JS leria como horário local
    const enteredAtUtc = enteredAt.endsWith('Z') || enteredAt.includes('+') ? enteredAt : enteredAt + 'Z';
    const deadline = new Date(enteredAtUtc).getTime() + slaHours * 60 * 1000;
    const tick = () => {
      const diff = deadline - Date.now();
      setRemaining(diff);
      if (diff <= 0 && !notified.has(budgetId)) {
        onNotify(budgetId);
        if (typeof window !== 'undefined' && Notification.permission === 'granted') {
          const body = `${patientName} está aguardando! O prazo expirou agora.`;
          const tag = `sla-${budgetId}`;
          if ('serviceWorker' in navigator) {
            navigator.serviceWorker.ready.then((reg) => {
              // postMessage ao SW → showNotification funciona em iOS PWA e Android
              if (reg.active) {
                reg.active.postMessage({ type: 'SLA_EXPIRED', body, tag });
              } else {
                reg.showNotification('🚨 Atendimento ATRASADO — doc.flow', {
                  body, icon: '/icon-192.png', badge: '/icon-192.png',
                  tag, requireInteraction: true,
                });
              }
            }).catch(() => new Notification('🚨 Atendimento ATRASADO — doc.flow', { body, icon: '/icon-192.png' }));
          } else {
            new Notification('🚨 Atendimento ATRASADO — doc.flow', { body, icon: '/icon-192.png' });
          }
        }
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [enteredAt, slaHours, budgetId, patientName, notified, onNotify]);

  if (remaining === null) return null;

  const expired = remaining <= 0;
  const absMs = Math.abs(remaining);
  const h = Math.floor(absMs / 3600000);
  const m = Math.floor((absMs % 3600000) / 60000);
  const s = Math.floor((absMs % 60000) / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');

  const timeStr = h > 0
    ? `${pad(h)}:${pad(m)}:${pad(s)}`
    : `${pad(m)}:${pad(s)}`;

  if (expired) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-1.5 py-0.5 rounded text-white bg-red-600 animate-pulse">
        🚨 ATRASADO {timeStr}
      </span>
    );
  }

  const color = remaining < 60000
    ? 'text-red-600 bg-red-50'
    : remaining < 5 * 60000
    ? 'text-orange-600 bg-orange-50'
    : remaining < 30 * 60000
    ? 'text-yellow-600 bg-yellow-50'
    : 'text-green-700 bg-green-50';

  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-1.5 py-0.5 rounded ${color}`}>
      ⏱ {timeStr}
    </span>
  );
}

/* ─── Modal de SLA por card ───────────────────────────────────── */
function CardSlaModal({
  budget,
  onClose,
  onSaved,
}: {
  budget: Budget;
  onClose: () => void;
  onSaved: (updated: Budget) => void;
}) {
  const [deadlineInput, setDeadlineInput] = useState(() => {
    const current = budget.card_sla_hours;
    if (current && budget.stage_entered_at) {
      const enteredUtc = budget.stage_entered_at.endsWith('Z') ? budget.stage_entered_at : budget.stage_entered_at + 'Z';
      const d = new Date(new Date(enteredUtc).getTime() + current * 60000);
      return d.toISOString().slice(0, 16);
    }
    const d = new Date(Date.now() + 60 * 60000);
    return d.toISOString().slice(0, 16);
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function computeMinutes(): number | null {
    const base = budget.stage_entered_at
      ? new Date(budget.stage_entered_at.endsWith('Z') ? budget.stage_entered_at : budget.stage_entered_at + 'Z').getTime()
      : Date.now();
    const target = new Date(deadlineInput).getTime();
    const diff = Math.round((target - base) / 60000);
    return diff >= 5 ? diff : null;
  }

  async function save() {
    const minutes = computeMinutes();
    if (!minutes) {
      setError('A data deve ser pelo menos 5 minutos após o início desta etapa.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await api.patch(`/budgets/${budget.id}/sla?minutes=${minutes}`);
      onSaved(res.data);
      onClose();
    } catch {
      setError('Erro ao salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  const calendarMin = (() => {
    const base = budget.stage_entered_at
      ? new Date(budget.stage_entered_at.endsWith('Z') ? budget.stage_entered_at : budget.stage_entered_at + 'Z').getTime()
      : Date.now();
    return new Date(base + 5 * 60000).toISOString().slice(0, 16);
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">Prazo SLA da proposta</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">×</button>
        </div>
        <p className="text-sm text-slate-600 font-medium">{budget.patient_name}</p>
        <div>
          <label className="text-xs font-semibold text-slate-600 block mb-1">
            📅 Data e hora do prazo limite
          </label>
          <input
            type="datetime-local"
            min={calendarMin}
            value={deadlineInput}
            onChange={(e) => { setDeadlineInput(e.target.value); setError(''); }}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
          <p className="text-xs text-slate-400 mt-1">
            O cronômetro contará regressivamente até esta data. Ao zerar, você receberá uma notificação.
          </p>
        </div>
        {error && <p className="text-xs text-red-500">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="px-4 py-2 text-sm bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? 'Salvando...' : 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Modal Motivo de Perda (drop em LOST) ──────────────────── */
function LostReasonModal({
  budget,
  stageId,
  onConfirm,
  onClose,
}: {
  budget: Budget;
  stageId: number;
  onConfirm: (stageId: number, reason: string, details: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const reasons = ['Preço', 'Concorrente', 'Desistência', 'Sem resposta', 'Outro'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">❌ Motivo da perda</h3>
            <p className="text-xs text-slate-500 mt-0.5">{budget.patient_name} · {budget.procedure_name}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">×</button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">Motivo *</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
            >
              <option value="">Selecionar motivo</option>
              {reasons.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">Detalhes (opcional)</label>
            <textarea
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Explique o motivo com mais detalhes..."
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400 resize-none"
            />
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50">
            Cancelar
          </button>
          <button
            disabled={!reason.trim()}
            onClick={() => onConfirm(stageId, reason, details)}
            className="px-4 py-2 text-sm bg-rose-500 hover:bg-rose-600 disabled:opacity-50 text-white rounded-lg font-semibold transition"
          >
            Confirmar Perda
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Modal Agendar Cirurgia (drop em WON) ───────────────────── */
function SurgeryScheduleModal({
  budget,
  onClose,
  onSaved,
}: {
  budget: Budget;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    title: budget.patient_name
      ? `Cirurgia — ${budget.patient_name}`
      : 'Cirurgia',
    scheduled_at: '',
    hospital: '',
    address: '',
    notes: '',
    surgery_value: budget.surgery_value ? String(budget.surgery_value) : '',
  });
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<{ title: string; at: string } | null>(null);
  const [checked, setChecked] = useState(false);

  async function checkAndSave(e: React.FormEvent) {
    e.preventDefault();
    setConflict(null);
    setSaving(true);
    try {
      const isoDate = new Date(form.scheduled_at).toISOString();
      // 1) Verifica disponibilidade
      const chk = await api.get(`/calendar/check?scheduled_at=${encodeURIComponent(isoDate)}`);
      if (!chk.data.available) {
        setConflict({ title: chk.data.conflict_title, at: chk.data.conflict_at });
        setSaving(false);
        return;
      }
      // 2) Cria o evento
      await api.post('/calendar/events', {
        title: form.title,
        scheduled_at: isoDate,
        hospital: form.hospital || undefined,
        notes: form.notes ? `Endereço: ${form.address}\n${form.notes}`.trim() : (form.address || undefined),
        patient_name: budget.patient_name || undefined,
        procedure_name: budget.procedure_name || undefined,
        budget_id: budget.id,
      });
      // 3) Salva valor do procedimento se preenchido
      const rawVal = form.surgery_value.replace(/[^0-9,.]/g, '').replace(',', '.');
      const parsedVal = parseFloat(rawVal);
      if (!isNaN(parsedVal) && parsedVal > 0) {
        await api.patch(`/budgets/${budget.id}/surgery-value?value=${parsedVal}`).catch(() => {});
      }
      onSaved();
      onClose();
    } catch (err: any) {
      alert('Erro ao agendar: ' + (err?.response?.data?.detail || err.message));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">🏥 Agendar Cirurgia</h3>
            <p className="text-xs text-slate-500 mt-0.5">{budget.patient_name} · {budget.procedure_name}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">×</button>
        </div>

        {conflict && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
            <p className="font-semibold">⚠️ Conflito de horário!</p>
            <p>Já existe a cirurgia <strong>"{conflict.title}"</strong> marcada para <strong>{conflict.at}</strong>.</p>
            <p className="mt-1 text-xs">Escolha outro horário ou verifique a agenda.</p>
          </div>
        )}

        <form onSubmit={checkAndSave} className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">Título</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="text-xs font-semibold text-slate-600 block mb-1">📅 Data e Hora *</label>
              <input
                type="datetime-local"
                required
                min={new Date().toISOString().slice(0, 16)}
                value={form.scheduled_at}
                onChange={e => { setForm(p => ({ ...p, scheduled_at: e.target.value })); setConflict(null); }}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-semibold text-slate-600 block mb-1">🏥 Hospital / Local</label>
              <input
                type="text"
                placeholder="Nome do hospital"
                value={form.hospital}
                onChange={e => setForm(p => ({ ...p, hospital: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-semibold text-slate-600 block mb-1">📍 Endereço</label>
              <input
                type="text"
                placeholder="Endereço completo (opcional)"
                value={form.address}
                onChange={e => setForm(p => ({ ...p, address: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-semibold text-slate-600 block mb-1">� Valor do Procedimento</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">R$</span>
                <input
                  type="text"
                  placeholder="0,00"
                  value={form.surgery_value}
                  onChange={e => setForm(p => ({ ...p, surgery_value: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm font-medium text-orange-600 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-400"
                />
              </div>
            </div>
            <div className="col-span-2">
              <label className="text-xs font-semibold text-slate-600 block mb-1">�📝 Observações</label>
              <textarea
                rows={2}
                placeholder="Anestesia, equipes, materiais, etc."
                value={form.notes}
                onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 resize-none"
              />
            </div>
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm bg-orange-500 hover:bg-orange-600 text-white rounded-lg font-semibold disabled:opacity-50 transition"
            >
              {saving ? 'Verificando...' : '✅ Confirmar Agendamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ─── Modal de Detalhes do Card ──────────────────────────────── */
function CardModal({
  detail,
  stages,
  onClose,
  onRefresh,
}: {
  detail: BudgetDetail;
  stages: Stage[];
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [tasks, setTasks]           = useState<CrmTask[]>(detail.tasks ?? []);
  const [notes, setNotes]           = useState<CrmNote[]>(detail.notes ?? []);
  const [newTask, setNewTask]       = useState('');
  const [newNote, setNewNote]       = useState('');
  const [noteType, setNoteType]     = useState('note');
  const [lostReason, setLostReason] = useState(detail.lost_reason ?? '');
  const [lostReasonDetails, setLostReasonDetails] = useState(detail.lost_reason_details ?? '');
  const [saving, setSaving]         = useState(false);
  const [stageId, setStageId]       = useState(detail.pipeline_stage_id ?? null);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([]);
  const [checklistStatus, setChecklistStatus] = useState<DealChecklistStatus[]>([]);
  const [selectedChecklistId, setSelectedChecklistId] = useState<number | null>(detail.checklist_id ?? null);
  const [checklistLoading, setChecklistLoading] = useState(false);
  const [showAddChecklist, setShowAddChecklist] = useState(false);
  const [newChecklistForm, setNewChecklistForm] = useState({ name: '', procedure_name: '', is_default: false });
  const [savingChecklist, setSavingChecklist] = useState(false);
  // SPIN
  const [showSpin, setShowSpin]     = useState(false);
  const [spinMsg, setSpinMsg]       = useState('');
  const [spinObjType, setSpinObjType] = useState('');
  const [spinResult, setSpinResult] = useState<SPINResult | null>(null);
  const [spinLoading, setSpinLoading] = useState(false);

  const phone    = detail.patient_phone?.replace(/\D/g, '') ?? '';
  const waLink   = phone ? `https://wa.me/55${phone}` : null;
  const mailLink = detail.patient_email ? `mailto:${detail.patient_email}` : null;
  const curStage = stages.find((s) => s.id === stageId);

  async function moveStage(newStageId: number) {
    const targetStage = stages.find((s) => s.id === newStageId);
    if (targetStage?.is_lost && !lostReason.trim()) {
      alert('Informe o motivo da perda antes de mover para esta etapa.');
      return;
    }
    setStageId(newStageId);
    await api.patch(`/pipelines/budgets/${detail.id}/stage`, {
      stage_id: newStageId,
      lost_reason: lostReason || undefined,
      lost_reason_details: lostReasonDetails || undefined,
    });
    onRefresh();
  }
  async function saveLostReason() {
    if (!lostReason.trim()) return;
    setSaving(true);
    await api.patch(`/pipelines/budgets/${detail.id}/stage`, {
      stage_id: stageId,
      lost_reason: lostReason,
      lost_reason_details: lostReasonDetails || undefined,
    });
    setSaving(false);
    onRefresh();
  }
  async function addTask() {
    if (!newTask.trim()) return;
    const res = await api.post(`/crm/budgets/${detail.id}/tasks`, { title: newTask });
    setTasks((p) => [...p, res.data]); setNewTask('');
  }
  async function toggleTask(task: CrmTask) {
    const res = await api.patch(`/crm/tasks/${task.id}`, {});
    setTasks((p) => p.map((t) => (t.id === task.id ? res.data : t)));
  }
  async function deleteTask(id: number) {
    await api.delete(`/crm/tasks/${id}`);
    setTasks((p) => p.filter((t) => t.id !== id));
  }
  async function addNote() {
    if (!newNote.trim()) return;
    const res = await api.post(`/crm/budgets/${detail.id}/notes`, { text: newNote, note_type: noteType });
    setNotes((p) => [res.data, ...p]); setNewNote('');
  }
  async function deleteNote(id: number) {
    await api.delete(`/crm/notes/${id}`);
    setNotes((p) => p.filter((n) => n.id !== id));
  }
  async function analyzeSpin() {
    if (!spinMsg.trim()) return;
    setSpinLoading(true); setSpinResult(null);
    try {
      const res = await api.post('/ai/spin_reply', {
        patient_message: spinMsg,
        objection_type: spinObjType || null,
        budget_id: detail.id,
      });
      setSpinResult(res.data);
    } finally { setSpinLoading(false); }
  }
  async function saveMsgAsNote(text: string) {
    const res = await api.post(`/crm/budgets/${detail.id}/notes`, { text: `[SPIN] ${text}`, note_type: 'whatsapp' });
    setNotes((p) => [res.data, ...p]);
  }

  const statusMap = useMemo(() => {
    const map = new Map<number, boolean>();
    checklistStatus.forEach((s) => map.set(s.checklist_item_id, s.done));
    return map;
  }, [checklistStatus]);

  const orderedItems = useMemo(
    () => [...checklistItems].sort((a, b) => a.sort_order - b.sort_order),
    [checklistItems]
  );

  const loadChecklistDetails = useCallback(async (checklistId: number) => {
    setChecklistLoading(true);
    try {
      const [itemsRes, statusRes] = await Promise.all([
        api.get(`/checklists/${checklistId}/items`),
        api.get(`/checklists/budgets/${detail.id}/status`),
      ]);
      setChecklistItems(itemsRes.data);
      setChecklistStatus(statusRes.data);
    } finally {
      setChecklistLoading(false);
    }
  }, [detail.id]);

  const loadChecklists = useCallback(async () => {
    const res = await api.get('/checklists/');
    setChecklists(res.data);
  }, []);

  useEffect(() => {
    loadChecklists().catch(() => setChecklists([]));
  }, [loadChecklists]);

  useEffect(() => {
    if (selectedChecklistId) {
      loadChecklistDetails(selectedChecklistId).catch(() => {
        setChecklistItems([]);
        setChecklistStatus([]);
      });
    } else {
      setChecklistItems([]);
      setChecklistStatus([]);
    }
  }, [selectedChecklistId, loadChecklistDetails]);

  async function assignChecklist(checklistId: number) {
    const prev = selectedChecklistId;
    setSelectedChecklistId(checklistId); // atualização otimista imediata
    try {
      await api.post(`/checklists/budgets/${detail.id}/assign/${checklistId}`);
    } catch (err: any) {
      setSelectedChecklistId(prev); // rollback
      alert(err?.response?.data?.detail || 'Erro ao associar checklist.');
    }
  }

  async function handleCreateChecklist() {
    if (!newChecklistForm.name.trim()) return;
    setSavingChecklist(true);
    try {
      const res = await api.post('/checklists/', {
        name: newChecklistForm.name,
        procedure_name: newChecklistForm.procedure_name || null,
        is_default: newChecklistForm.is_default,
      });
      await loadChecklists();
      setShowAddChecklist(false);
      setNewChecklistForm({ name: '', procedure_name: '', is_default: false });
      assignChecklist(res.data.id);
    } finally {
      setSavingChecklist(false);
    }
  }

  async function toggleChecklistItem(itemId: number, nextDone: boolean) {
    await api.patch(`/checklists/budgets/${detail.id}/status/${itemId}?done=${nextDone}`);
    setChecklistStatus((prev) => {
      const existing = prev.find((p) => p.checklist_item_id === itemId);
      if (existing) {
        return prev.map((p) => (p.checklist_item_id === itemId ? { ...p, done: nextDone } : p));
      }
      return [...prev, { checklist_item_id: itemId, done: nextDone }];
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 overflow-y-auto py-10">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl mx-4">
        <div className="flex items-start justify-between p-6 border-b border-slate-200">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900 font-display">{detail.patient_name}</h2>
            <p className="text-sm text-slate-500">{detail.procedure_name}</p>
            {curStage && (
              <div className="mt-3">
                <StageChip stage={curStage} />
              </div>
            )}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">×</button>
        </div>
        <div className="p-6 space-y-6">
          <div className="flex gap-3 flex-wrap items-center">
            {waLink && (
              <a
                href={waLink}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white text-sm px-4 py-2 rounded-full transition"
              >
                💬 WhatsApp
              </a>
            )}
            {mailLink && (
              <a
                href={mailLink}
                className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-sm px-4 py-2 rounded-full transition"
              >
                ✉️ E-mail
              </a>
            )}
            <span className="text-sm font-bold text-orange-600">{fmtBRL(detail.total_amount)}</span>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Mover para etapa</p>
            <div className="flex flex-wrap gap-2">
              {stages.map((s) => (
                <button
                  key={s.id}
                  onClick={() => moveStage(s.id)}
                  className={`text-xs px-3 py-1 rounded-full border font-medium transition ${
                    stageId === s.id ? 'text-white border-transparent' : 'text-slate-600 border-slate-200 hover:border-slate-400'
                  }`}
                  style={stageId === s.id ? { background: s.color, borderColor: s.color } : {}}
                >
                  {s.name}
                </button>
              ))}
            </div>
            {curStage?.requires_checklist_complete && (
              <p className="mt-2 text-xs text-amber-600">Esta etapa exige checklist completo.</p>
            )}
          </div>
          {curStage?.is_lost && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500 uppercase">Motivo da perda</p>
              <div className="flex gap-2">
                <input
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
                  placeholder="Descreva o motivo..."
                  className="flex-1 border rounded-lg px-3 py-2 text-sm"
                />
                <button
                  onClick={saveLostReason}
                  disabled={saving}
                  className="bg-orange-500 hover:bg-orange-600 text-white text-sm px-4 py-2 rounded-lg transition"
                >
                  {saving ? '...' : 'Salvar'}
                </button>
              </div>
              <textarea
                value={lostReasonDetails}
                onChange={(e) => setLostReasonDetails(e.target.value)}
                placeholder="Detalhes adicionais (opcional)"
                className="w-full border rounded-lg px-3 py-2 text-sm"
                rows={3}
              />
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500 uppercase">Checklist cirurgico</p>
                <button
                  onClick={() => setShowAddChecklist((v) => !v)}
                  className="text-xs font-medium text-orange-600 hover:text-orange-700 border border-orange-300 hover:border-orange-400 rounded-lg px-2 py-1 transition"
                >
                  + Adicionar Checklist
                </button>
              </div>
              {showAddChecklist && (
                <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 space-y-2">
                  <p className="text-xs font-semibold text-orange-700">Novo checklist</p>
                  <input
                    value={newChecklistForm.name}
                    onChange={(e) => setNewChecklistForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Nome do checklist"
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    value={newChecklistForm.procedure_name}
                    onChange={(e) => setNewChecklistForm((p) => ({ ...p, procedure_name: e.target.value }))}
                    placeholder="Procedimento (opcional)"
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                  <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={newChecklistForm.is_default}
                      onChange={(e) => setNewChecklistForm((p) => ({ ...p, is_default: e.target.checked }))}
                    />
                    Definir como padrão
                  </label>
                  <div className="flex gap-2">
                    <button
                      onClick={handleCreateChecklist}
                      disabled={savingChecklist || !newChecklistForm.name.trim()}
                      className="flex-1 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-xs font-semibold rounded-lg px-3 py-2 transition"
                    >
                      {savingChecklist ? 'Salvando...' : 'Salvar'}
                    </button>
                    <button
                      onClick={() => { setShowAddChecklist(false); setNewChecklistForm({ name: '', procedure_name: '', is_default: false }); }}
                      className="text-xs text-slate-500 hover:text-slate-700 border rounded-lg px-3 py-2 transition"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2">
                <select
                  value={selectedChecklistId ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    const next = Number(val);
                    if (!next) return;
                    assignChecklist(next);
                  }}
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="">Selecionar checklist</option>
                  {checklists.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.procedure_name ? ` - ${c.procedure_name}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                {checklistLoading && <p className="text-xs text-slate-400">Carregando checklist...</p>}
                {!checklistLoading && selectedChecklistId && orderedItems.length === 0 && (
                  <p className="text-xs text-slate-400">Checklist sem itens.</p>
                )}
                {!selectedChecklistId && (
                  <p className="text-xs text-slate-400">Associe um checklist para acompanhar o preparo.</p>
                )}
                {!checklistLoading && orderedItems.length > 0 && (
                  <ul className="space-y-2">
                    {orderedItems.map((item) => {
                      const done = statusMap.get(item.id) ?? false;
                      return (
                        <li key={item.id} className="flex items-center gap-3 text-sm">
                          <input
                            type="checkbox"
                            checked={done}
                            onChange={() => toggleChecklistItem(item.id, !done)}
                            className="h-4 w-4"
                          />
                          <span className={done ? 'line-through text-slate-400' : 'text-slate-700'}>
                            {item.title}
                          </span>
                          {item.is_required && (
                            <span className="text-[10px] uppercase tracking-wide text-orange-500">Obrigatorio</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
            <div className="space-y-4">
              <p className="text-xs font-semibold text-slate-500 uppercase">Tarefas</p>
              <div className="flex gap-2">
                <input
                  value={newTask}
                  onChange={(e) => setNewTask(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addTask()}
                  placeholder="Nova tarefa..."
                  className="flex-1 border rounded-lg px-3 py-2 text-sm"
                />
                <button onClick={addTask} className="bg-slate-900 text-white text-sm px-4 rounded-lg">+</button>
              </div>
              <ul className="space-y-2">
                {tasks.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 text-sm">
                    <input type="checkbox" checked={t.done} onChange={() => toggleTask(t)} className="w-4 h-4" />
                    <span className={t.done ? 'line-through text-slate-400 flex-1' : 'flex-1'}>{t.title}</span>
                    <button onClick={() => deleteTask(t.id)} className="text-slate-300 hover:text-orange-500 text-xs">✕</button>
                  </li>
                ))}
                {tasks.length === 0 && <li className="text-xs text-slate-400 italic">Nenhuma tarefa.</li>}
              </ul>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Historico</p>
            <div className="flex gap-2 mb-3 flex-wrap">
              <select value={noteType} onChange={(e) => setNoteType(e.target.value)}
                className="border rounded-lg px-2 py-2 text-sm bg-white">
                <option value="note">Anotação</option>
                <option value="call">Ligação</option>
                <option value="email">E-mail</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="meeting">Reunião</option>
              </select>
              <input value={newNote} onChange={(e) => setNewNote(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addNote()}
                placeholder="Registrar interacao..." className="flex-1 border rounded-lg px-3 py-2 text-sm min-w-0" />
              <button onClick={addNote} className="bg-slate-900 text-white text-sm px-4 rounded-lg">+</button>
            </div>
            <ul className="space-y-3 max-h-52 overflow-y-auto pr-1">
              {notes.map((n) => (
                <li key={n.id} className="flex gap-3 items-start text-sm border-l-2 border-orange-200 pl-3">
                  <div className="flex-1">
                    <span className="text-xs text-orange-500 font-medium">{noteTypeLabel(n.note_type)}</span>
                    <p className="text-slate-700">{n.text}</p>
                    <span className="text-xs text-slate-400">{new Date(n.created_at).toLocaleString('pt-BR')}</span>
                  </div>
                  <button onClick={() => deleteNote(n.id)} className="text-slate-300 hover:text-orange-500 text-xs">✕</button>
                </li>
              ))}
              {notes.length === 0 && <li className="text-xs text-slate-400 italic">Nenhuma interacao registrada.</li>}
            </ul>
          </div>

          {/* ── Assistente SPIN ── */}
          <div className="border border-violet-200 rounded-xl overflow-hidden">
            <button
              onClick={() => { setShowSpin(!showSpin); setSpinResult(null); }}
              className="w-full flex items-center justify-between px-4 py-3 bg-gradient-to-r from-violet-50 to-indigo-50 hover:from-violet-100 transition text-sm font-semibold text-violet-700"
            >
              <span>🧠 Assistente SPIN — Analisar Objecao</span>
              <span className="text-violet-400">{showSpin ? '▲' : '▼'}</span>
            </button>
            {showSpin && (
              <div className="p-4 space-y-3 bg-white">
                <select
                  value={spinObjType} onChange={(e) => setSpinObjType(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="">Tipo de objeção (opcional)</option>
                  <option value="preco">💸 Preco</option>
                  <option value="tempo">⏰ Tempo / Urgência</option>
                  <option value="medo">😰 Medo / Insegurança</option>
                  <option value="comparar">🔍 Comparando concorrentes</option>
                  <option value="indecisao">🤔 Indecisão</option>
                  <option value="outro">❓ Outro</option>
                </select>
                <textarea
                  value={spinMsg} onChange={(e) => setSpinMsg(e.target.value)}
                  rows={3}
                  placeholder="Cole a mensagem do paciente ou descreva a objecao..."
                  className="w-full border rounded-lg px-3 py-2 text-sm resize-none"
                />
                <button
                  onClick={analyzeSpin} disabled={spinLoading || !spinMsg.trim()}
                  className="w-full bg-violet-600 hover:bg-violet-700 disabled:bg-gray-300 text-white py-2 rounded-lg text-sm font-semibold transition"
                >
                  {spinLoading ? 'Analisando...' : '🔍 Analisar com SPIN'}
                </button>
                {spinResult && (
                  <div className="space-y-3 pt-1">
                    <div className="bg-violet-50 rounded-lg p-3 text-xs">
                      <span className="font-semibold text-violet-700">Objeção detectada: </span>
                      <span className="text-violet-900">{spinResult.objection_detected}</span>
                      {spinResult.spin_diagnosis && (
                        <p className="text-gray-600 mt-1">{spinResult.spin_diagnosis}</p>
                      )}
                    </div>
                    {spinResult.whatsapp_messages.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase mb-2">💬 Mensagens sugeridas para WhatsApp</p>
                        <div className="space-y-2">
                          {spinResult.whatsapp_messages.map((msg, i) => (
                            <div key={i} className="flex gap-2 items-start bg-green-50 rounded-lg p-2 text-xs">
                              <p className="flex-1 text-gray-800">{msg}</p>
                              <button
                                onClick={() => saveMsgAsNote(msg)}
                                className="text-green-700 hover:text-green-900 font-semibold whitespace-nowrap"
                                title="Salvar no histórico"
                              >
                                + Nota
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {spinResult.spin_questions.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase mb-2">❓ Perguntas SPIN</p>
                        <ul className="space-y-1">
                          {spinResult.spin_questions.map((q, i) => (
                            <li key={i} className="text-xs text-gray-700 flex gap-2 items-start">
                              <span className="text-indigo-400 font-bold mt-0.5">→</span> {q}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="bg-amber-50 rounded-lg p-3 text-xs">
                      <span className="font-semibold text-amber-700">Próxima ação: </span>
                      <span className="text-amber-900">{spinResult.suggested_next_action}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Modal Novo Lead ────────────────────────────────────────── */
function NewLeadModal({
  onClose,
  onCreated,
  pipelineId,
  defaultStageId,
}: {
  onClose: () => void;
  onCreated: () => void;
  pipelineId: number | null;
  defaultStageId: number | null;
}) {
  const [name, setName]     = useState('');
  const [phone, setPhone]   = useState('');
  const [proc, setProc]     = useState('');
  const [value, setValue]   = useState('');
  const [saving, setSaving] = useState(false);

  async function create() {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const raw = value.replace(/[^0-9,.]/g, '').replace(',', '.');
      const surgeryVal = parseFloat(raw);
      const res = await api.post('/budgets/', {
        patient_name: name, patient_phone: phone,
        procedure_name: proc || 'A definir', doctor_name: '',
        hospital_material: 0, anesthetist: 0, surgical_team: 0, other_costs: 0,
        pipeline_id: pipelineId ?? undefined,
        pipeline_stage_id: defaultStageId ?? undefined,
      });
      // Salva o valor do procedimento se preenchido
      if (!isNaN(surgeryVal) && surgeryVal > 0 && res?.data?.id) {
        await api.patch(`/budgets/${res.data.id}/surgery-value?value=${surgeryVal}`).catch(() => {});
      }
      onCreated(); onClose();
    } catch (err: any) {
      alert('Erro ao criar lead: ' + (err?.response?.data?.detail || err.message));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">Novo Lead</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
        </div>
        <div className="space-y-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do paciente *"
            className="w-full border rounded-lg px-3 py-2 text-sm" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="WhatsApp / Telefone"
            className="w-full border rounded-lg px-3 py-2 text-sm" />
          <input value={proc} onChange={(e) => setProc(e.target.value)} placeholder="Procedimento"
            className="w-full border rounded-lg px-3 py-2 text-sm" />
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">R$</span>
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="0,00"
              className="w-full border rounded-lg pl-9 pr-3 py-2 text-sm font-medium text-orange-600 placeholder:text-slate-300"
            />
          </div>
          <button onClick={create} disabled={saving || !name.trim()}
            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-300 text-white py-2 rounded-lg text-sm font-semibold transition">
            {saving ? 'Criando...' : 'Criar Lead'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Página Principal ───────────────────────────────────────── */
export default function CRMPage() {
  const [pipelines, setPipelines]     = useState<Pipeline[]>([]);
  const [stages, setStages]           = useState<Stage[]>([]);
  const [budgets, setBudgets]         = useState<Budget[]>([]);
  const [detail, setDetail]           = useState<BudgetDetail | null>(null);
  const [showNewLead, setShowNewLead] = useState(false);
  const [dragOver, setDragOver]       = useState<number | null>(null);
  const [loading, setLoading]         = useState(true);
  const [hasToken, setHasToken]       = useState(false);
  const [loadError, setLoadError]     = useState<string | null>(null);
  const [activePipelineId, setActivePipelineId] = useState<number | null>(null);
  const [editCardSla, setEditCardSla] = useState<Budget | null>(null);
  const [editValueBudgetId, setEditValueBudgetId] = useState<number | null>(null);
  const [editValueInput, setEditValueInput] = useState('');
  const [notifiedIds, setNotifiedIds] = useState<Set<number>>(new Set());
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [surgerySchedule, setSurgerySchedule] = useState<Budget | null>(null);
  const [pendingLostDrop, setPendingLostDrop] = useState<{ budget: Budget; stageId: number } | null>(null);
  const [doctors, setDoctors]         = useState<{ id: number; name: string }[]>([]);
  const [filterDoctorId, setFilterDoctorId] = useState<number | null>(null);
  const [listSearch, setListSearch]   = useState('');
  const [listStatusFilter, setListStatusFilter] = useState<string>('');
  const [listDetailId, setListDetailId] = useState<number | null>(null);

  function moveBackToOrcamento(budget: Budget) {
    // Encontra o stage "Orçamento Enviado" pelo nome (normalizado) ou pega o último stage Regular
    const regularStages = orderedStages.filter((s) => !s.is_won && !s.is_lost);
    const orcamento = regularStages.find((s) =>
      s.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes('orcamento')
    ) ?? regularStages[regularStages.length - 1];
    if (!orcamento) { alert('Nenhum estágio disponível para mover o card.'); return; }
    moveCard(budget.id, orcamento.id);
  }

  // Registrar Service Worker + solicitar permissão de notificação
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Registra SW para notificações funcionarem mesmo com aba em background (mobile)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
    // Mostra banner de instalação no iOS se não estiver instalado como PWA
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as any).standalone === true;
    if (isIos && !isStandalone) {
      setShowInstallBanner(true);
    }
  }, []);

  const handleNotify = useCallback((id: number) => {
    setNotifiedIds((prev) => new Set(prev).add(id));
  }, []);

  const loadPipelines = useCallback(async () => {
    const res = await api.get('/pipelines/');
    setPipelines(res.data);
    const defaultPipeline = res.data.find((p: Pipeline) => p.is_default) ?? res.data[0];
    setActivePipelineId(defaultPipeline?.id ?? null);
  }, []);

  const load = useCallback(async (pipelineId: number) => {
    setLoadError(null);
    setLoading(true);
    try {
      const [sRes, bRes] = await Promise.all([
        api.get(`/pipelines/${pipelineId}/stages`),
        api.get('/budgets/'),
      ]);
      setStages(sRes.data.sort((a: Stage, b: Stage) => a.order - b.order));
      setBudgets(bRes.data);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 401) {
        setHasToken(false);
        setLoadError('Voce precisa estar logado para acessar o CRM.');
        return;
      }
      setLoadError('Nao foi possivel carregar o CRM no momento.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setHasToken(false);
      setLoading(false);
      return;
    }
    setHasToken(true);
    loadPipelines().catch(() => setPipelines([]));
    api.get('/doctors/').then(r => setDoctors(r.data)).catch(() => {});
  }, [loadPipelines]);

  useEffect(() => {
    if (!activePipelineId) return;
    load(activePipelineId);
  }, [activePipelineId, load]);

  async function openDetail(id: number) {
    const res = await api.get(`/budgets/${id}/detail`);
    setDetail(res.data);
  }

  async function moveCard(budgetId: number, newStageId: number, lostReason?: string, lostReasonDetails?: string): Promise<void> {
    try {
      await api.patch(`/pipelines/budgets/${budgetId}/stage`, {
        stage_id: newStageId,
        lost_reason: lostReason,
        lost_reason_details: lostReasonDetails,
      });
      setBudgets((prev) => prev.map((b) =>
        b.id === budgetId ? { ...b, pipeline_stage_id: newStageId, pipeline_id: activePipelineId ?? b.pipeline_id, lost_reason: lostReason ?? b.lost_reason } : b
      ));

      // Confete + som ao fechar deal (stage is_won)
      const targetStage = stages.find(s => s.id === newStageId);
      if (targetStage?.is_won) {
        confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
        try {
          const audio = new Audio('data:audio/wav;base64,UklGRl9vT19teleXBlaWVlZnJtdAABAAgAIlZAAAJVQAAAEABAABkY');
          audio.volume = 0.3;
          audio.play().catch(() => {});
        } catch {}
      }
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Nao foi possivel mover o card.';
      alert(msg);
    }
  }

  function handleDragStart(e: React.DragEvent, budgetId: number) {
    e.dataTransfer.setData('budgetId', budgetId.toString());
  }
  function handleDragOver(e: React.DragEvent, stageId: number) {
    e.preventDefault();
    setDragOver(stageId);
  }
  function handleDrop(e: React.DragEvent, stageId: number) {
    e.preventDefault(); setDragOver(null);
    const budgetId = parseInt(e.dataTransfer.getData('budgetId'), 10);
    const targetStage = stages.find((s) => s.id === stageId);
    const budget = budgets.find((b) => b.id === budgetId);
    if (!budget) return;
    if (targetStage?.is_won) {
      moveCard(budgetId, stageId).then(() => setSurgerySchedule(budget));
    } else if (targetStage?.is_lost) {
      setPendingLostDrop({ budget, stageId });
    } else {
      moveCard(budgetId, stageId);
    }
  }

  async function archiveBudget(id: number) {
    if (!confirm('Arquivar este card? Ele poderá ser visualizado e restaurado na página de Arquivados.')) return;
    await api.patch(`/budgets/${id}/archive`);
    setBudgets((prev) => prev.filter((b) => b.id !== id));
  }

  async function saveSurgeryValue(budgetId: number) {
    const raw = editValueInput.replace(/[^0-9,.]/g, '').replace(',', '.');
    const value = parseFloat(raw);
    if (isNaN(value) || value < 0) { alert('Valor inválido.'); return; }
    try {
      await api.patch(`/budgets/${budgetId}/surgery-value?value=${value}`);
      setBudgets((prev) => prev.map((b) => b.id === budgetId ? { ...b, surgery_value: value } : b));
      setEditValueBudgetId(null);
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Erro ao salvar valor.');
    }
  }

  async function deleteBudgetCard(id: number) {
    if (!confirm('Excluir permanentemente este card? Esta ação não pode ser desfeita.')) return;
    try {
      await api.delete(`/budgets/${id}`);
      setBudgets((prev) => prev.filter((b) => b.id !== id));
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Erro ao excluir.');
    }
  }

  const orderedStages = useMemo(
    () => [...stages].sort((a, b) => a.order - b.order),
    [stages]
  );

  const activePipeline = pipelines.find((p) => p.id === activePipelineId) ?? null;

  const visibleBudgets = useMemo(() => {
    let result = budgets;
    if (activePipelineId) result = result.filter((b) => b.pipeline_id === activePipelineId || !b.pipeline_id);
    if (filterDoctorId)   result = result.filter((b) => b.doctor_id === filterDoctorId);
    return result;
  }, [budgets, activePipelineId, filterDoctorId]);

  const unassigned = useMemo(
    () => visibleBudgets.filter((b) => !b.pipeline_stage_id),
    [visibleBudgets]
  );

  const totalByStage = (stageId: number) =>
    visibleBudgets.filter((b) => b.pipeline_stage_id === stageId).reduce((s, b) => s + (b.total_amount ?? 0), 0);

  const defaultStageId = orderedStages[0]?.id ?? null;

  if (loading) return <div className="flex items-center justify-center h-64 text-gray-500">Carregando CRM...</div>;

  if (!hasToken) return (
    <div className="p-8">
      <h2 className="text-xl font-bold mb-4">Acesso Restrito</h2>
      <p className="mb-4">{loadError ?? 'Você precisa estar logado para ver o CRM.'}</p>
      <a href="/login" className="bg-blue-600 text-white px-4 py-2 rounded">
        Ir para Login
      </a>
    </div>
  );

  if (loadError) return (
    <div className="p-8">
      <h2 className="text-xl font-bold mb-4">CRM</h2>
      <p className="mb-4 text-gray-600">{loadError}</p>
      <button
        onClick={() => activePipelineId && load(activePipelineId)}
        className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded"
      >
        Tentar novamente
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {showInstallBanner && (
        <div className="rounded-2xl bg-orange-50 border border-orange-200 px-4 py-3 flex items-start gap-3">
          <span className="text-2xl">📲</span>
          <div className="flex-1 text-sm text-orange-800">
            <p className="font-semibold">Instale o doc.flow para receber notificações no iPhone</p>
            <p className="text-xs mt-0.5">Toque em <strong>Compartilhar</strong> <span className="text-base">⎙</span> e depois <strong>"Adicionar à Tela de Início"</strong>. Após instalar, as notificações de SLA chegarão mesmo com a tela bloqueada.</p>
          </div>
          <button onClick={() => setShowInstallBanner(false)} className="text-orange-400 hover:text-orange-600 text-xl leading-none mt-0.5">×</button>
        </div>
      )}
      <div className="rounded-3xl border border-white/60 bg-white/70 shadow-xl shadow-orange-100/40 backdrop-blur px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="text-center">
            <h1 className="text-lg text-slate-700 font-medium" style={{ fontFamily: 'var(--font-bebas)' }}>Pipeline Médico</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={filterDoctorId ?? ''}
              onChange={(e) => setFilterDoctorId(e.target.value ? Number(e.target.value) : null)}
              className="border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white"
            >
              <option value="">Todos os médicos</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select
              value={listStatusFilter}
              onChange={(e) => setListStatusFilter(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white"
            >
              <option value="">Todos os status</option>
              <option value="new">Ativo</option>
              <option value="won">Fechado</option>
              <option value="lost">Não fechou</option>
              <option value="cooling">Esfriando (SLA expirado)</option>
            </select>
            <input
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="Buscar paciente..."
              className="border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white min-w-[160px]"
            />
            <a
              href="/crm/config"
              className="px-4 py-2 rounded-xl text-sm font-semibold border border-slate-200 hover:border-slate-400"
            >
              Configuracoes CRM
            </a>
            <button
              onClick={() => setShowNewLead(true)}
              className="bg-orange-500 hover:bg-orange-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow"
            >
              + Novo Lead
            </button>
          </div>
        </div>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4">
        {unassigned.length > 0 && (
          <div className="flex-shrink-0 w-72 flex flex-col rounded-3xl bg-white shadow">
            <div className="rounded-t-3xl px-4 py-3 flex items-center justify-between" style={{ borderTop: '4px solid #cbd5f5' }}>
              <div>
                <span className="text-sm font-bold text-slate-600">Sem etapa</span>
                <p className="text-xs text-slate-400">Arraste para atribuir</p>
              </div>
              <span className="bg-slate-100 text-slate-500 text-xs font-semibold px-2 py-0.5 rounded-full">{unassigned.length}</span>
            </div>
            <div className="h-[480px] overflow-y-auto flex flex-col gap-2 p-3">
              {unassigned.map((budget) => (
                <div
                  key={budget.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, budget.id)}
                  onClick={() => openDetail(budget.id)}
                  className="bg-white border border-slate-200 rounded-2xl p-3 cursor-pointer hover:shadow-md hover:border-orange-300 transition select-none"
                >
                  <p className="text-sm font-semibold text-slate-900 truncate">{budget.patient_name}</p>
                  <p className="text-xs text-slate-500 truncate">{budget.procedure_name}</p>
                  <p className="text-sm font-bold text-orange-600 mt-1">{fmtBRL(budget.total_amount)}</p>
                  <div className="flex gap-2 mt-2" onClick={(e) => e.stopPropagation()}>
                    {budget.patient_phone && (
                      <a
                        href={`https://wa.me/55${budget.patient_phone.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-emerald-600 hover:underline"
                      >
                        💬 WA
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {orderedStages.map((stage) => {
          const cards = visibleBudgets.filter((b) => b.pipeline_stage_id === stage.id);
          const isOver = dragOver === stage.id;
          return (
            <div
              key={stage.id}
              onDragOver={(e) => handleDragOver(e, stage.id)}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => handleDrop(e, stage.id)}
              className={`flex-shrink-0 w-72 flex flex-col rounded-3xl transition-colors ${
                isOver ? 'bg-orange-50 ring-2 ring-orange-300' : 'bg-white'
              } shadow`}
            >
              <div
                className="rounded-t-3xl px-4 py-3 flex items-center justify-between"
                style={{ borderTop: `4px solid ${stage.color}` }}
              >
                <div>
                  <span className="text-sm font-bold text-slate-800">{stage.name}</span>
                  <p className="text-xs text-slate-400">{fmtBRL(totalByStage(stage.id))}</p>
                  {stage.requires_checklist_complete && (
                    <p className="text-[10px] uppercase tracking-wide text-orange-500">Checklist</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-slate-100 text-slate-600 text-xs font-semibold px-2 py-0.5 rounded-full">
                    {cards.length}
                  </span>
                </div>
              </div>
              <div className="h-[480px] overflow-y-auto flex flex-col gap-2 p-3">
                {cards.map((budget) => {
                  const isOrcamento = stage.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes('orcamento');
                  const isClosedStage = stage.is_won || stage.is_lost;
                  const displayValue = budget.surgery_value ?? budget.total_amount;
                  const isEditingValue = editValueBudgetId === budget.id;
                  // Calcular SLA expirado para colorir card
                  const isSlaExpired = (() => {
                    if (!budget.stage_entered_at || !budget.card_sla_hours || budget.card_sla_hours > 99999) return false;
                    const ea = budget.stage_entered_at.endsWith('Z') || budget.stage_entered_at.includes('+') ? budget.stage_entered_at : budget.stage_entered_at + 'Z';
                    return Date.now() > new Date(ea).getTime() + budget.card_sla_hours * 60 * 1000;
                  })();
                  return (
                  <div
                    key={budget.id}
                    draggable={!stages.find(s => s.id === budget.pipeline_stage_id)?.is_won}
                    onDragStart={(e) => handleDragStart(e, budget.id)}
                    onClick={() => openDetail(budget.id)}
                    className={`border rounded-2xl p-3 cursor-pointer hover:shadow-md transition select-none ${
                      isSlaExpired
                        ? 'bg-orange-50 border-orange-300 hover:border-orange-400'
                        : 'bg-white border-slate-200 hover:border-orange-300'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <p className="text-sm font-semibold text-slate-900 truncate flex-1">{budget.patient_name}</p>
                      <button
                        title="Editar valor do procedimento"
                        onClick={(e) => { e.stopPropagation(); setEditValueBudgetId(budget.id); setEditValueInput(String(displayValue ?? '')); }}
                        className="text-slate-300 hover:text-orange-500 transition text-xs leading-none flex-shrink-0"
                      >
                        💰
                      </button>
                      {isClosedStage && (
                        <button
                          title="Mover de volta para Orçamento Enviado"
                          onClick={(e) => { e.stopPropagation(); moveBackToOrcamento(budget); }}
                          className="flex-shrink-0 text-slate-400 hover:text-slate-700 transition text-xs leading-none border border-slate-200 hover:border-slate-400 rounded px-1 py-0.5"
                        >
                          ↩
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">{budget.procedure_name}</p>
                    {isEditingValue ? (
                      <div className="flex items-center gap-1 mt-1" onClick={(e) => e.stopPropagation()}>
                        <span className="text-xs text-slate-400">R$</span>
                        <input
                          autoFocus
                          value={editValueInput}
                          onChange={(e) => setEditValueInput(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') saveSurgeryValue(budget.id); if (e.key === 'Escape') setEditValueBudgetId(null); }}
                          className="w-full border border-orange-300 rounded px-2 py-0.5 text-sm font-bold text-orange-600 focus:outline-none focus:ring-1 focus:ring-orange-400"
                          placeholder="0,00"
                        />
                        <button onClick={(e) => { e.stopPropagation(); saveSurgeryValue(budget.id); }} className="text-emerald-500 hover:text-emerald-700 text-xs font-bold">✓</button>
                        <button onClick={(e) => { e.stopPropagation(); setEditValueBudgetId(null); }} className="text-slate-400 hover:text-slate-600 text-xs">✕</button>
                      </div>
                    ) : (
                      <p className="text-sm font-bold text-orange-600 mt-1">{fmtBRL(displayValue)}</p>
                    )}
                    {budget.lost_reason && (
                      <p className="text-xs text-rose-500 mt-1 truncate">❌ {budget.lost_reason}</p>
                    )}
                    <SlaTimer
                      enteredAt={budget.stage_entered_at}
                      slaHours={budget.card_sla_hours}
                      budgetId={budget.id}
                      patientName={budget.patient_name}
                      notified={notifiedIds}
                      onNotify={handleNotify}
                    />
                    {/* Observações / Linha do tempo */}
                    <div className="mt-2" onClick={(e) => e.stopPropagation()}>
                      <textarea
                        defaultValue={budget.observations || ''}
                        onBlur={async (e) => {
                          const val = e.target.value.trim();
                          if (val !== (budget.observations || '')) {
                            try {
                              await api.put(`/budgets/${budget.id}`, { patient_name: budget.patient_name, procedure_name: budget.procedure_name, observations: val || null });
                              setBudgets(prev => prev.map(b => b.id === budget.id ? { ...b, observations: val || null } : b));
                            } catch {}
                          }
                        }}
                        placeholder="Ligação dia xx, mensagem enviada via WhatsApp no dia xx"
                        rows={2}
                        className="w-full text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 resize-none focus:outline-none focus:ring-1 focus:ring-blue-400 focus:bg-white placeholder:text-slate-300"
                      />
                    </div>
                    <div className="flex gap-2 mt-2 items-center" onClick={(e) => e.stopPropagation()}>
                      {budget.patient_phone && (
                        <a
                          href={`https://wa.me/55${budget.patient_phone.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-emerald-600 hover:underline"
                        >
                          💬 WA
                        </a>
                      )}
                      {budget.patient_email && (
                        <a href={`mailto:${budget.patient_email}`} className="text-xs text-blue-600 hover:underline">
                          ✉️ Mail
                        </a>
                      )}
                      <button
                        title="Definir tempo SLA desta proposta"
                        onClick={() => setEditCardSla(budget)}
                        className="ml-auto text-slate-300 hover:text-slate-600 transition text-sm leading-none"
                      >
                        ⏱️
                      </button>
                      <button
                        title="Abrir detalhes do card"
                        onClick={() => openDetail(budget.id)}
                        className="text-slate-300 hover:text-indigo-500 transition leading-none text-sm"
                      >
                        ✏️
                      </button>
                      <button
                        title="Arquivar card"
                        onClick={() => archiveBudget(budget.id)}
                        className="text-slate-300 hover:text-amber-500 transition text-sm leading-none"
                      >
                        📦
                      </button>
                      <button
                        title="Excluir card"
                        onClick={() => deleteBudgetCard(budget.id)}
                        className="text-slate-300 hover:text-rose-500 transition text-sm leading-none"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                  );
                })}
                {cards.length === 0 && (
                  <div className="flex-1 flex items-center justify-center text-xs text-slate-300 italic min-h-[60px]">
                    Arraste um card aqui
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Lista de Todos os Leads/Orçamentos ── */}
      <div className="mt-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <h2 className="text-lg font-semibold text-slate-800 mb-3">Todos os Leads e Orçamentos</h2>
        <div className="flex flex-wrap gap-3 mb-4">
          <input
            value={listSearch}
            onChange={e => setListSearch(e.target.value)}
            placeholder="Buscar por nome, procedimento..."
            className="flex-1 min-w-[200px] border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
          <select
            value={listStatusFilter}
            onChange={e => setListStatusFilter(e.target.value)}
            className="border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white"
          >
            <option value="">Todos os status</option>
            <option value="new">Novo</option>
            <option value="sent">Enviado</option>
            <option value="negotiating">Negociando</option>
            <option value="won">Fechado</option>
            <option value="lost">Perdido</option>
          </select>
          <select
            value={filterDoctorId ?? ''}
            onChange={e => setFilterDoctorId(e.target.value ? Number(e.target.value) : null)}
            className="border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white"
          >
            <option value="">Todos os médicos</option>
            {doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500 uppercase tracking-wide">
                <th className="py-2 px-3">Paciente</th>
                <th className="py-2 px-3">Procedimento</th>
                <th className="py-2 px-3">Valor</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3">Etapa</th>
                <th className="py-2 px-3">Criado em</th>
                <th className="py-2 px-3"></th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                const q = listSearch.toLowerCase();
                return visibleBudgets
                  .filter(b => {
                    if (listStatusFilter && b.status !== listStatusFilter) return false;
                    if (q && !b.patient_name.toLowerCase().includes(q) && !(b.procedure_name || '').toLowerCase().includes(q)) return false;
                    return true;
                  })
                  .map(b => {
                    const stage = stages.find(s => s.id === b.pipeline_stage_id);
                    return (
                      <tr key={b.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-2 px-3 font-medium">{b.patient_name}</td>
                        <td className="py-2 px-3 text-slate-600">{b.procedure_name}</td>
                        <td className="py-2 px-3 text-orange-600 font-semibold">{fmtBRL(b.surgery_value ?? b.total_amount)}</td>
                        <td className="py-2 px-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                            b.status === 'won' ? 'bg-emerald-100 text-emerald-700' :
                            b.status === 'lost' ? 'bg-rose-100 text-rose-700' :
                            'bg-slate-100 text-slate-600'
                          }`}>{b.status}</span>
                        </td>
                        <td className="py-2 px-3 text-slate-500 text-xs">{stage?.name || 'Sem etapa'}</td>
                        <td className="py-2 px-3 text-slate-400 text-xs">{b.created_at ? new Date(b.created_at).toLocaleDateString('pt-BR') : ''}</td>
                        <td className="py-2 px-3">
                          <button
                            onClick={() => openDetail(b.id)}
                            className="text-xs text-blue-600 hover:text-blue-800 font-medium border border-blue-200 rounded-lg px-3 py-1 hover:bg-blue-50 transition"
                          >
                            Ver mais
                          </button>
                        </td>
                      </tr>
                    );
                  });
              })()}
            </tbody>
          </table>
        </div>
      </div>

      {detail && (
        <CardModal
          detail={detail}
          stages={orderedStages}
          onClose={() => setDetail(null)}
          onRefresh={() => activePipelineId && load(activePipelineId)}
        />
      )}
      {showNewLead && (
        <NewLeadModal
          onClose={() => setShowNewLead(false)}
          onCreated={() => activePipelineId && load(activePipelineId)}
          pipelineId={activePipelineId}
          defaultStageId={defaultStageId}
        />
      )}
      {editCardSla && (
        <CardSlaModal
          budget={editCardSla}
          onClose={() => setEditCardSla(null)}
          onSaved={(updated) => {
            setBudgets((prev) => prev.map((b) => (b.id === updated.id ? { ...b, card_sla_hours: updated.card_sla_hours } : b)));
            setEditCardSla(null);
          }}
        />
      )}
      {surgerySchedule && (
        <SurgeryScheduleModal
          budget={surgerySchedule}
          onClose={() => setSurgerySchedule(null)}
          onSaved={() => setSurgerySchedule(null)}
        />
      )}
      {pendingLostDrop && (
        <LostReasonModal
          budget={pendingLostDrop.budget}
          stageId={pendingLostDrop.stageId}
          onClose={() => setPendingLostDrop(null)}
          onConfirm={(stageId, reason, details) => {
            moveCard(pendingLostDrop.budget.id, stageId, reason, details);
            setPendingLostDrop(null);
          }}
        />
      )}
    </div>
  );
}
