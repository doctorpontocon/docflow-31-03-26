'use client';
import { useEffect, useState } from 'react';
import api from '../../lib/api';

interface Suggestion {
  id: number;
  text: string;
  created_at: string;
  user_name: string;
}

export default function SuggestionsPage() {
  const [text, setText] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    api.get('/login/me')
      .then((r) => setIsAdmin(r.data.role === 'admin'))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAdmin) { setLoading(false); return; }
    api.get('/suggestions/')
      .then((r) => setSuggestions(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isAdmin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    setError('');
    setSuccess(false);
    try {
      const res = await api.post('/suggestions/', { text });
      if (isAdmin) setSuggestions([res.data, ...suggestions]);
      setText('');
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch {
      setError('Erro ao enviar sugestão. Tente novamente.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="rounded-3xl border border-white/60 bg-white/70 shadow-xl backdrop-blur px-6 py-5">
        <h1 className="text-lg font-medium text-[var(--brand-ink)]">Sugestões</h1>
        <p className="text-sm text-[var(--brand-muted)] mt-1">
          Compartilhe suas ideias para melhorar o sistema.
        </p>
      </div>

      {/* Formulário */}
      <div className="rounded-2xl border border-white/70 bg-white/80 p-6 shadow">
        <form onSubmit={handleSubmit} className="space-y-4">
          <textarea
            className="w-full rounded-xl border border-[var(--brand-border)] bg-white px-4 py-3 text-sm text-[var(--brand-ink)] placeholder:text-[var(--brand-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)] resize-none"
            rows={4}
            placeholder="Escreva sua sugestão aqui..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            required
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--brand-muted)]">{text.length}/1000</span>
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="rounded-xl bg-[var(--brand-ink)] px-5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              {sending ? 'Enviando...' : 'Enviar sugestão'}
            </button>
          </div>
          {success && <p className="text-sm text-emerald-600">Sugestão enviada com sucesso!</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </form>
      </div>

      {/* Lista de sugestões — somente admin */}
      {isAdmin && (
        <div className="space-y-3">
          <h2 className="text-sm font-medium text-[var(--brand-muted)] uppercase tracking-wide px-1">
            Sugestões recebidas
          </h2>
          {loading ? (
            <p className="text-sm text-[var(--brand-muted)] animate-pulse px-1">Carregando...</p>
          ) : suggestions.length === 0 ? (
            <p className="text-sm text-[var(--brand-muted)] px-1">Nenhuma sugestão ainda.</p>
          ) : (
            suggestions.map((s) => (
              <div key={s.id} className="rounded-xl border border-white/70 bg-white/80 px-4 py-3 shadow-sm">
                <p className="text-sm text-[var(--brand-ink)]">{s.text}</p>
                <p className="text-xs text-[var(--brand-muted)] mt-2">
                  {s.user_name} · {new Date(s.created_at).toLocaleDateString('pt-BR')}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* Rodapé informativo */}
      <p className="text-xs text-center text-[var(--brand-muted)] pb-4">
        Todos os usuários podem enviar sugestões, somente admin podem visualizar as sugestões enviadas.
      </p>
    </div>
  );
}

