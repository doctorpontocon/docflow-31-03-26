# MedicFlow — Progresso de Desenvolvimento

## Ambiente Local (configurado em 06/03/2026)

### Tecnologias
- **Backend:** Python 3.12 + FastAPI + SQLAlchemy + SQLite (dev local)
- **Frontend:** Next.js 14 + TypeScript + Tailwind CSS

### Como rodar localmente

**Backend** (porta 8000):
```powershell
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
cd c:\dev\medicflow\backend
python -m uvicorn app.main:app --reload --port 8000
```

**Frontend** (porta 3000):
```powershell
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
cd c:\dev\medicflow\frontend
npm run dev
```

### Credenciais de acesso (ambiente local)
| Campo  | Valor                  |
|--------|------------------------|
| E-mail | admin@surgiflow.com    |
| Senha  | Admin@123              |

### Observações do ambiente
- Python PATH não está no sistema — sempre atualizar com `$env:Path = [System.Environment]::GetEnvironmentVariable(...)` ao abrir novo terminal
- Política de execução PowerShell já foi corrigida para `RemoteSigned` (usuário atual)
- Banco SQLite criado em `backend/surgiflow.db` — seed executado via `backend/seed_local.py`
- Avisos "Migration skipped" no backend são normais (SQLite não suporta `IF NOT EXISTS` no ALTER TABLE)

---

## Alterações de UI realizadas em 06/03/2026

### Dashboard (`frontend/app/page.tsx`)
- Label "Dashboard" centralizado no card
- Título "Painel Executivo" centralizado e fonte alterada para **Bebas Neue**
- Subtítulo "Visao rapida do desempenho comercial." centralizado

### CRM V2 (`frontend/app/crm/page.tsx`)
- Label "CRM V2" e título "Pipeline Cirurgico" centralizados no card
- Subtítulo de contagem de cards removido (`{n} card(s) em Funil Padrão`)
- Fonte do título "Pipeline Cirurgico" alterada para **Bebas Neue**

### Layout global (`frontend/app/layout.tsx`)
- Fonte **Bebas Neue** adicionada via `next/font/google` com variável CSS `--font-bebas`

---

## Próximos passos sugeridos
- Continuar ajustes de UI nos demais cards/páginas
- Avaliar padronização de todos os títulos de página com Bebas Neue

---

## Alterações realizadas em 09/03/2026

### 1. Pipeline Cirúrgico — Colunas com scroll fixo (`frontend/app/crm/page.tsx`)
- Cada coluna do kanban agora tem altura fixa `h-[480px]` (~4 cards visíveis)
- Overflow vertical com scroll lateral direito para os cards adicionais
- Aplica-se tanto nas colunas com estágio quanto na coluna "Sem etapa"

### 2. Cards do Pipeline — Arquivar e Excluir
- Adicionados botões 📦 (arquivar) e 🗑️ (excluir permanentemente) em cada card
- Arquivar: `PATCH /budgets/{id}/archive` → card sai do pipeline, fica em "Arquivados"
- Excluir: `DELETE /budgets/{id}` → exclusão permanente (requer role ADMIN)
- Fix crucial: o DELETE agora deleta todos os registros dependentes primeiro (FK NOT NULL):
  - `BudgetStageHistory`, `DealStageHistory`, `DealChecklistStatus`, `SurgeryEvent`
  - `CrmTask`, `CrmNote`, `BudgetOption`, `Interaction`, `Proposal`

### 3. Página Arquivados (`frontend/app/archived/page.tsx`)
- Nova entrada no menu lateral: **📦 Arquivados**
- Lista todos os cards arquivados da organização com busca por paciente/procedimento
- Ações por card: ♻️ Desarquivar, ✏️ Editar (inline), 🗑️ Excluir permanentemente
- Modelo `Budget` recebeu coluna `is_archived` (Boolean, default False)
- Migration: `backend/alembic/versions/20260309_budget_archived.py`

### 4. Modal Agendar Cirurgia ao fechar deal (`frontend/app/crm/page.tsx`)
- Ao arrastar card para coluna "Fechou" (is_won=true), abre modal `SurgeryScheduleModal`
- Campos: Título, Data/Hora (com min = agora), Hospital/Local, Endereço, Observações
- Verifica conflito de horário: `GET /calendar/check?scheduled_at=...`
- Se livre: cria evento via `POST /calendar/events` → aparece na Agenda Cirúrgica
- Se conflito: exibe alerta vermelho com nome e horário da cirurgia existente
- **Endpoint adicionado:** `GET /calendar/check` em `backend/app/api/api_v1/endpoints/calendar.py`

