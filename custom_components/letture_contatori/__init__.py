"""Integrazione Letture contatori v1.7.0: salva letture di gas e acqua in JSON ed Excel."""
import base64
import json
import logging
import re
from datetime import date
from http import HTTPStatus
from pathlib import Path

import voluptuous as vol

from aiohttp import web

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import HomeAssistantView, StaticPathConfig
from homeassistant.core import Event, HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_track_state_change_event
import homeassistant.helpers.config_validation as cv

from .letture_core import CARTELLA, TIPI, cambia_contatore, carica, importa, percorsi, salva_lettura

DOMAIN = "letture_contatori"
VERSION = "1.7.0"
CARD_URL = f"/{DOMAIN}/letture-card.js"
CARD_PATH = Path(__file__).parent / "www" / "letture-card.js"

_LOGGER = logging.getLogger(__name__)

FILTRI = ("PP", "GC", "CT")

CONFIG_SCHEMA = vol.Schema(
    {
        vol.Optional(DOMAIN): vol.Any(
            None,
            {
                vol.Optional("data_path", default="/config"): cv.string,
                vol.Optional("entities"): {
                    vol.Optional("Gas"): cv.entity_id,
                    vol.Optional("Acqua"): cv.entity_id,
                },
            },
        )
    },
    extra=vol.ALLOW_EXTRA,
)

SERVICE_SCHEMA = vol.Schema(
    {
        vol.Required("tipo"): vol.In(TIPI),
        vol.Required("valore"): vol.Coerce(float),
    }
)

IMPORT_SCHEMA = vol.Schema(
    {
        vol.Required("tipo"): vol.In(TIPI),
        vol.Required("letture"): [
            vol.Schema(
                {
                    vol.Required("data"): cv.string,
                    vol.Required("valore"): vol.Coerce(float),
                }
            )
        ],
    }
)

FILTRO_SCHEMA = vol.Schema(
    {
        vol.Required("cartuccia"): vol.In(FILTRI),
        vol.Optional("data"): cv.string,
    }
)


CAMBIO_SCHEMA = vol.Schema(
    {
        vol.Required("tipo"): vol.In(TIPI),
        vol.Required("valore"): vol.All(vol.Coerce(float), vol.Range(min=0)),
    }
)


def _file_filtri(base: str) -> Path:
    cartella = Path(base) / CARTELLA
    cartella.mkdir(parents=True, exist_ok=True)
    return cartella / "filtri.json"


def _leggi_filtri(base: str) -> dict:
    """Restituisce, per ogni cartuccia, la lista delle date di cambio (dalla più vecchia)."""
    f = _file_filtri(base)
    dati = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
    risultato = {}
    for c in FILTRI:
        v = dati.get(c)
        if v is None:
            risultato[c] = []
        elif isinstance(v, str):  # formato vecchio: una sola data
            risultato[c] = [v]
        else:
            risultato[c] = list(v)
    return risultato


def _scrivi_filtro(base: str, cartuccia: str, data_iso: str, correggi: bool = False) -> None:
    """Aggiunge un cambio alla storia, oppure corregge l'ultimo cambio se correggi=True."""
    f = _file_filtri(base)
    dati = _leggi_filtri(base)
    lista = dati[cartuccia]
    if correggi and lista:
        lista[-1] = data_iso
    else:
        lista.append(data_iso)
    lista.sort()
    f.write_text(json.dumps(dati, ensure_ascii=False, indent=2), encoding="utf-8")


class ExcelView(HomeAssistantView):
    """Scarica il file Excel delle letture."""

    url = "/api/letture_contatori/excel"
    name = "api:letture_contatori:excel"
    requires_auth = True

    def __init__(self, base: str) -> None:
        self.base = base

    async def get(self, request):
        xlsx = Path(self.base) / CARTELLA / "letture_contatori.xlsx"
        if not xlsx.exists():
            return self.json_message("Nessun file Excel ancora", HTTPStatus.NOT_FOUND)
        return web.FileResponse(
            xlsx,
            headers={"Content-Disposition": 'attachment; filename="letture_contatori.xlsx"'},
        )


class FiltriView(HomeAssistantView):
    """Restituisce le date dell'ultimo cambio di ogni cartuccia."""

    url = "/api/letture_contatori/filtri"
    name = "api:letture_contatori:filtri"
    requires_auth = True

    def __init__(self, base: str) -> None:
        self.base = base

    async def get(self, request):
        hass = request.app["hass"]
        dati = await hass.async_add_executor_job(_leggi_filtri, self.base)
        return self.json(dati)


