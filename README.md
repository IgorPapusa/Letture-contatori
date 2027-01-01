# Letture contatori – integrazione Home Assistant

Registra le letture di gas e acqua, calcola consumo, giorni trascorsi e medie, e salva tutto in JSON ed Excel.

**Versione 1.7.0**

## Cosa fa

- Salva ogni lettura in `/config/letture_contatori/letture.json` e rigenera `letture_contatori.xlsx` nella stessa cartella. Il file Excel si scarica dal File editor.
- Calcola il consumo rispetto all'ultima lettura, i giorni trascorsi, la media giornaliera e la media su 30 giorni.
- Non accetta una lettura più bassa dell'ultima.
- Mostra la card con selettore Acqua/Gas (blu per l'acqua, arancione per il gas), statistiche e grafici.
- Terza scheda **Filtro**: tre colonne per le cartucce PP (6 mesi), GC (12 mesi) e CT (18 mesi), con data dell'ultimo cambio, scadenza calcolata automaticamente e avviso quando mancano 15 giorni o la scadenza è passata. Il pulsante **Cambiata oggi** registra il cambio.
- Fotocamera: scatta la foto del contatore, il numero viene letto con Tesseract (nel browser), controllato da te e salvato con la foto in `/config/letture_contatori/foto/`. (oggi, settimana, mese, anno), grafico per giorni, settimane, mesi o anni e ultime letture.

## Installazione

1. In HACS scegli **Integrazione** (non Plancia) e aggiungi il repository, poi installa.
2. In `configuration.yaml` aggiungi:

   ```yaml
   letture_contatori:
   ```

   Per collegare gli input_number esistenti, aggiungi `entities`:

   ```yaml
   letture_contatori:
     entities:
       Gas: input_number.lettura_contatore_gas
       Acqua: input_number.lettura_contatore_acqua
   ```

   Ogni lettura salvata aggiorna anche l'input_number corrispondente, e ogni modifica a mano di un input_number salva la lettura.

3. Riavvia Home Assistant.
4. Aggiungi la card alla dashboard. Non serve aggiungere risorse: la card si carica da sola.

   ```yaml
   type: custom:letture-card
   ```

## Importare letture storiche

Il servizio `letture_contatori.importa_letture` aggiunge letture passate (per esempio quelle del portale del distributore). Le date già presenti non vengono modificate, e lo storico viene ordinato e ricalcolato. Esempio da Strumenti per sviluppatori → Azioni, in modalità YAML:

```yaml
action: letture_contatori.importa_letture
data:
  tipo: Gas
  letture:
    - data: "2025-11-30"
      valore: 5458
    - data: "2025-12-30"
      valore: 5561
```

## Esportare l'Excel

Il pulsante **📊 Excel** in alto nella card scarica il file `letture_contatori.xlsx`.

## Filtri WaterDrop

Nella scheda **Filtro WaterDrop** la colonna di sinistra mostra il contatore usato per ultimo, con i pulsanti Salva e Foto, e la colonna di destra le cartucce. La scheda **Filtro WaterDrop** mostra le cartucce PP (6 mesi), GC (12 mesi) e CT (18 mesi). Ogni colonna ha la foto della cartuccia in trasparenza, la data dell'ultimo cambio, la scadenza calcolata e lo storico dei cambi precedenti.

Le foto devono trovarsi in `/config/www/foto-pkg/` con i nomi `waterdrop-PP.png`, `waterdrop-GC.png` e `waterdrop-CT.png`.

## Uso

Scrivi la nuova lettura nella card e premi **Salva**. In alternativa, puoi usare il servizio `letture_contatori.salva_lettura` con `tipo` (Gas o Acqua) e `valore`.

## File generati

- `letture.json`: storico completo, fonte dei dati.
- `letture_contatori.xlsx`: un foglio per contatore, con Data, Ora, Lettura, Consumo, Giorni, Media giornaliera e Media su 30 giorni.

## Cambio contatore

Quando sostituisci un contatore, usa il pulsante **Cambio contatore** nella scheda Gas o Acqua e inserisci la lettura di partenza del nuovo contatore (di solito 0). Le statistiche e i consumi restano continui: il primo consumo del nuovo contatore è calcolato dall'ultima lettura del vecchio. Il servizio è `letture_contatori.cambia_contatore`.

## Requisiti

Home Assistant 2024.6 o successivo. Ad ogni nuova versione la card si aggiorna da sola dopo il riavvio. La libreria `openpyxl` viene installata automaticamente.