### 5. Bloqueio de retorno de card WON
- Frontend: `handleDrop` verifica se o stage atual é WON — ignora drop para stages não-WON
- Cards WON têm `draggable={false}`
- Backend: `PATCH /pipelines/budgets/{id}/stage` retorna HTTP 400 se tentar mover card WON para stage anterior

### 6. Agenda Cirúrgica — Melhorias (`frontend/app/calendar/page.tsx`)
- Todos os agendamentos são exibidos (removido filtro de 4 semanas que escondia eventos futuros distantes)
- **Editar agendamento:** botão ✏️ abre formulário inline com todos os campos editáveis; salva via `PATCH /calendar/events/{id}`
- **Arquivar (📦):** marca evento como arquivado + arquiva o budget vinculado → `PATCH /calendar/events/{id}/archive`
- **Excluir permanentemente (🗑️):** remove o evento sem afetar o budget → `DELETE /calendar/events/{id}`
- Ao arquivar evento com `budget_id`: o card vinculado também é arquivado no pipeline
- **Filtro por data:** campos "De/Até" ao lado do botão "+ Novo Agendamento"; botão "✕ Limpar" aparece quando filtro ativo
- `datetime-local` inputs: `min` = data/hora atual em todos os formulários (novo, editar, modal CRM)

### 7. Desarquivar restaura a Agenda
- `PATCH /budgets/{id}/unarchive` agora também desararquiva todos os `SurgeryEvent` vinculados (`is_archived = False`)
- Eventos voltam a aparecer na Agenda Cirúrgica automaticamente ao desarquivar o card
- `PATCH /calendar/events/{id}/unarchive` também desararquiva o budget vinculado

### 8. Modelo `SurgeryEvent` — campo `is_archived`
- Nova coluna `is_archived` (Boolean, default False)
- `GET /calendar/events` filtra `is_archived == False` por padrão
- Migration: `backend/alembic/versions/20260309_event_archived.py`
- Novos endpoints:
  - `GET /budgets/archived` — lista budgets arquivados
  - `PATCH /budgets/{id}/archive` — arquiva budget + eventos vinculados
  - `PATCH /budgets/{id}/unarchive` — desarquiva budget + eventos vinculados
  - `PATCH /calendar/events/{id}/archive` — arquiva evento + budget vinculado
  - `PATCH /calendar/events/{id}/unarchive` — desarquiva evento + budget vinculado

### 9. Exclusão de agendamento arquiva o card vinculado
- Ao excluir um evento da Agenda que tenha `budget_id`, o card correspondente é automaticamente arquivado no Pipeline

---

## Estado atual dos arquivos principais

### Backend
| Arquivo | O que tem |
|---------|-----------|
| `app/models/models.py` | `Budget.is_archived`, `SurgeryEvent.is_archived` |
| `app/schemas/schemas.py` | `BudgetResponse.is_archived: bool = False` |
| `app/api/api_v1/endpoints/budgets.py` | GET /archived, PATCH /archive, PATCH /unarchive, DELETE com limpeza de FK |
| `app/api/api_v1/endpoints/calendar.py` | GET /check, GET /events (filtra arquivados), PATCH /archive, PATCH /unarchive |
| `app/api/api_v1/endpoints/pipelines.py` | Bloqueio de moveCard de WON para stage anterior |
| `alembic/versions/20260309_budget_archived.py` | Coluna is_archived em budgets |
| `alembic/versions/20260309_event_archived.py` | Coluna is_archived em surgery_events |

### Frontend
| Arquivo | O que tem |
|---------|-----------|
| `app/crm/page.tsx` | SurgeryScheduleModal, handleDrop WON, archiveBudget, deleteBudgetCard, scroll de 4 cards |
| `app/calendar/page.tsx` | Editar inline, arquivar/excluir, filtro por data, sem filtro de janela de datas |
| `app/archived/page.tsx` | Página nova — listagem de arquivados com busca, desarquivar, editar, excluir |
| `components/Sidebar.tsx` | Link "📦 Arquivados" adicionado |

---

## Alterações realizadas em 10/03/2026

### 1. Botão ↩ — Mover card WON/LOST de volta ao Pipeline

