// Card Letture contatori v1.0.6: legge i sensori sensor.letture_gas e sensor.letture_acqua
// e salva le nuove letture tramite il servizio letture_contatori.salva_lettura.
const LETTURE_VERSION = '1.0.6';
// Valore mostrato e salvato: i tuoi input_number. Statistiche: i sensori creati dall'integrazione.
const CONTATORI_DEFAULT = [
  { tipo: 'Acqua', entity: 'input_number.lettura_contatore_acqua' },
  { tipo: 'Gas', entity: 'input_number.lettura_contatore_gas' },
];

class LettureCard extends HTMLElement {
  setConfig(config) {
    this._cfg = {
      titolo: config.titolo || 'Letture contatori',
      contatori: config.contatori || CONTATORI_DEFAULT,
    };
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this._built = false;
    this._firma = null;
    this._messaggio = null;
  }

  getCardSize() { return 3 + this._cfg.contatori.length * 4; }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) this._build();
    this._render();
  }

  _build() {
    this._built = true;
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; }
        ha-card { background: #0f2a4a; color: #fff; padding: 16px; border-radius: 16px; box-sizing: border-box; min-height: 100%; }
        h2 { margin: 0 0 14px; font-size: 16px; letter-spacing: .5px; color: #fb923c; text-transform: uppercase; }
        .blocco { border: 1.5px solid rgba(255,255,255,.15); border-radius: 14px; padding: 12px 14px; margin-bottom: 12px; background: rgba(0,0,0,.2); }
        .nome { font-weight: 700; font-size: 15px; }
        .val { font-size: 26px; font-weight: 800; margin: 4px 0 6px; }
        .val small { font-size: 14px; color: rgba(255,255,255,.6); margin-left: 4px; }
        .riga { display: flex; gap: 8px; margin-top: 10px; }
        input { flex: 1; min-width: 0; height: 36px; box-sizing: border-box; padding: 0 10px; border-radius: 12px; border: 1.5px solid rgba(255,255,255,.15); background: rgba(0,0,0,.25); color: #fff; font-size: 14px; }
        button { height: 36px; padding: 0 14px; border-radius: 12px; border: none; background: linear-gradient(135deg,#22c55e,#15803d); color: #fff; font-weight: 700; cursor: pointer; }
        button:disabled { opacity: .5; cursor: default; }
        .msg { font-size: 13px; min-height: 18px; margin-top: 8px; color: #4ade80; }
        .msg.err { color: #f87171; }
        .sub { font-size: 12px; color: rgba(255,255,255,.65); margin-top: 3px; }
        .versione { font-size: 11px; color: rgba(255,255,255,.4); text-align: right; margin-top: 4px; }
      </style>
      <ha-card>
        <h2 id="titolo"></h2>
        <div id="lista"></div>
        <div class="versione">v${LETTURE_VERSION}</div>
      </ha-card>`;
    this.shadowRoot.getElementById('lista').addEventListener('click', (e) => {
      const b = e.target.closest('[data-salva]');
      if (b) this._salva(Number(b.dataset.salva));
    });
  }

  _num(v) {
    return Number(String(v).replace(',', '.'));
  }

  _fmt(v) {
    return Number(v).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
  }

  _data(v) {
    return v ? new Date(v).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '';
  }

  _render() {
    const r = this.shadowRoot;
    r.getElementById('titolo').textContent = this._cfg.titolo;
    const firma = this._cfg.contatori
      .map((c) => { const s = this._hass.states[c.entity]; return s ? s.state + JSON.stringify(s.attributes) : 'x'; })
      .join('|') + JSON.stringify(this._messaggio);
    // rirender solo se cambia qualcosa: così non si cancella ciò che stai scrivendo
    if (firma === this._firma) return;
    this._firma = firma;

    r.getElementById('lista').innerHTML = this._cfg.contatori.map((c, i) => {
      const s = this._hass.states[c.entity];
      if (!s) {
        return `<div class="blocco"><div class="nome">${c.tipo}</div>
          <div class="sub">Entità ${c.entity} non trovata: controlla il nome in configurazione.</div></div>`;
      }
      const sens = this._hass.states[`sensor.letture_${c.tipo.toLowerCase()}`];
      const a = sens ? sens.attributes : {};
      const haValore = isFinite(Number(s.state));
      const valore = haValore ? `${this._fmt(s.state)}<small>m³</small>` : '<small>nessuna lettura</small>';
      const righe = [];
      if (a.consumo != null) righe.push(`Ultimo consumo: <b>${this._fmt(a.consumo)} m³</b> in ${this._fmt(a.giorni)} giorni`);
      if (a.media_giornaliera != null) righe.push(`Media giornaliera: <b>${this._fmt(a.media_giornaliera)} m³/giorno</b>`);
      if (a.media_30 != null) righe.push(`Media su 30 giorni: <b>${this._fmt(a.media_30)} m³</b>`);
      const dettagli = righe.map((x) => `<div class="sub">${x}</div>`).join('');
      const msg = this._messaggio && this._messaggio.i === i ? this._messaggio : null;
      return `<div class="blocco">
        <div class="nome">${c.tipo}</div>
        <div class="val">${valore}</div>
        ${a.data ? `<div class="sub">Ultima lettura: ${this._data(a.data)}</div>` : ''}
        ${dettagli}
        <div class="riga">
          <input id="in_${i}" type="text" inputmode="decimal" placeholder="Nuova lettura">
          <button type="button" data-salva="${i}">Salva</button>
        </div>
        <div class="msg ${msg && msg.err ? 'err' : ''}" id="msg_${i}">${msg ? msg.testo : ''}</div>
      </div>`;
    }).join('');
  }

  async _salva(i) {
    const c = this._cfg.contatori[i];
    const r = this.shadowRoot;
    const input = r.getElementById(`in_${i}`);
    const s = this._hass.states[c.entity];
    const nuovo = this._num(input.value);
    const attuale = s ? Number(s.state) : NaN;

    if (!isFinite(nuovo)) { this._messaggio = { i, err: true, testo: 'Scrivi un numero valido' }; this._firma = null; this._render(); return; }
    if (isFinite(attuale) && nuovo < attuale) {
      this._messaggio = { i, err: true, testo: `La lettura non può essere più bassa di ${this._fmt(attuale)}` };
      this._firma = null; this._render(); return;
    }
    try {
      await this._hass.callService('letture_contatori', 'salva_lettura', { tipo: c.tipo, valore: nuovo });
      this._messaggio = { i, err: false, testo: 'Lettura salvata' };
    } catch (e) {
      this._messaggio = { i, err: true, testo: 'Errore: ' + ((e && e.message) || 'impossibile salvare') };
    }
    this._firma = null;
    this._render();
  }

  static getStubConfig() { return {}; }
}

customElements.define('letture-card', LettureCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'letture-card', name: 'Letture contatori', description: 'Lettura gas e acqua con statistiche' });
console.info(`%c LETTURE-CARD %c v${LETTURE_VERSION} `, 'color:#fff;background:#fb923c;font-weight:700', 'color:#fb923c;background:#0f2a4a;font-weight:700');
