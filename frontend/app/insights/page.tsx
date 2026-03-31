'use client';
import { useEffect, useState } from 'react';
import api from '../../lib/api';

interface Insights {
  lost_revenue_month: number;
  top_loss_procedure: string | null;
  stuck_budgets: number;
}

export default function InsightsPage() {
  const [data, setData]     = useState<Insights | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/kpis/insights')
      .then(r => { setData(r.data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  if (loading || !data) return <div className="p-8 text-center">Carregando Insights...</div>;

  const cards = [
    {
      icon: '💸',
      title: 'Receita Perdida no Mês',
      value: `R$ ${data.lost_revenue_month.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
      desc: 'Total de orçamentos marcados como perdidos este mês.',
      color: 'border-red-300 bg-red-50',
      valueColor: 'text-red-600',
    },
    {
      icon: '⚠️',
      title: 'Procedimento Mais Perdido',
      value: data.top_loss_procedure || 'Nenhum registro',
      desc: 'Procedimento com maior número de orçamentos perdidos.',
      color: 'border-orange-300 bg-orange-50',
      valueColor: 'text-orange-600',
    },
    {
      icon: '🕐',
      title: 'Orçamentos Parados (+7 dias)',
      value: `${data.stuck_budgets} orçamento(s)`,
      desc: 'Orçamentos abertos sem movimentação há mais de 7 dias.',
      color: data.stuck_budgets > 0 ? 'border-yellow-300 bg-yellow-50' : 'border-green-300 bg-green-50',
      valueColor: data.stuck_budgets > 0 ? 'text-yellow-700' : 'text-green-700',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-medium">💡 Insights Comerciais</h1>
        <p className="text-sm text-gray-500 mt-1">Análise automática para identificar oportunidades de melhoria.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {cards.map(c => (
          <div key={c.title} className={`rounded-lg border-l-4 p-6 ${c.color}`}>
            <div className="text-3xl mb-2">{c.icon}</div>
            <h3 className="font-semibold text-gray-800">{c.title}</h3>
            <p className={`text-xl font-bold mt-1 ${c.valueColor}`}>{c.value}</p>
            <p className="text-xs text-gray-500 mt-2">{c.desc}</p>
          </div>
        ))}
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
        <h2 className="font-bold text-blue-800 mb-3">📌 Recomendações Automáticas</h2>
        <ul className="space-y-2 text-sm text-blue-900">
          {data.stuck_budgets > 0 && (
            <li>• Você tem <strong>{data.stuck_budgets}</strong> orçamento(s) parado(s). Entre em contato agora para reativar essas negociações.</li>
          )}
          {data.lost_revenue_month > 0 && (
            <li>• <strong>R$ {data.lost_revenue_month.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong> foram perdidos este mês. Revise os motivos de perda no CRM.</li>
          )}
          {data.top_loss_procedure && (
            <li>• O procedimento <strong>"{data.top_loss_procedure}"</strong> tem alta taxa de perda. Considere revisar o preço ou proposta de valor.</li>
          )}
          {data.stuck_budgets === 0 && data.lost_revenue_month === 0 && (
            <li>✅ Nenhum alerta crítico no momento. Continue monitorando!</li>
          )}
        </ul>
      </div>
    </div>
  );
}