**Problema:** Cards nas colunas "Fechou" e "Não Fechou" não podiam ser movidos de volta — backend retornava erro "Card já fechado".

**Solução:**
- **Backend (`pipelines.py`):** removido bloqueio de retorno de cards WON. Adicionado branch `else` ao mover para stage regular:
  ```python
  else:
      budget.status = BudgetStatus.NEW
      budget.closed_at = None
      budget.lost_reason = None
      budget.lost_reason_details = None
  ```
- **Frontend (`crm/page.tsx`):** adicionada função `moveBackToOrcamento(budget)` que busca o stage "Orçamento Enviado" por nome normalizado (sem acentos) e chama `moveCard` diretamente, sem modal.
- Botão **↩** aparece em todos os cards nas colunas `is_won` ou `is_lost`.
- **Fix de deploy:** o backend estava rodando com código antigo em memória — foi reiniciado para carregar as mudanças.

---

### 2. PDF da Proposta — Orientação Horizontal (Paisagem)

- **`backend/app/services/pdf_service.py`:** forçado `pagesize = landscape(A4)` para todas as propostas geradas.
- Antes, o modo paisagem só era ativado se o layout de capa também fosse paisagem.

---

### 3. PDF da Proposta — Espaçamento no cabeçalho

- **`pdf_service.py`:** aumentado `spaceAfter` do estilo `Title` de `4` para `10` e adicionado `spaceBefore=6` no estilo `Subtitle`.
- Resultado: espaço adequado entre "PROPOSTA CIRÚRGICA" e "Procedimento: ...".

---

### 4. KPIs — Gráfico de Linha: Evolução de Resultados (90 dias)

**Backend (`kpis.py`):** novo endpoint `GET /kpis/trend` que retorna 3 janelas de 30 dias:
- "61–90 dias", "31–60 dias", "Últimos 30 dias"
- Cada janela retorna: `receita`, `receita_perdida`, `fechados`, `perdidos`, `conversao`

**Frontend (`app/kpis/page.tsx`):**
- `LineChart` (Recharts) com duplo eixo Y (R$ à esquerda, % à direita)
- Linha verde = Receita | Linha vermelha = Receita Perdida | Linha azul tracejada = Conversão
- **Toggles de visibilidade:** 3 botões coloridos acima do gráfico para ligar/desligar cada linha individualmente
- Quando desativado: botão cinza com texto tachado
- Estado `trendLines: { receita, receita_perdida, conversao }` controla quais `<Line>` são renderizadas

---

### 5. Dashboard — Correção de texto

- **`frontend/app/page.tsx`:** corrigido "Proximas acoes" → "Próximas Ações"

---

### 6. Sidebar — Renomeação do app

- **`frontend/components/Sidebar.tsx`:** alterado "SurgiFlow" → "medicFlow" no título do menu lateral

---

## Estado atualizado dos arquivos principais (10/03/2026)

### Backend
| Arquivo | O que tem |
|---------|-----------|
| `app/models/models.py` | `Budget.surgery_value` (Float, nullable) |
| `app/schemas/schemas.py` | `BudgetResponse.surgery_value: Optional[float]` |
| `app/api/api_v1/endpoints/budgets.py` | `PATCH /{id}/surgery-value?value=X` |
| `app/api/api_v1/endpoints/pipelines.py` | Sem bloqueio WON; reset status/closed_at/lost_reason ao mover para stage regular |
| `app/api/api_v1/endpoints/kpis.py` | `GET /kpis/trend` (3 janelas de 30 dias); coalesce(surgery_value, total_amount) nas métricas |
| `app/api/api_v1/endpoints/reports.py` | coalesce(surgery_value, total_amount) em won_sum/lost_sum |
| `app/services/pdf_service.py` | Sempre `landscape(A4)`; espaçamento corrigido no cabeçalho |

### Frontend
| Arquivo | O que tem |
|---------|-----------|
| `app/crm/page.tsx` | `moveBackToOrcamento()`, botão ↩, `LostReasonModal`, 💰 edição inline de surgery_value, `+Checklist` |
| `app/kpis/page.tsx` | `LineChart` de tendência 90 dias com toggles de linhas; importa `LineChart`, `Line` do recharts |
| `app/page.tsx` | "Próximas Ações" (corrigido) |
| `components/Sidebar.tsx` | Título "medicFlow" |

---

---

