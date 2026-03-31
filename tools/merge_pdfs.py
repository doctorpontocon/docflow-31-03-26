#!/usr/bin/env python
"""Merge PDFs into a single file.

Usage:
  python tools/merge_pdfs.py -o saida.pdf entrada1.pdf entrada2.pdf [...]

Requires:
  pypdf (already listed in backend/requirements.txt)
"""

from __future__ import annotations

import argparse
from pathlib import Path


def merge_pdfs(inputs: list[Path], output: Path) -> None:
    try:
        from pypdf import PdfReader, PdfWriter
    except Exception as exc:  # pragma: no cover
        raise SystemExit(
            "Dependência ausente: pypdf. Instale com `pip install pypdf` "
            "ou `pip install -r backend/requirements.txt`.\n"
            f"Detalhe: {exc}"
        )

    writer = PdfWriter()

    for pdf_path in inputs:
        if not pdf_path.exists():
            raise SystemExit(f"Arquivo não encontrado: {pdf_path}")
        if pdf_path.suffix.lower() != ".pdf":
            raise SystemExit(f"Não é PDF: {pdf_path}")

        reader = PdfReader(str(pdf_path))
        for page in reader.pages:
            writer.add_page(page)

    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("wb") as f:
        writer.write(f)


def main() -> None:
    parser = argparse.ArgumentParser(description="Une múltiplos PDFs em um único arquivo.")
    parser.add_argument(
        "inputs",
        nargs="+",
        type=Path,
        help="Caminhos dos PDFs de entrada (na ordem desejada).",
    )
    parser.add_argument(
        "-o",
        "--output",
        required=True,
        type=Path,
        help="Caminho do PDF de saída (ex.: merged.pdf).",
    )
    args = parser.parse_args()

    merge_pdfs(args.inputs, args.output)
    print(f"OK: gerado {args.output}")


if __name__ == "__main__":
    main()
