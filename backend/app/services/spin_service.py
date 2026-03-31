"""
Serviço de SPIN Selling baseado em templates.
Interface LLMProvider define o contrato — OpenAISPINProvider pode ser
implementado em v1.2 sem alterar os endpoints.
"""
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional, Dict, Any, List
from pathlib import Path
import json
import re
import time


SPIN_SEMANTIC_BASE_FILE = "SPIN_SEMANTIC_FULL_CORE.md"
SPIN_SEMANTIC_KB_FILE = "spin_semantic_kb.json"


@dataclass
class SPINRequest:
    patient_message: str
    objection_type: Optional[str] = None
    context: Optional[str] = None
    conversation_id: Optional[str] = None
    budget_context: Optional[Dict[str, Any]] = None


@dataclass
class SPINReply:
    spin_diagnosis: str
    objection_detected: str
    whatsapp_messages: List[str]
    spin_questions: List[str]
    suggested_next_action: str


@dataclass
class SPINConversationState:
    objection_type: str
    asked_questions: List[str]
    next_stage_index: int
    updated_at_epoch: float


_CONVERSATIONS: Dict[str, SPINConversationState] = {}
_CONVERSATION_TTL_SECONDS = 60 * 60 * 24  # 24h


class LLMProvider(ABC):
    @abstractmethod
    def generate_reply(self, request: SPINRequest) -> SPINReply:
        ...


_OBJECTION_PATTERNS = {
    "preco": [r"caro", r"preço", r"valor", r"barato", r"desconto", r"finan", r"parcel", r"cobr"],
    "tempo": [r"agora não", r"depois", r"esperar", r"tempo", r"ocupad", r"semana que vem"],
    "medo": [r"medo", r"preocup", r"risco", r"perigoso", r"complicaç", r"anestesia", r"recuperaç"],
    "comparar": [r"outro lugar", r"clínica", r"hospital", r"comparar", r"concorrente", r"checar"],
    "indecisao": [r"não sei", r"talvez", r"vou pensar", r"deixa eu ver", r"não tenho certeza"],
}

