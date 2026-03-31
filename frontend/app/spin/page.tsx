'use client';
import { useEffect, useState } from 'react';
import api from '../../lib/api';

interface SPINResponse {
  spin_diagnosis: string;
  objection_detected: string;
  whatsapp_messages: string[];
  spin_questions: string[];
  suggested_next_action: string;
}

const OBJECTION_LABELS: Record<string, string> = {
  preco:     '💰 Preço / Valor',
  tempo:     '⏰ Tempo / Timing',
  medo:      '😰 Medo / Risco',
  comparar:  '🔍 Comparando Concorrentes',
  indecisao: '🤔 Indecisão',
};

export default function SpinPage() {
  const [message, setMessage]   = useState('');
  const [budgetId, setBudgetId] = useState('');
  const [objType, setObjType]   = useState('');
  const [result, setResult]     = useState<SPINResponse | null>(null);
  const [loading, setLoading]   = useState(false);
  const [copied, setCopied]     = useState<number | null>(null);
  const [conversationId, setConversationId] = useState<string>('');

  useEffect(() => {
    // Mantém estado do assistente sem UI extra.
    // Persistência leve: continua ao trocar de página e voltar.
    try {
      const existing = globalThis.localStorage?.getItem('spin_conversation_id');
      if (existing) {
        setConversationId(existing);
        return;
      }
      const id = (globalThis.crypto?.randomUUID?.() || `spin_${Date.now()}_${Math.random().toString(16).slice(2)}`);
      globalThis.localStorage?.setItem('spin_conversation_id', id);
      setConversationId(id);
    } catch {
      const id = (globalThis.crypto?.randomUUID?.() || `spin_${Date.now()}_${Math.random().toString(16).slice(2)}`);
      setConversationId(id);
    }
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setLoading(true);
    setResult(null);
    try {
      const payload: any = { patient_message: message };
      if (objType)  payload.objection_type = objType;
      if (budgetId) payload.budget_id = parseInt(budgetId);
      if (conversationId) payload.conversation_id = conversationId;
      const r = await api.post('/ai/spin_reply', payload);
      setResult(r.data);
    } catch (err: any) {
      alert('Erro: ' + (err.response?.data?.detail || err.message));
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = async (text: string, idx: number) => {
    await navigator.clipboard.writeText(text);
    setCopied(idx);
    setTimeout(() => setCopied(null), 2000);
  };

  const objLabels: Record<string, string> = {
    preco:     '💰 Preço',
    tempo:     '⏰ Tempo',
    medo:      '😰 Medo',
    comparar:  '🔍 Comparação',
    indecisao: '🤔 Indecisão',
    outro:     '❓ Outro',
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-lg font-medium">🧠 Assistente SPIN Selling</h1>
        <p className="text-sm text-gray-500 mt-1">
          Cole a mensagem do paciente e receba sugestões de resposta e perguntas de desbloqueio.
        </p>
      </div>

      <form onSubmit={handleAnalyze} className="bg-white rounded-xl shadow p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Mensagem do paciente *
          </label>
          <textarea
            rows={4}
            required
            placeholder="Ex: 'Achei o preço muito alto, vou pesquisar outros lugares...'"
            value={message}
            onChange={e => setMessage(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-300 focus:border-blue-400 outline-none"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tipo de objeção</label>
            <select
              value={objType}
              onChange={e => setObjType(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
            >
              <option value="">🤖 Detectar automaticamente</option>
              {Object.entries(OBJECTION_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              ID do Orçamento (opcional)
            </label>
            <input
              type="number"
              placeholder="Para enriquecer o contexto"
              value={budgetId}
              onChange={e => setBudgetId(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || !message.trim()}
          className="w-full py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
        >
          {loading ? '⏳ Analisando...' : '🔍 Analisar com SPIN'}
        </button>
      </form>

      {result && (
        <div className="space-y-4">
          {/* Diagnóstico */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-lg">🔍</span>
              <h2 className="font-semibold text-amber-800">Diagnóstico SPIN</h2>
              <span className="ml-auto text-xs bg-amber-200 text-amber-800 px-2 py-0.5 rounded-full">
                {objLabels[result.objection_detected] || result.objection_detected}
              </span>
            </div>
            <p className="text-sm text-amber-900">{result.spin_diagnosis}</p>
          </div>

          {/* Mensagens WhatsApp */}
          <div className="bg-white rounded-xl shadow p-5 space-y-3">
            <h2 className="font-semibold flex items-center gap-2">
              <span>💬</span> Mensagens Prontas para WhatsApp
            </h2>
            {result.whatsapp_messages.map((msg, i) => {
              const labels = ['Curta (rápida)', 'Média (detalhada)', 'Firme (direta)'];
              const colors = ['border-green-200 bg-green-50', 'border-blue-200 bg-blue-50', 'border-purple-200 bg-purple-50'];
              return (
                <div key={i} className={`border rounded-lg p-4 ${colors[i] || 'bg-gray-50'}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-gray-600">
                      {i + 1}. {labels[i] || `Opção ${i + 1}`}
                    </span>
                    <button
                      onClick={() => copyToClipboard(msg, i)}
                      className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                    >
                      {copied === i ? '✅ Copiado!' : '📋 Copiar'}
                    </button>
                  </div>
                  <p className="text-sm text-gray-800 leading-relaxed">{msg}</p>
                </div>
              );
            })}
          </div>

          {/* Perguntas SPIN */}
          <div className="bg-white rounded-xl shadow p-5 space-y-2">
            <h2 className="font-semibold flex items-center gap-2">
              <span>❓</span> Perguntas de Desbloqueio
            </h2>
            <p className="text-xs text-gray-500">Use estas perguntas para entender melhor a objeção real.</p>
            <ul className="space-y-2">
              {result.spin_questions.map((q, i) => (
                <li key={i} className="flex gap-3 items-start">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center mt-0.5">
                    {i + 1}
                  </span>
                  <p className="text-sm text-gray-800">{q}</p>
                </li>
              ))}
            </ul>
          </div>

          {/* Próximo passo */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center gap-3">
            <span className="text-2xl">🎯</span>
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Próximo passo recomendado</p>
              <p className="text-sm font-medium text-slate-800 mt-0.5">{result.suggested_next_action}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