## Alterações realizadas em 13/03/2026

### 1. Script de monitoramento de containers (`check_build.py`)
- Criado script utilitário que exibe via SSH o status dos 3 containers (`docflow-app`, `docflow-backend`, `docflow-postgres`), logs recentes do frontend e status geral do `docker compose`.
- Uso: `python check_build.py` — dispensa acesso manual ao servidor para verificar saúde do ambiente.

### 2. Agenda Médica — Melhorias (`frontend/app/calendar/page.tsx`)
- Ajustes de exibição e comportamento na página de agendamentos cirúrgicos.

### 3. Layout global (`frontend/app/layout.tsx`)
- Ajuste na estrutura de layout principal da aplicação.

### 4. Endpoint de orçamentos — Correções (`backend/app/api/api_v1/endpoints/budgets.py`)
- Correções internas no endpoint de orçamentos para garantir consistência dos dados.

---

## Alterações realizadas em 14/03/2026

### 1. Infraestrutura — Persistência total dos dados no servidor (09:25)

**Problema:** Named volumes do Docker podem ser perdidos em `docker compose down -v` ou reinstalações. Banco de dados e arquivos de upload estavam em risco.

**Solução — `docker-compose.prod.yml`:** volumes migrados de named volumes para **bind mounts** fixos no filesystem do servidor:
```yaml
volumes:
  - /root/sistemas/apps/docflow-data/postgres:/var/lib/postgresql/data
  - /root/sistemas/apps/docflow-data/uploads:/app/uploads
```
Os dados ficam em `/root/sistemas/apps/docflow-data/` — independente de qualquer operação Docker.

| Situação | Dados preservados? |
|---|---|
| Container reiniciado / removido | ✅ Sim |
| `docker compose down` ou `down -v` | ✅ Sim |
| Novo deploy via `deploy.py` | ✅ Sim |
| Falha de energia / reinício do servidor | ✅ Sim |

**`deploy.py`:** atualizado para:
1. Criar os diretórios persistentes no servidor antes do deploy (se não existirem)
2. **Executar migrations automaticamente** após subir os containers:
   ```bash
   docker exec -e PYTHONPATH=/app docflow-backend sh -c "cd /app && alembic upgrade head"
   ```
   Isso elimina a necessidade de rodar migrations manualmente após cada deploy.

---

### 2. Imagens de Médico — Backend (11:14)

#### Model `Doctor` — novos campos (`backend/app/models/models.py`)
```python
header_image_path = Column(String(500), nullable=True)  # imagem de cabeçalho do PDF
logo_image_path   = Column(String(500), nullable=True)  # logo no PDF
```

#### Schema `DoctorResponse` atualizado (`backend/app/schemas/schemas.py`)
Campos adicionados na resposta:
```python
header_image_path: Optional[str] = None
logo_image_path:   Optional[str] = None
```

Novo schema `UserResponse` adicionado:
```python
class UserResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str
```

#### Endpoint `GET /login/me` (`backend/app/api/api_v1/endpoints/login.py`)
Retorna os dados do usuário logado (incluindo `role`). Usado pelo frontend para verificar se o usuário é admin.
```
GET /api/v1/login/me  → UserResponse
```

#### Endpoint de upload de imagens (`backend/app/api/api_v1/endpoints/doctors.py`)
```
POST /api/v1/doctors/{doctor_id}/images  → DoctorResponse
```
- Parâmetros (multipart/form-data): `header_image` (UploadFile, opcional), `logo_image` (UploadFile, opcional)
- Salva os arquivos em `uploads/doctor_images/{org_id}/{doctor_id}/header.{ext}` e `logo.{ext}`
- Diretório criado automaticamente via `os.makedirs(exist_ok=True)`
- Atualiza `doctor.header_image_path` e `doctor.logo_image_path` no banco

#### Migration (`backend/alembic/versions/20260314_doctor_images.py`)
- **Revision ID:** `20260314_doctor_images`
- **down_revision:** `20260309_event_archived`
- Adiciona colunas `header_image_path VARCHAR(500)` e `logo_image_path VARCHAR(500)` na tabela `doctors`

---

### 3. PDF da Proposta — Imagens do Médico no Topo (`backend/app/services/pdf_service.py`)
Quando o médico vinculado ao orçamento possui imagens cadastradas, o PDF gerado exibe automaticamente um bloco no topo com:
- **Cabeçalho (esquerda, ~62% da largura):** `header_image_path`
- **Logo (direita, ~35% da largura):** `logo_image_path`
- Se apenas uma imagem existir, ocupa a largura total
- Implementado via `reportlab.platypus.Image` (importado como `RLImage`) em uma `Table` de layout

