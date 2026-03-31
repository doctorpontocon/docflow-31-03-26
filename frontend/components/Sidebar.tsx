'use client';
import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';

const navItems = [
  { href: '/kpis',      icon: '📊', label: 'Painel Executivo'  },
  { href: '/crm',       icon: '🧲', label: 'CRM Inteligente'   },
  { href: '/budgets',   icon: '📋', label: 'Orçamentos'        },
  { href: '/calendar',  icon: '🗓', label: 'Agenda médica'     },
  { href: '/spin',      icon: '🧠', label: 'Assistente SPIN'   },
  { href: '/crm/config',icon: '⚙️', label: 'Configurações'     },
  { href: '/archived',  icon: '📦', label: 'Arquivados'        },
  { href: '/insights',  icon: '💡', label: 'Insights'          },
  { href: '/metas',     icon: '🎯', label: 'Metas'             },
  { href: '/secretaria',icon: '👩‍💼', label: 'Secretária'        },
  { href: '/pos-operatorio', icon: '🩺', label: 'Pós-Operatório' },
];

export function Sidebar() {
  const pathname = usePathname();
  const router   = useRouter();
  const [user, setUser]         = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
    } else {
      setUser('Admin');
    }
    // Restaura preferência de colapso
    const saved = localStorage.getItem('sidebar_collapsed');
    if (saved === 'true') setCollapsed(true);
  }, [router]);

  // Fecha sidebar mobile ao navegar
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggleCollapse = () => {
    setCollapsed(prev => {
      localStorage.setItem('sidebar_collapsed', String(!prev));
      return !prev;
    });
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    router.push('/login');
  };

  if (pathname === '/login' || pathname === '/register' || pathname === '/landing') return null;

  return (
    <>
      {/* Botão hambúrguer — só mobile */}
      <button
        onClick={() => setMobileOpen(true)}
        className="md:hidden fixed top-3 left-3 z-50 bg-[var(--brand-ink)] text-white p-2 rounded-xl shadow-lg"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" /></svg>
      </button>

      {/* Overlay mobile */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-black/40" onClick={() => setMobileOpen(false)} />
      )}

      <aside
        className={`bg-[var(--brand-ink)] text-white flex flex-col min-h-screen border-r border-white/10 transition-all duration-200 shrink-0
          fixed md:relative z-50 md:z-auto
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
        style={{ width: collapsed ? '64px' : '288px' }}
      >
      {/* Logo + botão de colapso */}
      <div className={`border-b border-white/10 flex items-center ${collapsed ? 'justify-center p-3' : 'justify-between p-5'}`}>
        {!collapsed && (
          <div>
            <h1 className="flex items-center gap-2 text-2xl tracking-tight" style={{ fontFamily: 'var(--font-logo)' }}>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-7 h-7 text-white/80 shrink-0">
                <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6 6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
                <path d="M8 15v1a6 6 0 0 0 6 6 6 6 0 0 0 6-6v-4" />
                <circle cx="20" cy="10" r="2" />
              </svg>
              <span>
                <span className="text-white/70 font-bold">doc</span>
                <span className="text-white/40 font-bold">.</span>
                <span className="text-white font-bold">flow</span>
              </span>
            </h1>
            <p className="text-xs text-white/60 mt-1">Pipeline médico de ponta a ponta</p>
          </div>
        )}

        {collapsed && (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 text-white/80">
            <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6 6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
            <path d="M8 15v1a6 6 0 0 0 6 6 6 6 0 0 0 6-6v-4" />
            <circle cx="20" cy="10" r="2" />
          </svg>
        )}

        {!collapsed && (
          <button
            onClick={toggleCollapse}
            title="Recolher menu"
            className="ml-2 flex items-center justify-center w-7 h-7 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition shrink-0"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
              <path d="M11 19l-7-7 7-7" />
              <path d="M19 19l-7-7 7-7" />
            </svg>
          </button>
        )}
      </div>

      {/* Botão de expandir (quando colapsado) */}
      {collapsed && (
        <button
          onClick={toggleCollapse}
          title="Expandir menu"
          className="mx-auto mt-2 flex items-center justify-center w-8 h-8 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
            <path d="M13 5l7 7-7 7" />
            <path d="M5 5l7 7-7 7" />
          </svg>
        </button>
      )}

      {/* Nav */}
      <nav className={`flex-1 py-4 space-y-1 ${collapsed ? 'px-2' : 'px-4'}`}>
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              scroll={false}
              title={collapsed ? item.label : undefined}
              className={`group flex items-center rounded-xl transition-all font-medium text-sm
                ${collapsed
                  ? 'justify-center px-0 py-3'
                  : 'justify-between px-4 py-3'
                }
                ${isActive
                  ? 'bg-[var(--brand-card)] text-[var(--brand-ink)] shadow-lg shadow-black/10'
                  : 'text-white/70 hover:bg-white/10 hover:text-white'
                }
              `}
            >
              {collapsed ? (
                <span className="text-lg leading-none">{item.icon}</span>
              ) : (
                <>
                  <span className="flex items-center gap-2">
                    <span className="text-base leading-none">{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      isActive
                        ? 'bg-[var(--brand-accent)]'
                        : 'bg-transparent group-hover:bg-[var(--brand-accent-strong)]/70'
                    }`}
                  />
                </>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Rodapé */}
      <div className={`border-t border-white/10 ${collapsed ? 'py-3 px-2' : 'p-4'}`}>
        {!collapsed && (
          <Link
            href="/suggestions"
            className="block text-xs text-white/30 hover:text-white/60 transition-colors mb-3"
          >
            Sugestões
          </Link>
        )}
        {collapsed && (
          <Link
            href="/suggestions"
            title="Sugestões"
            className="flex justify-center text-base text-white/30 hover:text-white/60 transition-colors mb-2"
          >
            💬
          </Link>
        )}
        {user && !collapsed && (
          <div className="flex items-center justify-between">
            <span className="text-sm text-white/70">👤 {user}</span>
            <button onClick={handleLogout} className="text-xs text-white/70 hover:text-white">
              Sair
            </button>
          </div>
        )}
        {user && collapsed && (
          <button
            onClick={handleLogout}
            title="Sair"
            className="flex justify-center w-full text-base text-white/50 hover:text-white transition"
          >
            🚪
          </button>
        )}
      </div>
    </aside>
    </>
  );
}
