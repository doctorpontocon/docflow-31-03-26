"use client";

/**
 * /budgets/new — Formulário completo de Novo Orçamento (V3)
 *
 * Funcionalidades:
 *  - Dados básicos: paciente, médico (select), procedimento, validade, condições de pagamento
 *  - Custos e serviços em uma única lista (tabela editável)
 *  - Aplicar template de procedimento (backend)
 *  - Botão "Salvar e Gerar Proposta" → POST /budgets/{id}/generate-proposal
 *  - Botão "Salvar Rascunho" → apenas salva
 */

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/api";

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface Doctor {
  id: number;
  name: string;
  specialty: string | null;
  crm_number: string | null;
  rqe_number?: string | null;
}

interface ProcedureTemplate {
  id: number;
  name: string;
  procedure_name: string | null;
}

interface ProposalLayout {
  id: number;
  name: string;
  doctor_id: number | null;
}

interface BudgetItem {
  id?: number;          // undefined = ainda não salvo
  name: string;
  category: string;
  amount: string;       // string para input controlado
  show_in_proposal: boolean;
  sort_order: number;
}

interface BudgetOption {
  id?: number;
  hospital_name: string;
  is_selected: boolean;
  notes: string;
  items: BudgetItem[];
  total_amount: number;
}

const ITEM_CATEGORIES = [
  { value: "hospital_material", label: "Material Hospitalar" },
  { value: "anesthetist",       label: "Anestesia" },
  { value: "surgical_team",     label: "Equipe Cirúrgica" },
  { value: "other",             label: "Outros" },
  { value: "custom",            label: "Personalizado" },
];

const CUSTOM_CATEGORIES_KEY = "custom_item_categories_v1";
const MAX_CUSTOM_CATEGORIES = 100;

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmtBRL = (v: number | string | null | undefined) => {
  const n = parseFloat(String(v ?? 0));
  if (isNaN(n)) return "R$ 0,00";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
};

const calcOptionTotal = (items: BudgetItem[]) =>
  items.reduce((acc, i) => acc + (parseFloat(i.amount) || 0), 0);

const emptyItem = (): BudgetItem => ({
  name: "",
  category: "custom",
  amount: "",
  show_in_proposal: true,
  sort_order: 0,
});

const emptyOption = (): BudgetOption => ({
  // Mantido por compatibilidade com o backend (BudgetOption exige hospital_name).
  hospital_name: "—",
  // Como agora é uma lista única de itens, deixamos selecionada por padrão.
  is_selected: true,
  notes: "",
  items: [emptyItem()],
  total_amount: 0,
});

// ─── Componente ───────────────────────────────────────────────────────────────