class StoricoView(HomeAssistantView):
    """Restituisce lo storico completo delle letture, per il grafico della card."""

    url = "/api/letture_contatori/storico"
    name = "api:letture_contatori:storico"
    requires_auth = True

    def __init__(self, base: str) -> None:
        self.base = base

    async def get(self, request):
        hass = request.app["hass"]
        json_file, _ = percorsi(self.base)
        dati = await hass.async_add_executor_job(carica, json_file)
        return self.json(dati)


class FotoView(HomeAssistantView):
    """Riceve la foto del contatore e la salva in data_path/letture_contatori/foto."""

    url = "/api/letture_contatori/foto"
    name = "api:letture_contatori:foto"
    requires_auth = True

    def __init__(self, base: str) -> None:
        self.base = base

    async def post(self, request):
        hass = request.app["hass"]
        body = await request.json()
        nome = str(body.get("nome", ""))
        immagine = str(body.get("immagine", ""))
        if not re.fullmatch(r"[0-9A-Za-z_\-]+\.jpg", nome) or "," not in immagine:
            return self.json_message("Dati foto non validi", HTTPStatus.BAD_REQUEST)
        dati = base64.b64decode(immagine.split(",", 1)[1])
        cartella = Path(self.base) / CARTELLA / "foto"

        def _scrivi() -> None:
            cartella.mkdir(parents=True, exist_ok=True)
            (cartella / nome).write_bytes(dati)

        await hass.async_add_executor_job(_scrivi)
        _LOGGER.info("Foto salvata: %s", cartella / nome)
        return self.json({"ok": True, "file": nome})


def _attributi(tipo: str, record: dict) -> dict:
    return {
        "unita": "m³",
        "friendly_name": f"Contatore {tipo.lower()}",
        "data": record.get("data"),
        "consumo": record.get("consumo"),
        "giorni": record.get("giorni"),
        "media_giornaliera": record.get("media_giornaliera"),
        "media_30": record.get("media_30"),
        "raw": record.get("raw", record.get("valore")),
    }


def _imposta_stato(hass: HomeAssistant, tipo: str, record: dict) -> None:
    hass.states.async_set(
        f"sensor.letture_{tipo.lower()}",
        record["valore"],
        _attributi(tipo, record),
    )


def _ultimo_valore(hass: HomeAssistant, tipo: str) -> float | None:
    sens = hass.states.get(f"sensor.letture_{tipo.lower()}")
    if sens is None:
        return None
    raw = sens.attributes.get("raw")
    if raw is not None:
        return float(raw)
    try:
        return float(sens.state)
    except ValueError:
        return None


def _avvio(base: str) -> dict:
    json_file, _ = percorsi(base)
    return carica(json_file)