Importação adicionada:
```python
from reportlab.platypus import Image as RLImage
import os
```

---

### 4. Sidebar — Item "Configurações" (`frontend/components/Sidebar.tsx`)
Novo item adicionado ao `navItems`:
```ts
{ href: '/crm/config', icon: '⚙️', label: 'Configurações' }
```
Posicionado após "Assistente SPIN", antes de "Arquivados". Acesso direto às configurações do CRM com um clique.

---

### 5. Pipeline Médico — Filtro por Médico (`frontend/app/crm/page.tsx`)
Novo dropdown no topo do Pipeline para filtrar cards por médico:

| Elemento | Detalhe |
|---|---|
| Estado | `filterDoctorId: number \| null` |
| Carregamento | `GET /doctors/` no `useEffect` inicial |
| Opção padrão | `"Mostrar todos"` (`value=""`) |
| Aplicação | `useMemo` em `visibleBudgets`: `result.filter(b => b.doctor_id === filterDoctorId)` |
| Combinação | Filtro de pipeline **e** filtro de médico aplicados simultaneamente |

O campo `doctor_id` foi adicionado à interface `Budget` no frontend.

---

### 6. Página Sugestões — Admin-Only (`frontend/app/suggestions/page.tsx`)
- **Novo estado:** `isAdmin: boolean`
- **Verificação:** `GET /api/v1/login/me` → `r.data.role === 'admin'`
- **Lista de sugestões:** renderizada com `{isAdmin && (...)}` — completamente oculta para não-admins
- **Formulário de envio:** disponível para todos os usuários
- **Rodapé informativo adicionado:**
  > "Todos os usuários podem enviar sugestões, somente admin podem visualizar as sugestões enviadas."

---

### 7. Orçamentos — Melhorias no Formulário (`frontend/app/budgets/new/page.tsx`)

| Elemento | Antes | Depois |
|---|---|---|
| Placeholder do campo Item | `"Item 1"`, `"Item 2"`... | `"Produto, serviço"` |
| Botão `+ Nova categoria` | `text-gray-700` | `text-blue-600 hover:text-blue-800 font-medium` |
| Botão `+ Adicionar item` | `text-xs text-blue-600` (texto simples) | `px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow` (botão grande com fundo azul) |

---

### 8. CRM Config — Nova Aba "Médicos" (`frontend/components/crm/CRMConfigTabs.tsx`)
Adicionada ao array `TABS`:
```ts
{ id: 'medicos', label: 'Médicos' }
```
Renderiza `<DoctorsPanel showHeader={false} />` quando ativa.

---

### 9. Novo Componente: DoctorsPanel (`frontend/components/crm/DoctorsPanel.tsx`)
Painel para gerenciar imagens de PDF por médico, acessível em **Configurações → aba Médicos**.

**Funcionalidades:**
- Lista todos os médicos ativos via `GET /doctors/`
- Para cada médico exibe: nome, especialidade, CRM
- Dois inputs de upload lado a lado (grid `sm:grid-cols-2`): "Imagem de Cabeçalho" e "Logo"
- Pré-visualização da imagem atual com `<img>` ou placeholder `"Nenhuma imagem"` (borda tracejada)
- Botão **"Salvar imagens"** faz `POST /doctors/{id}/images` com `FormData` (multipart)
- URL das imagens montada via `${NEXT_PUBLIC_API_URL sem /api/v1}/uploads/${rel_path}`
- Estado `uploading: number | null` desabilita o botão durante o envio individual

---

### 10. Script de Diagnóstico (`run_migration.py`)
Script auxiliar para executar commands via SSH no servidor. Usado para:
- Rodar migrations manualmente: `docker exec -e PYTHONPATH=/app docflow-backend sh -c "cd /app && alembic upgrade head"`
- Verificar colunas no banco: `psql -c "SELECT column_name FROM information_schema.columns WHERE table_name='doctors'"`
- Verificar logs recentes do backend

---

## Estado atual dos arquivos principais (31/03/2026)

