// Card Letture contatori v1.7.0: acqua, gas e filtri WaterDrop, con sfondi e storico cambi.
const LETTURE_VERSION = '1.7.0';
const CONTATORI_DEFAULT = [
  { tipo: 'Acqua', entity: 'input_number.lettura_contatore_acqua' },
  { tipo: 'Gas', entity: 'input_number.lettura_contatore_gas' },
];
const TEMI = {
  Acqua: { acc: '#3b9ae1', chiaro: '#7cc4ff', sfondo: '#0b2a47', icona: 'goccia' },
  Gas: { acc: '#fb923c', chiaro: '#ffd08a', sfondo: '#2e1a0a', icona: 'fiamma' },
  Filtro: { acc: '#14b8a6', chiaro: '#5eead4', sfondo: '#0a2e2c', icona: null },
};
const TAB_FILTRO = 'Filtro';
const ETICHETTE_TAB = { Filtro: 'Filtro WaterDrop' };
const FILTRI_INFO = [
  { cod: 'PP', mesi: 6, colore: '#22c55e', foto: '/local/foto-pkg/waterdrop-PP.png' },
  { cod: 'GC', mesi: 12, colore: '#3b9ae1', foto: '/local/foto-pkg/waterdrop-GC.png' },
  { cod: 'CT', mesi: 18, colore: '#fb923c', foto: '/local/foto-pkg/waterdrop-CT.png' },
];
const GIORNI_AVVISO = 15;
const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const PERIODI = [
  ['giorni', 'Giorni', '#f59e0b'],
  ['settimane', 'Settimane', '#10b981'],
  ['mesi', 'Mesi', '#8b5cf6'],
  ['anni', 'Anni', '#ec4899'],
];
const CIFRE_INTERE = 6;
const SOGLIA_SEI_CIFRE = 90000;
const CIFRE_DECIMALI = 3;
const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const SVG_GOCCIA = '<svg viewBox="0 0 24 24"><path d="M12 2.5C12 2.5 5 10.2 5 15a7 7 0 0 0 14 0c0-4.8-7-12.5-7-12.5z"/></svg>';
const SVG_FIAMMA = '<svg viewBox="0 0 24 24"><path d="M12 2c.4 3.2 4.5 5.6 4.5 10.2A4.5 4.5 0 0 1 12 16.5 4.5 4.5 0 0 1 7.5 12.2c0-1.9.9-3.4 2-4.6.2 1.5.9 2.4 1.8 2.9C10.8 7.4 11.5 4.6 12 2z"/></svg>';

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
    this._contatoreBase = this._cfg.contatori[0].tipo;
    this._periodi = {};
    this._pendente = {};
    this._foto = {};
    this._popup = null;
    this._drag = null;
    this._filtri = null;
    this._caricamentoFiltri = false;
    this._msgFiltri = null;
    this._idx = 0;
    this._animando = false;
    this._tokenAnim = 0;
    this._ultimaInterazione = 0;
  }

  getCardSize() { return 12; }

  disconnectedCallback() {
    if (this._timer) clearInterval(this._timer);
  }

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
        ha-card { --acc: #3b9ae1; --chiaro: #7cc4ff; position: relative; overflow: hidden; background: #0b2a47; color: #fff; padding: 16px; border-radius: 16px; box-sizing: border-box; transition: background .3s; container-type: inline-size; display: flex; flex-direction: column; min-height: calc(100dvh - 90px); }
        @media (max-width: 700px) { ha-card { min-height: calc(100dvh - 130px); padding: 12px; border-radius: 0; } }
        .contenuto-card { flex: 1; display: flex; flex-direction: column; }
        #contenuto { flex: 1; display: flex; flex-direction: column; }
        .contenuto-card { position: relative; z-index: 1; }
        .icona-sfondo { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(58%, 340px); aspect-ratio: 1; opacity: .13; top: 68%; pointer-events: none; z-index: 0; }
        .icona-sfondo svg { width: 100%; height: 100%; fill: var(--acc); }
        .intest { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
        h2 { margin: 0; font-size: 18px; letter-spacing: .5px; color: var(--acc); text-transform: uppercase; }
        .ver { font-size: 12px; color: rgba(255,255,255,.55); }
        .barra-top { display: flex; gap: 8px; align-items: center; margin-bottom: 14px; }
        .barra-top .switch { flex: 1; display: flex; gap: 8px; }
        .switch button { flex: 1; height: 40px; font-size: 15px; background: rgba(255,255,255,.08); color: #fff; font-weight: 700; }
        .switch button.attivo { background: var(--acc); color: #0b1d33; font-weight: 800; }
        .excel { height: 40px; font-size: 14px; background: rgba(255,255,255,.12); color: #fff; font-weight: 700; white-space: nowrap; }
        .nome { font-weight: 700; font-size: 18px; color: var(--chiaro); }
        .val { font-size: 38px; font-weight: 800; margin: 6px 0 4px; color: var(--acc); }
        .val small { font-size: 18px; color: #facc15; margin-left: 4px; }
        .sub { font-size: 14px; color: rgba(255,255,255,.7); margin-top: 4px; }
        .stat { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 12px 0; }
        .box { background: rgba(255,255,255,.07); border-radius: 12px; padding: 10px 4px; text-align: center; border: 2px solid; }
        .box.b-oggi { border-color: #f59e0b; }
        .box.b-settimana { border-color: #10b981; }
        .box.b-mese { border-color: #8b5cf6; }
        .box.b-anno { border-color: #ec4899; }
        .dc0 { color: #60a5fa !important; } .dc1 { color: #34d399 !important; } .dc2 { color: #f472b6 !important; } .dc3 { color: #fbbf24 !important; } .dc4 { color: #a78bfa !important; }
        .box b { display: block; font-size: 17px; }
        .box span { font-size: 12px; color: rgba(255,255,255,.65); }
        .per { display: flex; gap: 6px; margin: 6px 0 10px; }
        .per button { flex: 1; height: 36px; font-size: 14px; background: rgba(255,255,255,.08); color: #fff; font-weight: 600; }
        .per button.attivo { background: var(--pc); color: #0b1d33; font-weight: 800; }
        .grafico { display: flex; gap: 4px; height: 140px; align-items: flex-end; margin-top: 8px; }
        .barra { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; }
        .colonna { width: 100%; height: 118px; display: flex; align-items: flex-end; }
        .fill { width: 100%; background: var(--acc); border-radius: 4px 4px 0 0; min-height: 1px; }
        .etich { font-size: 12px; color: rgba(255,255,255,.7); margin-top: 4px; white-space: nowrap; }
        .totali { display: flex; justify-content: space-between; font-size: 13px; color: rgba(255,255,255,.75); margin-top: 10px; flex-wrap: wrap; gap: 6px; }
        .ultime { margin-top: 12px; }
        .ultime h3 { margin: 0 0 6px; font-size: 15px; color: var(--chiaro); }
        .ultima-riga { display: flex; justify-content: space-between; font-size: 14px; padding: 6px 0; border-top: 1px solid rgba(255,255,255,.1); }
        .fondo { margin-top: 14px; }
        .riga { justify-content: flex-start; }
        @container (min-width: 460px) { .colsx .fondo { width: 100%; } }
        .riga { display: flex; flex-wrap: nowrap; gap: 8px; align-items: center; }
        .campo { flex: 1 1 0; max-width: 260px; min-width: 0; height: 42px; box-sizing: border-box; padding: 0 12px; border-radius: 12px; border: 1.5px solid rgba(255,255,255,.2); background: rgba(0,0,0,.3); color: #fff; font-size: 15px; display: flex; align-items: center; cursor: pointer; }
        .campo.vuoto { color: rgba(255,255,255,.5); }
        button { flex: 0 0 auto; white-space: nowrap; height: 42px; padding: 0 16px; border-radius: 12px; border: none; background: var(--acc); color: #0b1d33; font-weight: 800; font-size: 15px; cursor: pointer; }
        button:disabled { opacity: .45; cursor: default; }
        button.secondario { background: rgba(255,255,255,.12); color: #fff; font-weight: 600; }
        button.foto-ok { background: #10b981; color: #fff; }
        .msg { font-size: 14px; min-height: 18px; margin-top: 8px; color: #4ade80; }
        .msg.err { color: #f87171; }
        .corpo { display: flex; flex-direction: column; gap: 14px; }
        .coldx { min-width: 0; container-type: inline-size; }
        .avviso { background: #7f1d1d; color: #fff; padding: 10px 12px; border-radius: 10px; font-size: 14px; margin-bottom: 12px; }
        .filtri-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
        .carosello { flex: 1; min-height: 0; display: flex; align-items: stretch; gap: 10px; overflow-x: auto; scroll-snap-type: x mandatory; padding: 10px 7% 6px; scrollbar-width: none; perspective: 1000px; overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch; }
        .carosello::-webkit-scrollbar { display: none; }
        .carosello .colf { flex: 0 0 86%; min-height: 0; height: auto; scroll-snap-align: center; opacity: .4; transform: rotateY(var(--rot, 0deg)) scale(.88); transition: transform .5s ease, opacity .5s ease; }
        .carosello .colf.attiva { opacity: 1; transform: rotateY(0deg) scale(1); }
        .colf { cursor: pointer; }
        .carosello .colf:hover { opacity: 1; transform: rotateY(0deg) scale(1.05); }
        .colf:hover .foto-colonna { opacity: .75; }
        .colf { display: flex; flex-direction: column; gap: 4px; }
        .colf .foto-colonna { display: block; flex: 1 1 auto; width: 100%; min-height: 170px; max-height: 300px; object-fit: contain; opacity: .45; pointer-events: none; transition: opacity .35s ease; }
        .colf:hover .foto-colonna { opacity: .8; }
        .colf .dentro { position: relative; z-index: 1; padding: 10px 10px 0; display: flex; flex-direction: column; gap: 6px; box-sizing: border-box; }
        .colf .btn-oggi { position: relative; z-index: 1; width: calc(100% - 20px); margin: 6px 10px 12px; height: 36px; font-size: 14px; background: var(--c); color: #0b1d33; }
        .intest-dx { display: flex; align-items: center; gap: 10px; }
        .switch-mini { margin: 10px 0 8px; }
        .switch-mini button { height: 32px; font-size: 13px; }
        @container (min-width: 600px) {
          .colf { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr auto; column-gap: 6px; }
          .colf .dentro { grid-column: 1; grid-row: 1; }
          .colf .foto-colonna { grid-column: 2; grid-row: 1 / span 2; height: 100%; max-height: none; min-height: 260px; }
          .colf .btn-oggi { grid-column: 1; grid-row: 2; justify-self: start; width: auto; margin: 0 10px 12px; padding: 0 18px; }
        }
        .punti { display: flex; justify-content: center; gap: 8px; margin-top: 8px; }
        @container (min-width: 600px) {
          .carosello { overflow: visible; scroll-snap-type: none; padding: 10px 0 6px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
          .carosello .colf { flex: none; width: auto; opacity: .5; transform: none; }
          .carosello .colf.attiva { opacity: 1; transform: scale(1.03); }
          .carosello .colf:hover { opacity: 1; transform: scale(1.06); }
        }
        .punto { width: 10px; height: 10px; border-radius: 50%; background: rgba(255,255,255,.3); cursor: pointer; transition: background .3s, transform .3s; }
        .punto.attivo { background: var(--acc); transform: scale(1.3); }
        .colf { position: relative; overflow: hidden; min-height: 300px; background: rgba(0,0,0,.25); border-radius: 14px; border-top: 5px solid var(--c); }
        .colf .cod { font-size: 26px; font-weight: 800; color: var(--c); }
        .colf .durata { font-size: 14px; color: rgba(255,255,255,.75); }
        .colf .lbl { font-size: 13px; color: rgba(255,255,255,.75); }
        .colf input[type=date]::-webkit-calendar-picker-indicator { filter: invert(1) brightness(2); cursor: pointer; }
        .colf input[type=date] { color-scheme: dark; width: 100%; box-sizing: border-box; height: 36px; font-size: 14px; padding: 0 6px; border-radius: 8px; border: 1px solid rgba(255,255,255,.2); background: rgba(0,0,0,.35); color: #fff; }
        .colf .scad { font-size: 13px; color: rgba(255,255,255,.75); }
        .colf .scad b { font-size: 15px; color: #fff; }
        .colf .stato { font-size: 14px; min-height: 34px; }
        .stato.ok { color: #4ade80; }
        .stato.warn { color: #fbbf24; font-weight: 700; }
        .stato.scaduto { color: #f87171; font-weight: 800; }
        .storico-cambi { margin-top: 4px; font-size: 13px; color: rgba(255,255,255,.8); }
        .storico-cambi h4 { margin: 0 0 4px; font-size: 13px; color: var(--c); }
        .storico-cambi div { padding: 3px 0; border-top: 1px solid rgba(255,255,255,.12); }
        .pop-msg { min-height: 16px; font-size: 13px; color: #f87171; padding: 6px 14px 0; }
        .pop-msg.ok { color: #4ade80; }
        .overlay { position: fixed; inset: 0; background: rgba(0,0,0,.6); display: flex; align-items: center; justify-content: center; z-index: 999; --acc: #3b9ae1; --chiaro: #7cc4ff; }
        .overlay.nascosto { display: none; }
        .popup { width: min(360px, 94vw); background: #1c1c1e; color: #fff; border-radius: 16px; overflow: hidden; }
        .pop-top { height: 120px; background: #2a2a2c; display: flex; flex-direction: column; align-items: center; justify-content: center; cursor: pointer; gap: 4px; }
        .pop-top .icona { font-size: 36px; color: var(--acc); }
        .pop-top span { font-size: 14px; }
        .pop-top small { color: rgba(255,255,255,.5); font-size: 12px; }
        .pop-info { padding: 10px 14px; font-size: 14px; border-bottom: 1px solid rgba(255,255,255,.08); display: flex; justify-content: space-between; }
        .pop-titolo { padding: 10px 14px; font-size: 14px; border-bottom: 1px solid rgba(255,255,255,.08); display: flex; justify-content: space-between; align-items: center; color: var(--chiaro); }
        .pop-titolo .x { cursor: pointer; font-size: 18px; padding: 0 4px; color: #fff; }
        .ruote { display: flex; justify-content: center; align-items: center; gap: 2px; padding: 10px 6px; background: #000; user-select: none; touch-action: none; }
        .col { width: 28px; height: 120px; display: flex; flex-direction: column; justify-content: center; align-items: center; cursor: ns-resize; touch-action: none; }
        .col .n { font-size: 17px; line-height: 26px; color: rgba(255,255,255,.25); font-weight: 700; }
        .col .n.cur { font-size: 28px; line-height: 40px; color: var(--acc); }
        .col.dec .n.cur { color: var(--chiaro); }
        .virgola { color: #fff; font-size: 24px; font-weight: 700; padding: 0 2px; }
        .pop-foot { display: flex; gap: 8px; padding: 10px 14px 14px; }
        .pop-foot button { flex: 1; }
        @container (min-width: 460px) {
          .corpo { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; align-items: start; }
          .colsx .stat { grid-template-columns: repeat(2, 1fr); }
          .colsx .val { font-size: 42px; }
          .grafico { height: 160px; }
          .colonna { height: 136px; }
        }
        @container (min-width: 820px) {
          .corpo { grid-template-columns: minmax(260px, 1fr) minmax(0, 1.5fr); }
          .grafico { height: 200px; }
          .colonna { height: 176px; }
        }
        .colf { position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 6px; min-height: 0; }
        .colf .foto-colonna { position: absolute; inset: 0; width: 100%; height: 100%; min-height: 0; max-height: none; object-fit: contain; opacity: .22; z-index: 0; }
        .colf:hover .foto-colonna { opacity: .35; }
        .colf .dentro { padding: 12px 12px 0; gap: 6px; }
        .colf .cod { font-size: 22px; }
        .colf .stato { min-height: 0; font-size: 13px; }
        .colf .btn-oggi { margin: auto 12px 12px; width: calc(100% - 24px); height: 34px; font-size: 13px; padding: 0 10px; }
        .conf-ov { position: absolute; inset: 0; z-index: 5; background: rgba(0,0,0,.6); display: flex; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box; }
        .conf-box { background: #10263f; border: 1px solid rgba(255,255,255,.15); border-radius: 16px; padding: 18px; width: 100%; max-width: 340px; box-sizing: border-box; }
        .conf-tit { font-size: 16px; font-weight: 700; margin-bottom: 8px; }
        .conf-sub { font-size: 13px; color: rgba(255,255,255,.7); margin-bottom: 14px; }
        .conf-foot { display: flex; gap: 8px; }
        .conf-foot button { flex: 1; }
        @media (max-width: 700px) {
          .filtro-view .colsx .val, .filtro-view .colsx .sub, .filtro-view .colsx .stat, .filtro-view .colsx .totali, .filtro-view .colsx .fondo { display: none; }
          .filtro-view .carosello { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; overflow: visible; scroll-snap-type: none; padding: 4px 0; }
          .filtro-view .carosello .colf { flex: none; width: auto; opacity: 1 !important; transform: none !important; }
          .filtro-view .punti { display: none; }
          .filtro-view .colf { min-height: 0; }
          .filtro-view .colf .dentro { padding: 8px 8px 0; gap: 4px; }
          .filtro-view .colf .cod { font-size: 20px; }
          .filtro-view .colf .durata, .filtro-view .colf .lbl { font-size: 11px; }
          .filtro-view .colf input[type=date] { height: 30px; font-size: 11px; padding: 0 4px; }
          .filtro-view .colf .scad { font-size: 11px; }
          .filtro-view .colf .scad b { font-size: 12px; }
          .filtro-view .colf .stato { font-size: 11px; }
          .filtro-view .colf .btn-oggi { margin: auto 6px 8px; width: calc(100% - 12px); height: 30px; font-size: 12px; padding: 0 4px; }
        }
        .intest { min-height: 40px; }
        .riga-sec { margin-top: 8px; }
        .cambio-in { width: 100%; box-sizing: border-box; height: 42px; border-radius: 12px; border: 1.5px solid rgba(255,255,255,.2); background: rgba(0,0,0,.3); color: #fff; font-size: 16px; padding: 0 12px; margin: 8px 0 12px; }
        .cm-mese { padding: 6px 0; border-top: 1px solid rgba(255,255,255,.1); }
        .cm-nome { display: block; font-size: 14px; font-weight: 600; color: var(--chiaro); }
        .cm-riga { display: grid; grid-template-columns: 44px 1fr auto; gap: 8px; align-items: center; font-size: 12px; margin-top: 3px; }
        .cm-track { height: 8px; background: rgba(255,255,255,.08); border-radius: 4px; overflow: hidden; }
        .cm-bar { height: 100%; border-radius: 4px; }
        .cm-bar.vecchio { background: #64748b; }
        .cm-bar.nuovo { background: #3b9ae1; }
        @media (max-width: 700px) { :host { margin-top: -8px; } }
      </style>
      <ha-card>
        <div class="icona-sfondo" id="sfondo"></div>
        <div class="contenuto-card">
          <div class="intest">
            <h2 id="titolo"></h2>
            <div class="intest-dx"><span id="azioni"></span><span class="ver">v${LETTURE_VERSION}</span></div>
          </div>
          <div id="contenuto"></div>
        </div>
      </ha-card>
      <input type="file" id="cam" accept="image/*" capture="environment" hidden>
      <input type="file" id="galleria" accept="image/*" hidden>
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
    const contenuto = r.getElementById('contenuto');
    const interazione = () => {
      this._ultimaInterazione = Date.now();
      if (this._animando) this._fermaScorrimento();
    };
    contenuto.addEventListener('pointerdown', interazione);
    contenuto.addEventListener('touchstart', interazione, { passive: true });
    contenuto.addEventListener('wheel', interazione, { passive: true });
    contenuto.addEventListener('scroll', (e) => {
      if (!e.target.classList || !e.target.classList.contains('carosello') || this._animando) return;
      this._ultimaInterazione = Date.now();
      const els = this._carouselEls();
      if (!els) return;
      const idx = Math.round(els.car.scrollLeft / this._passo(els));
      const bloccato = Math.max(0, Math.min(idx, els.cols.length - 1));
      if (bloccato !== this._idx) { this._idx = bloccato; this._aggiornaCarosello(); }
    }, true);
    this._timer = setInterval(() => this._autoTick(), 500);

    r.getElementById('contenuto').addEventListener('click', (e) => {
      const sel = e.target.closest('[data-tipo-sel]');
      if (sel) {
        this._tipo = sel.dataset.tipoSel;
        if (this._tipo !== TAB_FILTRO) this._contatoreBase = this._tipo;
        this._firma = null;
        this._messaggio = null;
        this._render();
        return;
      }
      const per = e.target.closest('[data-periodo]');
      if (per) { this._periodi[this._tipo] = per.dataset.periodo; this._firma = null; this._render(); return; }
      if (e.target.closest('[data-apri]')) { this._apriPopup(); return; }
      if (e.target.closest('[data-foto]')) { this.shadowRoot.getElementById('galleria').click(); return; }
      if (e.target.closest('[data-cambio]')) { this._cambio = { tipo: this._contatore() }; this._firma = null; this._render(); return; }
      if (e.target.closest('[data-cambio-no]')) { this._cambio = null; this._firma = null; this._render(); return; }
      if (e.target.closest('[data-cambio-ok]')) { this._confermaCambio(); return; }
      if (e.target.closest('[data-conf-no]')) { this._confFiltro = null; this._firma = null; this._render(); return; }
      if (e.target.closest('[data-conf-ok]')) { const cod = this._confFiltro; this._confFiltro = null; this._firma = null; this._render(); this._cambiaFiltro(cod); return; }
      if (e.target.closest('[data-excel]')) { this._esportaExcel(); return; }
      if (e.target.closest('[data-salva]')) { this._salva(); return; }
      const punto = e.target.closest('[data-punto]');
      if (punto) { this._ultimaInterazione = Date.now(); this._scorriA(Number(punto.dataset.punto)); return; }
      const oggi = e.target.closest('[data-oggi]');
      if (oggi) { this._confFiltro = oggi.dataset.oggi; this._firma = null; this._render(); }
    });
    r.getElementById('contenuto').addEventListener('change', (e) => {
      const inp = e.target.closest('[data-data]');
      if (inp && inp.value) this._correggiFiltro(inp.dataset.data, inp.value);
    });

    r.querySelector('.intest').addEventListener('click', (e) => { if (e.target.closest('[data-excel]')) this._esportaExcel(); });
    r.getElementById('cam').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (file) this._fotoScelta(file);
    });
    r.getElementById('galleria').addEventListener('change', (e) => {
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

  _contatore() { return this._tipo === TAB_FILTRO ? this._contatoreBase : this._tipo; }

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
      cf: this._confFiltro,
      cb: this._cambio,
    });
    if (firma === this._firma) return;
    this._firma = firma;
    this._applicaTema();
    if (this._animando) this._fermaScorrimento();
    r.getElementById('contenuto').innerHTML = this._vista();
    r.getElementById('azioni').innerHTML = this._tipo === TAB_FILTRO ? '<button type="button" class="excel" style="visibility:hidden" tabindex="-1">📊 Excel</button>' : '<button type="button" class="excel" data-excel="1">📊 Excel</button>';
    if (this._tipo === TAB_FILTRO) this._posizionaCarosello();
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
    const sfondo = r.getElementById('sfondo');
    if (t.icona === 'goccia') sfondo.innerHTML = SVG_GOCCIA;
    else if (t.icona === 'fiamma') sfondo.innerHTML = SVG_FIAMMA;
    else sfondo.innerHTML = '';
    const ov = r.getElementById('ov');
    ov.style.setProperty('--acc', t.acc);
    ov.style.setProperty('--chiaro', t.chiaro);
  }

  _switch() {
    return this._tabs().map((x) =>
      `<button type="button" data-tipo-sel="${x}" class="${x === this._tipo ? 'attivo' : ''}">${ETICHETTE_TAB[x] || x}</button>`).join('');
  }

  _destraFiltri() {
    const oggi = new Date();
    oggi.setHours(0, 0, 0, 0);
    const info = FILTRI_INFO.map((f) => {
      const lista = (this._filtri && this._filtri[f.cod]) || [];
      const ultimo = lista.length ? lista[lista.length - 1] : null;
      const precedenti = lista.slice(0, -1).reverse().slice(0, 5);
      let scadenza = null;
      let giorni = null;
      if (ultimo) {
        scadenza = new Date(`${ultimo}T00:00`);
        scadenza.setMonth(scadenza.getMonth() + f.mesi);
        giorni = Math.round((scadenza - oggi) / 86400000);
      }
      return { ...f, ultimo, precedenti, scadenza, giorni };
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
      const storico = f.precedenti.length
        ? `<div class="storico-cambi"><h4>Cambi precedenti</h4>${f.precedenti.map((d) => `<div>${new Date(`${d}T00:00`).toLocaleDateString('it-IT')}</div>`).join('')}</div>`
        : '';
      return `<div class="colf" style="--c:${f.colore}">
        <div class="dentro">
          <div class="cod">${f.cod}</div>
          <div class="durata">${f.mesi} mesi</div>
          <label class="lbl">Ultimo cambio
            <input type="date" data-data="${f.cod}" value="${f.ultimo || ''}">
          </label>
          <div class="scad">Scadenza<br><b>${f.scadenza ? f.scadenza.toLocaleDateString('it-IT') : '—'}</b></div>
          <div class="stato ${classe}">${stato}</div>
          ${storico}
        </div>
        <img class="foto-colonna" src="${f.foto}" alt="${f.cod}">
        <button type="button" class="btn-oggi" data-oggi="${f.cod}">Sostituita</button>
      </div>`;
    }).join('');

    return `
      <div class="nome">Filtri WaterDrop</div>
      ${avviso}
      <div class="carosello">${colonne}</div>
      <div class="punti">${FILTRI_INFO.map((_, i) => `<span class="punto" data-punto="${i}"></span>`).join('')}</div>
      <div class="msg ${this._msgFiltri && this._msgFiltri.err ? 'err' : ''}">${this._msgFiltri ? this._msgFiltri.testo : ''}</div>
      ${this._confFiltro ? this._confHtml(this._confFiltro) : ''}`;
  }

  _confHtml(cod) {
    const f = FILTRI_INFO.find((x) => x.cod === cod);
    return `<div class="conf-ov"><div class="conf-box" style="--c:${f.colore}">
      <div class="conf-tit">Confermi la sostituzione della cartuccia ${cod}?</div>
      <div class="conf-sub">La data di oggi diventa l'ultimo cambio e la scadenza si ricalcola con la stessa durata (${f.mesi} mesi).</div>
      <div class="conf-foot"><button type="button" class="secondario" data-conf-no="1">Annulla</button><button type="button" data-conf-ok="1" style="background:var(--c)">Conferma</button></div>
    </div></div>`;
  }

  async _cambiaFiltro(cartuccia) {
    await this._chiamaFiltro('cambia_filtro', { cartuccia }, `Cambio di ${cartuccia} registrato`);
  }

  async _correggiFiltro(cartuccia, data) {
    await this._chiamaFiltro('correggi_filtro', { cartuccia, data }, `Ultimo cambio di ${cartuccia} aggiornato`);
  }

  async _chiamaFiltro(servizio, payload, testo) {
    try {
      await this._hass.callService('letture_contatori', servizio, payload);
      this._msgFiltri = { err: false, testo };
      this._filtri = null;
      this._caricaFiltri();
    } catch (e) {
      this._msgFiltri = { err: true, testo: 'Errore: ' + ((e && e.message) || 'impossibile salvare') };
      this._firma = null;
      this._render();
    }
  }

  _sinistra(tipo) {
    const c = this._config(tipo);
    const storico = (this._storico && this._storico[tipo]) || [];
    const ultimo = storico[storico.length - 1];
    const st = this._statistiche(storico);
    const attuale = this._valoreAttuale(tipo);
    const pendente = this._pendente[tipo];
    const fotoAllegata = !!this._foto[tipo];
    const msg = this._messaggio && this._messaggio.tipo === tipo ? this._messaggio : null;
    const switch_ = this._switch();

    if (!this._hass.states[c.entity]) {
      return `<div class="switch switch-mini">${switch_}</div><div class="sub">Entità ${c.entity} non trovata: controlla la configurazione.</div>`;
    }

    return `
      <div class="nome">Contatore ${tipo}</div>
      <div class="switch switch-mini">${switch_}</div>
      <div class="val">${attuale !== null ? `${this._fmt(attuale)}<small>m³</small>` : '<small>nessuna lettura</small>'}</div>
      ${ultimo ? `<div class="sub">Ultima lettura: <span class="dc0">${this._data(ultimo.data)}</span></div>` : ''}
      <div class="stat">
        <div class="box b-oggi"><b>${this._fmt(st.oggi)} m³</b><span>Giorno</span></div>
        <div class="box b-settimana"><b>${this._fmt(st.settimana)} m³</b><span>Settimana</span></div>
        <div class="box b-mese"><b>${this._fmt(st.mese)} m³</b><span>Mese</span></div>
        <div class="box b-anno"><b>${this._fmt(st.anno)} m³</b><span>Annuo</span></div>
      </div>
      <div class="totali">
        <span>Totale ultimi 12 mesi: <b>${this._fmt(st.totale12)} m³</b></span>
        <span>Media: <b>${this._fmt(st.mediaMese)} m³</b> al mese</span>
      </div>
      <div class="fondo">
        <div class="riga">
          <div class="campo ${pendente == null ? 'vuoto' : ''}" data-apri="1">${pendente == null ? 'Nuova lettura' : this._fmt(pendente) + ' m³'}</div>
          <button type="button" data-salva="1" ${pendente == null ? 'disabled' : ''}>Salva</button>
          <button type="button" data-foto="1" class="${fotoAllegata ? 'foto-ok' : 'secondario'}">🖼 Carica foto${fotoAllegata ? ' ✓' : ''}</button>
        </div>
        <div class="riga-sec"><button type="button" class="secondario" data-cambio="1">Cambio contatore</button></div>
        <div class="msg ${msg && msg.err ? 'err' : ''}">${msg ? msg.testo : ''}</div>
      </div>`;
  }

  _vista() {
    const tipo = this._tipo;
    if (tipo === TAB_FILTRO) {
      return `<div class="corpo filtro-view"><div class="colsx">${this._sinistra(this._contatoreBase)}</div><div class="coldx">${this._destraFiltri()}</div></div>${this._cambio ? this._cambioHtml(this._cambio.tipo) : ''}`;
    }
    const c = this._config(tipo);
    if (!this._hass.states[c.entity]) {
      return `<div class="barra-top"><div class="switch">${this._switch()}</div></div><div class="sub">Entità ${c.entity} non trovata: controlla la configurazione.</div>`;
    }
    const storico = (this._storico && this._storico[tipo]) || [];
    const periodo = this._periodi[tipo] || 'mesi';
    const st = this._statistiche(storico);
    const per = PERIODI.map(([k, nome, colore]) =>
      `<button type="button" data-periodo="${k}" style="--pc:${colore}" class="${k === periodo ? 'attivo' : ''}">${nome}</button>`).join('');
    const ultime = storico.slice(-5).reverse().map((x, i) =>
      `<div class="ultima-riga"><span class="dc${i}">${this._data(x.data)}</span><b>${this._fmt(x.valore)} m³${x.consumo != null ? ` (+${this._fmt(x.consumo)})` : ''}</b></div>`).join('');
    const destra = `
      <div class="per">${per}</div>
      ${storico.length ? this._grafico(st.ints, periodo) : '<div class="sub">Nessun dato ancora.</div>'}
      ${ultime ? `<div class="ultime"><h3>Ultime letture</h3>${ultime}</div>` : ''}
      ${this._confrontoMensile(storico)}`;
    return `<div class="corpo"><div class="colsx">${this._sinistra(tipo)}</div><div class="coldx">${destra}</div></div>${this._cambio ? this._cambioHtml(this._cambio.tipo) : ''}`;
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
    const tipo = this._contatore();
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
    const p = this.shadowRoot.getElementById('pop-msg');
    p.textContent = letto != null
      ? 'Numero riconosciuto dalla foto: controllalo e premi Imposta.'
      : 'Numero non riconosciuto: inserisci la lettura a mano.';
    p.className = 'pop-msg' + (letto != null ? ' ok' : '');
  }

  _apriPopup(valoreIniziale) {
    const tipo = this._contatore();
    let base = this._pendente[tipo] != null ? this._pendente[tipo] : (this._valoreAttuale(tipo) || 0);
    if (valoreIniziale != null) base = valoreIniziale;
    const nInt = base >= SOGLIA_SEI_CIFRE ? 6 : 5;
    const intero = Math.floor(base);
    const decimali = Math.round((base - intero) * Math.pow(10, CIFRE_DECIMALI));
    const cifreInt = String(intero).padStart(nInt, '0').slice(-nInt).split('').map(Number);
    const cifreDec = String(decimali).padStart(CIFRE_DECIMALI, '0').split('').map(Number);
    this._popup = { tipo, nInt, cifre: [...cifreInt, ...cifreDec] };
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
      const classe = k >= this._popup.nInt ? 'col dec' : 'col';
      const sep = k === this._popup.nInt ? '<span class="virgola">,</span>' : '';
      return `${sep}<div class="${classe}" data-k="${k}">
        <div class="n">${sopra}</div><div class="n cur">${d}</div><div class="n">${sotto}</div>
      </div>`;
    }).join('');
    this.shadowRoot.getElementById('ruote').innerHTML = colonne;
  }

  _valoreRuote() {
    const cifre = this._popup.cifre;
    const intero = Number(cifre.slice(0, this._popup.nInt).join(''));
    const decimali = Number(cifre.slice(this._popup.nInt).join('')) / Math.pow(10, CIFRE_DECIMALI);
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

  _cambioHtml(tipo) {
    return `<div class="conf-ov"><div class="conf-box">
      <div class="conf-tit">Cambio contatore ${tipo}</div>
      <div class="conf-sub">Lettura di partenza del nuovo contatore (di solito 0). I consumi e le statistiche restano continui.</div>
      <input type="number" id="cambio-val" class="cambio-in" min="0" step="0.001" value="0">
      <div class="conf-foot"><button type="button" class="secondario" data-cambio-no="1">Annulla</button><button type="button" data-cambio-ok="1">Conferma</button></div>
    </div></div>`;
  }

  async _confermaCambio() {
    const tipo = this._cambio && this._cambio.tipo;
    const el = this.shadowRoot.getElementById('cambio-val');
    const valore = el ? Number(el.value) : NaN;
    this._cambio = null;
    if (!tipo || !isFinite(valore) || valore < 0) {
      this._firma = null;
      this._render();
      return;
    }
    try {
      await this._hass.callService('letture_contatori', 'cambia_contatore', { tipo, valore });
      delete this._pendente[tipo];
      this._messaggio = { tipo, err: false, testo: `Contatore ${tipo} sostituito: ripartenza da ${this._fmt(valore)} m³` };
      this._storico = null;
    } catch (e) {
      this._messaggio = { tipo, err: true, testo: 'Errore: ' + ((e && e.message) || 'impossibile sostituire il contatore') };
    }
    this._firma = null;
    this._render();
    if (!this._storico) this._caricaStorico();
  }

  _confrontoMensile(storico) {
    const cons = storico.filter((r) => r.consumo != null);
    if (!cons.length) return '';
    const annoNuovo = Math.max(...cons.map((r) => new Date(r.data).getFullYear()));
    const annoVecchio = annoNuovo - 1;
    const mesi = Array.from({ length: 12 }, () => ({ nuovo: 0, vecchio: 0 }));
    cons.forEach((r) => {
      const d = new Date(r.data);
      if (d.getFullYear() === annoNuovo) mesi[d.getMonth()].nuovo += r.consumo;
      else if (d.getFullYear() === annoVecchio) mesi[d.getMonth()].vecchio += r.consumo;
    });
    const massimo = Math.max(1, ...mesi.flatMap((m) => [m.nuovo, m.vecchio]));
    const nomi = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
    const larghezza = (v) => Math.round((v / massimo) * 100);
    const righe = mesi.map((m, i) => {
      if (!m.nuovo && !m.vecchio) return '';
      return `<div class="cm-mese"><span class="cm-nome">${nomi[i]}</span>
        <div class="cm-riga"><span class="cm-anno">${annoVecchio}</span><div class="cm-track"><div class="cm-bar vecchio" style="width:${larghezza(m.vecchio)}%"></div></div><b>${this._fmt(m.vecchio)} m³</b></div>
        <div class="cm-riga"><span class="cm-anno">${annoNuovo}</span><div class="cm-track"><div class="cm-bar nuovo" style="width:${larghezza(m.nuovo)}%"></div></div><b>${this._fmt(m.nuovo)} m³</b></div>
      </div>`;
    }).join('');
    return `<div class="ultime confronto"><h3>Confronto mensile</h3>${righe}</div>`;
  }

  async _salva() {
    const tipo = this._contatore();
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

  _carouselEls() {
    const r = this.shadowRoot;
    const car = r.querySelector('.carosello');
    if (!car) return null;
    return { car, cols: [...car.querySelectorAll('.colf')], punti: [...r.querySelectorAll('.punto')] };
  }

  _passo(els) {
    return els.cols.length > 1 ? els.cols[1].offsetLeft - els.cols[0].offsetLeft : els.cols[0].offsetWidth;
  }

  _aggiornaCarosello() {
    const els = this._carouselEls();
    if (!els) return;
    els.cols.forEach((c, i) => {
      c.classList.toggle('attiva', i === this._idx);
      c.style.setProperty('--rot', i < this._idx ? '16deg' : (i > this._idx ? '-16deg' : '0deg'));
    });
    els.punti.forEach((p, i) => p.classList.toggle('attivo', i === this._idx));
  }

  _posizionaCarosello() {
    const els = this._carouselEls();
    if (!els) return;
    this._idx = Math.min(this._idx || 0, els.cols.length - 1);
    els.car.style.scrollSnapType = 'none';
    els.car.scrollLeft = this._idx * this._passo(els);
    els.car.style.scrollSnapType = '';
    this._aggiornaCarosello();
  }

  _fermaScorrimento() {
    this._tokenAnim += 1;
    this._animando = false;
    const els = this._carouselEls();
    if (els) els.car.style.scrollSnapType = '';
  }

  _scorriA(idx) {
    const els = this._carouselEls();
    if (!els) return;
    const target = idx * this._passo(els);
    const start = els.car.scrollLeft;
    const token = this._tokenAnim + 1;
    this._tokenAnim = token;
    this._animando = true;
    els.car.style.scrollSnapType = 'none';
    const durata = 1600;
    const t0 = performance.now();
    const passo = (now) => {
      if (this._tokenAnim !== token) return;
      const p = Math.min(1, (now - t0) / durata);
      const e = 0.5 - 0.5 * Math.cos(Math.PI * p);
      els.car.scrollLeft = start + (target - start) * e;
      if (p < 1) {
        requestAnimationFrame(passo);
      } else {
        this._animando = false;
        this._idx = idx;
        els.car.style.scrollSnapType = '';
        this._aggiornaCarosello();
      }
    };
    requestAnimationFrame(passo);
  }

  _autoTick() {
    if (this._tipo !== TAB_FILTRO || this._animando) return;
    const els = this._carouselEls();
    if (!els || els.cols.length < 2) return;
    const senzaScorrimento = els.car.scrollWidth <= els.car.clientWidth + 2;
    if (senzaScorrimento) {
      // tutte e tre visibili: l'evidenziazione passa di colonna in colonna
      if (Date.now() - (this._ultimoCiclo || 0) < 3000) return;
      this._ultimoCiclo = Date.now();
      this._idx = (this._idx + 1) % els.cols.length;
      this._aggiornaCarosello();
      return;
    }
    if (Date.now() - this._ultimaInterazione < 5000) return;
    this._scorriA((this._idx + 1) % els.cols.length);
  }

  static getStubConfig() { return {}; }
}

customElements.define('letture-card', LettureCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'letture-card', name: 'Letture contatori', description: 'Lettura gas e acqua con fotocamera, statistiche e filtri WaterDrop' });
console.info(`%c LETTURE-CARD %c v${LETTURE_VERSION} `, 'color:#fff;background:#fb923c;font-weight:700', 'color:#fb923c;background:#0f2a4a;font-weight:700');
