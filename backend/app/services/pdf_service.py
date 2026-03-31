from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate, Table, TableStyle, Spacer, Paragraph,
    HRFlowable, KeepTogether, Image as RLImage,
)
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from io import BytesIO
from decimal import Decimal
from typing import Optional
from datetime import datetime
import os
import re


# ─── Paleta ────────────────────────────────────────────────────────────────────
INK       = colors.HexColor("#12324a")   # azul principal (sidebar)
INK_LIGHT = colors.HexColor("#1e4d6e")
ACCENT    = colors.HexColor("#0ea5e9")
SUCCESS   = colors.HexColor("#059669")
SUCCESS_BG= colors.HexColor("#f0fdf4")
STRIPE_A  = colors.HexColor("#f8fafc")
STRIPE_B  = colors.white
BORDER    = colors.HexColor("#e2e8f0")
TEXT_DARK = colors.HexColor("#0f172a")
TEXT_MED  = colors.HexColor("#334155")
TEXT_SOFT = colors.HexColor("#64748b")

PAGE_W, PAGE_H = A4           # 595.28 x 841.89 pt  (A4 retrato)
MARGIN_H = 18 * mm
MARGIN_V = 20 * mm
CONTENT_W = PAGE_W - 2 * MARGIN_H


# ─── Estilos ───────────────────────────────────────────────────────────────────
def _styles():
    return {
        "DocTitle":   ParagraphStyle("DocTitle",   fontSize=20, textColor=colors.white,
                                     fontName="Helvetica-Bold", alignment=TA_CENTER,
                                     leading=24, spaceAfter=2),
        "DocSub":     ParagraphStyle("DocSub",     fontSize=10, textColor=colors.HexColor("#bfdbfe"),
                                     alignment=TA_CENTER, leading=14),
        "SectionHdr": ParagraphStyle("SectionHdr", fontSize=10, textColor=INK,
                                     fontName="Helvetica-Bold", spaceBefore=10, spaceAfter=4,
                                     leading=14),
        "Label":      ParagraphStyle("Label",      fontSize=8, textColor=TEXT_SOFT,
                                     fontName="Helvetica-Bold", leading=11),
        "Value":      ParagraphStyle("Value",      fontSize=9, textColor=TEXT_DARK, leading=12),
        "Body":       ParagraphStyle("Body",       fontSize=9, textColor=TEXT_MED, leading=13),
        "Small":      ParagraphStyle("Small",      fontSize=8, textColor=TEXT_SOFT, leading=11),
        "TblHdr":     ParagraphStyle("TblHdr",     fontSize=8, textColor=colors.white,
                                     fontName="Helvetica-Bold", alignment=TA_CENTER),
        "TblCell":    ParagraphStyle("TblCell",    fontSize=9, textColor=TEXT_DARK,
                                     alignment=TA_LEFT, leading=12),
        "TblRight":   ParagraphStyle("TblRight",   fontSize=9, textColor=TEXT_DARK,
                                     alignment=TA_RIGHT, leading=12),
        "TotalLabel": ParagraphStyle("TotalLabel", fontSize=10, textColor=SUCCESS,
                                     fontName="Helvetica-Bold", alignment=TA_RIGHT),
        "TotalVal":   ParagraphStyle("TotalVal",   fontSize=16, textColor=SUCCESS,
                                     fontName="Helvetica-Bold", alignment=TA_RIGHT),
        "Footer":     ParagraphStyle("Footer",     fontSize=7.5, textColor=TEXT_SOFT,
                                     alignment=TA_CENTER, leading=11),
        "SigLabel":   ParagraphStyle("SigLabel",   fontSize=8, textColor=TEXT_SOFT,
                                     alignment=TA_CENTER),
    }


# ─── Helpers ───────────────────────────────────────────────────────────────────
def _fmt_brl(value) -> str:
    if value is None:
        return "A definir"
    try:
        v = float(value)
    except (TypeError, ValueError):
        return "—"
    return f"R$ {v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _category_label(raw_cat: str) -> str:
    key = (raw_cat or "").strip().lower()
    return {
        "hospital_material": "Material Hospitalar",
        "anesthetist":       "Honorários Anestesista",
        "surgical_team":     "Equipe Cirúrgica",
        "other":             "Outros Custos",
        "custom":            "Item Personalizado",
    }.get(key, "Outros")