### Backend
| Arquivo | O que tem |
|---------|-----------|
| `app/models/models.py` | Todos os models — `Budget` (30+ campos), `Doctor` (+`header_image_path`, `logo_image_path`), `SurgeryEvent` (`is_archived`), `BudgetOption`, `BudgetItem`, `ProcedureTemplate`, `ProposalLayout`, `Proposal`, `Suggestion`, `Pipeline`, `PipelineStage`, `SurgeryChecklist`, `ChecklistItem`, `CrmTask`, `CrmNote` |
| `app/schemas/schemas.py` | Todos os schemas — `UserResponse` (com `role`), `DoctorResponse` (com `header_image_path`, `logo_image_path`), `BudgetResponse` (`surgery_value`, `is_archived`), schemas completos de Budget, Pipeline, Checklist, KPIs, Reports, SPIN, AI |
| `app/api/api_v1/api.py` | 15 routers: login, budgets, interactions, kpis, crm, pipelines, reports, checklists, calendar, ai, doctors, budget_options, procedure-templates, proposal-layouts, suggestions |
| `app/api/api_v1/endpoints/login.py` | `POST /login/access-token`, `POST /login/register`, `GET /login/me` |
| `app/api/api_v1/endpoints/doctors.py` | `GET /`, `POST /`, `GET /{id}`, `PATCH /{id}`, `DELETE /{id}` (soft), `POST /{id}/images` |
| `app/api/api_v1/endpoints/budgets.py` | CRUD completo + `GET /archived`, `PATCH /{id}/archive`, `PATCH /{id}/unarchive`, `PATCH /{id}/surgery-value`, `DELETE /{id}` (com limpeza de FK), `GET /{id}/detail`, `POST /{id}/pdf` |
| `app/api/api_v1/endpoints/pipelines.py` | CRUD de pipelines/stages + `PATCH /budgets/{id}/stage` (sem bloqueio WON) + reset `status/closed_at/lost_reason` ao retornar card |
| `app/api/api_v1/endpoints/calendar.py` | CRUD de eventos + `GET /check`, `PATCH /{id}/archive`, `PATCH /{id}/unarchive` |
| `app/api/api_v1/endpoints/kpis.py` | `GET /metrics`, `GET /trend` (3 janelas 30d), `GET /lead-sources` |
| `app/services/pdf_service.py` | Sempre `landscape(A4)`; imagens do médico (cabeçalho + logo) no topo quando cadastradas; seções: paciente, custos por opção, médico responsável, condições; ReportLab |
| `alembic/versions/20260302_crm_v2.py` | Pipelines, PipelineStage, DealStageHistory, SurgeryChecklist, ChecklistItem, DealChecklistStatus, CrmTask, CrmNote |
| `alembic/versions/20260309_budget_archived.py` | Coluna `is_archived` em `budgets` |
| `alembic/versions/20260309_event_archived.py` | Coluna `is_archived` em `surgery_events` |
| `alembic/versions/20260314_doctor_images.py` | Colunas `header_image_path` e `logo_image_path` em `doctors` |

### Frontend
| Arquivo | O que tem |
|---------|-----------|
| `components/Sidebar.tsx` | 8 itens de menu: Painel Executivo, CRM Inteligente, Orçamentos, Agenda médica, Assistente SPIN, **⚙️ Configurações** (novo), Arquivados, Insights; colapso persistido em `localStorage`; link Sugestões no rodapé |
| `app/crm/page.tsx` | Kanban drag-drop; filtro de pipeline; **filtro por médico** (filterDoctorId); modais: CardModal, NewLeadModal, LostReasonModal, SurgeryScheduleModal, CardSlaModal; SLA Timer regressivo; botão ↩ retorno de WON/LOST; PWA/ServiceWorker |
| `app/crm/config/page.tsx` | Wrapper simples → `<CRMConfigTabs />` |
| `components/crm/CRMConfigTabs.tsx` | 5 abas: Funis, Checklists, Relatórios, Layouts PDF, **Médicos** (nova) |
| `components/crm/DoctorsPanel.tsx` | **Novo** — upload de imagens de cabeçalho e logo por médico, pré-visualização, `POST /{id}/images` |
| `components/crm/PipelinesPanel.tsx` | CRUD de funis e estágios |
| `components/crm/ChecklistsPanel.tsx` | CRUD de checklists cirúrgicos |
| `components/crm/ReportsPanel.tsx` | Relatórios de conversão, receita, performance |
| `components/crm/ProposalLayoutsPanel.tsx` | Upload e gestão de layouts de capa de PDF |
| `app/budgets/new/page.tsx` | Formulário completo: dados do paciente, origem, médico (cadastrar inline ou escolher), custos por opção de hospital, templates, layout de proposta; placeholder `"Produto, serviço"`; botões azuis |
| `app/suggestions/page.tsx` | Envio (todos), visualização **admin-only** via `GET /login/me`, rodapé informativo |
| `app/kpis/page.tsx` | KPIs + `LineChart` tendência 90 dias (Recharts) com toggles |
| `app/archived/page.tsx` | Listagem de arquivados com busca, desarquivar, editar, excluir |
| `app/calendar/page.tsx` | Agenda cirúrgica com edição inline, filtro por data, arquivar/excluir |
| `lib/api.ts` | Axios com `baseURL = NEXT_PUBLIC_API_URL`, interceptor de request (Bearer token), interceptor de response (401 → redirect `/login`) |

