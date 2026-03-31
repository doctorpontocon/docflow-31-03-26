"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import api from "@/lib/api";

interface Doctor {
  id: number;
  name: string;
  specialty: string | null;
  crm_number: string | null;
  rqe_number?: string | null;
}

interface ProposalLayout {
  id: number;
  name: string;
  doctor_id: number | null;
}

interface BudgetItem {
  id?: number;
  name: string;
  category: string;
  amount: string;
  show_in_proposal: boolean;
  sort_order: number;
}

interface BudgetOption {
  id?: number;
  hospital_name: string;
  is_selected: boolean;
  notes: string;
  items: BudgetItem[];
}

interface Proposal {
  id: number;
  pdf_path: string;
  version: number;
  created_at: string;
  layout_id: number | null;
}

const ITEM_CATEGORIES = [
  { value: "hospital_material", label: "Material Hospitalar" },
  { value: "anesthetist", label: "Anestesia" },
  { value: "surgical_team", label: "Equipe Cirúrgica" },
  { value: "other", label: "Outros" },
  { value: "custom", label: "Personalizado" },
];

const CUSTOM_CATEGORIES_KEY = "custom_item_categories_v1";
const MAX_CUSTOM_CATEGORIES = 100;

const calcOptionTotal = (items: BudgetItem[]) =>
  items.reduce((acc, i) => acc + (parseFloat(i.amount) || 0), 0);

const emptyItem = (): BudgetItem => ({
  name: "",
  category: "custom",
  amount: "",
  show_in_proposal: true,
  sort_order: 0,
});

