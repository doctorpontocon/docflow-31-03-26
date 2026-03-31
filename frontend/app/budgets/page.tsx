'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '../../lib/api';

interface Budget {
  id: number;
  patient_name: string;
  procedure_name: string;
  doctor_name: string;
  total_amount: number;
  status: string;
  probability_score: number;
  created_at: string;
}

const statusColors: Record<string, string> = {
  new:         'bg-gray-100 text-gray-800',
  sent:        'bg-blue-100 text-blue-800',
  negotiating: 'bg-yellow-100 text-yellow-800',
  waiting:     'bg-orange-100 text-orange-800',
  won:         'bg-green-100 text-green-800',
  lost:        'bg-red-100 text-red-800',
};

const statusLabels: Record<string, string> = {
  new:         'Novo',
  sent:        'Enviado',
  negotiating: 'Negociando',
  waiting:     'Aguardando',
  won:         'Ganho',
  lost:        'Perdido',
};

export default function BudgetsPage() {
  const router = useRouter();
  const [budgets, setBudgets]     = useState<Budget[]>([]);
  const [loading, setLoading]     = useState(true);

  const fetchBudgets = () => {
    api.get('/budgets/')
      .then(r => { setBudgets(r.data); setLoading(false); })
      .catch(() => { setLoading(false); });
  };

  useEffect(() => { fetchBudgets(); }, []);

  const total = (b: Budget) => b.total_amount;

  const downloadByUrl = (urlPath: string, filename: string) => {
    const rawHref = String(urlPath || '');
    const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1').replace(/\/api\/v1\/?$/, '');
    const absoluteHref = rawHref.startsWith('http')
      ? rawHref
      : rawHref.startsWith('/')
        ? `${apiBase}${rawHref}`
        : `${apiBase}/${rawHref}`;

    const link = document.createElement('a');
    link.href = absoluteHref;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadPDF = async (id: number) => {
    try {
      const res = await api.post(`/budgets/${id}/generate-proposal`, { layout_id: null });
      const { pdf_url } = res.data;
      const match = String(pdf_url || '').match(/_v(\d+)\.pdf$/i);
      const version = match ? match[1] : '';
      downloadByUrl(pdf_url, `proposta_${id}${version ? `_v${version}` : ''}.pdf`);
    } catch (err: any) {
      alert(err.response?.data?.detail || err.message || 'Erro ao gerar PDF');
    }
  };

  const deleteBudget = async (id: number) => {
    if (!confirm('Deseja excluir este orçamento?')) return;
    try {
      await api.delete(`/budgets/${id}`);
      fetchBudgets();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Erro ao excluir.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-medium text-[var(--brand-ink)]">Orçamentos</h1>
        <button
          onClick={() => router.push('/budgets/new')}
          className="px-4 py-2 rounded-xl bg-[var(--brand-accent-strong)] text-white text-sm font-semibold hover:bg-[var(--brand-accent)]"
        >
          + Novo Orçamento
        </button>
      </div>

      {/* Table */}
      <div className="bg-[var(--brand-card)] rounded-2xl border border-[var(--brand-border)] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-[var(--brand-muted)]">Carregando...</div>
        ) : budgets.length === 0 ? (
          <div className="p-8 text-center text-[var(--brand-muted)]">Nenhum orçamento encontrado.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-white/60 border-b border-[var(--brand-border)]">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-[var(--brand-muted)]">Paciente</th>
                <th className="text-left px-4 py-3 font-medium text-[var(--brand-muted)]">Procedimento</th>
                <th className="text-left px-4 py-3 font-medium text-[var(--brand-muted)]">Médico</th>
                <th className="text-left px-4 py-3 font-medium text-[var(--brand-muted)]">Total</th>
                <th className="text-left px-4 py-3 font-medium text-[var(--brand-muted)]">Score</th>
                <th className="text-left px-4 py-3 font-medium text-[var(--brand-muted)]">Status</th>
                <th className="text-left px-4 py-3 font-medium text-[var(--brand-muted)]">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {budgets.map(b => (
                <tr key={b.id} className="hover:bg-white/60">
                  <td className="px-4 py-3 font-medium text-[var(--brand-ink)]">{b.patient_name}</td>
                  <td className="px-4 py-3 text-[var(--brand-muted)]">{b.procedure_name}</td>
                  <td className="px-4 py-3 text-[var(--brand-muted)]">{b.doctor_name || '-'}</td>
                  <td className="px-4 py-3 font-semibold text-green-700">
                    R$ {total(b).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-16 bg-gray-200 rounded-full h-1.5">
                        <div
                          className="bg-[var(--brand-accent-strong)] h-1.5 rounded-full"
                          style={{ width: `${b.probability_score}%` }}
                        />
                      </div>
                      <span className="text-xs">{b.probability_score}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColors[b.status]}`}>
                      {statusLabels[b.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        onClick={() => router.push(`/budgets/${b.id}/edit`)}
                        className="text-xs bg-[var(--brand-accent-strong)] hover:bg-[var(--brand-accent)] text-white px-3 py-1 rounded-lg transition"
                        title="Editar proposta e gerar nova versão"
                      >
                        ✏️ Editar
                      </button>
                      <button
                        onClick={() => downloadPDF(b.id)}
                        className="text-xs bg-[var(--brand-ink)] hover:bg-[var(--brand-ink)]/90 text-white px-3 py-1 rounded-lg transition"
                        title="Gerar Proposta PDF"
                      >
                        📄 PDF
                      </button>
                      <button
                        onClick={() => deleteBudget(b.id)}
                        className="text-xs bg-red-100 hover:bg-red-200 text-red-700 px-3 py-1 rounded-lg transition"
                        title="Excluir"
                      >
                        🗑️
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
