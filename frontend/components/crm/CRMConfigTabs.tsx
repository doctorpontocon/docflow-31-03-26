"use client";
import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import PipelinesPanel from './PipelinesPanel';
import ChecklistsPanel from './ChecklistsPanel';
import ReportsPanel from './ReportsPanel';
import ProposalLayoutsPanel from './ProposalLayoutsPanel';
import DoctorsPanel from './DoctorsPanel';

const TABS = [
  { id: 'funis',    label: 'Funis' },
  { id: 'checklists', label: 'Checklists' },
  { id: 'relatorios', label: 'Relatórios' },
  { id: 'layouts',  label: 'Layouts PDF' },
  { id: 'medicos',  label: 'Médicos' },
];

const VALID_TABS = TABS.map(t => t.id);

function CRMConfigTabsInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab') ?? '';
  const initialTab = VALID_TABS.includes(tabParam) ? tabParam : 'funis';
  const [active, setActive] = useState(initialTab);

  useEffect(() => {
    const t = searchParams.get('tab') ?? '';
    if (VALID_TABS.includes(t)) setActive(t);
  }, [searchParams]);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-white/60 bg-white/70 shadow-xl shadow-orange-100/40 backdrop-blur px-6 py-5">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">CRM Inteligente</p>
        <h1 className="text-3xl font-semibold text-slate-900 font-display">Configurações do CRM</h1>
        <p className="text-sm text-slate-500">Funis, checklists, relatórios e layouts em um só lugar.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActive(tab.id)}
            className={`rounded-full px-4 py-2 text-sm font-semibold border transition ${
              active === tab.id
                ? 'border-teal-400 bg-teal-50 text-teal-700'
                : 'border-slate-200 text-slate-600 hover:border-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {active === 'funis' && <PipelinesPanel showHeader={false} />}
      {active === 'checklists' && <ChecklistsPanel showHeader={false} />}
      {active === 'relatorios' && <ReportsPanel showHeader={false} />}
      {active === 'layouts' && <ProposalLayoutsPanel showHeader={false} />}
      {active === 'medicos' && <DoctorsPanel showHeader={false} />}
    </div>
  );
}

export default function CRMConfigTabs() {
  return (
    <Suspense fallback={<div className="p-8 text-slate-500">Carregando...</div>}>
      <CRMConfigTabsInner />
    </Suspense>
  );
}
