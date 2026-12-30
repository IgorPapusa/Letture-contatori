// Card Letture contatori v1.5.3: acqua, gas e filtri Waterdrop con scadenze automatiche.
const LETTURE_VERSION = '1.5.3';
const CONTATORI_DEFAULT = [
  { tipo: 'Acqua', entity: 'input_number.lettura_contatore_acqua' },
  { tipo: 'Gas', entity: 'input_number.lettura_contatore_gas' },
];
const TEMI = {
  Acqua: { acc: '#3b9ae1', chiaro: '#7cc4ff', sfondo: '#0b2a47' },
  Gas: { acc: '#fb923c', chiaro: '#ffd08a', sfondo: '#2e1a0a' },
  Filtro: { acc: '#14b8a6', chiaro: '#5eead4', sfondo: '#0a2e2c' },
};
const TAB_FILTRO = 'Filtro';
const FILTRI_INFO = [
  { cod: 'PP', mesi: 6, colore: '#22c55e' },
  { cod: 'GC', mesi: 12, colore: '#3b9ae1' },
  { cod: 'CT', mesi: 18, colore: '#fb923c' },
];
const GIORNI_AVVISO = 15;
const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const PERIODI = [['giorni', 'Giorni'], ['settimane', 'Settimane'], ['mesi', 'Mesi'], ['anni', 'Anni']];
const CIFRE_INTERE = 6;
const CIFRE_DECIMALI = 3;
const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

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
    this._foto = {};
    this._popup = null;
    this._drag = null;
    this._filtri = null;
    this._caricamentoFiltri = false;
    this._msgFiltri = null;
  }

  getCardSize() { return 12; }

  // Nelle viste a sezioni la card occupa tutta la larghezza disponibile della riga.
  getGridOptions() {
    return { columns: 12, min_columns: 6, max_columns: 12, rows: 'auto', min_rows: 8 };
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) this._build();
    if (!this._storico && !this._caricamento) this._caricaStorico();
    if (!this._filtri && !this._caricamentoFiltri) this._caricaFiltri();
    this._render();
  }

  async _caricaFiltri() {
    this._caricamentoFiltri = true;
    try {
      this._filtri = await this._hass.callApi('GET', 'letture_contatori/filtri');
    } catch (e) {
      this._filtri = {};
    }
    this._caricamentoFiltri = false;
    this._firma = null;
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
        ha-card { --acc: #3b9ae1; --chiaro: #7cc4ff; background: #0b2a47; color: #fff; padding: 14px; border-radius: 16px; box-sizing: border-box; transition: background .3s; container-type: inline-size; }
        h2 { margin: 0 0 10px; font-size: 15px; letter-spacing: .5px; color: var(--acc); text-transform: uppercase; }
        .switch { display: flex; gap: 6px; margin-bottom: 12px; }
        .switch button { flex: 1; height: 34px; background: rgba(255,255,255,.08); color: #fff; font-weight: 600; }
        .switch button.attivo { background: var(--acc); color: #0b1d33; font-weight: 800; }
        .nome { font-weight: 700; font-size: 15px; color: var(--chiaro); }
        .val { font-size: 28px; font-weight: 800; margin: 4px 0 2px; }
        .val small { font-size: 14px; color: rgba(255,255,255,.6); margin-left: 4px; }
        .sub { font-size: 12px; color: rgba(255,255,255,.65); margin-top: 3px; }
        .stat { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; margin: 10px 0; }
        .box { background: rgba(255,255,255,.06); border-radius: 10px; padding: 7px 2px; text-align: center; }
        .box b { display: block; font-size: 13px; }
        .box span { font-size: 9px; color: rgba(255,255,255,.6); }
        .per { display: flex; gap: 4px; margin: 6px 0; }
        .per button { flex: 1; height: 28px; font-size: 12px; background: rgba(255,255,255,.08); color: #fff; font-weight: 500; }
        .per button.attivo { background: var(--acc); color: #0b1d33; font-weight: 700; }
        .grafico { display: flex; gap: 3px; height: 100px; align-items: flex-end; margin-top: 6px; }
        .barra { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; }
        .colonna { width: 100%; height: 80px; display: flex; align-items: flex-end; }
        .fill { width: 100%; background: var(--acc); border-radius: 3px 3px 0 0; min-height: 1px; }
        .etich { font-size: 9px; color: rgba(255,255,255,.6); margin-top: 3px; white-space: nowrap; }
        .totali { display: flex; justify-content: space-between; font-size: 11px; color: rgba(255,255,255,.65); margin-top: 6px; flex-wrap: wrap; gap: 4px; }
        .ultime { margin-top: 10px; }
        .ultime h3 { margin: 0 0 4px; font-size: 12px; color: var(--chiaro); }
        .ultima-riga { display: flex; justify-content: space-between; font-size: 12px; padding: 4px 0; border-top: 1px solid rgba(255,255,255,.08); }
        .riga { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
        .campo { flex: 1 1 140px; min-width: 0; height: 38px; box-sizing: border-box; padding: 0 10px; border-radius: 12px; border: 1.5px solid rgba(255,255,255,.15); background: rgba(0,0,0,.25); color: #fff; font-size: 14px; display: flex; align-items: center; cursor: pointer; }
        .campo.vuoto { color: rgba(255,255,255,.45); }
        button { flex: 0 0 auto; white-space: nowrap; height: 38px; padding: 0 12px; border-radius: 12px; border: none; background: var(--acc); color: #0b1d33; font-weight: 700; cursor: pointer; }
        button:disabled { opacity: .45; cursor: default; }
        button.secondario { background: rgba(255,255,255,.1); color: #fff; font-weight: 500; }
        button.foto-ok { background: #10b981; color: #fff; }
        .msg { font-size: 12px; min-height: 16px; margin-top: 6px; color: #4ade80; }
        .msg.err { color: #f87171; }
        .versione { font-size: 10px; color: rgba(255,255,255,.4); text-align: right; margin-top: 6px; }

        .overlay { position: fixed; inset: 0; background: rgba(0,0,0,.6); display: flex; align-items: center; justify-content: center; z-index: 999; --acc: #3b9ae1; --chiaro: #7cc4ff; }
        .overlay.nascosto { display: none; }
        .popup { width: min(360px, 94vw); background: #1c1c1e; color: #fff; border-radius: 16px; overflow: hidden; }
        .pop-top { height: 120px; background: #2a2a2c; display: flex; flex-direction: column; align-items: center; justify-content: center; cursor: pointer; gap: 4px; }
        .pop-top .icona { font-size: 36px; color: var(--acc); }
        .pop-top span { font-size: 13px; }
        .pop-top small { color: rgba(255,255,255,.5); font-size: 11px; }
        .pop-info { padding: 10px 14px; font-size: 13px; border-bottom: 1px solid rgba(255,255,255,.08); display: flex; justify-content: space-between; }
        .pop-titolo { padding: 10px 14px; font-size: 13px; border-bottom: 1px solid rgba(255,255,255,.08); display: flex; justify-content: space-between; align-items: center; color: var(--chiaro); }
        .pop-titolo .x { cursor: pointer; font-size: 16px; padding: 0 4px; color: #fff; }
        .ruote { display: flex; justify-content: center; align-items: center; gap: 2px; padding: 10px 6px; background: #000; user-select: none; touch-action: none; }
        .col { width: 26px; height: 120px; display: flex; flex-direction: column; justify-content: center; align-items: center; cursor: ns-resize; touch-action: none; }
        .col .n { font-size: 16px; line-height: 26px; color: rgba(255,255,255,.25); font-weight: 700; }
        .col .n.cur { font-size: 26px; line-height: 40px; color: var(--acc); }
        .col.dec .n.cur { color: var(--chiaro); }
        .virgola { color: #fff; font-size: 22px; font-weight: 700; padding: 0 2px; }
        .pop-msg { min-height: 16px; font-size: 12px; color: #f87171; padding: 6px 14px 0; }
        .pop-msg.ok { color: #4ade80; }
        .pop-foot { display: flex; gap: 8px; padding: 10px 14px 14px; }
        .pop-foot button { flex: 1; }
        .avviso { background: #7f1d1d; color: #fff; padding: 8px 10px; border-radius: 10px; font-size: 12px; margin-bottom: 10px; }
        .filtri-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 8px; }
        .colf { background: rgba(255,255,255,.06); border-radius: 12px; padding: 8px 6px; border-top: 4px solid var(--c); display: flex; flex-direction: column; gap: 4px; min-width: 0; }
        .colf .cod { font-size: 20px; font-weight: 800; color: var(--c); }
        .colf .durata { font-size: 11px; color: rgba(255,255,255,.6); }
        .colf .lbl { font-size: 10px; color: rgba(255,255,255,.6); }
        .colf input[type=date] { width: 100%; box-sizing: border-box; height: 30px; font-size: 11px; padding: 0 4px; border-radius: 8px; border: 1px solid rgba(255,255,255,.15); background: rgba(0,0,0,.3); color: #fff; }
        .colf .scad { font-size: 10px; color: rgba(255,255,255,.6); }
        .colf .scad b { font-size: 12px; color: #fff; }
        .colf .stato { font-size: 11px; min-height: 28px; }
        .stato.ok { color: #4ade80; }
        .stato.warn { color: #fbbf24; font-weight: 700; }
        .stato.scaduto { color: #f87171; font-weight: 800; }
        .colf button { width: 100%; height: 30px; font-size: 11px; background: var(--c); color: #0b1d33; padding: 0 4px; }
        .barra-top { display: flex; gap: 6px; align-items: center; margin-bottom: 12px; }
        .barra-top .switch { flex: 1; margin: 0; }
        .excel { height: 34px; background: rgba(255,255,255,.12); color: #fff; font-weight: 600; white-space: nowrap; }
        .corpo { display: flex; flex-direction: column; }
        .fondo { margin-top: 12px; }
        .fondo .riga { margin-top: 0; }
        @container (min-width: 460px) {
          .corpo { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; align-items: start; }
          .colsx .stat { grid-template-columns: repeat(2, 1fr); }
          .colsx .val { font-size: 34px; }
          .grafico { height: 150px; }
          .colonna { height: 130px; }
        }
        @container (min-width: 820px) {
          .corpo { grid-template-columns: minmax(260px, 1fr) minmax(0, 1.5fr); }
          .grafico { height: 190px; }
          .colonna { height: 170px; }
        }
      </style>
      <ha-card>
        <h2 id="titolo"></h2>
        <div id="contenuto"></div>
        <div class="versione">v${LETTURE_VERSION}</div>
      </ha-card>
      <input type="file" id="cam" accept="image/*" capture="environment" hidden>
      <div class="overlay nascosto" id="ov">
        <div class="popup">
          <div class="pop-top" id="scan">
            <div class="icona">⛶</div>
            <span>Scatta foto del contatore</span>
            <small>Il numero viene letto dalla foto, poi lo controlli</small>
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
      if (e.target.closest('[data-foto]')) { this._apriCamera(); return; }
      if (e.target.closest('[data-excel]')) { this._esportaExcel(); return; }
      if (e.target.closest('[data-salva]')) { this._salva(); return; }
      const oggi = e.target.closest('[data-oggi]');
      if (oggi) { this._impostaFiltro(oggi.dataset.oggi, null); }
    });
    r.getElementById('contenuto').addEventListener('change', (e) => {
      const inp = e.target.closest('[data-data]');
      if (inp && inp.value) this._impostaFiltro(inp.dataset.data, inp.value);
    });

    r.getElementById('cam').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (file) this._fotoScelta(file);
    });
    r.getElementById('scan').addEventListener('click', () => this._apriCamera());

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

  _config(tipo) { return this._cfg.contatori.find((c) => c.tipo === tipo); }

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
      foto: Object.keys(this._foto),
      m: this._messaggio,
      f: this._filtri,
      mf: this._msgFiltri,
    });
    if (firma === this._firma) return;
    this._firma = firma;
    this._applicaTema();
    r.getElementById('contenuto').innerHTML = this._vista();
  }

  _tabs() {
    return [...this._cfg.contatori.map((x) => x.tipo), TAB_FILTRO];
  }

  _applicaTema() {
    const t = TEMI[this._tipo];
    const r = this.shadowRoot;
    const card = r.querySelector('ha-card');
    card.style.setProperty('--acc', t.acc);
    card.style.setProperty('--chiaro', t.chiaro);
    card.style.background = t.sfondo;
    const ov = r.getElementById('ov');
    ov.style.setProperty('--acc', t.acc);
    ov.style.setProperty('--chiaro', t.chiaro);
  }

  _switch() {
    return this._tabs().map((x) =>
      `<button type="button" data-tipo-sel="${x}" class="${x === this._tipo ? 'attivo' : ''}">${x === TAB_FILTRO ? 'Filtro' : x}</button>`).join('');
  }

  _vistaFiltri() {
    const oggi = new Date();
    oggi.setHours(0, 0, 0, 0);
    const info = FILTRI_INFO.map((f) => {
      const ultimo = this._filtri ? this._filtri[f.cod] : null;
      let scadenza = null;
      let giorni = null;
      if (ultimo) {
        scadenza = new Date(`${ultimo}T00:00`);
        scadenza.setMonth(scadenza.getMonth() + f.mesi);
        giorni = Math.round((scadenza - oggi) / 86400000);
      }
      return { ...f, ultimo, scadenza, giorni };
    });
    const daCambiare = info.filter((x) => x.giorni !== null && x.giorni <= GIORNI_AVVISO);
    const avviso = daCambiare.length
      ? `<div class="avviso">⚠ Da cambiare: ${daCambiare.map((x) => `${x.cod} (${x.giorni <= 0 ? 'scaduta' : `tra ${x.giorni} giorni`})`).join(', ')}</div>`
      : '';

    const colonne = info.map((f) => {
      let stato = 'Inserisci la data del cambio';
      let classe = '';
      if (f.giorni !== null) {
        if (f.giorni <= 0) { stato = 'DA CAMBIARE'; classe = 'scaduto'; }
        else if (f.giorni <= GIORNI_AVVISO) { stato = `Mancano ${f.giorni} giorni`; classe = 'warn'; }
        else { stato = `Ok, mancano ${f.giorni} giorni`; classe = 'ok'; }
      }
      return `<div class="colf" style="--c:${f.colore}">
        <div class="cod">${f.cod}</div>
        <div class="durata">${f.mesi} mesi</div>
        <label class="lbl">Ultimo cambio
          <input type="date" data-data="${f.cod}" value="${f.ultimo || ''}">
        </label>
        <div class="scad">Scadenza<br><b>${f.scadenza ? f.scadenza.toLocaleDateString('it-IT') : '—'}</b></div>
        <div class="stato ${classe}">${stato}</div>
        <button type="button" data-oggi="${f.cod}">Cambiata oggi</button>
      </div>`;
    }).join('');

    return `
      <div class="switch">${this._switch()}</div>
      <div class="nome">Filtri Waterdrop</div>
      ${avviso}
      <div class="filtri-grid">${colonne}</div>
      <div class="msg ${this._msgFiltri && this._msgFiltri.err ? 'err' : ''}">${this._msgFiltri ? this._msgFiltri.testo : ''}</div>`;
  }

  async _impostaFiltro(cartuccia, data) {
    try {
      const payload = { cartuccia };
      if (data) payload.data = data;
      await this._hass.callService('letture_contatori', 'cambia_filtro', payload);
      this._msgFiltri = { err: false, testo: `Cartuccia ${cartuccia} aggiornata` };
      this._filtri = null;
      this._caricaFiltri();
    } catch (e) {
      this._msgFiltri = { err: true, testo: 'Errore: ' + ((e && e.message) || 'impossibile salvare') };
      this._firma = null;
      this._render();
    }
  }

  _vista() {
    const tipo = this._tipo;
    if (tipo === TAB_FILTRO) return this._vistaFiltri();
    const c = this._config(tipo);
    const storico = (this._storico && this._storico[tipo]) || [];
    const ultimo = storico[storico.length - 1];
    const periodo = this._periodi[tipo] || 'mesi';
    const st = this._statistiche(storico);
    const attuale = this._valoreAttuale(tipo);
    const pendente = this._pendente[tipo];
    const fotoAllegata = !!this._foto[tipo];
    const msg = this._messaggio && this._messaggio.tipo === tipo ? this._messaggio : null;

    const switch_ = this._switch();
    const per = PERIODI.map(([k, nome]) =>
      `<button type="button" data-periodo="${k}" class="${k === periodo ? 'attivo' : ''}">${nome}</button>`).join('');
    const ultime = storico.slice(-5).reverse().map((x) =>
      `<div class="ultima-riga"><span>${this._data(x.data)}</span><b>${this._fmt(x.valore)} m³${x.consumo != null ? ` (+${this._fmt(x.consumo)})` : ''}</b></div>`).join('');

    if (!this._hass.states[c.entity]) {
      return `<div class="barra-top"><div class="switch">${switch_}</div></div><div class="sub">Entità ${c.entity} non trovata: controlla la configurazione.</div>`;
    }

    const sinistra = `
      <div class="nome">Contatore ${tipo}</div>
      <div class="val">${attuale !== null ? `${this._fmt(attuale)}<small>m³</small>` : '<small>nessuna lettura</small>'}</div>
      ${ultimo ? `<div class="sub">Ultima lettura: ${this._data(ultimo.data)}</div>` : ''}
      <div class="stat">
        <div class="box"><b>${this._fmt(st.oggi)} m³</b><span>Oggi</span></div>
        <div class="box"><b>${this._fmt(st.settimana)} m³</b><span>Questa settimana</span></div>
        <div class="box"><b>${this._fmt(st.mese)} m³</b><span>Questo mese</span></div>
        <div class="box"><b>${this._fmt(st.anno)} m³</b><span>Quest'anno</span></div>
      </div>
      <div class="totali">
        <span>Totale ultimi 12 mesi: <b>${this._fmt(st.totale12)} m³</b></span>
        <span>Media: <b>${this._fmt(st.mediaMese)} m³</b> al mese</span>
      </div>`;

    const destra = `
      <div class="per">${per}</div>
      ${storico.length ? this._grafico(st.ints, periodo) : '<div class="sub">Nessun dato ancora.</div>'}
      ${ultime ? `<div class="ultime"><h3>Ultime letture</h3>${ultime}</div>` : ''}`;

    return `
      <div class="barra-top">
        <div class="switch">${switch_}</div>
        <button type="button" class="excel" data-excel="1">📊 Excel</button>
      </div>
      <div class="corpo">
        <div class="colsx">${sinistra}</div>
        <div class="coldx">${destra}</div>
      </div>
      <div class="fondo">
        <div class="riga">
          <div class="campo ${pendente == null ? 'vuoto' : ''}" data-apri="1">${pendente == null ? 'Nuova lettura' : this._fmt(pendente) + ' m³'}</div>
          <button type="button" data-salva="1" ${pendente == null ? 'disabled' : ''}>Salva</button>
          <button type="button" data-foto="1" class="${fotoAllegata ? 'foto-ok' : 'secondario'}">📷 Foto${fotoAllegata ? ' ✓' : ''}</button>
        </div>
        <div class="msg ${msg && msg.err ? 'err' : ''}">${msg ? msg.testo : ''}</div>
      </div>`;
  }

  _apriCamera() {
    this.shadowRoot.getElementById('cam').click();
  }

  _comprimi(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const max = 1280;
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => rej(new Error('immagine non valida'));
      img.src = url;
    });
  }

  _caricaTesseract() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = TESSERACT_URL;
      s.onload = res;
      s.onerror = () => rej(new Error('Tesseract non caricato'));
      document.head.appendChild(s);
    });
  }

  async _leggiCifre(dataUrl) {
    try {
      await this._caricaTesseract();
      const worker = await window.Tesseract.createWorker('eng');
      await worker.setParameters({ tessedit_char_whitelist: '0123456789' });
      const { data } = await worker.recognize(dataUrl);
      await worker.terminate();
      const numeri = (data.text.match(/\d{4,}/g) || []).sort((a, b) => b.length - a.length);
      return numeri.length ? Number(numeri[0].slice(-CIFRE_INTERE)) : null;
    } catch (e) {
      return null;
    }
  }

  async _fotoScelta(file) {
    const tipo = this._tipo;
    this._messaggio = { tipo, err: false, testo: 'Lettura della foto in corso…' };
    this._firma = null;
    this._render();
    let dataUrl;
    try {
      dataUrl = await this._comprimi(file);
    } catch (e) {
      this._messaggio = { tipo, err: true, testo: 'Foto non valida' };
      this._firma = null;
      this._render();
      return;
    }
    this._foto[tipo] = dataUrl;
    const letto = await this._leggiCifre(dataUrl);
    this._messaggio = null;
    this._apriPopup(letto);
    this._popupMsg = letto != null
      ? 'Numero riconosciuto dalla foto: controllalo e premi Imposta.'
      : 'Numero non riconosciuto: inserisci la lettura a mano.';
    this.shadowRoot.getElementById('pop-msg').textContent = this._popupMsg;
    this.shadowRoot.getElementById('pop-msg').className = 'pop-msg' + (letto != null ? ' ok' : '');
  }

  _apriPopup(valoreIniziale) {
    const tipo = this._tipo;
    let base = this._pendente[tipo] != null ? this._pendente[tipo] : (this._valoreAttuale(tipo) || 0);
    if (valoreIniziale != null) base = valoreIniziale;
    const intero = Math.floor(base);
    const decimali = Math.round((base - intero) * Math.pow(10, CIFRE_DECIMALI));
    const cifreInt = String(intero).padStart(CIFRE_INTERE, '0').slice(-CIFRE_INTERE).split('').map(Number);
    const cifreDec = String(decimali).padStart(CIFRE_DECIMALI, '0').split('').map(Number);
    this._popup = { tipo, cifre: [...cifreInt, ...cifreDec] };
    this._applicaTema();
    const r = this.shadowRoot;
    r.getElementById('pop-titolo').textContent = `Lettura del contatore «${tipo}»`;
    r.getElementById('pop-data').textContent = new Date().toLocaleString('it-IT', { dateStyle: 'long', timeStyle: 'short' });
    r.getElementById('pop-msg').textContent = '';
    r.getElementById('pop-msg').className = 'pop-msg';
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
      const p = this.shadowRoot.getElementById('pop-msg');
      p.textContent = `La lettura non può essere più bassa di ${this._fmt(attuale)}`;
      p.className = 'pop-msg';
      return;
    }
    this._pendente[tipo] = valore;
    this._messaggio = null;
    this._chiudiPopup();
    this._firma = null;
    this._render();
  }

  _nomeFoto(tipo, valore) {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}_${p(d.getHours())}${p(d.getMinutes())}_${tipo}_${Math.floor(valore)}.jpg`;
  }

  async _salva() {
    const tipo = this._tipo;
    const valore = this._pendente[tipo];
    if (valore == null) return;
    try {
      await this._hass.callService('letture_contatori', 'salva_lettura', { tipo, valore });
      if (this._foto[tipo]) {
        await this._hass.callApi('POST', 'letture_contatori/foto', {
          nome: this._nomeFoto(tipo, valore),
          immagine: this._foto[tipo],
        });
        delete this._foto[tipo];
      }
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

  async _esportaExcel() {
    const tipo = this._tipo;
    try {
      const token = this._hass.auth.data.access_token;
      const resp = await fetch('/api/letture_contatori/excel', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        throw new Error(resp.status === 404 ? 'nessun file Excel ancora' : `errore ${resp.status}`);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'letture_contatori.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this._messaggio = { tipo, err: false, testo: 'Excel scaricato' };
    } catch (e) {
      this._messaggio = { tipo, err: true, testo: 'Errore: ' + ((e && e.message) || 'impossibile scaricare') };
    }
    this._firma = null;
    this._render();
  }

  static getStubConfig() { return {}; }
}

customElements.define('letture-card', LettureCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'letture-card', name: 'Letture contatori', description: 'Lettura gas e acqua con fotocamera, statistiche e grafici' });
console.info(`%c LETTURE-CARD %c v${LETTURE_VERSION} `, 'color:#fff;background:#fb923c;font-weight:700', 'color:#fb923c;background:#0f2a4a;font-weight:700');