_TEMPLATES = {
    "preco": {
        "diagnosis": (
            "Objeção de PREÇO/VALOR identificada. "
            "Pela metodologia SPIN, preço costuma sinalizar valor não desenvolvido. "
            "Estratégia: voltar para Implicação e Necessidade de Solução (perguntas), para o paciente verbalizar benefícios."
        ),
        "whatsapp": [
            "Entendo sua preocupação com o valor. O que você está comparando quando pensa em 'caro'?",
            "Para eu te orientar melhor: o que mais pesa hoje pra você — aliviar o problema ou o investimento agora?",
            "Se a gente encontrar uma condição que caiba no seu orçamento, o que precisaria estar claro pra você sentir segurança em avançar?",
        ],
        "questions": [
            "Você está comparando com alguma outra clínica ou proposta? (S – Situação)",
            "O que mais te incomoda hoje nesse problema? (P – Problema)",
            "Se isso continuar do mesmo jeito por mais algumas semanas, o que muda pra você? (I – Implicação)",
            "Se resolvesse isso, qual seria o maior benefício pra você? (N – Necessidade de Solução)",
        ],
        "next_action": "Obter um avanço: combinar próxima etapa (ex.: envio de proposta detalhada e follow-up com data/hora).",
    },
    "tempo": {
        "diagnosis": (
            "Objeção de TEMPO/TIMING identificada. "
            "Pela metodologia SPIN, a melhor resposta é explorar Implicação do adiamento e conduzir o paciente a verbalizar o valor de avançar."
        ),
        "whatsapp": [
            "Entendi. O que está te impedindo de avançar agora — agenda, dúvida ou prioridade?",
            "Se você deixar para depois, qual o impacto disso no seu dia a dia?",
            "Se eu achar um horário que encaixe pra você, isso resolveria o timing para darmos o próximo passo?",
        ],
        "questions": [
            "O que exatamente está fazendo 'não ser agora'? (S – Situação)",
            "O que você está deixando de fazer/ganhar por causa desse problema hoje? (P – Problema)",
            "Se isso se estender por mais 1 mês, o que piora? (I – Implicação)",
            "Se você resolvesse isso, o que mudaria de forma mais importante? (N – Necessidade de Solução)",
        ],
        "next_action": "Obter um avanço: combinar uma próxima etapa clara (ex.: 3 opções de horário + confirmação).",
    },
    "medo": {
        "diagnosis": (
            "Objeção de MEDO/RISCO identificada. "
            "Pela metodologia SPIN, a resposta deve ser consultiva: entender o problema específico, explorar implicações e só então avançar com evidências e próximos passos (sem pressão)."
        ),
        "whatsapp": [
            "É normal ter essa preocupação. O que exatamente te deixa mais inseguro(a) nesse procedimento?",
            "Se eu te explicar o passo a passo e o protocolo de segurança, isso te ajudaria a ficar mais tranquilo(a) para avançar?",
            "O que você precisa entender melhor para se sentir seguro(a) com a decisão?",
        ],
        "questions": [
            "Você já fez algum procedimento cirúrgico antes? Como foi? (S – Situação)",
            "Qual parte do procedimento te gera mais preocupação? (P – Problema)",
            "Se essa preocupação continuar, o que te impede de resolver o problema? (I – Implicação)",
            "O que mudaria para você se estivesse seguro(a) para avançar? (N – Necessidade de Solução)",
        ],
        "next_action": "Obter um avanço: oferecer esclarecimento e combinar próxima etapa (ex.: envio de material + conversa curta).",
    },
    "comparar": {
        "diagnosis": (
            "Objeção de COMPARAÇÃO identificada — sinal positivo de interesse. "
            "Pela metodologia SPIN, evite competir por preço: desenvolva necessidade e conduza o paciente a verbalizar o que é valor para ele."
        ),
        "whatsapp": [
            "Faz sentido comparar. O que é mais importante pra você além do preço?",
            "Quando você pensa em uma boa escolha, o que precisa estar garantido?",
            "Se você tiver clareza do que resolve o seu problema com segurança, o que te faria avançar para a próxima etapa?",
        ],
        "questions": [
            "Já tem alguma outra clínica em mente para comparar? (S – Situação)",
            "O que mais te preocupa além do preço? (P – Problema)",
            "Se você escolher errado, qual seria a pior consequência? (I – Implicação)",
            "Se você tivesse certeza de que isso resolve seu problema, qual seria o benefício mais importante? (N – Necessidade de Solução)",
        ],
        "next_action": "Obter um avanço: alinhar critérios de decisão e combinar próxima etapa (ex.: proposta + follow-up).",
    },
    "indecisao": {
        "diagnosis": (
            "Indecisão identificada. "
            "Pela metodologia SPIN, indecisão normalmente indica necessidade mal desenvolvida. "
            "Estratégia: voltar para Implicação e Necessidade de Solução, priorizando perguntas sobre afirmações."
        ),
        "whatsapp": [
            "O que está te travando hoje: falta de informação, timing ou alguma preocupação específica?",
            "Se você deixar isso para depois, qual o impacto disso pra você?",
            "O que você precisaria ver/entender para se sentir seguro(a) para avançar?",
        ],
        "questions": [
            "O que está te fazendo hesitar antes de decidir? (S – Situação)",
            "Qual é o principal problema que você quer resolver com isso? (P – Problema)",
            "Se você não resolver isso agora, o que pode acontecer? (I – Implicação)",
            "Se resolvesse, qual seria o maior benefício pra você? (N – Necessidade de Solução)",
        ],
        "next_action": "Obter um avanço: combinar follow-up com uma pergunta objetiva e data/hora definidas.",
    },
    "outro": {
        "diagnosis": (
            "Objeção não categorizada. "
            "Aplicando abordagem SPIN genérica: Situação → Problema → Implicação → Necessidade de Solução. "
            "Regra: não pular direto para solução; priorizar perguntas e obter um avanço (próxima etapa clara)."
        ),
        "whatsapp": [
            "Pode me contar mais sobre o que está te impedindo de avançar?",
            "Quero entender melhor para te ajudar da melhor forma possível: o que te preocupa mais agora?",
            "O que precisaria mudar para você se sentir confortável em avançar?",
        ],
        "questions": [
            "Pode me contar mais detalhes sobre a situação? (S – Situação)",
            "O que exatamente está gerando hesitação? (P – Problema)",
            "Se isso continuar, o que muda/piora para você? (I – Implicação)",
            "Se resolvesse, qual seria o benefício mais importante? (N – Necessidade de Solução)",
        ],
        "next_action": "Obter um avanço: combinar próxima etapa (ex.: conversa curta) para entender a objeção real.",
    },
}


