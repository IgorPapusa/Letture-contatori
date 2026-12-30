"""Letture contatori: salva ogni lettura in JSON e rigenera il file Excel.

Il JSON è la fonte dei dati; l'Excel viene ricostruito da zero ad ogni salvataggio.
"""
import json
from datetime import datetime
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font

# Nome esatto della cartella nei media, con lo spazio finale
CARTELLA = "Letture Contatori "
TIPI = ("Gas", "Acqua")
COLONNE = [
    "Data",
    "Ora",
    "Lettura (m³)",
    "Consumo dall'ultima lettura (m³)",
    "Giorni trascorsi",
    "Media giornaliera (m³/giorno)",
    "Media su 30 giorni (m³)",
]


def percorsi(base):
    """Restituisce (file JSON, file Excel) dentro la cartella dei media."""
    cartella = Path(base) / CARTELLA
    cartella.mkdir(parents=True, exist_ok=True)
    return cartella / "letture.json", cartella / "Letture Contatori.xlsx"


def carica(json_file):
    if json_file.exists():
        return json.loads(json_file.read_text(encoding="utf-8"))
    return {tipo: [] for tipo in TIPI}


def salva_lettura(base, tipo, valore, quando=None):
    """Aggiunge una lettura, calcola consumo, giorni e medie, poi aggiorna JSON ed Excel."""
    if tipo not in TIPI:
        raise ValueError("Tipo non valido: usa Gas o Acqua")
    quando = quando or datetime.now()
    json_file, xlsx_file = percorsi(base)
    dati = carica(json_file)
    storico = dati.setdefault(tipo, [])

    if storico and valore < storico[-1]["valore"]:
        raise ValueError(f"La lettura non può essere più bassa di {storico[-1]['valore']}")

    record = {"data": quando.isoformat(timespec="minutes"), "valore": valore}
    if storico:
        precedente = storico[-1]
        giorni = (quando - datetime.fromisoformat(precedente["data"])).total_seconds() / 86400
        consumo = round(valore - precedente["valore"], 3)
        record["consumo"] = consumo
        record["giorni"] = round(giorni, 2)
        if giorni > 0:
            media_giorno = consumo / giorni
            record["media_giornaliera"] = round(media_giorno, 3)
            record["media_30"] = round(media_giorno * 30, 3)

    storico.append(record)
    json_file.write_text(json.dumps(dati, ensure_ascii=False, indent=2), encoding="utf-8")
    scrivi_excel(xlsx_file, dati)
    return record


def scrivi_excel(xlsx_file, dati):
    wb = Workbook()
    wb.remove(wb.active)
    for tipo in TIPI:
        ws = wb.create_sheet(tipo)
        ws.append(COLONNE)
        for cella in ws[1]:
            cella.font = Font(bold=True)
        for r in dati.get(tipo, []):
            dt = datetime.fromisoformat(r["data"])
            ws.append([
                dt.strftime("%d/%m/%Y"),
                dt.strftime("%H:%M"),
                r["valore"],
                r.get("consumo"),
                r.get("giorni"),
                r.get("media_giornaliera"),
                r.get("media_30"),
            ])
        for col, larghezza in zip("ABCDEFG", [12, 8, 14, 32, 16, 28, 24]):
            ws.column_dimensions[col].width = larghezza
    wb.save(xlsx_file)
