"""Integrazione Letture contatori v1.0.6: salva letture di gas e acqua in JSON ed Excel."""
import logging
from pathlib import Path

import voluptuous as vol

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError
import homeassistant.helpers.config_validation as cv

from .letture_core import CARTELLA, TIPI, carica, percorsi, salva_lettura

DOMAIN = "letture_contatori"
VERSION = "1.0.6"
CARD_URL = f"/{DOMAIN}/letture-card.js"
CARD_PATH = Path(__file__).parent / "www" / "letture-card.js"

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = vol.Schema(
    {
        vol.Optional(DOMAIN): vol.Any(
            None,
            {
                vol.Optional("media_path", default="/media"): cv.string,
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


def _attributi(tipo: str, record: dict) -> dict:
    return {
        "unita": "m³",
        "friendly_name": f"Contatore {tipo.lower()}",
        "data": record.get("data"),
        "consumo": record.get("consumo"),
        "giorni": record.get("giorni"),
        "media_giornaliera": record.get("media_giornaliera"),
        "media_30": record.get("media_30"),
    }


def _imposta_stato(hass: HomeAssistant, tipo: str, record: dict) -> None:
    hass.states.async_set(
        f"sensor.letture_{tipo.lower()}",
        record["valore"],
        _attributi(tipo, record),
    )


def _avvio(media: str) -> dict:
    json_file, _ = percorsi(media)
    return carica(json_file)


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Registra servizio, card e stati iniziali."""
    conf = config.get(DOMAIN) or {}
    media = conf.get("media_path", "/media")
    entities = conf.get("entities") or {}
    hass.data[DOMAIN] = {"media": media, "entities": entities}

    await hass.http.async_register_static_paths(
        [StaticPathConfig(CARD_URL, str(CARD_PATH), False)]
    )
    # Carica la card automaticamente in ogni dashboard, senza risorse da aggiungere a mano.
    # Il parametro ?v= cambia a ogni versione, così il browser non usa la copia vecchia.
    add_extra_js_url(hass, f"{CARD_URL}?v={VERSION}")

    dati = await hass.async_add_executor_job(_avvio, media)
    for tipo in TIPI:
        storico = dati.get(tipo, [])
        if storico:
            _imposta_stato(hass, tipo, storico[-1])
        else:
            # Nessuna lettura ancora: il sensore esiste comunque, così la card lo trova.
            hass.states.async_set(
                f"sensor.letture_{tipo.lower()}",
                "unknown",
                {"unita": "m³", "friendly_name": f"Contatore {tipo.lower()}"},
            )

    async def _salva(call: ServiceCall) -> None:
        tipo = call.data["tipo"]
        valore = call.data["valore"]
        try:
            record = await hass.async_add_executor_job(salva_lettura, media, tipo, valore)
        except ValueError as err:
            raise HomeAssistantError(str(err)) from err
        _imposta_stato(hass, tipo, record)
        # Aggiorna anche l'input_number collegato a questo contatore, se configurato
        entity = entities.get(tipo)
        if entity:
            await hass.services.async_call(
                "input_number", "set_value",
                {"entity_id": entity, "value": valore},
                blocking=True,
            )
        _LOGGER.info(
            "Lettura %s salvata: %s. File aggiornati in %s",
            tipo, valore, Path(media) / CARTELLA,
        )

    hass.services.async_register(DOMAIN, "salva_lettura", _salva, schema=SERVICE_SCHEMA)
    _LOGGER.info("Letture contatori v%s avviata", VERSION)
    return True
