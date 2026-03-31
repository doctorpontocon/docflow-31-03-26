"use client";
import { useEffect, useState, useRef } from "react";
import api from "../../lib/api";

interface Doctor {
  id: number;
  name: string;
  specialty?: string | null;
  crm_number?: string | null;
  header_image_path?: string | null;
  logo_image_path?: string | null;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace("/api/v1", "") ?? "";

export default function DoctorsPanel({ showHeader = true }: { showHeader?: boolean }) {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<number | null>(null);
  const headerRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const logoRefs   = useRef<Record<number, HTMLInputElement | null>>({});

  useEffect(() => {
    api.get("/doctors/")
      .then((r) => setDoctors(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function uploadImages(doctorId: number) {
    const headerFile = headerRefs.current[doctorId]?.files?.[0];
    const logoFile   = logoRefs.current[doctorId]?.files?.[0];
    if (!headerFile && !logoFile) {
      alert("Selecione ao menos uma imagem.");
      return;
    }
    setUploading(doctorId);
    const form = new FormData();
    if (headerFile) form.append("header_image", headerFile);
    if (logoFile)   form.append("logo_image", logoFile);
    try {
      const res = await api.post(`/doctors/${doctorId}/images`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setDoctors((prev) => prev.map((d) => (d.id === doctorId ? res.data : d)));
      if (headerRefs.current[doctorId]) headerRefs.current[doctorId]!.value = "";
      if (logoRefs.current[doctorId])   logoRefs.current[doctorId]!.value   = "";
      alert("Imagens salvas com sucesso!");
    } catch {
      alert("Erro ao enviar imagens. Tente novamente.");
    } finally {
      setUploading(null);
    }
  }

  function imgUrl(path: string | null | undefined) {
    if (!path) return null;
    // Converte path relativo em URL pública via /uploads/
    const rel = path.replace(/\\/g, "/").replace(/^uploads\//, "");
    return `${API_BASE}/uploads/${rel}`;
  }

  return (
    <div className="space-y-4">
      {showHeader && (
        <div className="rounded-2xl border border-white/60 bg-white/70 shadow px-5 py-4">
          <h2 className="text-lg font-semibold text-slate-800">Médicos cadastrados</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure as duas imagens exibidas no topo do PDF de proposta de cada médico.
          </p>
        </div>
      )}

      {loading && <p className="text-sm text-slate-400 animate-pulse">Carregando médicos...</p>}

      {!loading && doctors.length === 0 && (
        <p className="text-sm text-slate-500">Nenhum médico cadastrado.</p>
      )}

      {doctors.map((doctor) => (
        <div key={doctor.id} className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 space-y-4">
          <div>
            <p className="font-semibold text-slate-900">{doctor.name}</p>
            {doctor.specialty && <p className="text-xs text-slate-500">{doctor.specialty}</p>}
            {doctor.crm_number && <p className="text-xs text-slate-400">CRM {doctor.crm_number}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Imagem de Cabeçalho */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                Imagem de Cabeçalho
              </p>
              {imgUrl(doctor.header_image_path) ? (
                <img
                  src={imgUrl(doctor.header_image_path)!}
                  alt="Cabeçalho"
                  className="h-20 object-contain rounded border border-slate-200 bg-slate-50 w-full"
                />
              ) : (
                <div className="h-20 flex items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
                  Nenhuma imagem
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                ref={(el) => { headerRefs.current[doctor.id] = el; }}
                className="block w-full text-xs text-slate-500 file:mr-2 file:py-1 file:px-3 file:rounded file:border-0 file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
              />
            </div>

            {/* Logo */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                Logo
              </p>
              {imgUrl(doctor.logo_image_path) ? (
                <img
                  src={imgUrl(doctor.logo_image_path)!}
                  alt="Logo"
                  className="h-20 object-contain rounded border border-slate-200 bg-slate-50 w-full"
                />
              ) : (
                <div className="h-20 flex items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
                  Nenhuma imagem
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                ref={(el) => { logoRefs.current[doctor.id] = el; }}
                className="block w-full text-xs text-slate-500 file:mr-2 file:py-1 file:px-3 file:rounded file:border-0 file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
              />
            </div>
          </div>

          <button
            onClick={() => uploadImages(doctor.id)}
            disabled={uploading === doctor.id}
            className="mt-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold shadow transition"
          >
            {uploading === doctor.id ? "Salvando..." : "Salvar imagens"}
          </button>
        </div>
      ))}
    </div>
  );
}
