'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation'; // Correct import for App Router
import Link from 'next/link';
import api from '../../lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const params = new URLSearchParams();
      params.append('username', email);
      params.append('password', password);

      const response = await api.post('/login/access-token', params, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });

      localStorage.setItem('token', response.data.access_token);
      router.push('/');
    } catch (err: any) {
      console.error('Login error details:', err);
      if (err.response) {
         setError(`Erro: ${err.response.status} - ${JSON.stringify(err.response.data)}`);
      } else {
         setError('Falha no login. Verifique se o backend está rodando.');
      }
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-6 shadow-sm">
        <h2 className="text-2xl font-bold mb-2 text-center text-[var(--brand-ink)]">Login doc.flow</h2>
        <p className="text-sm text-center text-[var(--brand-muted)] mb-6">Acesse sua conta para continuar</p>
        {error && <p className="text-sm text-red-600 mb-4 break-words">{error}</p>}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[var(--brand-ink)]">Email</label>
            <input
              type="email"
              className="mt-1 block w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm text-[var(--brand-ink)] placeholder:text-[var(--brand-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)] focus:border-[var(--brand-accent)]"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[var(--brand-ink)]">Senha</label>
            <input
              type="password"
              className="mt-1 block w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm text-[var(--brand-ink)] placeholder:text-[var(--brand-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)] focus:border-[var(--brand-accent)]"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button
             type="submit"
             className="w-full rounded-xl bg-[var(--brand-accent-strong)] text-white py-2 text-sm font-semibold hover:bg-[var(--brand-accent)]"
          >
            Entrar
          </button>
        </form>
        <div className="mt-4 text-center">
          <Link href="/register" className="text-sm text-[var(--brand-accent-strong)] hover:underline">
            Criar conta (Registrar)
          </Link>
        </div>
      </div>
    </div>
  );
}
