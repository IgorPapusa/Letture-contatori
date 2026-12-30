# Letture contatori – integrazione Home Assistant

Registra le letture di gas e acqua, calcola consumo, giorni trascorsi e medie, e salva tutto in JSON ed Excel.

**Versione 1.0.0**

## Cosa fa

- Salva ogni lettura in `letture.json` e rigenera `Letture Contatori.xlsx` nella cartella `Letture Contatori ` dei media.
- Calcola il consumo rispetto all'ultima lettura, i giorni trascorsi, la media giornaliera e la media su 30 giorni.
- Non accetta una lettura più bassa dell'ultima.
- Mostra i valori in una card dedicata.

## Installazione

1. In HACS scegli **Integrazione** (non Plancia) e aggiungi il repository, poi installa.
2. In `configuration.yaml` aggiungi:

   ```yaml
   letture_contatori:
   ```

   Se la cartella dei media non è `/media`, indicala così:

   ```yaml
   letture_contatori:
     media_path: /percorso/media
   ```

3. Riavvia Home Assistant.
4. In Impostazioni → Dashboard → Risorse aggiungi:
   - URL: `/letture_contatori/letture-card.js`
   - Tipo: Modulo JavaScript
5. Aggiungi la card alla dashboard:

   ```yaml
   type: custom:letture-card
   ```

## Uso

Scrivi la nuova lettura nella card e premi **Salva**. In alternativa, puoi usare il servizio `letture_contatori.salva_lettura` con `tipo` (Gas o Acqua) e `valore`.

## File generati

- `letture.json`: storico completo, fonte dei dati.
- `Letture Contatori.xlsx`: un foglio per contatore, con Data, Ora, Lettura, Consumo, Giorni, Media giornaliera e Media su 30 giorni.

## Requisiti

Home Assistant 2024.6 o successivo. La libreria `openpyxl` viene installata automaticamente.