### Infraestrutura
| Arquivo | O que tem |
|---------|-----------|
| `docker-compose.prod.yml` | 3 serviços: `app` (Next.js 3000), `backend` (FastAPI 8000), `db` (PostgreSQL 17); **bind mounts** em `/root/sistemas/apps/docflow-data/`; rede `docflow_net`; healthchecks em todos os serviços |
| `nginx/docflow.grupopontocon.com.br.conf` | Proxy reverso SSL (Cloudflare Origin), `client_max_body_size 100m`, `location /api/` → backend:8000, `location /uploads/` → backend:8000, `location /` → app:3000 |
| `deploy.py` | SSH via paramiko; envia código via tar.gz; `docker compose build --no-cache`; `up -d`; **executa migrations automaticamente** pós-deploy; verifica health dos containers |
| `run_migration.py` | Script auxiliar de diagnóstico e execução manual de migrations via SSH |
| `check_build.py` | Script de monitoramento: exibe status dos containers, logs do frontend, builds ativos |

---

## Alterações realizadas em 31/03/2026

### 1. Landing Page — Espaçamento do Hero (`frontend/app/landing/page.tsx`)
- Aumentado espaço vertical entre "Pare de perder pacientes" e "por falta de follow-up." no bloco hero.
- O `<span>` da segunda frase recebeu `mt-5` (antes `mt-2`), garantindo separação visual clara entre as duas linhas.

### 2. CRM — Error handling ao criar Lead (`frontend/app/crm/page.tsx`)
- A função `create()` do `NewLeadModal` agora tem `try/catch` com mensagem de erro clara (`"Erro ao criar lead: ..."`).
- Antes, qualquer falha na chamada `POST /budgets/` era uma promise rejection silenciosa sem feedback ao usuário.

### 3. CRM → Pós-Operatório — Deals fechados não apareciam (`frontend/app/pos-operatorio/page.tsx`)
- **Bug fix:** o filtro usava `b.status === 'WON'` (uppercase), mas o backend serializa o enum como `'won'` (lowercase).
- Corrigido para `b.status === 'won'` — agora os deals fechados aparecem corretamente na tela de Pós-Operatório.

### 4. CRM Config — Erro 500 ao remover PDF de layout (`backend/app/api/api_v1/endpoints/proposal_layouts.py`)
- O `os.remove(layout.file_path)` falhava com 500 se o arquivo já não existisse no disco (ex: volume Docker recriado).
- Envolvido em `try/except OSError` para que a remoção do registro no banco sempre prossiga, mesmo sem o arquivo físico.

### 5. Correção da cadeia de migrations do Alembic
- **Problema:** a migration `20260331_event_type` apontava `down_revision = "20260309_event_archived"`, criando dois heads concorrentes com `20260331_budget_fields`. O `alembic upgrade head` falhava com "Multiple head revisions".
- **Correção:** alterado `down_revision` de `20260331_event_type` para `"20260331_budget_fields"`, formando uma cadeia linear:
  ```
  20260302_crm_v2 → 20260309_budget_archived → 20260309_event_archived
    → 20260314_doctor_images → 20260331_budget_fields → 20260331_event_type (head)
  ```
- Agora as migrations rodam sem erro no deploy automático.

### 6. Migration `event_type` aplicada em produção
- Coluna `event_type` (VARCHAR, default `"surgery"`) adicionada à tabela `surgery_events`.
- Permite classificar eventos como cirurgia, consulta, retorno etc. no futuro.
- Migration: `backend/alembic/versions/20260331_event_type.py`

