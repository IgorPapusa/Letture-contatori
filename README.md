# Letture contatori – card Home Assistant

Card per leggere e salvare le letture di gas e acqua, da due entità `input_number`.

- Mostra la lettura attuale di ogni contatore.
- Salva una nuova lettura: non accetta valori più bassi di quello attuale.
- Mostra il consumo rispetto alla lettura precedente e le ultime 5 letture.

## Installazione

1. Con HACS: aggiungi questo repository come "Lovelace" personalizzato, poi installa la card.
   Oppure copia `letture-card.js` in `/config/www/` e aggiungi la risorsa in
   Impostazioni → Dashboard → Risorse, come modulo JavaScript (`/local/letture-card.js`).
2. Aggiungi la card alla dashboard:

   ```yaml
   type: custom:letture-card
   acqua: input_number.lettura_contatore_acqua
   gas: input_number.lettura_contatore_gas
   ```

## Requisiti

Le due entità `input_number` devono esistere in Home Assistant, con un valore massimo abbastanza alto
per il tuo contatore.

## Storico

Lo storico delle letture è salvato nel browser. Le letture vere restano nelle entità `input_number`.
