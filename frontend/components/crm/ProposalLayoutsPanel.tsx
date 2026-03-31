"use client";
import { useEffect, useState } from 'react';
import api from '../../lib/api';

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
  file_path: string;
  created_at: string;
}

export default function ProposalLayoutsPanel({ showHeader = true }: { showHeader?: boolean }) {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [layouts, setLayouts] = useState<ProposalLayout[]>([]);
  const [layoutLoading, setLayoutLoading] = useState(true);
  const [layoutUploading, setLayoutUploading] = useState(false);
  const [layoutName, setLayoutName] = useState('');
  const [layoutDoctorId, setLayoutDoctorId] = useState<number | ''>('');
  const [layoutFile, setLayoutFile] = useState<File | null>(null);

  const loadLayouts = () => {
    setLayoutLoading(true);
    Promise.all([
      api.get('/doctors/').then((r) => setDoctors(r.data)).catch(() => setDoctors([])),
      api.get('/proposal-layouts/').then((r) => setLayouts(r.data)).catch(() => setLayouts([])),
    ]).finally(() => setLayoutLoading(false));
  };

  useEffect(() => {
    loadLayouts();
  }, []);

  return (
    <div className="space-y-6">
      {showHeader && (
        <div className="rounded-3xl border border-white/60 bg-white/70 shadow-xl shadow-orange-100/40 backdrop-blur px-6 py-5">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Configuracoes</p>
          <h1 className="text-3xl font-semibold text-slate-900 font-display">Preferencias do sistema</h1>
          <p className="text-sm text-slate-500">Gestao de layouts de proposta e arquivos.</p>
        </div>
      )}

      <div className="rounded-3xl border border-white/70 bg-white/80 shadow overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b">
          <h2 className="font-semibold text-sm">Proposta medica (PDF)</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Suba uma capa/layout em PDF por medico (ou geral). Esse PDF sera anexado na proposta gerada.
          </p>
        </div>

        <div className="p-5 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!layoutName.trim()) return alert('Informe o nome do PDF.');
              if (!layoutFile) return alert('Selecione um arquivo PDF.');
              setLayoutUploading(true);
              try {
                const fd = new FormData();
                fd.append('name', layoutName.trim());
                if (layoutDoctorId) fd.append('doctor_id', String(layoutDoctorId));
                fd.append('file', layoutFile);

                await api.post('/proposal-layouts/', fd, {
                  headers: { 'Content-Type': 'multipart/form-data' },
                });
                setLayoutName('');
                setLayoutDoctorId('');
                setLayoutFile(null);
                const input = document.getElementById('layoutFileInput') as HTMLInputElement | null;
                if (input) input.value = '';
                loadLayouts();
              } catch (err: any) {
                alert('Erro: ' + (err.response?.data?.detail || err.message));
              } finally {
                setLayoutUploading(false);
              }
            }}
            className="grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nome *</label>
              <input
                value={layoutName}
                onChange={(e) => setLayoutName(e.target.value)}
                placeholder="Ex: Capa Dr. Joao"
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Medico (opcional)</label>
              <select
                value={layoutDoctorId}
                onChange={(e) => setLayoutDoctorId(e.target.value ? Number(e.target.value) : '')}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Geral (serve para qualquer medico)</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                    {d.specialty ? ` — ${d.specialty}` : ''}
                    {d.crm_number ? ` (CRM ${d.crm_number})` : ''}
                    {d.rqe_number ? ` (RQE ${d.rqe_number})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Arquivo PDF *</label>
              <input
                id="layoutFileInput"
                type="file"
                accept="application/pdf"
                onChange={(e) => setLayoutFile(e.target.files?.[0] || null)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={layoutUploading}
                className="px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 disabled:opacity-50"
              >
                {layoutUploading ? 'Enviando...' : 'Enviar PDF'}
              </button>
            </div>
          </form>

          <div className="border-t pt-4">
            {layoutLoading ? (
              <div className="text-sm text-gray-500">Carregando PDFs...</div>
            ) : layouts.length === 0 ? (
              <div className="text-sm text-gray-500">Nenhum PDF cadastrado ainda.</div>
            ) : (
              <div className="space-y-2">
                {layouts.map((l) => {
                  const url = l.file_path ? `/${String(l.file_path).replace(/^\/+/, '')}` : '';
                  const doctorLabel = l.doctor_id
                    ? (doctors.find((d) => d.id === l.doctor_id)?.name || `Medico #${l.doctor_id}`)
                    : 'Geral';

                  return (
                    <div key={l.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border bg-slate-50">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-gray-800 truncate">{l.name}</div>
                        <div className="text-xs text-gray-500">{doctorLabel}</div>
                      </div>
                      <div className="flex gap-2">
                        {url && (
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs bg-slate-900 hover:bg-slate-800 text-white px-3 py-1 rounded-lg"
                            title="Abrir PDF"
                          >
                            Abrir
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirm('Remover este PDF?')) return;
                            try {
                              await api.delete(`/proposal-layouts/${l.id}`);
                              loadLayouts();
                            } catch (err: any) {
                              alert('Erro: ' + (err.response?.data?.detail || err.message));
                            }
                          }}
                          className="text-xs bg-red-100 hover:bg-red-200 text-red-700 px-3 py-1 rounded-lg"
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