async def _registra(hass: HomeAssistant, base: str, entities: dict, tipo: str, valore: float) -> dict:
    """Salva la lettura nei file, aggiorna il sensore e l'input_number collegato."""
    record = await hass.async_add_executor_job(salva_lettura, base, tipo, valore)
    _imposta_stato(hass, tipo, record)
    entity = entities.get(tipo)
    if entity:
        await hass.services.async_call(
            "input_number", "set_value",
            {"entity_id": entity, "value": valore},
            blocking=True,
        )
    _LOGGER.info("Lettura %s salvata: %s. File aggiornati in %s", tipo, valore, Path(base) / CARTELLA)
    return record


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Registra servizio, card, stati iniziali e ascolto degli input_number."""
    conf = config.get(DOMAIN) or {}
    base = conf.get("data_path", "/config")
    entities = conf.get("entities") or {}
    hass.data[DOMAIN] = {"base": base, "entities": entities}

    await hass.http.async_register_static_paths(
        [StaticPathConfig(CARD_URL, str(CARD_PATH), False)]
    )
    hass.http.register_view(StoricoView(base))
    hass.http.register_view(FotoView(base))
    hass.http.register_view(FiltriView(base))
    hass.http.register_view(ExcelView(base))
    # Carica la card automaticamente in ogni dashboard, senza risorse da aggiungere a mano.
    add_extra_js_url(hass, f"{CARD_URL}?v={VERSION}")

    dati = await hass.async_add_executor_job(_avvio, base)
    for tipo in TIPI:
        storico = dati.get(tipo, [])
        if storico:
            _imposta_stato(hass, tipo, storico[-1])
        else:
            hass.states.async_set(
                f"sensor.letture_{tipo.lower()}",
                "unknown",
                {"unita": "m³", "friendly_name": f"Contatore {tipo.lower()}"},
            )

    async def _salva(call: ServiceCall) -> None:
        try:
            await _registra(hass, base, entities, call.data["tipo"], call.data["valore"])
        except ValueError as err:
            raise HomeAssistantError(str(err)) from err

    hass.services.async_register(DOMAIN, "salva_lettura", _salva, schema=SERVICE_SCHEMA)

    async def _cambia_filtro(call: ServiceCall) -> None:
        cartuccia = call.data["cartuccia"]
        data_iso = call.data.get("data") or date.today().isoformat()
        try:
            date.fromisoformat(data_iso)
        except ValueError as err:
            raise HomeAssistantError(f"Data non valida: {data_iso}") from err
        await hass.async_add_executor_job(_scrivi_filtro, base, cartuccia, data_iso)
        _LOGGER.info("Cartuccia %s cambiata il %s", cartuccia, data_iso)

    hass.services.async_register(DOMAIN, "cambia_filtro", _cambia_filtro, schema=FILTRO_SCHEMA)

    async def _correggi_filtro(call: ServiceCall) -> None:
        cartuccia = call.data["cartuccia"]
        data_iso = call.data.get("data") or date.today().isoformat()
        try:
            date.fromisoformat(data_iso)
        except ValueError as err:
            raise HomeAssistantError(f"Data non valida: {data_iso}") from err
        await hass.async_add_executor_job(_scrivi_filtro, base, cartuccia, data_iso, True)
        _LOGGER.info("Ultimo cambio di %s corretto a %s", cartuccia, data_iso)

    hass.services.async_register(DOMAIN, "correggi_filtro", _correggi_filtro, schema=FILTRO_SCHEMA)

    async def _cambio_contatore(call: ServiceCall) -> None:
        tipo = call.data["tipo"]
        valore = call.data["valore"]
        try:
            ultimo = await hass.async_add_executor_job(cambia_contatore, base, tipo, valore)
        except ValueError as err:
            raise HomeAssistantError(str(err)) from err
        _imposta_stato(hass, tipo, {"valore": ultimo, "raw": valore})
        entity = entities.get(tipo)
        if entity:
            await hass.services.async_call(
                "input_number", "set_value",
                {"entity_id": entity, "value": valore},
                blocking=True,
            )
        _LOGGER.info("Contatore %s sostituito: ripartenza da %s (ultima lettura continua %s)", tipo, valore, ultimo)

    hass.services.async_register(DOMAIN, "cambia_contatore", _cambio_contatore, schema=CAMBIO_SCHEMA)

    async def _importa_letture(call: ServiceCall) -> None:
        tipo = call.data["tipo"]
        letture = [(x["data"], x["valore"]) for x in call.data["letture"]]
        try:
            aggiunte, ultimo = await hass.async_add_executor_job(importa, base, tipo, letture)
        except ValueError as err:
            raise HomeAssistantError(str(err)) from err
        _imposta_stato(hass, tipo, ultimo)
        _LOGGER.info("Importate %s letture di %s in %s", aggiunte, tipo, Path(base) / CARTELLA)

    hass.services.async_register(DOMAIN, "importa_letture", _importa_letture, schema=IMPORT_SCHEMA)

    # Ogni modifica a mano dell'input_number salva la lettura, anche senza passare dalla card.
    entita_tipo = {ent: tipo for tipo, ent in entities.items()}

    async def _cambio_input(event: Event) -> None:
        nuovo = event.data.get("new_state")
        if nuovo is None:
            return
        tipo = entita_tipo[event.data["entity_id"]]
        try:
            valore = float(nuovo.state)
        except ValueError:
            return
        # Se il valore coincide già con l'ultima lettura salvata, non c'è nulla da fare
        # (succede quando è il servizio stesso ad aggiornare l'input_number).
        if _ultimo_valore(hass, tipo) == valore:
            return
        try:
            await _registra(hass, base, entities, tipo, valore)
        except ValueError as err:
            _LOGGER.warning("Lettura %s non salvata: %s", tipo, err)
            ultimo = _ultimo_valore(hass, tipo)
            if ultimo is not None:
                await hass.services.async_call(
                    "input_number", "set_value",
                    {"entity_id": entities[tipo], "value": ultimo},
                    blocking=True,
                )

    if entita_tipo:
        async_track_state_change_event(hass, list(entita_tipo), _cambio_input)

    _LOGGER.info("Letture contatori v%s avviata", VERSION)
    return True