export default function EditBudgetProposalPage() {
  const router = useRouter();
  const params = useParams();
  const budgetId = Number((params as any)?.id);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [customCategories, setCustomCategories] = useState<string[]>([]);

  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [patientEmail, setPatientEmail] = useState("");
  const [leadSource, setLeadSource] = useState("");
  const [leadSourceOther, setLeadSourceOther] = useState("");
  const [referralName, setReferralName] = useState("");
  const [upsellFromConsultation, setUpsellFromConsultation] = useState(false);
  const [procedureName, setProcedureName] = useState("");
  const [doctorId, setDoctorId] = useState<number | "">("");

  // Campos existentes do orçamento (não editados nesta tela, mas preservados no PUT)
  const [paymentTerms, setPaymentTerms] = useState<string | null>(null);
  const [validityDays, setValidityDays] = useState<number>(10);
  const [hospitalName, setHospitalName] = useState("");
  const [observations, setObservations] = useState("");

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [layouts, setLayouts] = useState<ProposalLayout[]>([]);
  const [layoutId, setLayoutId] = useState<number | "">("");

  const [options, setOptions] = useState<BudgetOption[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);

  const originalRef = useRef<{ options: BudgetOption[] } | null>(null);

  const doctorLayouts = useMemo(() => {
    if (!doctorId || typeof doctorId !== "number") return [];
    return layouts.filter(l => l.doctor_id === doctorId);
  }, [layouts, doctorId]);

  const generalLayouts = useMemo(
    () => layouts.filter(l => !l.doctor_id),
    [layouts]
  );

  useEffect(() => {
    if (!layouts.length) return;
    if (!doctorId || typeof doctorId !== "number") return;

    if (doctorLayouts.length > 0) {
      const current = typeof layoutId === "number" ? layoutId : null;
      const stillValid = current ? doctorLayouts.some(l => l.id === current) : false;
      if (!stillValid) setLayoutId(doctorLayouts[0].id);
      return;
    }

    const current = typeof layoutId === "number" ? layoutId : null;
    const isGeneral = current ? generalLayouts.some(l => l.id === current) : false;
    if (current && !isGeneral) setLayoutId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId, layouts]);

  const loadAll = async () => {
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const [doctorRes, layoutRes, detailRes, optionsRes, proposalsRes] = await Promise.all([
        api.get("/doctors/"),
        api.get("/proposal-layouts/"),
        api.get(`/budgets/${budgetId}/detail`),
        api.get(`/budgets/${budgetId}/options`),
        api.get(`/budgets/${budgetId}/proposals`),
      ]);

      setDoctors(doctorRes.data);
      setLayouts(layoutRes.data);

      const d = detailRes.data;
      setPatientName(d.patient_name || "");
      setPatientPhone(d.patient_phone || "");
      setPatientEmail(d.patient_email || "");
      {
        const rawSource = String(d.lead_source || "").trim();
        if (!rawSource) {
          setLeadSource("");
          setLeadSourceOther("");
        } else if (["Instagram", "Indicação", "Facebook"].includes(rawSource)) {
          setLeadSource(rawSource);
          setLeadSourceOther("");
        } else {
          setLeadSource("Outro");
          setLeadSourceOther(rawSource);
        }
      }
      setReferralName(d.referral_name || "");
      setUpsellFromConsultation(!!d.upsell_from_consultation);
      setProcedureName(d.procedure_name || "");
      setDoctorId(d.doctor_id ?? "");
      setPaymentTerms(d.payment_terms ?? null);
      setValidityDays(Number(d.validity_days ?? 10));
      setHospitalName(d.hospital_name || "");
      setObservations(d.observations || "");

      const opts: BudgetOption[] = (optionsRes.data || []).map((o: any) => ({
        id: o.id,
        hospital_name: o.hospital_name || "",
        is_selected: !!o.is_selected,
        notes: o.notes || "",
        items: (o.items || []).map((it: any) => ({
          id: it.id,
          name: it.name || "",
          category: String(it.category || "custom"),
          amount: String(it.amount ?? ""),
          show_in_proposal: it.show_in_proposal !== false,
          sort_order: Number(it.sort_order || 0),
        })),
      }));
      setOptions(opts);
      originalRef.current = { options: JSON.parse(JSON.stringify(opts)) };

      setProposals(proposalsRes.data || []);
    } catch (e: any) {
      setError(e?.response?.data?.detail || "Erro ao carregar orçamento.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!budgetId || Number.isNaN(budgetId)) return;
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [budgetId]);

  useEffect(() => {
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

  const updateOption = (idx: number, patch: Partial<BudgetOption>) => {
    setOptions(prev => prev.map((o, i) => (i === idx ? { ...o, ...patch } : o)));
  };

  const updateItem = (optIdx: number, itemIdx: number, patch: Partial<BudgetItem>) => {
    setOptions(prev =>
      prev.map((o, i) => {
        if (i !== optIdx) return o;
        const items = o.items.map((it, j) => (j === itemIdx ? { ...it, ...patch } : it));
        return { ...o, items };
      })
    );
  };

  const addItem = (optIdx: number) => {
    setOptions(prev =>
      prev.map((o, i) => (i === optIdx ? { ...o, items: [...o.items, emptyItem()] } : o))
    );
  };

  const removeItem = (optIdx: number, itemIdx: number) => {
    setOptions(prev =>
      prev.map((o, i) => {
        if (i !== optIdx) return o;
        return { ...o, items: o.items.filter((_, j) => j !== itemIdx) };
      })
    );
  };

  const activeOptionIndex = useMemo(() => {
    if (!options.length) return -1;
    const selected = options.findIndex(o => o.is_selected);
    return selected >= 0 ? selected : 0;
  }, [options]);

  const saveChanges = async (): Promise<boolean> => {
    setError("");
    setSuccess("");
    if (!patientName.trim() || !procedureName.trim()) {
      setError("Preencha nome do paciente e cirurgia.");
      return false;
    }
    setSaving(true);
    try {
      await api.put(`/budgets/${budgetId}`, {
        patient_name: patientName.trim(),
        patient_phone: patientPhone.trim() || null,
        patient_email: patientEmail.trim() || null,
        lead_source: (leadSource === "Outro" ? leadSourceOther : leadSource).trim() || null,
        referral_name: (leadSource === "Indicação" ? referralName.trim() : "") || null,
        upsell_from_consultation: upsellFromConsultation,
        procedure_name: procedureName.trim(),
        doctor_id: doctorId || null,
        payment_terms: paymentTerms,
        validity_days: validityDays,
        hospital_name: hospitalName.trim() || null,
        observations: observations.trim() || null,
      });

      const original = originalRef.current?.options || [];
      const originalItemsById = new Map<number, { option_id: number; item_ids: number[] }>();
      for (const opt of original) {
        if (!opt.id) continue;
        originalItemsById.set(opt.id, {
          option_id: opt.id,
          item_ids: opt.items.filter(it => typeof it.id === "number").map(it => it.id as number),
        });
      }

      const normalizedOptions = options.map((o, i) => ({
        ...o,
        hospital_name: (o.hospital_name || "—").trim() || "—",
        is_selected: i === (activeOptionIndex >= 0 ? activeOptionIndex : 0),
      }));

      for (const opt of normalizedOptions) {
        if (!opt.id) continue;

        await api.patch(`/budgets/${budgetId}/options/${opt.id}`,
          {
            hospital_name: opt.hospital_name,
            is_selected: opt.is_selected,
            notes: opt.notes || null,
          }
        );

        const keepIds = new Set<number>();
        for (let idx = 0; idx < opt.items.length; idx++) {
          const it = opt.items[idx];
          const payload = {
            name: it.name,
            category: it.category,
            amount: it.amount ? Number(it.amount) : null,
            show_in_proposal: it.show_in_proposal,
            sort_order: idx,
          };

          if (it.id) {
            keepIds.add(it.id);
            await api.patch(`/budgets/${budgetId}/options/${opt.id}/items/${it.id}`, payload);
          } else {
            if (!it.name.trim()) continue;
            const r = await api.post(`/budgets/${budgetId}/options/${opt.id}/items`, payload);
            const created = r.data;
            updateItem(
              options.findIndex(o => o.id === opt.id),
              idx,
              { id: created.id }
            );
            keepIds.add(created.id);
          }
        }

        const originalItemIds = originalItemsById.get(opt.id)?.item_ids || [];
        const removed = originalItemIds.filter(id => !keepIds.has(id));
        for (const itemId of removed) {
          await api.delete(`/budgets/${budgetId}/options/${opt.id}/items/${itemId}`);
        }
      }

      setSuccess("Alterações salvas.");
      await loadAll();
      return true;
    } catch (e: any) {
      setError(e?.response?.data?.detail || "Erro ao salvar alterações.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const downloadByUrl = (urlPath: string, filename: string) => {
    const rawHref = String(urlPath || "");
    const absoluteHref = rawHref.startsWith("http")
      ? rawHref
      : rawHref.startsWith("/")
        ? `${window.location.origin}${rawHref}`
        : `${window.location.origin}/${rawHref}`;

    const link = document.createElement("a");
    link.href = absoluteHref;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const generateNewVersion = async () => {
    setError("");
    setSuccess("");
    setGenerating(true);
    try {
      const ok = await saveChanges();
      if (!ok) return;

      const res = await api.post(`/budgets/${budgetId}/generate-proposal`, {
        layout_id: layoutId || null,
        pdf_format: 'print',
      });
      const { pdf_url } = res.data;
      const match = String(pdf_url || "").match(/_v(\d+)\.pdf$/i);
      const version = match ? match[1] : "";
      downloadByUrl(pdf_url, `proposta_${budgetId}${version ? `_v${version}` : ""}.pdf`);
      setSuccess("Nova versão gerada e baixando.");
      const proposalsRes = await api.get(`/budgets/${budgetId}/proposals`);
      setProposals(proposalsRes.data || []);
    } catch (e: any) {
      setError(e?.response?.data?.detail || "Erro ao gerar nova versão.");
    } finally {
      setGenerating(false);
    }
  };

  const generateSocialVersion = async () => {
    setError("");
    setSuccess("");
    setGenerating(true);
    try {
      const ok = await saveChanges();
      if (!ok) return;

      const res = await api.post(`/budgets/${budgetId}/generate-proposal`, {
        layout_id: null,
        pdf_format: 'social',
      });
      const { pdf_url } = res.data;
      downloadByUrl(pdf_url, `proposta_social_${budgetId}.pdf`);
      setSuccess("PDF social gerado e baixando.");
    } catch (e: any) {
      setError(e?.response?.data?.detail || "Erro ao gerar PDF social.");
    } finally {
      setGenerating(false);
    }
  };

  const sortedProposals = useMemo(() => {
    return [...proposals].sort((a, b) => (b.version || 0) - (a.version || 0));
  }, [proposals]);

  if (!budgetId || Number.isNaN(budgetId)) {
    return <div className="p-6 text-sm text-red-600">ID de orçamento inválido.</div>;
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Editar Proposta</h1>
          <p className="text-sm text-gray-500 mt-1">Edite o que vai para o PDF e gere uma nova versão.</p>
        </div>
        <button
          onClick={() => router.push("/budgets")}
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

      {loading ? (
        <div className="p-6 text-sm text-gray-500">Carregando...</div>
      ) : (
        <>
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
            <h2 className="text-base font-semibold text-gray-800 mb-4">1. Dados que vão para a proposta</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Nome do Paciente <span className="text-red-500">*</span></label>
                <input
                  value={patientName}
                  onChange={e => setPatientName(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Telefone / WhatsApp</label>
                <input
                  value={patientPhone}
                  onChange={e => setPatientPhone(e.target.value)}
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
                </div>
              )}
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Médico Responsável</label>
                <select
                  value={doctorId}
                  onChange={e => setDoctorId(e.target.value ? Number(e.target.value) : "")}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Selecionar médico...</option>
                  {doctors.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                      {d.specialty ? ` — ${d.specialty}` : ""}
                      {d.crm_number ? ` (CRM ${d.crm_number})` : ""}
                      {d.rqe_number ? ` (RQE ${d.rqe_number})` : ""}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">Se precisar cadastrar um novo médico, faça isso na tela de Novo Orçamento.</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Cirurgia / Procedimento <span className="text-red-500">*</span></label>
                <input
                  value={procedureName}
                  onChange={e => setProcedureName(e.target.value)}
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
                <div className="flex items-end justify-between gap-3">
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-gray-600 mb-1">Proposta médica (PDF)</label>
                    <select
                      value={layoutId}
                      onChange={e => setLayoutId(e.target.value ? Number(e.target.value) : "")}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      disabled={layouts.length === 0}
                    >
                      <option value="">Sem proposta médica</option>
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
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push("/config")}
                    className="shrink-0 px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-700 hover:bg-gray-50"
                    title="Cadastrar/enviar a proposta médica (PDF)"
                  >
                    + Cadastrar PDF
                  </button>
                </div>
                <p className="text-[11px] text-gray-400 mt-1">
                  {layouts.length === 0
                    ? "Nenhuma proposta médica cadastrada. Clique em “Cadastrar PDF”."
                    : "Essa proposta médica será anexada ao orçamento no PDF final."}
                </p>
              </div>
            </div>

            <div className="mt-4 flex gap-2 justify-end">
              <button
                type="button"
                onClick={saveChanges}
                disabled={saving}
                className="px-4 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {saving ? "Salvando..." : "Salvar alterações"}
              </button>
              <button
                type="button"
                onClick={generateNewVersion}
                disabled={generating}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-semibold"
              >
                {generating ? "Gerando..." : "🖨️ PDF Impressão (A4)"}
              </button>
              <button
                type="button"
                onClick={generateSocialVersion}
                disabled={generating}
                className="px-4 py-2 text-sm bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 font-semibold"
              >
                {generating ? "Gerando..." : "📱 PDF Social (WhatsApp)"}
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
            <h2 className="text-base font-semibold text-gray-800 mb-4">2. Custos e Serviços</h2>

            {options.length === 0 || activeOptionIndex < 0 ? (
              <p className="text-sm text-gray-500">Nenhum item encontrado neste orçamento.</p>
            ) : (
              (() => {
                const optIdx = activeOptionIndex;
                const opt = options[optIdx];
                return (
                  <div className="rounded-lg border-2 border-gray-200 bg-gray-50">
                    <div className="flex items-center justify-between p-4">
                      <div>
                        <p className="text-xs text-gray-500">Editando a opção selecionada</p>
                        <p className="text-sm font-semibold text-gray-800">Total: R$ {calcOptionTotal(opt.items).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
                      </div>
                    </div>

                    <div className="px-4 pb-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">Observações</label>
                          <input
                            value={opt.notes}
                            onChange={e => updateOption(optIdx, { notes: e.target.value })}
                            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>

                      <div className="mt-4">
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-xs font-semibold text-gray-600">Itens</p>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={addCustomCategory}
                              className="text-xs text-gray-700 hover:text-gray-900 font-medium"
                              title="Cria uma categoria que aparece no seletor (salva neste navegador)"
                            >
                              + Nova categoria
                            </button>
                            <button
                              type="button"
                              onClick={() => addItem(optIdx)}
                              className="text-xs text-blue-700 hover:text-blue-900 font-medium"
                            >
                              + Adicionar item
                            </button>
                          </div>
                        </div>

                        <div className="overflow-x-auto">
                          <p className="text-[11px] text-gray-400 mb-2">
                            Para lançar uma categoria nova no PDF, clique em <b>+ Nova categoria</b> ou use <b>Personalizado</b> e escreva assim: <b>Prótese: Cabeça femoral</b>.
                          </p>
                          <table className="w-full text-sm">
                            <thead className="bg-white">
                              <tr className="text-xs text-gray-500">
                                <th className="text-left py-2 pr-2">Item</th>
                                <th className="text-left py-2 pr-2">Categoria</th>
                                <th className="text-right py-2 pr-2">Valor (R$)</th>
                                <th className="text-center py-2 pr-2">Prop.</th>
                                <th className="text-right py-2">Ações</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y">
                              {opt.items.map((it, itemIdx) => (
                                <tr key={it.id || itemIdx}>
                                  <td className="py-2 pr-2">
                                    <input
                                      value={it.name}
                                      onChange={e => updateItem(optIdx, itemIdx, { name: e.target.value })}
                                      className="w-full border border-gray-300 rounded px-2 py-1 text-sm"
                                    />
                                  </td>
                                  <td className="py-2 pr-2">
                                    <select
                                      value={it.category === "custom" ? (() => {
                                        const m = String(it.name || "").match(/^\s*([^:]{2,50})\s*:\s*(.+)$/);
                                        const label = m ? m[1].trim() : "";
                                        const known = label && customCategories.some(c => c.toLowerCase() === label.toLowerCase());
                                        return known ? `custom:${label}` : "custom";
                                      })() : it.category}
                                      onChange={e => {
                                        const val = e.target.value;
                                        if (val.startsWith("custom:")) {
                                          const label = val.slice("custom:".length);
                                          updateItem(optIdx, itemIdx, {
                                            category: "custom",
                                            name: applyCustomCategoryToName(label, it.name),
                                          });
                                          return;
                                        }
                                        updateItem(optIdx, itemIdx, { category: val });
                                      }}
                                      className="w-full border border-gray-300 rounded px-2 py-1 text-sm"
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
                                  <td className="py-2 pr-2 text-right">
                                    <input
                                      value={it.amount}
                                      onChange={e => updateItem(optIdx, itemIdx, { amount: e.target.value })}
                                      className="w-32 border border-gray-300 rounded px-2 py-1 text-sm text-right"
                                    />
                                  </td>
                                  <td className="py-2 pr-2 text-center">
                                    <input
                                      type="checkbox"
                                      checked={it.show_in_proposal}
                                      onChange={e => updateItem(optIdx, itemIdx, { show_in_proposal: e.target.checked })}
                                    />
                                  </td>
                                  <td className="py-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() => removeItem(optIdx, itemIdx)}
                                      className="text-xs text-red-600 hover:text-red-800"
                                    >
                                      Remover
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()
            )}
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-base font-semibold text-gray-800 mb-4">Versões já geradas</h2>
            {sortedProposals.length === 0 ? (
              <p className="text-sm text-gray-500">Nenhuma proposta gerada ainda.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {sortedProposals.map(p => {
                  const url = p.pdf_path ? `/${String(p.pdf_path).replace(/^\/+/, "")}` : "";
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => downloadByUrl(url, `proposta_${budgetId}_v${p.version}.pdf`)}
                      className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg"
                      title={url}
                    >
                      Baixar v{p.version}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
