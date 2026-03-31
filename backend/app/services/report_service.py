from __future__ import annotations
from io import BytesIO
from typing import Iterable
import pandas as pd


def to_csv_bytes(rows: Iterable[dict]) -> bytes:
    df = pd.DataFrame(list(rows))
    return df.to_csv(index=False).encode("utf-8")


def to_excel_bytes(rows: Iterable[dict]) -> bytes:
    df = pd.DataFrame(list(rows))
    buf = BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        df.to_excel(writer, index=False, sheet_name="report")
    return buf.getvalue()
