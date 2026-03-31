'use client';
import { useEffect, useState } from 'react';
import api from '../../lib/api';

// ── Tipos ──────────────────────────────────────────────────────────────────────
interface SurgeryEvent {
  id: number;
  scheduled_at: string;
  title: string;
  patient_name?: string;
  procedure_name?: string;
  doctor_name?: string;
  hospital?: string;
  notes?: string;
  budget_id?: number;
  event_type?: string;
  organization_id: number;
}

interface NewEvent {
  title: string;
  scheduled_at: string;
  hospital: string;
  patient_name: string;
  procedure_name: string;
  doctor_name: string;
  notes: string;
  budget_id: string;
}

// ── Utilitários ────────────────────────────────────────────────────────────────
function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

// ── Modal de detalhes ──────────────────────────────────────────────────────────
function EventModal({ ev, onClose }: { ev: SurgeryEvent; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[var(--brand-muted)] uppercase tracking-wide mb-1">
              {formatDate(ev.scheduled_at)} · {formatTime(ev.scheduled_at)}
            </p>
            <h2 className="text-lg font-bold text-[var(--brand-ink)]">{ev.title}</h2>
            {ev.event_type === 'followup' && (
              <span className="inline-block mt-1 text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-medium">🩺 Retorno pós-operatório</span>
            )}
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none mt-0.5">✕</button>
        </div>

        <div className="divide-y divide-gray-100 text-sm">
          {ev.procedure_name && (
            <div className="py-2 flex gap-3">
              <span className="text-[var(--brand-muted)] w-28 shrink-0">Procedimento</span>
              <span className="text-[var(--brand-ink)] font-medium">{ev.procedure_name}</span>
            </div>
          )}
          {ev.patient_name && (
            <div className="py-2 flex gap-3">
              <span className="text-[var(--brand-muted)] w-28 shrink-0">Paciente</span>
              <span className="text-[var(--brand-ink)] font-medium">{ev.patient_name}</span>
            </div>
          )}
          {ev.doctor_name && (
            <div className="py-2 flex gap-3">
              <span className="text-[var(--brand-muted)] w-28 shrink-0">Médico</span>
              <span className="text-[var(--brand-ink)]">{ev.doctor_name}</span>
            </div>
          )}
          {ev.hospital && (
            <div className="py-2 flex gap-3">
              <span className="text-[var(--brand-muted)] w-28 shrink-0">Hospital / Local</span>
              <span className="text-[var(--brand-ink)]">{ev.hospital}</span>
            </div>
          )}
          {ev.budget_id && (
            <div className="py-2 flex gap-3">
              <span className="text-[var(--brand-muted)] w-28 shrink-0">Orçamento</span>
              <span className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full font-medium">
                #{ev.budget_id}
              </span>
            </div>
          )}
          {ev.notes && (
            <div className="py-2 flex gap-3">
              <span className="text-[var(--brand-muted)] w-28 shrink-0">Observações</span>
              <span className="text-[var(--brand-ink)] italic">{ev.notes}</span>
            </div>
          )}
        </div>

        <div className="pt-2 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[var(--brand-ink)] text-white text-sm font-medium hover:opacity-90"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Calendário mensal ──────────────────────────────────────────────────────────
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS   = [
  'Janeiro','Fevereiro','Março','Abril','Maio','Junho',
  'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro',
];

function MonthCalendar({
  events,
  onEventClick,
}: {
  events: SurgeryEvent[];
  onEventClick: (ev: SurgeryEvent) => void;
}) {
  const today = new Date();
  const [year, setYear]   = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());

  // Agrupa por "YYYY-MM-DD"
  const byDay: Record<string, SurgeryEvent[]> = {};
  events.forEach(ev => {
    const day = ev.scheduled_at.split('T')[0];
    if (!byDay[day]) byDay[day] = [];
    byDay[day].push(ev);
  });

  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth  = new Date(year, month + 1, 0).getDate();

  const prevMonth = () => month === 0 ? (setYear(y => y - 1), setMonth(11)) : setMonth(m => m - 1);
  const nextMonth = () => month === 11 ? (setYear(y => y + 1), setMonth(0)) : setMonth(m => m + 1);

  const cells: (number | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return (
    <div className="bg-white rounded-2xl border border-[var(--brand-border)] shadow-sm overflow-hidden">
      {/* Header do mês */}
      <div className="flex items-center justify-between px-5 py-3 text-white" style={{ background: 'var(--brand-ink)' }}>
        <button onClick={prevMonth} className="p-1 rounded-lg hover:bg-white/20 transition text-xl leading-none font-light">‹</button>
        <h2 className="font-semibold text-base">{MONTHS[month]} {year}</h2>
        <button onClick={nextMonth} className="p-1 rounded-lg hover:bg-white/20 transition text-xl leading-none font-light">›</button>
      </div>

      {/* Dias da semana */}
      <div className="grid grid-cols-7 bg-gray-50 border-b border-[var(--brand-border)]">
        {WEEKDAYS.map(d => (
          <div key={d} className="py-2 text-center text-xs font-semibold text-[var(--brand-muted)] uppercase tracking-wide">
            {d}
          </div>
        ))}
      </div>

      {/* Células */}
      <div className="grid grid-cols-7">
        {cells.map((day, idx) => {
          const iso = day
            ? `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
            : null;
          const dayEvents = iso ? (byDay[iso] || []) : [];
          const isToday   = iso === todayStr;
          const isWeekend = idx % 7 === 0 || idx % 7 === 6;

          return (
            <div
              key={idx}
              className={`min-h-[76px] border-b border-r border-[var(--brand-border)] p-1.5
                ${!day ? 'bg-gray-50/70' : isWeekend ? 'bg-blue-50/30' : 'bg-white'}
              `}
            >
              {day && (
                <>
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold mb-1
                      ${isToday
                        ? 'bg-[var(--brand-accent-strong)] text-white'
                        : 'text-[var(--brand-ink)]'
                      }
                    `}
                  >
                    {day}
                  </span>
                  <div className="space-y-0.5">
                    {dayEvents.slice(0, 3).map(ev => {
                      const isFollowup = ev.event_type === 'followup';
                      return (
                      <button
                        key={ev.id}
                        onClick={() => onEventClick(ev)}
                        title={`${ev.procedure_name || ev.title}${ev.patient_name ? ' · ' + ev.patient_name : ''}`}
                        className={`w-full text-left truncate rounded px-1 py-0.5 leading-tight transition ${
                          isFollowup
                            ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-700'
                            : 'bg-[var(--brand-accent-strong)]/10 hover:bg-[var(--brand-accent-strong)]/25 text-[var(--brand-accent-strong)]'
                        }`}
                        style={{ fontSize: '10px' }}
                      >
                        <span className="font-bold">{formatTime(ev.scheduled_at)}</span>
                        {' '}{ev.procedure_name || ev.title}
                        {ev.patient_name ? ` · ${ev.patient_name}` : ''}
                      </button>
                      );
                    })}
                    {dayEvents.length > 3 && (
                      <button
                        onClick={() => onEventClick(dayEvents[3])}
                        className="text-[var(--brand-muted)] hover:text-[var(--brand-accent-strong)] pl-1 transition"
                        style={{ fontSize: '10px' }}
                      >
                        +{dayEvents.length - 3} mais
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Página principal ───────────────────────────────────────────────────────────
export default function CalendarPage() {
  const [events, setEvents]         = useState<SurgeryEvent[]>([]);
  const [loading, setLoading]       = useState(true);
  const [showForm, setShowForm]     = useState(false);
  const [saving, setSaving]         = useState(false);
  const [editId, setEditId]         = useState<number | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [modalEvent, setModalEvent] = useState<SurgeryEvent | null>(null);
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo]     = useState('');

  const [form, setForm] = useState<NewEvent>({
    title: '', scheduled_at: '', hospital: '', patient_name: '',
    procedure_name: '', doctor_name: '', notes: '', budget_id: '',
  });
  const [editForm, setEditForm] = useState<NewEvent>({
    title: '', scheduled_at: '', hospital: '', patient_name: '',
    procedure_name: '', doctor_name: '', notes: '', budget_id: '',
  });

  const nowMin = new Date().toISOString().slice(0, 16);

  const loadEvents = () => {
    setLoading(true);
    api.get('/calendar/events')
      .then(r => { setEvents(r.data); setLoading(false); })
      .catch(() => setLoading(false));
  };

  useEffect(() => { loadEvents(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: any = {
        title: form.title,
        scheduled_at: new Date(form.scheduled_at).toISOString(),
        hospital: form.hospital || undefined,
        patient_name: form.patient_name || undefined,
        procedure_name: form.procedure_name || undefined,
        doctor_name: form.doctor_name || undefined,
        notes: form.notes || undefined,
      };
      if (form.budget_id) payload.budget_id = parseInt(form.budget_id);
      await api.post('/calendar/events', payload);
      setShowForm(false);
      setForm({ title: '', scheduled_at: '', hospital: '', patient_name: '', procedure_name: '', doctor_name: '', notes: '', budget_id: '' });
      loadEvents();
    } catch (err: any) {
      alert('Erro: ' + (err.response?.data?.detail || err.message));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Excluir permanentemente este agendamento? Esta ação não pode ser desfeita.')) return;
    await api.delete(`/calendar/events/${id}`).catch(() => {});
    setEvents(prev => prev.filter(e => e.id !== id));
  };

  const handleArchive = async (id: number) => {
    const ev = events.find(e => e.id === id);
    if (!confirm('Arquivar este agendamento?' + (ev?.budget_id ? '\n\nO card vinculado também será arquivado no Pipeline.\n\nPara restaurar, acesse a página 📦 Arquivados.' : ''))) return;
    await api.patch(`/calendar/events/${id}/archive`);
    setEvents(prev => prev.filter(e => e.id !== id));
  };

  function startEdit(ev: SurgeryEvent) {
    const local = ev.scheduled_at.replace('Z', '').slice(0, 16);
    setEditForm({
      title: ev.title,
      scheduled_at: local,
      hospital: ev.hospital ?? '',
      patient_name: ev.patient_name ?? '',
      procedure_name: ev.procedure_name ?? '',
      doctor_name: ev.doctor_name ?? '',
      notes: ev.notes ?? '',
      budget_id: ev.budget_id ? String(ev.budget_id) : '',
    });
    setEditId(ev.id);
  }

  async function handleSaveEdit(id: number) {
    setSavingEdit(true);
    try {
      const payload: any = {
        title: editForm.title,
        scheduled_at: new Date(editForm.scheduled_at).toISOString(),
        hospital: editForm.hospital || undefined,
        patient_name: editForm.patient_name || undefined,
        procedure_name: editForm.procedure_name || undefined,
        doctor_name: editForm.doctor_name || undefined,
        notes: editForm.notes || undefined,
      };
      if (editForm.budget_id) payload.budget_id = parseInt(editForm.budget_id);
      const res = await api.patch(`/calendar/events/${id}`, payload);
      setEvents(prev => prev.map(e => e.id === id ? res.data : e));
      setEditId(null);
    } catch (err: any) {
      alert('Erro ao salvar: ' + (err.response?.data?.detail || err.message));
    } finally {
      setSavingEdit(false);
    }
  }

  const grouped = events.reduce((acc, ev) => {
    const day = ev.scheduled_at.split('T')[0];
    if (!acc[day]) acc[day] = [];
    acc[day].push(ev);
    return acc;
  }, {} as Record<string, SurgeryEvent[]>);

  const sortedDays = Object.keys(grouped).sort();
  const filteredDays = sortedDays.filter(day => {
    if (filterFrom && day < filterFrom) return false;
    if (filterTo   && day > filterTo)   return false;
    return true;
  });
  const visibleCount = filteredDays.reduce((n, d) => n + grouped[d].length, 0);

  if (loading) return <div className="p-8 text-center">Carregando agenda...</div>;

  return (
    <div className="space-y-6">

      {/* Modal de detalhes do evento */}
      {modalEvent && (
        <EventModal ev={modalEvent} onClose={() => setModalEvent(null)} />
      )}

      {/* Cabeçalho + filtros */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-lg font-medium text-[var(--brand-ink)]">🗓 Agenda médica</h1>
          <p className="text-sm text-[var(--brand-muted)]">
            {visibleCount} agendamento{visibleCount !== 1 ? 's' : ''}
            {(filterFrom || filterTo) ? ' (filtrado)' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <div className="flex items-center gap-1">
            <label className="text-xs text-[var(--brand-muted)] whitespace-nowrap">De:</label>
            <input type="date" value={filterFrom} onChange={e => setFilterFrom(e.target.value)}
              className="border border-[var(--brand-border)] rounded-xl px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
          </div>
          <div className="flex items-center gap-1">
            <label className="text-xs text-[var(--brand-muted)] whitespace-nowrap">Até:</label>
            <input type="date" value={filterTo} onChange={e => setFilterTo(e.target.value)}
              className="border border-[var(--brand-border)] rounded-xl px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
          </div>
          {(filterFrom || filterTo) && (
            <button onClick={() => { setFilterFrom(''); setFilterTo(''); }}
              className="text-xs text-[var(--brand-muted)] hover:text-rose-500 px-2 py-1.5 rounded-xl border border-[var(--brand-border)] bg-white">
              ✕ Limpar
            </button>
          )}
          <button onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 rounded-xl bg-[var(--brand-accent-strong)] text-white text-sm font-semibold hover:bg-[var(--brand-accent)]">
            + Novo Agendamento
          </button>
        </div>
      </div>

      {/* Calendário mensal */}
      <MonthCalendar events={events} onEventClick={ev => setModalEvent(ev)} />

      {/* Formulário de novo agendamento */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-[var(--brand-card)] rounded-2xl border border-[var(--brand-border)] shadow-sm p-6 space-y-4">
          <h2 className="font-semibold text-lg text-[var(--brand-ink)]">Novo Agendamento</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[var(--brand-ink)] mb-1">Data e Hora *</label>
              <input type="datetime-local" required min={nowMin} value={form.scheduled_at}
                onChange={e => setForm(p => ({ ...p, scheduled_at: e.target.value }))}
                className="w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--brand-ink)] mb-1">Hospital / Local *</label>
              <input type="text" required placeholder="Nome do hospital" value={form.hospital}
                onChange={e => setForm(p => ({ ...p, hospital: e.target.value }))}
                className="w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--brand-ink)] mb-1">Paciente</label>
              <input type="text" placeholder="Nome do paciente" value={form.patient_name}
                onChange={e => setForm(p => ({ ...p, patient_name: e.target.value }))}
                className="w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--brand-ink)] mb-1">Procedimento</label>
              <input type="text" placeholder="Tipo de procedimento" value={form.procedure_name}
                onChange={e => setForm(p => ({ ...p, procedure_name: e.target.value }))}
                className="w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--brand-ink)] mb-1">Médico</label>
              <input type="text" placeholder="Nome do médico responsável" value={form.doctor_name}
                onChange={e => setForm(p => ({ ...p, doctor_name: e.target.value }))}
                className="w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--brand-ink)] mb-1">ID do Orçamento (WON)</label>
              <input type="number" placeholder="ID do orçamento fechado (opcional)" value={form.budget_id}
                onChange={e => setForm(p => ({ ...p, budget_id: e.target.value }))}
                className="w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-[var(--brand-ink)] mb-1">Título</label>
              <input type="text" placeholder="Título do agendamento (ex: Rinoplastia - João Silva)" value={form.title}
                onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
                className="w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-[var(--brand-ink)] mb-1">Observações</label>
              <textarea rows={2} placeholder="Observações, tipo de anestesia, equipes, etc." value={form.notes}
                onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                className="w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl border border-[var(--brand-border)] text-sm text-[var(--brand-ink)] hover:bg-white/60">
              Cancelar
            </button>
            <button type="submit" disabled={saving}
              className="px-4 py-2 rounded-xl bg-[var(--brand-accent-strong)] text-white text-sm font-semibold hover:bg-[var(--brand-accent)] disabled:opacity-50">
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      )}

      {/* Lista agrupada por dia */}
      {filteredDays.length === 0 ? (
        <div className="bg-[var(--brand-card)] rounded-2xl border border-[var(--brand-border)] shadow-sm p-12 text-center text-[var(--brand-muted)]">
          <p className="text-4xl mb-3">📅</p>
          <p>{(filterFrom || filterTo) ? 'Nenhum agendamento no período selecionado.' : 'Nenhum agendamento cadastrado.'}</p>
          <p className="text-sm mt-1">Crie um novo agendamento para orçamentos fechados (WON).</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredDays.map(day => (
            <div key={day} className="bg-[var(--brand-card)] rounded-2xl border border-[var(--brand-border)] shadow-sm overflow-hidden">
              <div className="px-5 py-3 bg-white/60 border-b border-[var(--brand-border)]">
                <h3 className="font-semibold text-sm text-[var(--brand-ink)]">
                  {formatDate(day + 'T00:00:00')}
                </h3>
              </div>
              <div className="divide-y">
                {grouped[day].map(ev => (
                  <div key={ev.id} className="px-5 py-4">
                    {editId === ev.id ? (
                      /* ── Edição inline ── */
                      <div className="space-y-3">
                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">✏️ Editando agendamento</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="md:col-span-2">
                            <label className="block text-xs font-medium text-gray-600 mb-1">Título *</label>
                            <input type="text" required value={editForm.title}
                              onChange={e => setEditForm(p => ({ ...p, title: e.target.value }))}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-gray-600 mb-1">Data e Hora *</label>
                            <input type="datetime-local" required min={nowMin} value={editForm.scheduled_at}
                              onChange={e => setEditForm(p => ({ ...p, scheduled_at: e.target.value }))}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-gray-600 mb-1">Hospital / Local</label>
                            <input type="text" value={editForm.hospital}
                              onChange={e => setEditForm(p => ({ ...p, hospital: e.target.value }))}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-gray-600 mb-1">Paciente</label>
                            <input type="text" value={editForm.patient_name}
                              onChange={e => setEditForm(p => ({ ...p, patient_name: e.target.value }))}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-gray-600 mb-1">Procedimento</label>
                            <input type="text" value={editForm.procedure_name}
                              onChange={e => setEditForm(p => ({ ...p, procedure_name: e.target.value }))}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]" />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-xs font-medium text-gray-600 mb-1">Observações</label>
                            <textarea rows={2} value={editForm.notes}
                              onChange={e => setEditForm(p => ({ ...p, notes: e.target.value }))}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)] resize-none" />
                          </div>
                        </div>
                        <div className="flex gap-2 justify-end">
                          <button type="button" onClick={() => setEditId(null)}
                            className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50">
                            Cancelar
                          </button>
                          <button type="button" disabled={savingEdit} onClick={() => handleSaveEdit(ev.id)}
                            className="px-3 py-1.5 text-sm bg-[var(--brand-accent-strong)] hover:bg-[var(--brand-accent)] text-white rounded-lg font-semibold disabled:opacity-50">
                            {savingEdit ? 'Salvando...' : '💾 Salvar alterações'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* ── Visualização normal ── */
                      <div className="flex items-start gap-4">
                        <div className="text-2xl">{ev.event_type === 'followup' ? '🩺' : '🏥'}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`text-sm font-semibold ${ev.event_type === 'followup' ? 'text-emerald-600' : 'text-[var(--brand-accent-strong)]'}`}>{formatTime(ev.scheduled_at)}</span>
                            {ev.event_type === 'followup' && (
                              <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-medium">
                                Retorno pós-op
                              </span>
                            )}
                            {ev.budget_id && (
                              <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                                Orçamento #{ev.budget_id}
                              </span>
                            )}
                          </div>
                          <p className={`font-medium mt-0.5 ${ev.event_type === 'followup' ? 'text-emerald-800' : 'text-gray-900'}`}>{ev.title}</p>
                          {ev.hospital      && <p className="text-xs text-gray-500 mt-0.5">🏥 {ev.hospital}</p>}
                          {ev.patient_name  && <p className="text-xs text-gray-500 mt-0.5">👤 {ev.patient_name}</p>}
                          {ev.procedure_name && <p className="text-xs text-gray-500 mt-0.5">🔬 {ev.procedure_name}</p>}
                          {ev.notes         && <p className="text-xs text-gray-600 mt-1 italic">"{ev.notes}"</p>}
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                          <button onClick={() => setModalEvent(ev)} className="text-base hover:opacity-70 transition" title="Ver detalhes">🔍</button>
                          <button onClick={() => handleArchive(ev.id)} className="text-base hover:opacity-70 transition" title="Arquivar">📦</button>
                          <button onClick={() => startEdit(ev)} className="text-base hover:opacity-70 transition" title="Editar">✏️</button>
                          <button onClick={() => handleDelete(ev.id)} className="text-base hover:opacity-70 transition" title="Excluir permanentemente">🗑️</button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