def _load_semantic_base_text() -> str:
    base_path = Path(__file__).with_name(SPIN_SEMANTIC_BASE_FILE)
    try:
        return base_path.read_text(encoding="utf-8")
    except OSError:
        return ""


def _load_semantic_kb() -> Dict[str, Any]:
    kb_path = Path(__file__).with_name(SPIN_SEMANTIC_KB_FILE)
    try:
        return json.loads(kb_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def _pick_first(items: List[str]) -> str:
    return items[0] if items else ""


def _now_epoch() -> float:
    return time.time()


def _cleanup_conversations() -> None:
    now = _now_epoch()
    expired = [
        cid
        for cid, state in _CONVERSATIONS.items()
        if (now - state.updated_at_epoch) > _CONVERSATION_TTL_SECONDS
    ]
    for cid in expired:
        _CONVERSATIONS.pop(cid, None)


def _get_or_create_conversation(conversation_id: Optional[str], objection_type: str) -> Optional[SPINConversationState]:
    if not conversation_id:
        return None
    _cleanup_conversations()
    existing = _CONVERSATIONS.get(conversation_id)
    if existing and existing.objection_type != objection_type:
        existing = None
    if not existing:
        existing = SPINConversationState(
            objection_type=objection_type,
            asked_questions=[],
            next_stage_index=0,
            updated_at_epoch=_now_epoch(),
        )
        _CONVERSATIONS[conversation_id] = existing
    existing.updated_at_epoch = _now_epoch()
    return existing


def _safe_get(dct: Dict[str, Any], *keys: str, default: Any = "") -> Any:
    cur: Any = dct
    for k in keys:
        if not isinstance(cur, dict) or k not in cur:
            return default
        cur = cur[k]
    return cur


def _detect_objection(message: str) -> str:
    msg_lower = message.lower()
    for obj_type, patterns in _OBJECTION_PATTERNS.items():
        for pattern in patterns:
            if re.search(pattern, msg_lower):
                return obj_type
    return "outro"


def _enrich_message(template: str, budget_context: Optional[Dict[str, Any]]) -> str:
    if not budget_context:
        return template
    template = template.replace("[PROCEDIMENTO]", budget_context.get("procedure_name", "procedimento"))
    template = template.replace("[PACIENTE]", budget_context.get("patient_name", "paciente"))
    return template


class TemplateSPINProvider(LLMProvider):
    def __init__(self) -> None:
        self._semantic_base_text = _load_semantic_base_text()

    def generate_reply(self, request: SPINRequest) -> SPINReply:
        obj_type = request.objection_type or _detect_objection(request.patient_message)
        if obj_type not in _TEMPLATES:
            obj_type = "outro"

        tpl = _TEMPLATES[obj_type]
        messages = [_enrich_message(msg, request.budget_context) for msg in tpl["whatsapp"]]

        semantic_base_note = f" (Base: {SPIN_SEMANTIC_BASE_FILE})" if self._semantic_base_text else ""

        return SPINReply(
            spin_diagnosis=f"{tpl['diagnosis']}{semantic_base_note}",
            objection_detected=obj_type,
            whatsapp_messages=messages,
            spin_questions=tpl["questions"],
            suggested_next_action=tpl["next_action"],
        )


class SemanticSPINProvider(LLMProvider):
    def __init__(self) -> None:
        self._semantic_base_text = _load_semantic_base_text()
        self._kb = _load_semantic_kb()

    def generate_reply(self, request: SPINRequest) -> SPINReply:
        obj_type = request.objection_type or _detect_objection(request.patient_message)
        kb_objections = _safe_get(self._kb, "objections", default={})
        if not isinstance(kb_objections, dict) or obj_type not in kb_objections:
            obj_type = "outro"

        obj = _safe_get(self._kb, "objections", obj_type, default={})
        diagnosis = obj.get("diagnosis", "")
        question_bank = obj.get("question_bank", {}) if isinstance(obj, dict) else {}
        whatsapp_bank = obj.get("whatsapp_bank", []) if isinstance(obj, dict) else []
        next_action = obj.get("next_action", "") if isinstance(obj, dict) else ""

        stages_order = ["S", "P", "I", "N"]
        stage_labels = {
            "S": "S – Situação",
            "P": "P – Problema",
            "I": "I – Implicação",
            "N": "N – Necessidade de Solução",
        }

        conversation = _get_or_create_conversation(request.conversation_id, obj_type)
        start_index = conversation.next_stage_index if conversation else 0
        asked = set(conversation.asked_questions) if conversation else set()

        spin_questions: List[str] = []
        max_questions_per_reply = 3
        stage_index = start_index

        while stage_index < len(stages_order) and len(spin_questions) < max_questions_per_reply:
            stage = stages_order[stage_index]
            candidates = question_bank.get(stage, []) if isinstance(question_bank, dict) else []
            chosen = ""
            for q in candidates:
                if q and q not in asked:
                    chosen = q
                    break
            if chosen:
                spin_questions.append(f"{chosen} ({stage_labels[stage]})")
                asked.add(chosen)
                if conversation:
                    conversation.asked_questions.append(chosen)
                stage_index += 1
            else:
                stage_index += 1

        if conversation:
            conversation.next_stage_index = min(stage_index, len(stages_order))
            conversation.updated_at_epoch = _now_epoch()

        if not spin_questions:
            follow_ups = [
                "Se isso continuar como está, o que tende a acontecer? (I – Implicação)",
                "Se a gente resolvesse isso, qual seria o benefício mais importante pra você? (N – Necessidade de Solução)",
                "O que precisa ficar claro para você se sentir seguro(a) em dar o próximo passo? (N – Necessidade de Solução)",
            ]
            spin_questions = follow_ups[:max_questions_per_reply]

        messages = [_enrich_message(m, request.budget_context) for m in whatsapp_bank[:3]]
        if not messages:
            messages = [
                "Pode me contar mais sobre a sua situação?",
                "O que mais te preocupa agora?",
                "Se a gente resolvesse isso, o que mudaria pra você?",
            ]

        base_note_parts: List[str] = []
        if self._semantic_base_text:
            base_note_parts.append(SPIN_SEMANTIC_BASE_FILE)
        if self._kb:
            base_note_parts.append(SPIN_SEMANTIC_KB_FILE)
        base_note = f" (Base: {', '.join(base_note_parts)})" if base_note_parts else ""

        if not diagnosis:
            diagnosis = "Aplicando abordagem SPIN com foco em perguntas e avanço consultivo."
        if not next_action:
            next_action = "Combinar uma próxima etapa clara (avanço) com data/hora."

        return SPINReply(
            spin_diagnosis=f"{diagnosis}{base_note}",
            objection_detected=obj_type,
            whatsapp_messages=messages,
            spin_questions=spin_questions,
            suggested_next_action=next_action,
        )
