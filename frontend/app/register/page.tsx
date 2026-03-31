'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '../../lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    organization_name: '',
    plan: 'free',
  });
  const [error, setError] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/login/register', formData);
      router.push('/login');
    } catch (err: any) {
      setError('Falha no registro. Verifique os dados.');
      console.error(err);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-6 shadow-sm">
        <h2 className="text-2xl font-bold mb-2 text-center text-[var(--brand-ink)]">Registrar doc.flow</h2>
        <p className="text-sm text-center text-[var(--brand-muted)] mb-6">Crie sua conta em poucos passos</p>
        {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[var(--brand-ink)]">Nome</label>
            <input
              type="text"
              name="name"
              className="mt-1 block w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm text-[var(--brand-ink)] placeholder:text-[var(--brand-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)] focus:border-[var(--brand-accent)]"
              value={formData.name}
              onChange={handleChange}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[var(--brand-ink)]">Email</label>
            <input
              type="email"
              name="email"
              className="mt-1 block w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm text-[var(--brand-ink)] placeholder:text-[var(--brand-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)] focus:border-[var(--brand-accent)]"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[var(--brand-ink)]">Senha</label>
            <input
              type="password"
              name="password"
              className="mt-1 block w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm text-[var(--brand-ink)] placeholder:text-[var(--brand-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)] focus:border-[var(--brand-accent)]"
              value={formData.password}
              onChange={handleChange}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[var(--brand-ink)]">Nome da Organização</label>
            <input
              type="text"
              name="organization_name"
              className="mt-1 block w-full rounded-xl border border-[var(--brand-border)] bg-white px-3 py-2 text-sm text-[var(--brand-ink)] placeholder:text-[var(--brand-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)] focus:border-[var(--brand-accent)]"
              value={formData.organization_name}
              onChange={handleChange}
              required
            />
          </div>
          <button
             type="submit"
             className="w-full rounded-xl bg-[var(--brand-accent-strong)] text-white py-2 text-sm font-semibold hover:bg-[var(--brand-accent)]"
          >
            Registrar
          </button>
        </form>
         <div className="mt-4 text-center">
          <Link href="/login" className="text-sm text-[var(--brand-accent-strong)] hover:underline">
            Já tem conta? Entrar
          </Link>
        </div>
      </div>
    </div>
  );
}