export default function NewBudgetPage() {
  const router = useRouter();

  // Dados básicos
  const [patientName, setPatientName]       = useState("");
  const [patientPhone, setPatientPhone]     = useState("");
  const [patientEmail, setPatientEmail]     = useState("");
  const [leadSource, setLeadSource]         = useState("");
  const [leadSourceOther, setLeadSourceOther] = useState("");
  const [referralName, setReferralName]     = useState("");
  const [upsellFromConsultation, setUpsellFromConsultation] = useState(false);
  const [procedureName, setProcedureName]   = useState("");
  const [doctorId, setDoctorId]             = useState<number | "">("");
  const [paymentTerms, setPaymentTerms]     = useState("");
  const [validityDays, setValidityDays]     = useState(10);
  const [layoutId, setLayoutId]             = useState<number | "">("")
  const [hospitalName, setHospitalName]     = useState("");
  const [observations, setObservations]     = useState("");;

  // Custos e serviços (mantemos 1 única option por compatibilidade com o backend)
  const [options, setOptions]               = useState<BudgetOption[]>([emptyOption()]);

  // Referências remotas
  const [doctors, setDoctors]               = useState<Doctor[]>([]);
  const [templates, setTemplates]           = useState<ProcedureTemplate[]>([]);
  const [layouts, setLayouts]               = useState<ProposalLayout[]>([]);

  // Procedimentos salvos (localStorage)
  const PROCEDURE_KEY = "surgiflow_procedure_names";
  const [savedProcedures, setSavedProcedures] = useState<string[]>([]);
  const [showNewProcedureForm, setShowNewProcedureForm] = useState(false);
  const saveProcedureName = (name: string) => {
    if (!name.trim()) return;
    const updated = Array.from(new Set([...savedProcedures, name.trim()]));
    localStorage.setItem(PROCEDURE_KEY, JSON.stringify(updated));
    setSavedProcedures(updated);
  };
  const removeProcedureName = (name: string) => {
    const updated = savedProcedures.filter(p => p !== name);
    localStorage.setItem(PROCEDURE_KEY, JSON.stringify(updated));
    setSavedProcedures(updated);
  };

  // (Planos/pacotes e cadastro de hospitais removidos do fluxo)

  // Novo médico inline
  const [showNewDoctorForm, setShowNewDoctorForm] = useState(false);
  const [newDoctorName, setNewDoctorName]         = useState("");
  const [newDoctorSpecialty, setNewDoctorSpecialty] = useState("");
  const [newDoctorCrm, setNewDoctorCrm]           = useState("");
  const [newDoctorRqe, setNewDoctorRqe]           = useState("");
  const [savingDoctor, setSavingDoctor]           = useState(false);

  // Desconto e parcelamento
  const [paymentMode, setPaymentMode]       = useState("a_vista_sem_desconto");
  const [pAvista, setPAvista]               = useState("");
  const [pDesconto, setPDesconto]           = useState("");
  const [pParcelado, setPParcelado]         = useState("");
  const [pQtdParcelas, setPQtdParcelas]     = useState("");
  const [pJurosPct, setPJurosPct]           = useState("");
  const [pJurosValor, setPJurosValor]       = useState("");

  // Estado da operação
  const [savedBudgetId, setSavedBudgetId]   = useState<number | null>(null);
  const [saving, setSaving]                 = useState(false);
  const [generating, setGenerating]         = useState(false);
  const [error, setError]                   = useState("");
  const [success, setSuccess]               = useState("");

  const [customCategories, setCustomCategories] = useState<string[]>([]);

  // Carregar dados remotos + localStorage
  useEffect(() => {
    api.get("/doctors/").then(r => setDoctors(r.data)).catch(() => {});
    api.get("/procedure-templates/").then(r => setTemplates(r.data)).catch(() => {});
    api.get("/proposal-layouts/").then(r => setLayouts(r.data)).catch(() => {});
    try { setSavedProcedures(JSON.parse(localStorage.getItem(PROCEDURE_KEY) || "[]")); } catch {}
    try {
      const raw = JSON.parse(localStorage.getItem(CUSTOM_CATEGORIES_KEY) || "[]");
      const normalized = Array.isArray(raw)
        ? raw.map((s: any) => String(s || "").trim()).filter((s: string) => s.length >= 2)
        : [];
      setCustomCategories(Array.from(new Set(normalized)).slice(0, MAX_CUSTOM_CATEGORIES));
    } catch {}
  }, []);

  const addCustomCategory = () => {
    const raw = prompt("Nome da nova categoria (ex: Prótese)");
    const label = String(raw || "").trim().replace(/:+/g, "");
    if (!label) return;
    if (label.length < 2) return alert("Categoria muito curta.");
    if (label.length > 50) return alert("Categoria muito longa.");

    setCustomCategories(prev => {
      const exists = prev.some(p => p.toLowerCase() === label.toLowerCase());
      const next = exists ? prev : [...prev, label].slice(0, MAX_CUSTOM_CATEGORIES);
      localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(next));
      return next;
    });
  };

  const applyCustomCategoryToName = (label: string, currentName: string) => {
    const text = String(currentName || "");
    const m = text.match(/^\s*[^:]{2,50}\s*:\s*(.*)$/);
    const suffix = m ? m[1] : text;
    return `${label}: ${suffix || ""}`.trimEnd();
  };

  // Planos/pacotes removidos: não há autoaplicação por procedimento.

  // ── Utilitários de manipulação de estado ──────────────────────────────────

  const updateOption = useCallback((idx: number, patch: Partial<BudgetOption>) => {
    setOptions(prev => prev.map((o, i) => i === idx ? { ...o, ...patch } : o));
  }, []);

  const updateItem = useCallback((optIdx: number, itemIdx: number, patch: Partial<BudgetItem>) => {
    setOptions(prev =>
      prev.map((o, i) => {
        if (i !== optIdx) return o;
        const items = o.items.map((it, j) => j === itemIdx ? { ...it, ...patch } : it);
        return { ...o, items, total_amount: calcOptionTotal(items) };
      })
    );
  }, []);

  const addItemToOption = (optIdx: number) => {
    setOptions(prev =>
      prev.map((o, i) =>
        i !== optIdx ? o : { ...o, items: [...o.items, emptyItem()] }
      )
    );
  };

  const removeItem = (optIdx: number, itemIdx: number) => {
    setOptions(prev =>
      prev.map((o, i) => {
        if (i !== optIdx) return o;
        const items = o.items.filter((_, j) => j !== itemIdx);
        return { ...o, items, total_amount: calcOptionTotal(items) };
      })
    );
  };

  // Opções múltiplas removidas: mantemos apenas a option[0].

  // ── Aplicar template ────────────────────────────────────────────────────────

  const applyTemplate = async (templateId: number, optIdx: number) => {
    if (!savedBudgetId) {
      setError("Salve o orçamento primeiro para aplicar templates.");
      return;
    }
    const option = options[optIdx];
    if (!option.id) {
      setError("Salve as opções primeiro para aplicar o template.");
      return;
    }
    try {
      await api.post(`/procedure-templates/${templateId}/apply`, {
        budget_option_id: option.id,
      });
      // Recarregar itens da opção
      const r = await api.get(`/budgets/${savedBudgetId}/options`);
      const remoteOption = r.data.find((o: any) => o.id === option.id);
      if (remoteOption) {
        updateOption(optIdx, { items: remoteOption.items.map((it: any) => ({
          ...it,
          amount: String(it.amount ?? ""),
        })) });
      }
      setSuccess("Template aplicado com sucesso!");
    } catch {
      setError("Erro ao aplicar template.");
    }
  };

  // ── Cadastrar médico inline ──────────────────────────────────────────────────

  const createDoctor = async () => {
    if (!newDoctorName.trim()) return;
    setSavingDoctor(true);
    try {
      const r = await api.post("/doctors/", {
        name: newDoctorName.trim(),
        specialty: newDoctorSpecialty.trim() || null,
        crm_number: newDoctorCrm.trim() || null,
        rqe_number: newDoctorRqe.trim() || null,
      });
      const created: Doctor = r.data;
      setDoctors(prev => [...prev, created]);
      setDoctorId(created.id);
      setShowNewDoctorForm(false);
      setNewDoctorName(""); setNewDoctorSpecialty(""); setNewDoctorCrm(""); setNewDoctorRqe("");
    } catch (e: any) {
      setError(e?.response?.data?.detail || "Erro ao cadastrar médico.");
    } finally {
      setSavingDoctor(false);
    }
  };

  // Proposta padrão do médico (PDF de capa/layout)
  const doctorLayouts = doctorId
    ? layouts.filter(l => l.doctor_id === doctorId)
    : [];
  const generalLayouts = layouts.filter(l => !l.doctor_id);

  useEffect(() => {
    if (!layouts.length) return;

    // Sem médico selecionado: não força nada.
    if (!doctorId) return;

    // Se o médico tiver layout, auto-seleciona (sem sobrescrever escolha válida do mesmo médico).
    if (doctorLayouts.length > 0) {
      const current = typeof layoutId === "number" ? layoutId : null;
      const stillValid = current ? doctorLayouts.some(l => l.id === current) : false;
      if (!stillValid) setLayoutId(doctorLayouts[0].id);
      return;
    }

    // Se não houver layout do médico, mantém o que o usuário escolheu se for geral; senão limpa.
    const current = typeof layoutId === "number" ? layoutId : null;
    const isGeneral = current ? generalLayouts.some(l => l.id === current) : false;
    if (current && !isGeneral) setLayoutId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId, layouts]);

  // ── Salvar orçamento (rascunho ou geração) ──────────────────────────────────

  const saveBudget = async (): Promise<number> => {
    // Compor payment_terms com forma de pagamento
    const parts: string[] = [];
    if (paymentTerms.trim()) parts.push(paymentTerms.trim());
    const parseN = (v: string) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
    if (paymentMode === "a_vista_sem_desconto" && pAvista) {
      parts.push(`À vista: ${fmtBRL(parseN(pAvista))}`);
    } else if (paymentMode === "a_vista_com_desconto") {
      if (pAvista) parts.push(`À vista: ${fmtBRL(parseN(pAvista))}`);
      if (pDesconto) parts.push(`Desconto: ${fmtBRL(parseN(pDesconto))}`);
      const total = parseN(pAvista) - parseN(pDesconto);
      if (total > 0) parts.push(`Total: ${fmtBRL(total)}`);
    } else if (paymentMode === "misto") {
      if (pAvista) parts.push(`À vista: ${fmtBRL(parseN(pAvista))}`);
      if (pParcelado) parts.push(`Parcelado: ${fmtBRL(parseN(pParcelado))}`);
      if (pQtdParcelas) parts.push(`${pQtdParcelas}x`);
      if (parseN(pJurosValor) > 0) parts.push(`Juros: ${fmtBRL(parseN(pJurosValor))}`);
      if (pDesconto) parts.push(`Desconto: ${fmtBRL(parseN(pDesconto))}`);
    } else if (paymentMode === "parcelado") {
      if (pParcelado) parts.push(`Parcelado: ${fmtBRL(parseN(pParcelado))}`);
      if (pQtdParcelas) parts.push(`${pQtdParcelas}x`);
      if (parseN(pJurosValor) > 0) parts.push(`Juros: ${fmtBRL(parseN(pJurosValor))}`);
    }
    const finalPaymentTerms = parts.join(" | ") || null;
    const normalizedPatientEmail = patientEmail.trim() || null;
    const effectiveLeadSource = (leadSource === "Outro" ? leadSourceOther : leadSource).trim();
    const normalizedLeadSource = effectiveLeadSource || null;
    const normalizedReferralName = referralName.trim() || null;

    if (savedBudgetId) {
      // Atualizar budget existente
      await api.put(`/budgets/${savedBudgetId}`, {
        patient_name: patientName,
        patient_phone: patientPhone,
        patient_email: normalizedPatientEmail,
        lead_source: normalizedLeadSource,
        referral_name: normalizedLeadSource === "Indicação" ? normalizedReferralName : null,
        upsell_from_consultation: upsellFromConsultation,
        procedure_name: procedureName,
        doctor_id: doctorId || null,
        payment_terms: finalPaymentTerms,
        validity_days: validityDays,
        hospital_name: hospitalName.trim() || null,
        observations: observations.trim() || null,
      });
      return savedBudgetId;
    }

    // Criar novo budget
    const res = await api.post("/budgets/", {
      patient_name: patientName,
      patient_phone: patientPhone,
      patient_email: normalizedPatientEmail,
      lead_source: normalizedLeadSource,
      referral_name: normalizedLeadSource === "Indicação" ? normalizedReferralName : null,
      upsell_from_consultation: upsellFromConsultation,
      procedure_name: procedureName,
      doctor_id: doctorId || null,
      payment_terms: finalPaymentTerms,
      validity_days: validityDays,
      hospital_name: hospitalName.trim() || null,
      observations: observations.trim() || null,
    });
    const newId = res.data.id;
    setSavedBudgetId(newId);

    // Salvar 1 opção e seus itens (compatibilidade com o backend)
    const only = (options?.[0] ?? emptyOption());
    const opt = {
      ...only,
      hospital_name: (only.hospital_name || "—").trim() || "—",
      is_selected: true,
    };

    {
      const optRes = await api.post(`/budgets/${newId}/options`, {
        hospital_name: opt.hospital_name,
        is_selected: opt.is_selected,
        notes: opt.notes,
      });
      const optId = optRes.data.id;

      for (const item of opt.items) {
        if (!item.name) continue;
        await api.post(`/budgets/${newId}/options/${optId}/items`, {
          name: item.name,
          category: item.category,
          amount: item.amount || null,
          show_in_proposal: item.show_in_proposal,
          sort_order: item.sort_order,
        });
      }
    }

    return newId;
  };

  const handleSaveDraft = async () => {
    setError("");
    setSuccess("");
    if (!patientName || !procedureName) {
      setError("Preencha nome do paciente e procedimento.");
      return;
    }
    setSaving(true);
    try {
      const id = await saveBudget();
      setSuccess(`Orçamento #${id} salvo como rascunho.`);
    } catch (e: any) {
      setError(e.response?.data?.detail || "Erro ao salvar orçamento.");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateProposal = async (format: 'print' | 'social' = 'print') => {
    setError("");
    setSuccess("");
    if (!patientName || !procedureName) {
      setError("Preencha nome do paciente e procedimento.");
      return;
    }
    setGenerating(true);
    try {
      const id = await saveBudget();
      const res = await api.post(`/budgets/${id}/generate-proposal`, {
        layout_id: layoutId || null,
        pdf_format: format,
      });
      const { pdf_url, proposal_id, stage_moved_to } = res.data;

      // Download automático do PDF
      const link = document.createElement("a");
      const rawHref = String(pdf_url || "");
      const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1").replace(/\/api\/v1\/?$/, "");
      const absoluteHref = rawHref.startsWith("http")
        ? rawHref
        : rawHref.startsWith("/")
          ? `${apiBase}${rawHref}`
          : `${apiBase}/${rawHref}`;
      link.href = absoluteHref;
      link.download = `proposta_${format === 'social' ? 'social_' : ''}${id}_v${proposal_id}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setSuccess(
        `Proposta gerada! PDF baixando... Lead movido para "${stage_moved_to}".`
      );
      setTimeout(() => router.push("/crm"), 2500);
    } catch (e: any) {
      setError(e.response?.data?.detail || "Erro ao gerar proposta.");
    } finally {
      setGenerating(false);
    }
  };

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Novo Orçamento</h1>
          <p className="text-sm text-gray-500 mt-1">
            Preencha os dados e lance os custos/serviços por categoria.
          </p>
        </div>
        <button
          onClick={() => router.back()}
          className="text-sm text-blue-600 hover:underline"
        >
          ← Voltar
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded text-green-700 text-sm">
          {success}
        </div>
      )}

      {/* ── Seção 1: Dados Básicos ── */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">1. Dados do Paciente e Procedimento</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Nome do Paciente <span className="text-red-500">*</span>
            </label>
            <input
              value={patientName}
              onChange={e => setPatientName(e.target.value)}
              placeholder="Ex.: Maria Silva"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Telefone / WhatsApp</label>
            <input
              value={patientPhone}
              onChange={e => setPatientPhone(e.target.value)}
              placeholder="31999990000"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Origem do Paciente</label>
            <select
              value={leadSource}
              onChange={e => {
                const val = e.target.value;
                setLeadSource(val);
                if (val !== "Indicação") setReferralName("");
                if (val !== "Outro") setLeadSourceOther("");
              }}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Selecionar...</option>
              <option value="Instagram">Instagram</option>
              <option value="Indicação">Indicação</option>
              <option value="Facebook">Facebook</option>
              <option value="Outro">Outro</option>
            </select>
          </div>

          {leadSource === "Outro" && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Qual origem?</label>
              <input
                value={leadSourceOther}
                onChange={e => setLeadSourceOther(e.target.value)}
                placeholder="Ex.: Google, Site, Parceria..."
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Upsell de consulta?</label>
            <label className="inline-flex items-center gap-2 text-sm text-gray-700 select-none">
              <input
                type="checkbox"
                checked={upsellFromConsultation}
                onChange={e => setUpsellFromConsultation(e.target.checked)}
                className="h-4 w-4"
              />
              Foi upsell de consulta
            </label>
          </div>

          {leadSource === "Indicação" && (
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Quem indicou?</label>
              <input
                value={referralName}
                onChange={e => setReferralName(e.target.value)}
                placeholder="Ex.: Dr. Fulano / Paciente Sicrano"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-[11px] text-gray-400 mt-1">Opcional, mas recomendado quando a origem for Indicação.</p>
            </div>
          )}

          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-gray-600">Médico Responsável</label>
              <button
                type="button"
                onClick={() => { setShowNewDoctorForm(v => !v); setDoctorId(""); }}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium"
              >
                {showNewDoctorForm ? "← Escolher cadastrado" : "+ Cadastrar novo"}
              </button>
            </div>

            {!showNewDoctorForm ? (
              <select
                value={doctorId}
                onChange={e => setDoctorId(e.target.value ? Number(e.target.value) : "")}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Selecionar médico cadastrado...</option>
                {doctors.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                    {d.specialty ? ` — ${d.specialty}` : ""}
                    {d.crm_number ? ` (CRM ${d.crm_number})` : ""}
                    {d.rqe_number ? ` (RQE ${d.rqe_number})` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <div className="border border-blue-200 rounded-lg p-4 bg-blue-50 space-y-3">
                <p className="text-xs font-semibold text-blue-700">Cadastrar novo médico</p>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">Nome <span className="text-red-500">*</span></label>
                    <input
                      value={newDoctorName}
                      onChange={e => setNewDoctorName(e.target.value)}
                      placeholder="Dr. João Silva"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">Especialidade</label>
                    <input
                      value={newDoctorSpecialty}
                      onChange={e => setNewDoctorSpecialty(e.target.value)}
                      list="specialty-datalist"
                      autoComplete="off"
                      placeholder="Ex.: Ortopedista"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">CRM</label>
                    <input
                      value={newDoctorCrm}
                      onChange={e => setNewDoctorCrm(e.target.value)}
                      placeholder="12345/MG"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">RQE</label>
                    <input
                      value={newDoctorRqe}
                      onChange={e => setNewDoctorRqe(e.target.value)}
                      placeholder="Ex.: 123456"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => { setShowNewDoctorForm(false); setNewDoctorName(""); setNewDoctorSpecialty(""); setNewDoctorCrm(""); setNewDoctorRqe(""); }}
                    className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white text-gray-600 hover:bg-gray-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={createDoctor}
                    disabled={savingDoctor || !newDoctorName.trim()}
                    className="px-3 py-1.5 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                  >
                    {savingDoctor ? "Salvando..." : "Salvar Médico"}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-gray-600">
                Cirurgia / Procedimento <span className="text-red-500">*</span>
              </label>
              <button
                type="button"
                onClick={() => setShowNewProcedureForm(v => !v)}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium"
              >
                {showNewProcedureForm ? "← Escolher cadastrado" : "+ Cadastrar novo"}
              </button>
            </div>

            {!showNewProcedureForm ? (
              <select
                value={procedureName}
                onChange={e => {
                  const val = e.target.value;
                  setProcedureName(val);
                  if (val) saveProcedureName(val);
                }}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Selecionar procedimento...</option>
                {Array.from(
                  new Set(
                    [...savedProcedures, procedureName]
                      .map(p => String(p || "").trim())
                      .filter(Boolean)
                  )
                ).map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            ) : (
              <div className="border border-blue-200 rounded-lg p-4 bg-blue-50 space-y-3">
                <p className="text-xs font-semibold text-blue-700">Cadastrar novo procedimento</p>
                <div className="flex gap-2">
                  <input
                    value={procedureName}
                    onChange={e => setProcedureName(e.target.value)}
                    placeholder="Ex.: Prótese Total de Joelho"
                    autoComplete="off"
                    className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      saveProcedureName(procedureName);
                      setShowNewProcedureForm(false);
                    }}
                    disabled={!procedureName.trim()}
                    className="shrink-0 px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                  >
                    Salvar
                  </button>
                </div>

                {savedProcedures.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {savedProcedures.map(p => (
                      <div key={p} className="flex items-center gap-1 bg-white border border-blue-200 rounded-full px-2 py-1">
                        <button
                          type="button"
                          onClick={() => setProcedureName(p)}
                          className="text-xs text-blue-700 font-medium hover:text-blue-900"
                        >
                          {p}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeProcedureName(p)}
                          className="text-gray-300 hover:text-red-400 text-sm leading-none ml-1"
                          title="Remover"
                        >×</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Validade (dias úteis)</label>
            <input
              type="number"
              min={1}
              value={validityDays}
              onChange={e => setValidityDays(Number(e.target.value))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Nome do Hospital</label>
            <input
              value={hospitalName}
              onChange={e => setHospitalName(e.target.value)}
              placeholder="Ex.: Hospital São Lucas"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-gray-600">Proposta médica (PDF)</label>
              <button
                type="button"
                onClick={() => router.push("/config?tab=layouts")}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                title="Cadastrar/enviar a proposta médica (PDF)"
              >
                + Cadastrar proposta
              </button>
            </div>
            <select
              value={layoutId}
              onChange={e => setLayoutId(e.target.value ? Number(e.target.value) : "")}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">— Sem proposta médica —</option>
              {doctorId && doctorLayouts.length > 0 && (
                <optgroup label="Do médico selecionado">
                  {doctorLayouts.map(l => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </optgroup>
              )}
              {generalLayouts.length > 0 && (
                <optgroup label="Geral">
                  {generalLayouts.map(l => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </optgroup>
              )}
              {layouts.length === 0 && (
                <option disabled value="">Nenhum layout cadastrado ainda</option>
              )}
            </select>
            <p className="text-[11px] text-gray-400 mt-1">
              {layouts.length === 0
                ? "Nenhuma proposta médica cadastrada. Clique em “Cadastrar PDF”."
                : "Essa proposta médica será anexada ao orçamento no PDF final."}
            </p>
          </div>
        </div>
      </div>

      {/* ── Seção 2: Custos e Serviços ── */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-800">2. Custos e Serviços</h2>
        </div>
        {(() => {
          const optIdx = 0;
          const opt = options?.[0] ?? emptyOption();
          return (
            <div className="rounded-lg border-2 border-gray-200 bg-gray-50 p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Observações</label>
                  <input
                    value={opt.notes}
                    onChange={e => updateOption(optIdx, { notes: e.target.value })}
                    placeholder="Opcional"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-gray-600">Itens do Orçamento</span>
              </div>

              {/* Tabela de itens */}
              <div className="overflow-x-auto">
                <p className="text-[11px] text-gray-400 mb-2">
                  Para lançar uma categoria nova no PDF, use <b>Personalizado</b> e escreva o item assim: <b>Prótese: Cabeça femoral</b>.
                </p>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="text-center px-2 py-2 text-xs font-semibold text-gray-500 w-8">#</th>
                      <th className="text-left px-3 py-2 text-xs font-semibold text-gray-600 w-1/3">Item</th>
                      <th className="text-left px-3 py-2 text-xs font-semibold text-gray-600">Categoria</th>
                      <th className="text-right px-3 py-2 text-xs font-semibold text-gray-600">Valor (R$)</th>
                      <th className="text-center px-2 py-2 text-xs font-semibold text-gray-600" title="Incluir na proposta">Prop.</th>
                      <th className="px-1 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {opt.items.map((item, itemIdx) => (
                      <tr key={itemIdx} className="border-t border-gray-100 hover:bg-gray-50">
                        <td className="px-2 py-1.5 text-center text-xs text-gray-400 font-medium">
                          {itemIdx + 1}
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            value={item.name}
                            autoComplete="off"
                            onChange={e => updateItem(optIdx, itemIdx, { name: e.target.value })}
                            placeholder="Produto, serviço"
                            className="w-full border-b border-dashed border-gray-300 px-1 py-0.5 text-sm focus:outline-none focus:border-blue-400"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={item.category === "custom" ? (() => {
                              const m = String(item.name || "").match(/^\s*([^:]{2,50})\s*:\s*(.+)$/);
                              const label = m ? m[1].trim() : "";
                              const known = label && customCategories.some(c => c.toLowerCase() === label.toLowerCase());
                              return known ? `custom:${label}` : "custom";
                            })() : item.category}
                            onChange={e => {
                              const val = e.target.value;
                              if (val.startsWith("custom:")) {
                                const label = val.slice("custom:".length);
                                updateItem(optIdx, itemIdx, {
                                  category: "custom",
                                  name: applyCustomCategoryToName(label, item.name),
                                });
                                return;
                              }
                              updateItem(optIdx, itemIdx, { category: val });
                            }}
                            className="w-full text-xs border border-gray-200 rounded px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
                          >
                            <optgroup label="Padrão">
                              {ITEM_CATEGORIES.map(c => (
                                <option key={c.value} value={c.value}>{c.label}</option>
                              ))}
                            </optgroup>
                            {customCategories.length > 0 && (
                              <optgroup label="Personalizadas">
                                {customCategories.map(c => (
                                  <option key={c} value={`custom:${c}`}>{c}</option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            value={item.amount}
                            onChange={e => updateItem(optIdx, itemIdx, { amount: e.target.value })}
                            placeholder="0,00"
                            className="w-28 text-right border-b border-dashed border-gray-300 px-1 py-0.5 text-sm focus:outline-none focus:border-blue-400"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <input
                            type="checkbox"
                            checked={item.show_in_proposal}
                            onChange={e => updateItem(optIdx, itemIdx, { show_in_proposal: e.target.checked })}
                            className="w-4 h-4 text-blue-600 rounded"
                          />
                        </td>
                        <td className="px-1 py-1.5 text-center">
                          <button
                            onClick={() => removeItem(optIdx, itemIdx)}
                            className="text-red-300 hover:text-red-500 text-base leading-none"
                            title="Remover item"
                          >×</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={7} className="px-2 py-2 border-t border-gray-200">
                        <div className="flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={addCustomCategory}
                            className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                            title="Cria uma categoria que aparece no seletor (salva neste navegador)"
                          >
                            + Nova categoria
                          </button>
                          <button
                            type="button"
                            onClick={() => addItemToOption(optIdx)}
                            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow"
                          >
                            + Adicionar item
                          </button>
                        </div>
                      </td>
                    </tr>
                    {opt.total_amount > 0 && (
                      <tr className="bg-gray-50">
                        <td colSpan={4} className="px-3 py-2 text-xs font-semibold text-gray-700 text-right">
                          Total:
                        </td>
                          <td colSpan={3} className="px-3 py-2 text-sm font-bold text-green-700 text-right">
                            {fmtBRL(opt.total_amount)}
                          </td>
                        </tr>
                      )}
                    </tfoot>
                  </table>
                </div>

            </div>
          );
        })()}
      </div>

      {/* ── Seção 3: Desconto e Forma de Pagamento ── */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">3. Desconto e Forma de Pagamento</h2>

        <div className="mb-4">
          <label className="block text-xs font-medium text-gray-600 mb-1">Forma de Pagamento</label>
          <select
            value={paymentMode}
            onChange={e => { setPaymentMode(e.target.value); setPAvista(""); setPDesconto(""); setPParcelado(""); setPQtdParcelas(""); setPJurosPct(""); setPJurosValor(""); }}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="a_vista_sem_desconto">Pagamento à vista (Sem desconto)</option>
            <option value="a_vista_com_desconto">Pagamento à vista com desconto</option>
            <option value="misto">Pagamento de um valor à vista e o restante parcelado</option>
            <option value="parcelado">Pagamento parcelado</option>
          </select>
        </div>

        {(() => {
          const inputCls = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
          const labelCls = "block text-xs font-medium text-gray-600 mb-1";
          const calcCls = "text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2 mt-1";

          const parseN = (v: string) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };

          const handleJurosPct = (val: string, valorParcelado: string) => {
            setPJurosPct(val);
            const pct = parseN(val);
            const base = parseN(valorParcelado);
            if (pct > 0 && base > 0) setPJurosValor((base * pct / 100).toFixed(2));
            else setPJurosValor("");
          };
          const handleJurosValor = (val: string, valorParcelado: string) => {
            setPJurosValor(val);
            const abs = parseN(val);
            const base = parseN(valorParcelado);
            if (abs > 0 && base > 0) setPJurosPct((abs / base * 100).toFixed(2));
            else setPJurosPct("");
          };

          const JurosFields = ({ valorParcelado }: { valorParcelado: string }) => (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Percentual de juros (%)</label>
                <div className="relative">
                  <input type="number" min={0} step={0.1} value={pJurosPct} onChange={e => handleJurosPct(e.target.value, valorParcelado)} placeholder="0" className={inputCls + " pr-8"} />
                  <span className="absolute right-3 top-2 text-gray-400 text-sm">%</span>
                </div>
              </div>
              <div>
                <label className={labelCls}>Valor total dos juros (R$)</label>
                <div className="relative">
                  <input type="number" min={0} step={0.01} value={pJurosValor} onChange={e => handleJurosValor(e.target.value, valorParcelado)} placeholder="0,00" className={inputCls + " pl-10"} />
                  <span className="absolute left-3 top-2 text-gray-400 text-sm">R$</span>
                </div>
              </div>
            </div>
          );

          if (paymentMode === "a_vista_sem_desconto") {
            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Valor à vista (R$)</label>
                  <div className="relative">
                    <input type="number" min={0} step={0.01} value={pAvista} onChange={e => setPAvista(e.target.value)} placeholder="0,00" className={inputCls + " pl-10"} />
                    <span className="absolute left-3 top-2 text-gray-400 text-sm">R$</span>
                  </div>
                </div>
              </div>
            );
          }

          if (paymentMode === "a_vista_com_desconto") {
            const av = parseN(pAvista);
            const desc = parseN(pDesconto);
            const total = av - desc;
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className={labelCls}>Valor à vista (R$)</label>
                    <div className="relative"><input type="number" min={0} step={0.01} value={pAvista} onChange={e => setPAvista(e.target.value)} placeholder="0,00" className={inputCls + " pl-10"} /><span className="absolute left-3 top-2 text-gray-400 text-sm">R$</span></div>
                  </div>
                  <div>
                    <label className={labelCls}>Desconto (R$)</label>
                    <div className="relative"><input type="number" min={0} step={0.01} value={pDesconto} onChange={e => setPDesconto(e.target.value)} placeholder="0,00" className={inputCls + " pl-10"} /><span className="absolute left-3 top-2 text-gray-400 text-sm">R$</span></div>
                  </div>
                  <div>
                    <label className={labelCls}>Valor total (R$)</label>
                    <div className={calcCls}>{total > 0 ? fmtBRL(total) : "—"}</div>
                    <p className="text-[10px] text-gray-400 mt-1">Cálculo: Valor à vista − Desconto</p>
                  </div>
                </div>
              </div>
            );
          }

          if (paymentMode === "misto") {
            const av = parseN(pAvista);
            const parc = parseN(pParcelado);
            const qtd = parseInt(pQtdParcelas) || 0;
            const juros = parseN(pJurosValor);
            const desc = parseN(pDesconto);
            const valorParcela = qtd > 0 ? (parc + juros) / qtd : 0;
            const totalGeral = (av + parc + juros) - desc;
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Valor à vista (R$)</label>
                    <div className="relative"><input type="number" min={0} step={0.01} value={pAvista} onChange={e => setPAvista(e.target.value)} placeholder="0,00" className={inputCls + " pl-10"} /><span className="absolute left-3 top-2 text-gray-400 text-sm">R$</span></div>
                  </div>
                  <div>
                    <label className={labelCls}>Valor parcelado (R$)</label>
                    <div className="relative"><input type="number" min={0} step={0.01} value={pParcelado} onChange={e => setPParcelado(e.target.value)} placeholder="0,00" className={inputCls + " pl-10"} /><span className="absolute left-3 top-2 text-gray-400 text-sm">R$</span></div>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Quantidade de parcelas</label>
                    <input type="number" min={1} max={60} value={pQtdParcelas} onChange={e => setPQtdParcelas(e.target.value)} placeholder="Ex.: 12" className={inputCls} />
                  </div>
                </div>
                <JurosFields valorParcelado={pParcelado} />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className={labelCls}>Valor de cada parcela (R$)</label>
                    <div className={calcCls}>{valorParcela > 0 ? fmtBRL(valorParcela) : "—"}</div>
                    <p className="text-[10px] text-gray-400 mt-1">Cálculo: (Parcelado + Juros) ÷ Parcelas</p>
                  </div>
                  <div>
                    <label className={labelCls}>Desconto (R$)</label>
                    <div className="relative"><input type="number" min={0} step={0.01} value={pDesconto} onChange={e => setPDesconto(e.target.value)} placeholder="0,00" className={inputCls + " pl-10"} /><span className="absolute left-3 top-2 text-gray-400 text-sm">R$</span></div>
                  </div>
                  <div>
                    <label className={labelCls}>Valor total (R$)</label>
                    <div className={calcCls}>{totalGeral > 0 ? fmtBRL(totalGeral) : "—"}</div>
                    <p className="text-[10px] text-gray-400 mt-1">Cálculo: (À vista + Parcelado + Juros) − Desconto</p>
                  </div>
                </div>
              </div>
            );
          }

          if (paymentMode === "parcelado") {
            const parc = parseN(pParcelado);
            const qtd = parseInt(pQtdParcelas) || 0;
            const juros = parseN(pJurosValor);
            const valorParcela = qtd > 0 ? (parc + juros) / qtd : 0;
            const totalGeral = parc + juros;
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Valor parcelado (R$)</label>
                    <div className="relative"><input type="number" min={0} step={0.01} value={pParcelado} onChange={e => setPParcelado(e.target.value)} placeholder="0,00" className={inputCls + " pl-10"} /><span className="absolute left-3 top-2 text-gray-400 text-sm">R$</span></div>
                  </div>
                  <div>
                    <label className={labelCls}>Quantidade de parcelas</label>
                    <input type="number" min={1} max={60} value={pQtdParcelas} onChange={e => setPQtdParcelas(e.target.value)} placeholder="Ex.: 12" className={inputCls} />
                  </div>
                </div>
                <JurosFields valorParcelado={pParcelado} />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Valor de cada parcela (R$)</label>
                    <div className={calcCls}>{valorParcela > 0 ? fmtBRL(valorParcela) : "—"}</div>
                    <p className="text-[10px] text-gray-400 mt-1">Cálculo: (Parcelado + Juros) ÷ Parcelas</p>
                  </div>
                  <div>
                    <label className={labelCls}>Valor total (R$)</label>
                    <div className={calcCls}>{totalGeral > 0 ? fmtBRL(totalGeral) : "—"}</div>
                    <p className="text-[10px] text-gray-400 mt-1">Cálculo: Parcelado + Juros</p>
                  </div>
                </div>
              </div>
            );
          }

          return null;
        })()}

        <div className="mt-4">
          <label className="block text-xs font-medium text-gray-600 mb-1">Observações de Pagamento</label>
          <input
            value={paymentTerms}
            onChange={e => setPaymentTerms(e.target.value)}
            placeholder="Ex.: Pix, transferência ou boleto"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* ── Observações ── */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">Observações</h2>
        <textarea
          value={observations}
          onChange={e => setObservations(e.target.value)}
          placeholder="Observações adicionais sobre o orçamento..."
          rows={4}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
        />
      </div>

      {/* ── Botões de Ação ── */}
      <div className="flex flex-col sm:flex-row gap-3 justify-end">
        <button
          onClick={handleSaveDraft}
          disabled={saving || generating}
          className="px-5 py-2.5 rounded-xl border border-gray-300 bg-white text-gray-700 text-sm font-medium hover:bg-gray-50 transition disabled:opacity-50"
        >
          {saving ? "Salvando..." : "💾 Salvar Rascunho"}
        </button>
        <button
          onClick={() => handleGenerateProposal('print')}
          disabled={saving || generating}
          className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition shadow-sm disabled:opacity-50"
        >
          {generating ? "Gerando..." : "🖨️ PDF Impressão (A4)"}
        </button>
        <button
          onClick={() => handleGenerateProposal('social')}
          disabled={saving || generating}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition shadow-sm disabled:opacity-50"
        >
          {generating ? "Gerando..." : "📱 PDF Social (WhatsApp)"}
        </button>
      </div>
      {/* Datalists para autocomplete */}
      <datalist id="specialty-datalist">
        {Array.from(new Set(doctors.map(d => d.specialty).filter(Boolean) as string[])).map(s => <option key={s} value={s} />)}
      </datalist>
    </div>
  );
}