def _category_key(value) -> str:
    if value is None:
        return ""
    raw = getattr(value, "value", None)
    if raw:
        return str(raw)
    return str(value).split(".")[-1]


def _is_pdf_landscape(pdf_path: str) -> bool:
    try:
        from pypdf import PdfReader
    except ImportError:
        return False
    try:
        with open(pdf_path, "rb") as f:
            reader = PdfReader(f)
            if not reader.pages:
                return False
            page0 = reader.pages[0]
            mb = page0.mediabox
            w = float(getattr(mb, "width", 0) or 0)
            h = float(getattr(mb, "height", 0) or 0)
            return w > h
    except Exception:
        return False


def _info_table(rows, col_label=45 * mm):
    """Tabela de chave-valor para dados do paciente/médico."""
    S = _styles()
    data = [
        [Paragraph(k, S["Label"]), Paragraph(v, S["Value"])]
        for k, v in rows
    ]
    t = Table(data, colWidths=[col_label, CONTENT_W - col_label])
    t.setStyle(TableStyle([
        ("ROWBACKGROUNDS", (0, 0), (-1, -1), [STRIPE_A, STRIPE_B]),
        ("GRID",           (0, 0), (-1, -1), 0.3, BORDER),
        ("LEFTPADDING",    (0, 0), (-1, -1), 6),
        ("RIGHTPADDING",   (0, 0), (-1, -1), 6),
        ("TOPPADDING",     (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING",  (0, 0), (-1, -1), 4),
        ("VALIGN",         (0, 0), (-1, -1), "MIDDLE"),
    ]))
    return t


def _section_rule(story, title: str):
    S = _styles()
    story.append(Spacer(1, 4))
    story.append(HRFlowable(width=CONTENT_W, thickness=0.5, color=BORDER, spaceAfter=0))
    story.append(Paragraph(title, S["SectionHdr"]))



# ─── Conteúdo comum do orçamento (usado em ambos os layouts) ───────────────────
def _build_budget_content(budget, selected_option, content_w, styles_override=None):
    """
    Retorna lista de flowables com o conteúdo textual do orçamento:
    Título ORÇAMENTO, subtítulo, hospital, tabela de custos, pagamento, observações.
    """
    S = _styles()
    story = []
    now_str = datetime.utcnow().strftime("%d/%m/%Y")
    proc_name = (budget.procedure_name or "Procedimento Cirúrgico")

    # ── TÍTULO ─────────────────────────────────────────────────────────────
    title_style = ParagraphStyle("BudgetTitle", fontSize=22, textColor=INK,
                                 fontName="Helvetica-Bold", alignment=TA_CENTER,
                                 leading=28, spaceBefore=8, spaceAfter=2)
    subtitle_style = ParagraphStyle("BudgetSub", fontSize=13, textColor=TEXT_MED,
                                    fontName="Helvetica-Bold", alignment=TA_CENTER,
                                    leading=18, spaceAfter=4)
    story.append(Paragraph("ORÇAMENTO", title_style))
    story.append(Spacer(1, 2))
    story.append(Paragraph(f"Cirurgia / Procedimento: <b>{proc_name}</b>", subtitle_style))
    story.append(Spacer(1, 4))

    # ── HOSPITAL ───────────────────────────────────────────────────────────
    hospital_name = None
    if selected_option:
        hospital_name = str(getattr(selected_option, "hospital_name", "") or "").strip()
    if not hospital_name or hospital_name in ("—", "-", "--", ""):
        hospital_name = getattr(budget, "hospital_name", None) or None
    if hospital_name:
        hosp_style = ParagraphStyle("HospName", fontSize=11, textColor=TEXT_DARK,
                                    fontName="Helvetica", alignment=TA_CENTER, leading=14, spaceAfter=8)
        story.append(Paragraph(f"Hospital: <b>{hospital_name}</b>", hosp_style))

    story.append(HRFlowable(width=content_w, thickness=0.5, color=BORDER, spaceAfter=8))

    # ── CUSTOS E SERVIÇOS ──────────────────────────────────────────────────
    cost_label_style = ParagraphStyle("CostSection", fontSize=11, textColor=INK,
                                      fontName="Helvetica-Bold", leading=14, spaceBefore=4, spaceAfter=6)
    story.append(Paragraph("Custos e Serviços", cost_label_style))

    total = Decimal("0")
    cost_rows = []

    STRIPE_BLUE = colors.HexColor("#eef4fb")  # azul bem claro para linhas alternadas

    if selected_option:
        for item in [i for i in selected_option.items if i.show_in_proposal]:
            cat_key = _category_key(getattr(item, "category", ""))
            name = str(getattr(item, "name", "") or _category_label(cat_key))
            raw_amt = item.amount if item.amount is not None else None
            if raw_amt is None:
                amount_text = "A definir"
            else:
                try:
                    amt = Decimal(str(raw_amt))
                except Exception:
                    amt = Decimal("0")
                total += amt
                amount_text = _fmt_brl(float(amt))
            cost_rows.append((name, amount_text))

    if not cost_rows:
        for label, value in [
            ("Material Hospitalar",    budget.hospital_material),
            ("Honorários Anestesista", budget.anesthetist),
            ("Equipe Cirúrgica",       budget.surgical_team),
            ("Outros Custos",          budget.other_costs),
        ]:
            v = Decimal(str(value or 0))
            if v > 0:
                total += v
                cost_rows.append((label, _fmt_brl(float(v))))

    if cost_rows:
        name_style = ParagraphStyle("CostName", fontSize=10, textColor=TEXT_DARK,
                                    fontName="Helvetica", alignment=TA_LEFT, leading=13)
        val_style  = ParagraphStyle("CostVal",  fontSize=10, textColor=TEXT_DARK,
                                    fontName="Helvetica-Bold", alignment=TA_RIGHT, leading=13)

        col_name = content_w - 40 * mm
        col_val  = 40 * mm
        tbl_data = []
        for name, val in cost_rows:
            tbl_data.append([
                Paragraph(name, name_style),
                Paragraph(val, val_style),
            ])

        cost_table = Table(tbl_data, colWidths=[col_name, col_val])
        style_cmds = [
            ("LEFTPADDING",   (0, 0), (-1, -1), 8),
            ("RIGHTPADDING",  (0, 0), (-1, -1), 8),
            ("TOPPADDING",    (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ("VALIGN",        (0, 0), (-1, -1), "MIDDLE"),
            ("LINEBELOW",     (0, 0), (-1, -1), 0.3, BORDER),
        ]
        # Alternating light blue background
        for i in range(len(tbl_data)):
            if i % 2 == 0:
                style_cmds.append(("BACKGROUND", (0, i), (-1, i), STRIPE_BLUE))
        cost_table.setStyle(TableStyle(style_cmds))
        story.append(cost_table)
    else:
        story.append(Paragraph("Nenhum item de custo cadastrado.", S["Body"]))

    story.append(Spacer(1, 6))

    # ── TOTAL ──────────────────────────────────────────────────────────────
    total_display = float(total) if total else float(
        (budget.total_amount or 0) or
        ((budget.hospital_material or 0) + (budget.anesthetist or 0) +
         (budget.surgical_team or 0) + (budget.other_costs or 0))
    )
    surgery_value = getattr(budget, "surgery_value", None)
    if surgery_value and float(surgery_value) > 0:
        total_display = float(surgery_value)

    total_tbl = Table(
        [[Paragraph("VALOR TOTAL", S["TotalLabel"]),
          Paragraph(_fmt_brl(total_display), S["TotalVal"])]],
        colWidths=[content_w - 55 * mm, 55 * mm],
    )
    total_tbl.setStyle(TableStyle([
        ("BACKGROUND",    (0, 0), (-1, -1), SUCCESS_BG),
        ("BOX",           (0, 0), (-1, -1), 1.2, SUCCESS),
        ("LEFTPADDING",   (0, 0), (-1, -1), 10),
        ("RIGHTPADDING",  (0, 0), (-1, -1), 10),
        ("TOPPADDING",    (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
        ("VALIGN",        (0, 0), (-1, -1), "MIDDLE"),
    ]))
    story.append(total_tbl)
    story.append(Spacer(1, 10))

    # ── FORMA DE PAGAMENTO ─────────────────────────────────────────────────
    payment_terms = getattr(budget, "payment_terms", None) or "A combinar"
    pay_label_style = ParagraphStyle("PayLabel", fontSize=11, textColor=INK,
                                     fontName="Helvetica-Bold", leading=14, spaceBefore=4, spaceAfter=4)
    pay_val_style = ParagraphStyle("PayVal", fontSize=10, textColor=TEXT_DARK, leading=13, spaceAfter=6)
    story.append(Paragraph("Forma de Pagamento", pay_label_style))
    story.append(Paragraph(payment_terms, pay_val_style))

    # ── OBSERVAÇÕES ────────────────────────────────────────────────────────
    observations = getattr(budget, "observations", None) or ""
    if observations and observations.strip():
        obs_label_style = ParagraphStyle("ObsLabel", fontSize=11, textColor=INK,
                                         fontName="Helvetica-Bold", leading=14, spaceBefore=4, spaceAfter=4)
        obs_val_style = ParagraphStyle("ObsVal", fontSize=10, textColor=TEXT_MED, leading=13, spaceAfter=6)
        story.append(Paragraph("Observação", obs_label_style))
        story.append(Paragraph(observations, obs_val_style))

    # ── VALIDADE ───────────────────────────────────────────────────────────
    validity = getattr(budget, "validity_days", 10) or 10
    validity_style = ParagraphStyle("Validity", fontSize=8.5, textColor=TEXT_SOFT,
                                    alignment=TA_CENTER, leading=11, spaceBefore=10)
    story.append(Spacer(1, 6))
    story.append(HRFlowable(width=content_w, thickness=0.4, color=BORDER, spaceAfter=4))
    story.append(Paragraph(
        f"Proposta válida por {validity} dias úteis · Emitido em {now_str} · doc.flow",
        validity_style,
    ))

    return story


# ─── Build Principal (Layout 1: Impressão A4) ─────────────────────────────────
def build_proposal_pdf(budget, selected_option=None, layout_pdf_path: Optional[str] = None) -> bytes:
    """
    PDF A4 retrato para impressão.
    - Duas imagens do médico grandes no topo (header + logo), uma abaixo da outra
    - Conteúdo textual do orçamento abaixo
    """
    buffer = BytesIO()
    S = _styles()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=MARGIN_H,
        leftMargin=MARGIN_H,
        topMargin=MARGIN_V,
        bottomMargin=MARGIN_V,
    )

    story = []

    # ── IMAGENS DO MÉDICO (grandes, empilhadas verticalmente) ──────────────
    doctor_obj = getattr(budget, "doctor", None)
    header_img_path = getattr(doctor_obj, "header_image_path", None) if doctor_obj else None
    logo_img_path   = getattr(doctor_obj, "logo_image_path",   None) if doctor_obj else None

    has_header = header_img_path and os.path.exists(header_img_path)
    has_logo   = logo_img_path   and os.path.exists(logo_img_path)

    # Imagem 1 (header) - grande, largura total
    if has_header:
        img1 = RLImage(header_img_path, width=CONTENT_W, height=80 * mm, kind='proportional')
        story.append(img1)
        story.append(Spacer(1, 4))

    # Imagem 2 (logo) - grande, largura total, abaixo da primeira
    if has_logo:
        img2 = RLImage(logo_img_path, width=CONTENT_W, height=80 * mm, kind='proportional')
        story.append(img2)
        story.append(Spacer(1, 8))

    # ── CONTEÚDO DO ORÇAMENTO ──────────────────────────────────────────────
    story.extend(_build_budget_content(budget, selected_option, CONTENT_W))

    doc.build(story)
    return buffer.getvalue()



# ─── Merge com layout (capa) ───────────────────────────────────────────────────
def merge_with_layout(layout_pdf_path: str, proposal_bytes: bytes) -> bytes:
    """
    Mescla capa (layout) com proposta.
    Normaliza TODAS as páginas para A4 retrato, centralizando o conteúdo.
    Garante que as imagens da capa sejam exibidas na largura total do conteúdo.
    """
    try:
        from pypdf import PdfWriter, PdfReader, Transformation
    except ImportError:
        return proposal_bytes

    TARGET_W = float(PAGE_W)
    TARGET_H = float(PAGE_H)

    def _normalize_page(page):
        mb = page.mediabox
        src_w = float(mb.width)
        src_h = float(mb.height)
        if abs(src_w - TARGET_W) < 2 and abs(src_h - TARGET_H) < 2:
            return page
        scale = min(TARGET_W / src_w, TARGET_H / src_h)
        new_w = src_w * scale
        new_h = src_h * scale
        tx = (TARGET_W - new_w) / 2
        ty = (TARGET_H - new_h) / 2
        page.add_transformation(Transformation().scale(scale, scale).translate(tx, ty))
        page.mediabox.lower_left  = (0, 0)
        page.mediabox.upper_right = (TARGET_W, TARGET_H)
        return page

    writer = PdfWriter()
    with open(layout_pdf_path, "rb") as f:
        for page in PdfReader(f).pages:
            writer.add_page(_normalize_page(page))
    for page in PdfReader(BytesIO(proposal_bytes)).pages:
        writer.add_page(page)

    output = BytesIO()
    writer.write(output)
    return output.getvalue()


# ─── Alias backward-compatível ────────────────────────────────────────────────
def generate_budget_pdf(budget) -> BytesIO:
    """Alias backward-compatível — retorna BytesIO para o endpoint /{id}/pdf existente."""
    pdf_bytes = build_proposal_pdf(budget, selected_option=None)
    buf = BytesIO(pdf_bytes)
    buf.seek(0)
    return buf


# ─── PDF Social (formato slides para WhatsApp/Instagram) ──────────────────────
SOCIAL_SIZE = (1080 * 72 / 96, 1080 * 72 / 96)  # ~810pt quadrado

def build_social_pdf(budget, selected_option=None) -> bytes:
    """
    PDF em formato de slides (quadrado 1080x1080):
    - Slide 1: imagem do médico (header) em formato grande
    - Slide 2: imagem do médico (logo)   em formato grande
    - Slide 3: conteúdo textual do orçamento
    Se não houver imagens, gera apenas o slide de conteúdo.
    """
    try:
        from pypdf import PdfWriter, PdfReader
    except ImportError:
        PdfWriter = None

    page_w, page_h = SOCIAL_SIZE
    margin = 20 * mm
    cw = page_w - 2 * margin

    doctor_obj = getattr(budget, "doctor", None)
    header_img_path = getattr(doctor_obj, "header_image_path", None) if doctor_obj else None
    logo_img_path   = getattr(doctor_obj, "logo_image_path",   None) if doctor_obj else None

    has_header = header_img_path and os.path.exists(header_img_path)
    has_logo   = logo_img_path   and os.path.exists(logo_img_path)

    slide_pdfs = []

    # ── Slide de Imagem (helper) ───────────────────────────────────────────
    def _image_slide(img_path: str) -> bytes:
        buf = BytesIO()
        doc_slide = SimpleDocTemplate(
            buf, pagesize=SOCIAL_SIZE,
            rightMargin=0, leftMargin=0, topMargin=0, bottomMargin=0,
        )
        img = RLImage(img_path, width=page_w, height=page_h, kind='proportional')
        # Centralizar verticalmente usando tabela
        container = Table([[img]], colWidths=[page_w], rowHeights=[page_h])
        container.setStyle(TableStyle([
            ("ALIGN",   (0, 0), (-1, -1), "CENTER"),
            ("VALIGN",  (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING",  (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING",   (0, 0), (-1, -1), 0),
            ("BOTTOMPADDING",(0, 0), (-1, -1), 0),
        ]))
        doc_slide.build([container])
        return buf.getvalue()

    # Slide 1: header image
    if has_header:
        slide_pdfs.append(_image_slide(header_img_path))

    # Slide 2: logo image
    if has_logo:
        slide_pdfs.append(_image_slide(logo_img_path))

    # ── Slide 3: conteúdo textual ──────────────────────────────────────────
    content_buf = BytesIO()
    content_doc = SimpleDocTemplate(
        content_buf, pagesize=SOCIAL_SIZE,
        rightMargin=margin, leftMargin=margin,
        topMargin=margin, bottomMargin=margin,
    )
    content_story = _build_budget_content(budget, selected_option, cw)
    content_doc.build(content_story)
    slide_pdfs.append(content_buf.getvalue())

    # ── Merge todos os slides em um PDF ────────────────────────────────────
    if PdfWriter and len(slide_pdfs) > 1:
        writer = PdfWriter()
        for pdf_bytes in slide_pdfs:
            reader = PdfReader(BytesIO(pdf_bytes))
            for page in reader.pages:
                writer.add_page(page)
        output = BytesIO()
        writer.write(output)
        return output.getvalue()
    elif slide_pdfs:
        return slide_pdfs[-1]  # fallback: apenas conteúdo
    else:
        return b""