### 7. Migration `budget_fields` — novos campos no orçamento
- Colunas `hospital_name` (VARCHAR 300) e `observations` (TEXT) adicionadas à tabela `budgets`.
- Migration: `backend/alembic/versions/20260331_budget_fields.py`

### 8. PDF — Reescrita completa dos dois layouts (`backend/app/services/pdf_service.py`)

**Novo conteúdo compartilhado (`_build_budget_content`):**
- Título "ORÇAMENTO" centralizado
- Subtítulo: "Cirurgia / Procedimento: {nome}"
- Hospital (quando preenchido)
- Tabela de custos: nomes à esquerda, valores à direita, **linhas alternadas em azul claro** (`#eef4fb`)
- Box de total com fundo verde
- Forma de Pagamento
- Observações (quando preenchidas)
- Validade da proposta + data de emissão no rodapé

**Layout 1 — 🖨️ PDF Impressão (A4 retrato):**
- Duas imagens do médico (header + logo) empilhadas verticalmente no topo, grandes (`80mm` de altura, largura total)
- Conteúdo textual do orçamento logo abaixo

**Layout 2 — 📱 PDF Social (slides 1080×1080 para WhatsApp/Instagram):**
- Slide 1: imagem header do médico (página inteira, centralizada)
- Slide 2: imagem logo do médico (página inteira, centralizada)
- Slide 3: conteúdo textual do orçamento (mesmo layout compartilhado)
- Slides mesclados com `pypdf.PdfWriter` em um único PDF multi-página

### 9. Frontend — Botões de exportação PDF (`frontend/app/budgets/`)
- **Novo Orçamento (`budgets/new/page.tsx`):** botão "Salvar e Gerar Proposta" substituído por dois botões:
  - `🖨️ PDF Impressão (A4)` — gera PDF formato A4 retrato
  - `📱 PDF Social (WhatsApp)` — gera PDF formato slides
  - Função `handleGenerateProposal` agora aceita parâmetro `format: 'print' | 'social'`
- **Editar Orçamento (`budgets/[id]/edit/page.tsx`):** labels dos botões padronizados:
  - `🖨️ PDF Impressão (A4)` e `📱 PDF Social (WhatsApp)` com `font-semibold`

---

## Estado atualizado dos arquivos principais (31/03/2026)

### Backend
| Arquivo | O que tem |
|---------|-----------|
| `app/models/models.py` | Todos os models — `Budget` (+`hospital_name`, `observations`), `Doctor` (+imagens), `SurgeryEvent` (+`event_type`, `is_archived`), demais models inalterados |
| `app/schemas/schemas.py` | `GenerateProposalRequest` com `pdf_format: "print" \| "social"` |
| `app/api/api_v1/endpoints/proposal_layouts.py` | DELETE com `try/except OSError` no `os.remove` |
| `app/services/pdf_service.py` | `_build_budget_content()` (conteúdo compartilhado), `build_proposal_pdf()` (A4 + imagens empilhadas), `build_social_pdf()` (slides 1080×1080 com pypdf), `merge_with_layout()`, `generate_budget_pdf()` (alias) |
| `alembic/versions/20260331_budget_fields.py` | Colunas `hospital_name` e `observations` em `budgets` |
| `alembic/versions/20260331_event_type.py` | Coluna `event_type` em `surgery_events` (down_revision corrigido) |

### Frontend
| Arquivo | O que tem |
|---------|-----------|
| `app/landing/page.tsx` | Hero com espaçamento `mt-5` entre as duas frases |
| `app/crm/page.tsx` | `NewLeadModal.create()` com `try/catch` + mensagem de erro |
| `app/pos-operatorio/page.tsx` | Filtro de status corrigido: `'won'` (lowercase) |
| `app/budgets/new/page.tsx` | Dois botões: PDF Impressão + PDF Social, `handleGenerateProposal(format)` |
| `app/budgets/[id]/edit/page.tsx` | Labels dos botões padronizados com `font-semibold` |

---

## Próximos passos sugeridos
- Notificações de lembrete de cirurgia (D-1 ou D-0) via Service Worker
- Visualização em calendário visual (grade mensal/semanal) na Agenda
- Controle de acesso por role mais granular nas páginas (secretaria vs. admin vs. médico)
- Relatório exportável em PDF/Excel

