// Card Letture contatori v1.1.0: valori, statistiche, grafico per periodo e ultime letture.
const LETTURE_VERSION = '1.1.0';
const CONTATORI_DEFAULT = [
  { tipo: 'Acqua', entity: 'input_number.lettura_contatore_acqua' },
  { tipo: 'Gas', entity: 'input_number.lettura_contatore_gas' },
];
const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const PERIODI = [['giorni', 'Giorni'], ['settimane', 'Settimane'], ['mesi', 'Mesi'], ['anni', 'Anni']];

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
    this._periodi = {};
  }

  getCardSize() { return 6 + this._cfg.contatori.length * 9; }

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
        ha-card { background: #0f2a4a; color: #fff; padding: 16px; border-radius: 16px; box-sizing: border-box; min-height: 100%; }
        h2 { margin: 0 0 14px; font-size: 16px; letter-spacing: .5px; color: #fb923c; text-transform: uppercase; }
        .blocco { border: 1.5px solid rgba(255,255,255,.15); border-radius: 14px; padding: 12px 14px; margin-bottom: 12px; background: rgba(0,0,0,.2); }
        .nome { font-weight: 700; font-size: 15px; }
        .val { font-size: 26px; font-weight: 800; margin: 4px 0 2px; }
        .val small { font-size: 14px; color: rgba(255,255,255,.6); margin-left: 4px; }
        .sub { font-size: 12px; color: rgba(255,255,255,.65); margin-top: 3px; }
        .stat { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 10px 0; }
        .box { background: rgba(255,255,255,.06); border-radius: 10px; padding: 8px 4px; text-align: center; }
        .box b { display: block; font-size: 14px; }
        .box span { font-size: 10px; color: rgba(255,255,255,.6); }
        .per { display: flex; gap: 4px; margin: 8px 0; }
        .per button { flex: 1; height: 28px; font-size: 12px; background: rgba(255,255,255,.08); color: #fff; font-weight: 500; }
        .per button.attivo { background: #10b981; font-weight: 700; }
        .grafico { display: flex; gap: 3px; height: 110px; align-items: flex-end; margin-top: 6px; }
        .barra { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; }
        .colonna { width: 100%; height: 88px; display: flex; align-items: flex-end; }
        .fill { width: 100%; background: #10b981; border-radius: 3px 3px 0 0; min-height: 1px; }
        .etich { font-size: 9px; color: rgba(255,255,255,.6); margin-top: 3px; white-space: nowrap; }
        .totali { display: flex; justify-content: space-between; font-size: 12px; color: rgba(255,255,255,.65); margin-top: 6px; }
        .ultime { margin-top: 10px; }
        .ultime h3 { margin: 0 0 4px; font-size: 13px; }
        .ultima-riga { display: flex; justify-content: space-between; font-size: 12px; padding: 4px 0; border-top: 1px solid rgba(255,255,255,.08); }
        .riga { display: flex; gap: 8px; margin-top: 10px; }
        input { flex: 1; min-width: 0; height: 36px; box-sizing: border-box; padding: 0 10px; border-radius: 12px; border: 1.5px solid rgba(255,255,255,.15); background: rgba(0,0,0,.25); color: #fff; font-size: 14px; }
        button { height: 36px; padding: 0 14px; border-radius: 12px; border: none; background: linear-gradient(135deg,#22c55e,#15803d); color: #fff; font-weight: 700; cursor: pointer; }
        button:disabled { opacity: .5; cursor: default; }
        button.secondario { background: rgba(255,255,255,.1); font-weight: 500; }
        .msg { font-size: 13px; min-height: 18px; margin-top: 8px; color: #4ade80; }
        .msg.err { color: #f87171; }
        .versione { font-size: 11px; color: rgba(255,255,255,.4); text-align: right; margin-top: 4px; }
      </style>
      <ha-card>
        <h2 id="titolo"></h2>
        <div id="lista"></div>
        <div class="versione">v${LETTURE_VERSION}</div>
      </ha-card>`;
    this.shadowRoot.getElementById('lista').addEventListener('click', (e) => {
      const per = e.target.closest('[data-periodo]');
      if (per) {
        this._periodi[per.dataset.tipo] = per.dataset.periodo;
        this._firma = null;
        this._render();
        return;
      }
      const b = e.target.closest('[data-salva]');
      if (b) this._salva(Number(b.dataset.salva));
    });
  }

  _num(v) { return Number(String(v).replace(',', '.')); }

  _fmt(v) {
    return Number(v || 0).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
  }

  _data(v) {
    return v ? new Date(v).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '';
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
      s: this._cfg.contatori.map((c) => { const s = this._hass.states[c.entity]; return s ? s.state : null; }),
      sens: this._cfg.contatori.map((c) => { const s = this._hass.states[`sensor.letture_${c.tipo.toLowerCase()}`]; return s ? s.last_updated : null; }),
      st: this._storico ? Object.values(this._storico).map((a) => a.length) : null,
      p: this._periodi,
      m: this._messaggio,
    });
    if (firma === this._firma) return;
    this._firma = firma;
    r.getElementById('lista').innerHTML = this._cfg.contatori.map((c, i) => this._blocco(c, i)).join('');
  }

  _blocco(c, i) {
    const s = this._hass.states[c.entity];
    if (!s) {
      return `<div class="blocco"><div class="nome">${c.tipo}</div>
        <div class="sub">Entità ${c.entity} non trovata: controlla il nome in configurazione.</div></div>`;
    }
    const storico = (this._storico && this._storico[c.tipo]) || [];
    const ultimo = storico[storico.length - 1];
    const periodo = this._periodi[c.tipo] || 'mesi';
    const st = this._statistiche(storico);
    const haValore = isFinite(Number(s.state));
    const valore = haValore ? `${this._fmt(s.state)}<small>m³</small>` : '<small>nessuna lettura</small>';
    const msg = this._messaggio && this._messaggio.i === i ? this._messaggio : null;

    const per = PERIODI.map(([k, nome]) =>
      `<button type="button" data-periodo="${k}" data-tipo="${c.tipo}" class="${k === periodo ? 'attivo' : ''}">${nome}</button>`).join('');

    const ultime = storico.slice(-5).reverse().map((x) =>
      `<div class="ultima-riga"><span>${this._data(x.data)}</span><b>${this._fmt(x.valore)} m³${x.consumo != null ? ` (+${this._fmt(x.consumo)})` : ''}</b></div>`).join('');

    return `<div class="blocco">
      <div class="nome">Contatore ${c.tipo}</div>
      <div class="val">${valore}</div>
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
        <input id="in_${i}" type="text" inputmode="decimal" placeholder="Nuova lettura">
        <button type="button" data-salva="${i}">Salva</button>
        <button type="button" class="secondario" disabled title="Disponibile nella versione 1.2.0">📷 Foto</button>
      </div>
      <div class="msg ${msg && msg.err ? 'err' : ''}" id="msg_${i}">${msg ? msg.testo : ''}</div>
    </div>`;
  }

  async _salva(i) {
    const c = this._cfg.contatori[i];
    const input = this.shadowRoot.getElementById(`in_${i}`);
    const s = this._hass.states[c.entity];
    const nuovo = this._num(input.value);
    const attuale = s ? Number(s.state) : NaN;

    if (!isFinite(nuovo)) {
      this._messaggio = { i, err: true, testo: 'Scrivi un numero valido' };
    } else if (isFinite(attuale) && nuovo < attuale) {
      this._messaggio = { i, err: true, testo: `La lettura non può essere più bassa di ${this._fmt(attuale)}` };
    } else {
      try {
        await this._hass.callService('letture_contatori', 'salva_lettura', { tipo: c.tipo, valore: nuovo });
        this._messaggio = { i, err: false, testo: 'Lettura salvata' };
        this._storico = null;
      } catch (e) {
        this._messaggio = { i, err: true, testo: 'Errore: ' + ((e && e.message) || 'impossibile salvare') };
      }
    }
    this._firma = null;
    this._render();
    if (!this._storico) this._caricaStorico();
  }

  static getStubConfig() { return {}; }
}

customElements.define('letture-card', LettureCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'letture-card', name: 'Letture contatori', description: 'Lettura gas e acqua con statistiche e grafici' });
console.info(`%c LETTURE-CARD %c v${LETTURE_VERSION} `, 'color:#fff;background:#fb923c;font-weight:700', 'color:#fb923c;background:#0f2a4a;font-weight:700');
