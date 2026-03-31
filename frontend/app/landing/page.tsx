'use client';
import { useState, useMemo, useEffect, useRef, type ReactNode } from 'react';

const EXTRA_DOCTOR_TIERS = [
  { min: 3, max: 5,  price: 49.90 },
  { min: 6, max: 10, price: 39.90 },
  { min: 11, max: 20, price: 29.90 },
  { min: 21, max: 999, price: 19.90 },
];

function getExtraPrice(qty: number): number {
  const tier = EXTRA_DOCTOR_TIERS.find(t => qty >= t.min && qty <= t.max);
  return tier ? tier.price : 19.90;
}

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/* ── Animação ao entrar na viewport ─────────────────────────────────────────── */
function FadeIn({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } }, { threshold: 0.15 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(32px)',
        transition: `opacity 0.7s cubic-bezier(.16,1,.3,1) ${delay}ms, transform 0.7s cubic-bezier(.16,1,.3,1) ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}

export default function LandingPage() {
  const [extraDoctors, setExtraDoctors] = useState(3);

  const customPrice = useMemo(() => {
    const base = 179.90;
    const extra = extraDoctors * getExtraPrice(extraDoctors);
    return base + extra;
  }, [extraDoctors]);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#fafcfe] text-[#1e293b] antialiased">
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(40px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}} />

      {/* ━━━ NAVBAR ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <nav className="bg-white/80 backdrop-blur-lg border-b border-slate-200/60">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-7 h-7 text-[#12324a]">
              <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6 6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
              <path d="M8 15v1a6 6 0 0 0 6 6 6 6 0 0 0 6-6v-4" />
              <circle cx="20" cy="10" r="2" />
            </svg>
            <span className="text-xl font-bold tracking-tight" style={{ fontFamily: 'var(--font-logo)' }}>
              <span className="text-[#12324a]/70">doc</span>
              <span className="text-[#12324a]/30">.</span>
              <span className="text-[#12324a]">flow</span>
            </span>
          </div>
          <div className="hidden md:flex items-center gap-8 text-sm text-slate-500 font-medium">
            <button onClick={() => scrollTo('problema')} className="hover:text-[#12324a] transition">Por que?</button>
            <button onClick={() => scrollTo('funcionalidades')} className="hover:text-[#12324a] transition">Funcionalidades</button>
            <button onClick={() => scrollTo('como-funciona')} className="hover:text-[#12324a] transition">Como funciona</button>
            <button onClick={() => scrollTo('planos')} className="hover:text-[#12324a] transition">Planos</button>
          </div>
          <a href="/register" className="bg-[#12324a] text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#1a4a6e] transition shadow-sm">
            Começar agora
          </a>
        </div>
      </nav>

      {/* ━━━ HERO ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <header className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[#12324a] via-[#163e5c] to-[#1a4a6e]" />
        <div className="absolute inset-0 opacity-[0.04]" style={{backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'40\' height=\'40\' viewBox=\'0 0 40 40\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cpath d=\'M20 0v40M0 20h40\' stroke=\'%23fff\' fill=\'none\' stroke-width=\'0.5\'/%3E%3C/svg%3E")'}} />
        <div className="relative max-w-6xl mx-auto px-6 py-20 md:py-32">
          <div className="max-w-3xl" style={{ animation: 'fadeInUp 0.9s cubic-bezier(.16,1,.3,1) both' }}>
            <div className="inline-flex items-center gap-2 bg-white/10 text-teal-200 text-xs font-semibold px-4 py-1.5 rounded-full border border-white/10 mb-6">
              <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
              Plataforma pensada para médicos e clínicas
            </div>
            <h1 className="text-3xl sm:text-4xl md:text-[3.25rem] font-bold text-white leading-tight tracking-tight mb-6">
              Pare de perder pacientes<br className="hidden md:block" />
              <span className="block mt-5">por falta de follow-up.</span>
            </h1>
            <p className="text-lg md:text-xl text-blue-100/80 leading-relaxed mb-4 max-w-2xl">
              O <strong className="text-white">doc.flow</strong> é o CRM médico que organiza toda a jornada comercial da sua clínica — do
              primeiro contato do paciente até o pós-operatório — com orçamentos inteligentes, pipeline visual e
              indicadores que revelam exatamente onde você está perdendo receita.
            </p>
            <p className="text-base text-blue-200/60 mb-10 max-w-xl">
              Utilizado por cirurgiões, clínicas de estética e consultórios que querem
              converter mais orçamentos sem depender de planilhas ou memória.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <a
                href="/register"
                className="inline-flex items-center justify-center bg-white text-[#12324a] px-8 py-4 rounded-2xl text-base font-bold shadow-xl shadow-black/10 hover:shadow-black/20 transition-all hover:-translate-y-0.5"
              >
                Testar 7 dias grátis
              </a>
              <button
                onClick={() => scrollTo('planos')}
                className="inline-flex items-center justify-center border border-white/25 text-white px-8 py-4 rounded-2xl text-base font-medium hover:bg-white/10 transition"
              >
                Ver planos e preços ↓
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ━━━ SOCIAL PROOF BAR ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section className="border-b border-slate-200/60 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
          {[
            { value: '+200', label: 'Orçamentos gerados por mês' },
            { value: '3×', label: 'Mais conversão de pacientes' },
            { value: '−40%', label: 'Tempo de follow-up' },
            { value: '24/7', label: 'Acesso web e mobile' },
          ].map(s => (
            <div key={s.label}>
              <p className="text-2xl md:text-3xl font-bold text-[#12324a]">{s.value}</p>
              <p className="text-xs text-slate-500 mt-1 leading-snug">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ━━━ PROBLEMA / DOR ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="problema" className="max-w-6xl mx-auto px-6 py-20 md:py-28">
        <FadeIn className="max-w-3xl mx-auto text-center mb-14">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-600 mb-3">Você se identifica?</p>
          <h2 className="text-2xl md:text-3xl font-bold text-[#12324a] mb-4">
            Quantos orçamentos sua clínica perdeu este mês — sem nem saber o motivo?
          </h2>
          <p className="text-base text-slate-500 leading-relaxed">
            A maioria dos consultórios e clínicas não perde pacientes por preço. Perde por <strong className="text-slate-700">falta de processo</strong>: follow-ups esquecidos, propostas genéricas, zero visibilidade sobre o funil.
          </p>
        </FadeIn>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              emoji: '😩',
              title: 'Pacientes somem após o orçamento',
              desc: 'Você envia o valor, mas ninguém faz follow-up. O paciente vai para o concorrente que ligou de volta.',
            },
            {
              emoji: '📊',
              title: 'Zero visibilidade comercial',
              desc: 'Quanto entrou de receita este mês? Qual a taxa de conversão? Quais procedimentos vendem mais? Ninguém sabe.',
            },
            {
              emoji: '📋',
              title: 'Orçamentos em planilha ou papel',
              desc: 'Propostas despadronizadas, sem identidade visual, difíceis de rastrear. Cada secretária faz de um jeito.',
            },
          ].map((item, idx) => (
            <FadeIn key={item.title} delay={idx * 120}>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-7 shadow-sm h-full">
              <span className="text-3xl">{item.emoji}</span>
              <h3 className="text-base font-semibold text-[#12324a] mt-4 mb-2">{item.title}</h3>
              <p className="text-sm text-slate-500 leading-relaxed">{item.desc}</p>
            </div>
            </FadeIn>
          ))}
        </div>
      </section>

      {/* ━━━ SOLUÇÃO (TRANSIÇÃO) ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section className="bg-gradient-to-b from-[#f0f7fb] to-[#fafcfe] border-y border-slate-200/40">
        <div className="max-w-4xl mx-auto px-6 py-20 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-600 mb-3">A solução</p>
          <h2 className="text-2xl md:text-3xl font-bold text-[#12324a] mb-5">
            doc.flow — o sistema que seus orçamentos estavam pedindo
          </h2>
          <p className="text-base text-slate-500 leading-relaxed max-w-2xl mx-auto mb-8">
            Criado especificamente para a realidade comercial de clínicas e consultórios médicos. 
            Nada de softwares genéricos adaptados. Cada tela, cada fluxo e cada relatório foi pensado 
            para o dia a dia do <strong className="text-slate-700">médico</strong>, da <strong className="text-slate-700">secretária</strong> e do <strong className="text-slate-700">gestor</strong>.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-left">
            {[
              { icon: '🩺', who: 'Para o Médico', text: 'Visão completa de cada paciente: histórico, orçamentos, status e follow-up — sem sair do consultório.' },
              { icon: '👩‍💼', who: 'Para a Secretária', text: 'Painel com SLA, alertas de atraso, link direto de WhatsApp e tarefas. Nada escapa do radar.' },
              { icon: '📈', who: 'Para o Gestor', text: 'KPIs de receita, conversão, motivos de perda e tendências. Decisões baseadas em dados, não em achismo.' },
            ].map(p => (
              <div key={p.who} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
                <span className="text-2xl">{p.icon}</span>
                <h3 className="text-sm font-bold text-[#12324a] mt-3 mb-1">{p.who}</h3>
                <p className="text-sm text-slate-500 leading-relaxed">{p.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ━━━ FUNCIONALIDADES ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="funcionalidades" className="max-w-6xl mx-auto px-6 py-20 md:py-28">
        <FadeIn className="text-center mb-14">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-600 mb-3">Funcionalidades</p>
          <h2 className="text-2xl md:text-3xl font-bold text-[#12324a] mb-3">
            Tudo em um só lugar — nada de 5 ferramentas diferentes
          </h2>
          <p className="text-base text-slate-500 max-w-2xl mx-auto">
            CRM, orçamentos, agenda, KPIs, metas e relatórios. Uma plataforma única que substitui planilhas, cadernos e WhatsApp Web.
          </p>
        </FadeIn>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              icon: '🧲', title: 'Pipeline Kanban Visual',
              desc: 'Arraste cards entre etapas personalizáveis. Cada orçamento fica visível com nome do paciente, procedimento, valor e tempo na etapa.',
              detail: 'SLA por etapa · Alertas visuais · Drag-and-drop',
            },
            {
              icon: '📋', title: 'Orçamentos Profissionais em PDF',
              desc: 'Gere propostas em PDF para impressão (A4) ou para envio via WhatsApp (formato social quadrado). Múltiplas opções por orçamento.',
              detail: 'Layout personalizado · Desconto · Validade · Logo',
            },
            {
              icon: '📊', title: 'KPIs e Relatórios Inteligentes',
              desc: 'Receita total, perdida, conversão, ticket médio, tempo médio de negociação, overdue, tendências 90 dias — tudo num dashboard.',
              detail: 'Gráficos · Exportação Excel · Filtro por período',
            },
            {
              icon: '🗓', title: 'Agenda e Calendário Integrado',
              desc: 'Agende cirurgias e consultas diretamente ao fechar um orçamento. Visualização por mês/semana com cores por status.',
              detail: 'Auto-agendamento · Notificações · Visão mensal',
            },
            {
              icon: '🧠', title: 'Assistente de Vendas com IA (SPIN)',
              desc: 'Inteligência artificial que gera perguntas consultivas personalizadas para cada paciente, baseada na metodologia SPIN Selling.',
              detail: 'Situação · Problema · Implicação · Necessidade',
            },
            {
              icon: '👩‍💼', title: 'Painel da Secretária',
              desc: 'Visão operacional completa: orçamentos pendentes, SLA atrasado, contatos rápidos por WhatsApp e e-mail.',
              detail: 'Filtros · Alertas · Link direto WA · E-mail',
            },
            {
              icon: '🎯', title: 'Metas Configuráveis',
              desc: 'Defina metas mensais de receita, leads e conversão. Acompanhe o progresso com barra visual em tempo real.',
              detail: 'Receita · Leads · Conversão · Mensal',
            },
            {
              icon: '🎉', title: 'Gamificação e Celebração',
              desc: 'Efeito de confete ao fechar um deal! Pequenos detalhes que motivam a equipe e tornam o dia a dia mais leve.',
              detail: 'Confete · Animações · Feedback visual',
            },
            {
              icon: '📱', title: '100% Responsivo (PWA)',
              desc: 'Funciona perfeitamente no celular, tablet e desktop. Instale como app no celular — sem App Store.',
              detail: 'Instale no celular · Offline-ready · Touch-friendly',
            },
            {
              icon: '🔒', title: 'Segurança de Dados',
              desc: 'Dados isolados por clínica (multi-tenant). Login com autenticação JWT, criptografia de senhas e HTTPS.',
              detail: 'Multi-tenant · JWT · bcrypt · HTTPS',
            },
            {
              icon: '⚙️', title: 'Configuração Flexível',
              desc: 'Configure etapas do funil, médicos, procedimentos, templates de checklist e layouts de proposta — tudo personalizado.',
              detail: 'Etapas · Médicos · Templates · Layouts PDF',
            },
            {
              icon: '📤', title: 'CRM e Gestão de Leads',
              desc: 'Controle completo de leads: origem, interações, histórico de contato, propostas enviadas e status de cada oportunidade.',
              detail: 'Origem · Histórico · Interações · Checklists',
            },
          ].map((f, idx) => (
            <FadeIn key={f.title} delay={idx * 60}>
            <div className="group bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm hover:shadow-md hover:border-teal-200 transition-all h-full">
              <span className="text-2xl">{f.icon}</span>
              <h3 className="text-base font-semibold text-[#12324a] mt-3 mb-1.5">{f.title}</h3>
              <p className="text-sm text-slate-500 leading-relaxed mb-3">{f.desc}</p>
              <p className="text-[11px] text-teal-600/80 font-medium">{f.detail}</p>
            </div>
            </FadeIn>
          ))}
        </div>
      </section>

      {/* ━━━ COMO FUNCIONA ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="como-funciona" className="bg-gradient-to-b from-[#f0f7fb] to-[#fafcfe] border-y border-slate-200/40">
        <div className="max-w-5xl mx-auto px-6 py-20 md:py-28">
          <div className="text-center mb-14">
            <p className="text-xs font-bold uppercase tracking-widest text-teal-600 mb-3">Em 4 passos</p>
            <h2 className="text-2xl md:text-3xl font-bold text-[#12324a]">
              Do primeiro contato ao fechamento — sem esforço
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {[
              { step: '01', title: 'Paciente entra em contato', desc: 'A secretária cadastra o lead no doc.flow com nome, telefone e procedimento desejado.' },
              { step: '02', title: 'Orçamento é criado', desc: 'Selecione itens, procedimentos e custos. O sistema gera o PDF automaticamente.' },
              { step: '03', title: 'Pipeline acompanha tudo', desc: 'Cada card se move no Kanban. SLA por etapa avisa quando o follow-up está atrasado.' },
              { step: '04', title: 'Deal fecha com confete 🎉', desc: 'Orçamento aprovado → cirurgia agendada → receita registrada → KPIs atualizados.' },
            ].map((s, idx) => (
              <FadeIn key={s.step} delay={idx * 150}>
              <div className="text-center">
                <div className="w-12 h-12 rounded-2xl bg-[#12324a] text-white text-sm font-bold flex items-center justify-center mx-auto mb-4">
                  {s.step}
                </div>
                <h3 className="text-sm font-bold text-[#12324a] mb-2">{s.title}</h3>
                <p className="text-sm text-slate-500 leading-relaxed">{s.desc}</p>
              </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ━━━ DEPOIMENTOS / PROVA SOCIAL ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section className="max-w-5xl mx-auto px-6 py-20 md:py-28">
        <div className="text-center mb-14">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-600 mb-3">Feedback</p>
          <h2 className="text-2xl md:text-3xl font-bold text-[#12324a]">
            O que dizem os profissionais que já utilizam
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              quote: 'Antes perdia orçamentos porque simplesmente esquecíamos de ligar de volta. Com o doc.flow, o SLA avisa quando está atrasado. Nossa conversão subiu de 18% para 47%.',
              author: 'Dr. Ricardo M.',
              role: 'Cirurgião Plástico — SP',
            },
            {
              quote: 'Minha secretária consegue gerenciar 80 orçamentos simultaneamente sem perder nenhum. O painel dela é fantástico — link de WhatsApp direto, SLA visual, tudo na tela.',
              author: 'Dra. Camila S.',
              role: 'Oftalmologista — MG',
            },
            {
              quote: 'O PDF de proposta dá outro nível de profissionalismo. Pacientes me dizem que nunca receberam um orçamento tão organizado. Isso faz diferença na decisão.',
              author: 'Dr. André F.',
              role: 'Cirurgião Bariátrico — RJ',
            },
          ].map(t => (
            <div key={t.author} className="bg-white rounded-2xl border border-slate-200/80 p-7 shadow-sm">
              <div className="flex gap-1 text-amber-400 mb-4">{'★★★★★'.split('').map((s, i) => <span key={i}>{s}</span>)}</div>
              <p className="text-sm text-slate-600 leading-relaxed italic mb-5">"{t.quote}"</p>
              <div>
                <p className="text-sm font-semibold text-[#12324a]">{t.author}</p>
                <p className="text-xs text-slate-400">{t.role}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ━━━ PLANOS DE PREÇO ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="planos" className="bg-gradient-to-b from-[#f0f7fb] to-[#fafcfe] border-y border-slate-200/40">
        <div className="max-w-6xl mx-auto px-6 py-20 md:py-28">
          <div className="text-center mb-14">
            <p className="text-xs font-bold uppercase tracking-widest text-teal-600 mb-3">Planos</p>
            <h2 className="text-2xl md:text-3xl font-bold text-[#12324a] mb-3">
              Preços simples, sem surpresa
            </h2>
            <p className="text-base text-slate-500 max-w-xl mx-auto">
              Escolha de acordo com a quantidade de médicos da sua clínica. Todos os planos incluem acesso completo a todas as funcionalidades.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">

            {/* Plano Solo */}
            <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm flex flex-col">
              <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1">Solo</p>
              <h3 className="text-lg font-bold text-[#12324a] mb-1">1 Médico</h3>
              <p className="text-sm text-slate-500 mb-6">Ideal para consultórios individuais e profissionais autônomos.</p>
              <div className="mb-6">
                <span className="text-3xl font-bold text-[#12324a]">R$&nbsp;119,90</span>
                <span className="text-sm text-slate-400 ml-1">/mês</span>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-600 mb-8 flex-1">
                {[
                  'Todas as funcionalidades',
                  'Pipeline Kanban ilimitado',
                  'Orçamentos ilimitados',
                  'PDF impressão + social',
                  'KPIs e relatórios',
                  'Agenda integrada',
                  'Assistente IA (SPIN)',
                  'Suporte por e-mail',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2">
                    <span className="text-teal-500 mt-0.5">✓</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <a
                href="/register"
                className="block w-full text-center py-3.5 rounded-xl border-2 border-[#12324a] text-[#12324a] font-semibold text-sm hover:bg-[#12324a] hover:text-white transition"
              >
                Testar 7 dias grátis
              </a>
            </div>

            {/* Plano Clínica — destaque */}
            <div className="bg-[#12324a] rounded-2xl p-8 shadow-xl text-white relative flex flex-col">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-teal-500 text-white text-[11px] font-bold px-4 py-1 rounded-full shadow">
                MAIS POPULAR
              </div>
              <p className="text-xs font-bold uppercase tracking-widest text-teal-300 mb-1">Clínica</p>
              <h3 className="text-lg font-bold mb-1">Até 2 Médicos</h3>
              <p className="text-sm text-blue-200/70 mb-6">Perfeito para clínicas com dois profissionais e equipe de secretárias.</p>
              <div className="mb-6">
                <span className="text-3xl font-bold">R$&nbsp;179,90</span>
                <span className="text-sm text-blue-200/60 ml-1">/mês</span>
              </div>
              <ul className="space-y-2.5 text-sm text-blue-100/80 mb-8 flex-1">
                {[
                  'Tudo do plano Solo',
                  '2 médicos inclusos',
                  'Painel da Secretária',
                  'Metas individuais',
                  'Multi-médico pipeline',
                  'Relatórios comparativos',
                  'Suporte prioritário',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2">
                    <span className="text-teal-400 mt-0.5">✓</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <a
                href="/register"
                className="block w-full text-center py-3.5 rounded-xl bg-white text-[#12324a] font-bold text-sm hover:bg-blue-50 transition shadow-lg"
              >
                Testar 7 dias grátis
              </a>
            </div>

            {/* Plano Equipe — customizável */}
            <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm flex flex-col">
              <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1">Equipe</p>
              <h3 className="text-lg font-bold text-[#12324a] mb-1">3+ Médicos</h3>
              <p className="text-sm text-slate-500 mb-6">Para clínicas maiores e redes. Quanto mais médicos, menor o custo por profissional.</p>
              <div className="mb-4">
                <span className="text-3xl font-bold text-[#12324a]">{fmtBRL(customPrice)}</span>
                <span className="text-sm text-slate-400 ml-1">/mês</span>
              </div>
              <div className="mb-6 bg-slate-50 rounded-xl p-4 border border-slate-200/80">
                <label className="text-xs font-semibold text-slate-500 block mb-2">
                  Quantos médicos além dos 2 inclusos?
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={1}
                    max={30}
                    value={extraDoctors}
                    onChange={e => setExtraDoctors(Number(e.target.value))}
                    className="flex-1 accent-teal-500"
                  />
                  <span className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-bold text-[#12324a] min-w-[48px] text-center">
                    +{extraDoctors}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-400 mt-2">
                  <span>Total: {2 + extraDoctors} médicos</span>
                  <span>{fmtBRL(getExtraPrice(extraDoctors))}/médico extra</span>
                </div>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-600 mb-8 flex-1">
                {[
                  'Tudo do plano Clínica',
                  'Médicos extras ilimitados',
                  'Preço regressivo por médico',
                  'Onboarding dedicado',
                  'Suporte WhatsApp',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2">
                    <span className="text-teal-500 mt-0.5">✓</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <a
                href="/register"
                className="block w-full text-center py-3.5 rounded-xl border-2 border-[#12324a] text-[#12324a] font-semibold text-sm hover:bg-[#12324a] hover:text-white transition"
              >
                Testar 7 dias grátis
              </a>
            </div>
          </div>

          {/* Tabela de preço por médico extra */}
          <div className="mt-10 max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h4 className="text-sm font-bold text-[#12324a] mb-3 text-center">Preço por médico extra no plano Equipe</h4>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-400 uppercase">
                  <th className="py-2 text-left font-semibold">Médicos extras</th>
                  <th className="py-2 text-right font-semibold">Valor/médico</th>
                </tr>
              </thead>
              <tbody>
                {EXTRA_DOCTOR_TIERS.map(t => (
                  <tr key={t.min} className="border-b border-slate-50">
                    <td className="py-2.5 text-slate-600">{t.min === 21 ? '21+' : `${t.min} a ${t.max}`} médicos</td>
                    <td className="py-2.5 text-right font-semibold text-[#12324a]">{fmtBRL(t.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ━━━ FAQ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section className="max-w-3xl mx-auto px-6 py-20">
        <h2 className="text-2xl font-bold text-[#12324a] text-center mb-10">Perguntas frequentes</h2>
        <div className="space-y-4">
          {[
            {
              q: 'Posso testar antes de pagar?',
              a: 'Sim! Todo plano começa com 7 dias grátis, sem pedir cartão de crédito. Se não gostar, basta não continuar.',
            },
            {
              q: 'Preciso instalar algum programa?',
              a: 'Não. O doc.flow funciona 100% no navegador (Chrome, Safari, Edge). Também pode ser instalado como app no celular (PWA).',
            },
            {
              q: 'Meus dados ficam seguros?',
              a: 'Sim. Cada clínica tem acesso exclusivo aos seus dados (multi-tenant). Toda comunicação é criptografada via HTTPS e as senhas são protegidas com bcrypt.',
            },
            {
              q: 'Quantas secretárias podem usar?',
              a: 'Todas que você precisar. O plano é por médico, não por usuário. Cadastre quantas secretárias e atendentes desejar.',
            },
            {
              q: 'Posso personalizar as etapas do funil?',
              a: 'Sim, completamente. Crie, renomeie, reordene e defina SLA por etapa. Cada pipeline pode ter configuração diferente.',
            },
            {
              q: 'E se eu quiser cancelar?',
              a: 'Cancele quando quiser, sem multa. Seus dados ficam disponíveis por 30 dias após o cancelamento.',
            },
          ].map(faq => (
            <details key={faq.q} className="group bg-white rounded-xl border border-slate-200/80 shadow-sm">
              <summary className="cursor-pointer px-6 py-4 text-sm font-semibold text-[#12324a] flex items-center justify-between list-none">
                {faq.q}
                <span className="text-slate-300 group-open:rotate-45 transition-transform text-lg">+</span>
              </summary>
              <div className="px-6 pb-4 text-sm text-slate-500 leading-relaxed">
                {faq.a}
              </div>
            </details>
          ))}
        </div>
      </section>

      {/* ━━━ CTA FINAL ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section className="bg-[#12324a]">
        <div className="max-w-4xl mx-auto px-6 py-20 text-center">
          <h2 className="text-2xl md:text-3xl font-bold text-white mb-4">
            Cada dia sem processo é receita perdida.
          </h2>
          <p className="text-base text-blue-200/70 mb-10 max-w-xl mx-auto leading-relaxed">
            Comece agora e veja seus orçamentos se transformarem em cirurgias fechadas.
            7 dias grátis, sem compromisso.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href="/register"
              className="inline-flex items-center justify-center bg-white text-[#12324a] px-10 py-4 rounded-2xl text-base font-bold shadow-lg hover:bg-blue-50 transition-all hover:-translate-y-0.5"
            >
              Criar minha conta grátis
            </a>
            <a
              href="/login"
              className="inline-flex items-center justify-center border border-white/25 text-white px-10 py-4 rounded-2xl text-base font-medium hover:bg-white/10 transition"
            >
              Já tenho conta — Entrar
            </a>
          </div>
        </div>
      </section>

      {/* ━━━ FOOTER ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <footer className="bg-[#0d2640] border-t border-white/5">
        <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5 text-white/40">
              <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6 6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
              <path d="M8 15v1a6 6 0 0 0 6 6 6 6 0 0 0 6-6v-4" />
              <circle cx="20" cy="10" r="2" />
            </svg>
            <span className="text-sm text-white/40 font-medium">doc.flow · Grupo Pontocon</span>
          </div>
          <p className="text-xs text-white/25">© {new Date().getFullYear()} Todos os direitos reservados.</p>
        </div>
      </footer>
    </div>
  );
}
