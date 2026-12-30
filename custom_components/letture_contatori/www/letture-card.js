// Card Letture contatori v1.1.1: selettore Acqua/Gas, statistiche, grafico, inserimento lettura a ruote.
const LETTURE_VERSION = '1.1.1';
const CONTATORI_DEFAULT = [
  { tipo: 'Acqua', entity: 'input_number.lettura_contatore_acqua' },
  { tipo: 'Gas', entity: 'input_number.lettura_contatore_gas' },
];
const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const PERIODI = [['giorni', 'Giorni'], ['settimane', 'Settimane'], ['mesi', 'Mesi'], ['anni', 'Anni']];
const CIFRE_INTERE = 6;
const CIFRE_DECIMALI = 3;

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
    this._storico = null;
    this._caricamento = false;
    this._tipo = this._cfg.contatori[0].tipo;
    this._periodi = {};
    this._pendente = {};
    this._popup = null;
    this._popupMsg = '';
    this._drag = null;
  }

  getCardSize() { return 12; }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) this._build();
    if (!this._storico && !this._caricamento) this._caricaStorico();
    this._render();
  }

  async _caricaStorico() {
    this._caricamento = true;
    try {
      this._storico = await this._hass.callApi('GET', 'letture_contatori/storico');
    } catch (e) {
      this._storico = {};
    }
    this._caricamento = false;
    this._firma = null;
    this._render();
  }

  _build() {
    this._built = true;
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; }
        ha-card { background: #0f2a4a; color: #fff; padding: 14px; border-radius: 16px; box-sizing: border-box; }
        h2 { margin: 0 0 10px; font-size: 15px; letter-spacing: .5px; color: #fb923c; text-transform: uppercase; }
        .switch { display: flex; gap: 6px; margin-bottom: 12px; }
        .switch button { flex: 1; height: 34px; background: rgba(255,255,255,.08); color: #fff; font-weight: 600; }
        .switch button.attivo { background: #fb923c; color: #0f2a4a; font-weight: 800; }
        .nome { font-weight: 700; font-size: 15px; }
        .val { font-size: 28px; font-weight: 800; margin: 4px 0 2px; }
        .val small { font-size: 14px; color: rgba(255,255,255,.6); margin-left: 4px; }
        .sub { font-size: 12px; color: rgba(255,255,255,.65); margin-top: 3px; }
        .stat { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; margin: 10px 0; }
        .box { background: rgba(255,255,255,.06); border-radius: 10px; padding: 7px 2px; text-align: center; }
        .box b { display: block; font-size: 13px; }
        .box span { font-size: 9px; color: rgba(255,255,255,.6); }
        .per { display: flex; gap: 4px; margin: 6px 0; }
        .per button { flex: 1; height: 28px; font-size: 12px; background: rgba(255,255,255,.08); color: #fff; font-weight: 500; }
        .per button.attivo { background: #10b981; font-weight: 700; }
        .grafico { display: flex; gap: 3px; height: 100px; align-items: flex-end; margin-top: 6px; }
        .barra { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; }
        .colonna { width: 100%; height: 80px; display: flex; align-items: flex-end; }
        .fill { width: 100%; background: #10b981; border-radius: 3px 3px 0 0; min-height: 1px; }
        .etich { font-size: 9px; color: rgba(255,255,255,.6); margin-top: 3px; white-space: nowrap; }
        .totali { display: flex; justify-content: space-between; font-size: 11px; color: rgba(255,255,255,.65); margin-top: 6px; flex-wrap: wrap; gap: 4px; }
        .ultime { margin-top: 10px; }
        .ultime h3 { margin: 0 0 4px; font-size: 12px; }
        .ultima-riga { display: flex; justify-content: space-between; font-size: 12px; padding: 4px 0; border-top: 1px solid rgba(255,255,255,.08); }
        .riga { display: flex; gap: 6px; margin-top: 12px; }
        .campo { flex: 1; min-width: 0; height: 38px; box-sizing: border-box; padding: 0 10px; border-radius: 12px; border: 1.5px solid rgba(255,255,255,.15); background: rgba(0,0,0,.25); color: #fff; font-size: 14px; display: flex; align-items: center; cursor: pointer; }
        .campo.vuoto { color: rgba(255,255,255,.45); }
        button { height: 38px; padding: 0 12px; border-radius: 12px; border: none; background: linear-gradient(135deg,#22c55e,#15803d); color: #fff; font-weight: 700; cursor: pointer; }
        button:disabled { opacity: .45; cursor: default; }
        button.secondario { background: rgba(255,255,255,.1); font-weight: 500; }
        .msg { font-size: 12px; min-height: 16px; margin-top: 6px; color: #4ade80; }
        .msg.err { color: #f87171; }
        .versione { font-size: 10px; color: rgba(255,255,255,.4); text-align: right; margin-top: 6px; }

        .overlay { position: fixed; inset: 0; background: rgba(0,0,0,.6); display: flex; align-items: center; justify-content: center; z-index: 999; }
        .overlay.nascosto { display: none; }
        .popup { width: min(360px, 94vw); background: #1c1c1e; color: #fff; border-radius: 16px; overflow: hidden; font-family: inherit; }
        .pop-top { height: 130px; background: #2a2a2c; display: flex; flex-direction: column; align-items: center; justify-content: center; cursor: pointer; gap: 6px; }
        .pop-top .icona { font-size: 40px; color: #3b9ae1; }
        .pop-top small { color: rgba(255,255,255,.5); font-size: 11px; }
        .pop-info { padding: 10px 14px; font-size: 13px; border-bottom: 1px solid rgba(255,255,255,.08); display: flex; justify-content: space-between; }
        .pop-titolo { padding: 10px 14px; font-size: 13px; border-bottom: 1px solid rgba(255,255,255,.08); display: flex; justify-content: space-between; align-items: center; }
        .pop-titolo .x { cursor: pointer; font-size: 16px; padding: 0 4px; }
        .ruote { display: flex; justify-content: center; align-items: center; gap: 2px; padding: 10px 6px; background: #000; user-select: none; touch-action: none; }
        .col { width: 26px; height: 120px; display: flex; flex-direction: column; justify-content: center; align-items: center; cursor: ns-resize; touch-action: none; }
        .col .n { font-size: 16px; line-height: 26px; color: rgba(255,255,255,.25); font-weight: 700; }
        .col .n.cur { font-size: 26px; line-height: 40px; color: #3b9ae1; }
        .col.dec .n.cur { color: #e5484d; }
        .virgola { color: #fff; font-size: 22px; font-weight: 700; padding: 0 2px; }
        .pop-msg { min-height: 16px; font-size: 12px; color: #f87171; padding: 6px 14px 0; }
        .pop-foot { display: flex; gap: 8px; padding: 10px 14px 14px; }
        .pop-foot button { flex: 1; }
      </style>
      <ha-card>
        <h2 id="titolo"></h2>
        <div id="contenuto"></div>
        <div class="versione">v${LETTURE_VERSION}</div>
      </ha-card>
      <div class="overlay nascosto" id="ov">
        <div class="popup">
          <div class="pop-top" id="scan">
            <div class="icona">⛶</div>
            <span>Scansiona il contatore</span>
            <small>Disponibile nella versione 1.2.0</small>
          </div>
          <div class="pop-info"><span>Data</span><b id="pop-data"></b></div>
          <div class="pop-titolo"><span id="pop-titolo"></span><span class="x" id="pop-chiudi">✕</span></div>
          <div class="ruote" id="ruote"></div>
          <div class="pop-msg" id="pop-msg"></div>
          <div class="pop-foot">
            <button type="button" class="secondario" id="pop-annulla">Annulla</button>
            <button type="button" id="pop-imposta">Imposta</button>
          </div>
        </div>
      </div>`;

    const r = this.shadowRoot;
    r.getElementById('contenuto').addEventListener('click', (e) => {
      const sel = e.target.closest('[data-tipo-sel]');
      if (sel) { this._tipo = sel.dataset.tipoSel; this._firma = null; this._messaggio = null; this._render(); return; }
      const per = e.target.closest('[data-periodo]');
      if (per) { this._periodi[this._tipo] = per.dataset.periodo; this._firma = null; this._render(); return; }
      if (e.target.closest('[data-apri]')) { this._apriPopup(); return; }
      if (e.target.closest('[data-salva]')) { this._salva(); }
    });

    const ruote = r.getElementById('ruote');
    ruote.addEventListener('pointerdown', (e) => {
      const col = e.target.closest('.col');
      if (!col) return;
      this._drag = { k: Number(col.dataset.k), y: e.clientY, start: this._popup.cifre[Number(col.dataset.k)] };
      col.setPointerCapture(e.pointerId);
    });
    ruote.addEventListener('pointermove', (e) => {
      if (!this._drag) return;
      const delta = Math.round((this._drag.y - e.clientY) / 18);
      this._popup.cifre[this._drag.k] = (((this._drag.start + delta) % 10) + 10) % 10;
      this._renderRuote();
    });
    const fine = () => { this._drag = null; };
    ruote.addEventListener('pointerup', fine);
    ruote.addEventListener('pointercancel', fine);
    ruote.addEventListener('wheel', (e) => {
      e.preventDefault();
      const col = e.target.closest('.col');
      if (!col) return;
      const k = Number(col.dataset.k);
      this._popup.cifre[k] = (this._popup.cifre[k] + (e.deltaY > 0 ? -1 : 1) + 10) % 10;
      this._renderRuote();
    }, { passive: false });

    r.getElementById('scan').addEventListener('click', () => {
      r.getElementById('pop-msg').textContent = 'La scansione con la fotocamera arriva nella versione 1.2.0.';
    });
    r.getElementById('pop-chiudi').addEventListener('click', () => this._chiudiPopup());
    r.getElementById('pop-annulla').addEventListener('click', () => this._chiudiPopup());
    r.getElementById('pop-imposta').addEventListener('click', () => this._imposta());
  }

  _num(v) { return Number(String(v).replace(',', '.')); }

  _fmt(v) {
    return Number(v || 0).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
  }

  _data(v) {
    return v ? new Date(v).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '';
  }

  _config(tipo) {
    return this._cfg.contatori.find((c) => c.tipo === tipo);
  }

  _valoreAttuale(tipo) {
    const s = this._hass.states[this._config(tipo).entity];
    const v = s ? Number(s.state) : NaN;
    return isFinite(v) ? v : null;
  }

  _intervalli(storico) {
    return storico.filter((r) => r.consumo != null).map((r) => ({ d: new Date(r.data), c: r.consumo }));
  }

  _somma(ints, da, a) {
    return ints.filter((x) => x.d >= da && (!a || x.d < a)).reduce((t, x) => t + x.c, 0);
  }

  _statistiche(storico) {
    const ints = this._intervalli(storico);
    const ora = new Date();
    const oggi = new Date(ora.getFullYear(), ora.getMonth(), ora.getDate());
    const lunedi = new Date(oggi);
    lunedi.setDate(oggi.getDate() - ((oggi.getDay() + 6) % 7));
    const inizioMese = new Date(ora.getFullYear(), ora.getMonth(), 1);
    const inizioAnno = new Date(ora.getFullYear(), 0, 1);
    const dodiciMesiFa = new Date(ora.getFullYear(), ora.getMonth() - 12, ora.getDate());
    const totale12 = this._somma(ints, dodiciMesiFa);
    const primo = storico[0] ? new Date(storico[0].data) : ora;
    const mesiCoperti = Math.max(1, Math.min(12, (ora.getFullYear() - primo.getFullYear()) * 12 + ora.getMonth() - primo.getMonth() + 1));
    return {
      ints,
      oggi: this._somma(ints, oggi),
      settimana: this._somma(ints, lunedi),
      mese: this._somma(ints, inizioMese),
      anno: this._somma(ints, inizioAnno),
      totale12,
      mediaMese: totale12 / mesiCoperti,
    };
  }

  _buckets(ints, periodo) {
    const ora = new Date();
    const y = ora.getFullYear(), m = ora.getMonth(), g = ora.getDate();
    const out = [];
    if (periodo === 'giorni') {
      for (let k = 29; k >= 0; k--) out.push({ da: new Date(y, m, g - k), a: new Date(y, m, g - k + 1), label: String(new Date(y, m, g - k).getDate()) });
    } else if (periodo === 'settimane') {
      const oggi = new Date(y, m, g);
      const lunedi = new Date(oggi);
      lunedi.setDate(g - ((oggi.getDay() + 6) % 7));
      for (let k = 11; k >= 0; k--) {
        const da = new Date(lunedi.getFullYear(), lunedi.getMonth(), lunedi.getDate() - 7 * k);
        out.push({ da, a: new Date(da.getFullYear(), da.getMonth(), da.getDate() + 7), label: String(da.getDate()) });
      }
    } else if (periodo === 'mesi') {
      for (let k = 11; k >= 0; k--) {
        const da = new Date(y, m - k, 1);
        out.push({ da, a: new Date(y, m - k + 1, 1), label: MESI_BREVI[da.getMonth()] });
      }
    } else {
      for (let k = 4; k >= 0; k--) {
        const da = new Date(y - k, 0, 1);
        out.push({ da, a: new Date(y - k + 1, 0, 1), label: String(da.getFullYear()) });
      }
    }
    return out.map((b) => ({ ...b, valore: this._somma(ints, b.da, b.a) }));
  }

  _grafico(ints, periodo) {
    const b = this._buckets(ints, periodo);
    const max = Math.max(...b.map((x) => x.valore), 0.001);
    return `<div class="grafico">${b.map((x) => `
      <div class="barra">
        <div class="colonna"><div class="fill" style="height:${(x.valore / max) * 100}%" title="${this._fmt(x.valore)} m³"></div></div>
        <div class="etich">${x.label}</div>
      </div>`).join('')}</div>`;
  }

  _render() {
    const r = this.shadowRoot;
    r.getElementById('titolo').textContent = this._cfg.titolo;
    const firma = JSON.stringify({
      t: this._tipo,
      s: this._cfg.contatori.map((c) => { const s = this._hass.states[c.entity]; return s ? s.state : null; }),
      sens: this._cfg.contatori.map((c) => { const s = this._hass.states[`sensor.letture_${c.tipo.toLowerCase()}`]; return s ? s.last_updated : null; }),
      st: this._storico ? Object.values(this._storico).map((a) => a.length) : null,
      p: this._periodi,
      pend: this._pendente,
      m: this._messaggio,
    });
    if (firma === this._firma) return;
    this._firma = firma;
    r.getElementById('contenuto').innerHTML = this._vista();
  }

  _vista() {
    const tipo = this._tipo;
    const c = this._config(tipo);
    const storico = (this._storico && this._storico[tipo]) || [];
    const ultimo = storico[storico.length - 1];
    const periodo = this._periodi[tipo] || 'mesi';
    const st = this._statistiche(storico);
    const attuale = this._valoreAttuale(tipo);
    const pendente = this._pendente[tipo];
    const msg = this._messaggio && this._messaggio.tipo === tipo ? this._messaggio : null;

    const switch_ = this._cfg.contatori.map((x) =>
      `<button type="button" data-tipo-sel="${x.tipo}" class="${x.tipo === tipo ? 'attivo' : ''}">${x.tipo}</button>`).join('');
    const per = PERIODI.map(([k, nome]) =>
      `<button type="button" data-periodo="${k}" class="${k === periodo ? 'attivo' : ''}">${nome}</button>`).join('');
    const ultime = storico.slice(-5).reverse().map((x) =>
      `<div class="ultima-riga"><span>${this._data(x.data)}</span><b>${this._fmt(x.valore)} m³${x.consumo != null ? ` (+${this._fmt(x.consumo)})` : ''}</b></div>`).join('');

    if (!this._hass.states[c.entity]) {
      return `<div class="switch">${switch_}</div><div class="sub">Entità ${c.entity} non trovata: controlla la configurazione.</div>`;
    }

    return `
      <div class="switch">${switch_}</div>
      <div class="nome">Contatore ${tipo}</div>
      <div class="val">${attuale !== null ? `${this._fmt(attuale)}<small>m³</small>` : '<small>nessuna lettura</small>'}</div>
      ${ultimo ? `<div class="sub">Ultima lettura: ${this._data(ultimo.data)}</div>` : ''}

      <div class="stat">
        <div class="box"><b>${this._fmt(st.oggi)} m³</b><span>Oggi</span></div>
        <div class="box"><b>${this._fmt(st.settimana)} m³</b><span>Questa settimana</span></div>
        <div class="box"><b>${this._fmt(st.mese)} m³</b><span>Questo mese</span></div>
        <div class="box"><b>${this._fmt(st.anno)} m³</b><span>Quest'anno</span></div>
      </div>

      <div class="per">${per}</div>
      ${storico.length ? this._grafico(st.ints, periodo) : '<div class="sub">Nessun dato ancora.</div>'}
      <div class="totali">
        <span>Totale ultimi 12 mesi: <b>${this._fmt(st.totale12)} m³</b></span>
        <span>Media: <b>${this._fmt(st.mediaMese)} m³</b> al mese</span>
      </div>

      ${ultime ? `<div class="ultime"><h3>Ultime letture</h3>${ultime}</div>` : ''}

      <div class="riga">
        <div class="campo ${pendente == null ? 'vuoto' : ''}" data-apri="1">${pendente == null ? 'Nuova lettura' : this._fmt(pendente) + ' m³'}</div>
        <button type="button" data-salva="1" ${pendente == null ? 'disabled' : ''}>Salva</button>
        <button type="button" class="secondario" disabled title="Disponibile nella versione 1.2.0">📷 Foto</button>
      </div>
      <div class="msg ${msg && msg.err ? 'err' : ''}">${msg ? msg.testo : ''}</div>`;
  }

  _apriPopup() {
    const tipo = this._tipo;
    const attuale = this._valoreAttuale(tipo) || 0;
    const base = this._pendente[tipo] != null ? this._pendente[tipo] : attuale;
    const intero = Math.floor(base);
    const decimali = Math.round((base - intero) * Math.pow(10, CIFRE_DECIMALI));
    const cifreInt = String(intero).padStart(CIFRE_INTERE, '0').slice(-CIFRE_INTERE).split('').map(Number);
    const cifreDec = String(decimali).padStart(CIFRE_DECIMALI, '0').split('').map(Number);
    this._popup = { tipo, cifre: [...cifreInt, ...cifreDec] };
    const r = this.shadowRoot;
    r.getElementById('pop-titolo').textContent = `Lettura del contatore «${tipo}»`;
    r.getElementById('pop-data').textContent = new Date().toLocaleString('it-IT', { dateStyle: 'long', timeStyle: 'short' });
    r.getElementById('pop-msg').textContent = '';
    this._renderRuote();
    r.getElementById('ov').classList.remove('nascosto');
  }

  _renderRuote() {
    const cifre = this._popup.cifre;
    const colonne = cifre.map((d, k) => {
      const sopra = (d + 9) % 10;
      const sotto = (d + 1) % 10;
      const classe = k >= CIFRE_INTERE ? 'col dec' : 'col';
      const sep = k === CIFRE_INTERE ? '<span class="virgola">,</span>' : '';
      return `${sep}<div class="${classe}" data-k="${k}">
        <div class="n">${sopra}</div><div class="n cur">${d}</div><div class="n">${sotto}</div>
      </div>`;
    }).join('');
    this.shadowRoot.getElementById('ruote').innerHTML = colonne;
  }

  _valoreRuote() {
    const cifre = this._popup.cifre;
    const intero = Number(cifre.slice(0, CIFRE_INTERE).join(''));
    const decimali = Number(cifre.slice(CIFRE_INTERE).join('')) / Math.pow(10, CIFRE_DECIMALI);
    return Math.round((intero + decimali) * 1000) / 1000;
  }

  _chiudiPopup() {
    this.shadowRoot.getElementById('ov').classList.add('nascosto');
    this._popup = null;
  }

  _imposta() {
    const tipo = this._popup.tipo;
    const valore = this._valoreRuote();
    const attuale = this._valoreAttuale(tipo);
    if (attuale !== null && valore < attuale) {
      this.shadowRoot.getElementById('pop-msg').textContent = `La lettura non può essere più bassa di ${this._fmt(attuale)}`;
      return;
    }
    this._pendente[tipo] = valore;
    this._messaggio = null;
    this._chiudiPopup();
    this._firma = null;
    this._render();
  }

  async _salva() {
    const tipo = this._tipo;
    const valore = this._pendente[tipo];
    if (valore == null) return;
    try {
      await this._hass.callService('letture_contatori', 'salva_lettura', { tipo, valore });
      delete this._pendente[tipo];
      this._messaggio = { tipo, err: false, testo: 'Lettura salvata' };
      this._storico = null;
    } catch (e) {
      this._messaggio = { tipo, err: true, testo: 'Errore: ' + ((e && e.message) || 'impossibile salvare') };
    }
    this._firma = null;
    this._render();
    if (!this._storico) this._caricaStorico();
  }

  static getStubConfig() { return {}; }
}

customElements.define('letture-card', LettureCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'letture-card', name: 'Letture contatori', description: 'Lettura gas e acqua con statistiche e inserimento a ruote' });
console.info(`%c LETTURE-CARD %c v${LETTURE_VERSION} `, 'color:#fff;background:#fb923c;font-weight:700', 'color:#fb923c;background:#0f2a4a;font-weight:700');
