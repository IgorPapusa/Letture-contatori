"""Letture contatori: salva ogni lettura in JSON e rigenera il file Excel.

Il JSON è la fonte dei dati; l'Excel viene ricostruito da zero ad ogni salvataggio.
"""
import json
from datetime import date, datetime
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font

# Cartella dei dati dentro /config, come la card fatture
CARTELLA = "letture_contatori"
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
    """Restituisce (file JSON, file Excel) dentro la cartella dei dati."""
    cartella = Path(base) / CARTELLA
    cartella.mkdir(parents=True, exist_ok=True)
    return cartella / "letture.json", cartella / "letture_contatori.xlsx"


def carica(json_file):
    if json_file.exists():
        return json.loads(json_file.read_text(encoding="utf-8"))
    return {tipo: [] for tipo in TIPI}


def ricalcola(storico):
    """Ricalcola consumo, giorni e medie di ogni lettura rispetto alla precedente."""
    for i, r in enumerate(storico):
        for k in ("consumo", "giorni", "media_giornaliera", "media_30"):
            r.pop(k, None)
        if i == 0:
            continue
        prec = storico[i - 1]
        giorni = (datetime.fromisoformat(r["data"]) - datetime.fromisoformat(prec["data"])).total_seconds() / 86400
        consumo = round(r["valore"] - prec["valore"], 3)
        r["consumo"] = consumo
        r["giorni"] = round(giorni, 2)
        # la media giornaliera ha senso solo su almeno un giorno intero
        if giorni >= 1:
            media_giorno = consumo / giorni
            r["media_giornaliera"] = round(media_giorno, 3)
            r["media_30"] = round(media_giorno * 30, 3)


def salva_lettura(base, tipo, valore, quando=None):
    """Aggiunge una lettura, ricalcola le medie, poi aggiorna JSON ed Excel."""
    if tipo not in TIPI:
        raise ValueError("Tipo non valido: usa Gas o Acqua")
    quando = quando or datetime.now()
    json_file, xlsx_file = percorsi(base)
    dati = carica(json_file)
    storico = dati.setdefault(tipo, [])
    off = dati.get("offset", {}).get(tipo, 0)
    virtuale = round(valore + off, 3)

    if storico and virtuale < storico[-1]["valore"]:
        minimo = round(storico[-1]["valore"] - off, 3)
        raise ValueError(f"La lettura non può essere più bassa di {minimo}")

    storico.append({"data": quando.isoformat(timespec="minutes"), "valore": virtuale, "raw": valore})
    ricalcola(storico)
    json_file.write_text(json.dumps(dati, ensure_ascii=False, indent=2), encoding="utf-8")
    scrivi_excel(xlsx_file, dati)
    return storico[-1]


def cambia_contatore(base, tipo, start, quando=None):
    """Registra la sostituzione del contatore: le letture successive ripartono da start,
    ma il valore continuo (usato per consumi e statistiche) non cambia.

    Restituisce l'ultima lettura continua, cioè il valore al momento della sostituzione.
    """
    if tipo not in TIPI:
        raise ValueError("Tipo non valido: usa Gas o Acqua")
    if start < 0:
        raise ValueError("La lettura di partenza non può essere negativa")
    quando = quando or datetime.now()
    json_file, xlsx_file = percorsi(base)
    dati = carica(json_file)
    storico = dati.setdefault(tipo, [])
    ultimo = storico[-1]["valore"] if storico else 0.0
    dati.setdefault("offset", {})[tipo] = round(ultimo - start, 3)
    dati.setdefault("cambi", {}).setdefault(tipo, []).append(
        {"data": quando.isoformat(timespec="minutes"), "start": start, "ultimo": ultimo}
    )
    json_file.write_text(json.dumps(dati, ensure_ascii=False, indent=2), encoding="utf-8")
    scrivi_excel(xlsx_file, dati)
    return ultimo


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


def importa(base, tipo, letture):
    """Aggiunge letture storiche (data 'AAAA-MM-GG', valore). Le date già presenti non vengono toccate.

    Restituisce (numero di letture aggiunte, ultima lettura dello storico).
    """
    if tipo not in TIPI:
        raise ValueError("Tipo non valido: usa Gas o Acqua")
    json_file, xlsx_file = percorsi(base)
    dati = carica(json_file)
    storico = dati.setdefault(tipo, [])

    esistenti = {r["data"][:10] for r in storico}
    aggiunte = 0
    for data_iso, valore in letture:
        try:
            date.fromisoformat(data_iso)
        except ValueError as err:
            raise ValueError(f"Data non valida: {data_iso}") from err
        if data_iso in esistenti:
            continue
        storico.append({"data": f"{data_iso}T12:00", "valore": float(valore)})
        esistenti.add(data_iso)
        aggiunte += 1

    storico.sort(key=lambda r: r["data"])
    # controllo: il contatore non torna indietro
    for prec, att in zip(storico, storico[1:]):
        if att["valore"] < prec["valore"]:
            raise ValueError(
                f"Lettura {att['valore']} del {att['data'][:10]} più bassa di {prec['valore']} del {prec['data'][:10]}"
            )

    ricalcola(storico)
    json_file.write_text(json.dumps(dati, ensure_ascii=False, indent=2), encoding="utf-8")
    scrivi_excel(xlsx_file, dati)
    return aggiunte, storico[-1]
