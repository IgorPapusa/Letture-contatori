// Card Letture contatori (v1.0.0): lettura gas e acqua da input_number, salvataggio e storico.
const LETTURE_VERSION = '1.0.0';
class LettureCard extends HTMLElement {
  setConfig(config) {
    this._cfg = {
      titolo: config.titolo || 'Letture contatori',
      contatori: config.contatori || [
        { nome: 'Acqua', entity: config.acqua || 'input_number.lettura_contatore_acqua', unita: 'm³' },
        { nome: 'Gas', entity: config.gas || 'input_number.lettura_contatore_gas', unita: 'm³' },
      ],
    };
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this._built = false;
  }

  getCardSize() { return 4; }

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
        .val { font-size: 26px; font-weight: 800; margin: 4px 0 10px; }
        .val small { font-size: 14px; color: rgba(255,255,255,.6); margin-left: 4px; }
        .riga { display: flex; gap: 8px; }
        input { flex: 1; min-width: 0; height: 36px; box-sizing: border-box; padding: 0 10px; border-radius: 12px; border: 1.5px solid rgba(255,255,255,.15); background: rgba(0,0,0,.25); color: #fff; font-size: 14px; }
        button { height: 36px; padding: 0 14px; border-radius: 12px; border: none; background: linear-gradient(135deg,#22c55e,#15803d); color: #fff; font-weight: 700; cursor: pointer; }
        button:disabled { opacity: .5; cursor: default; }
        .msg { font-size: 13px; min-height: 18px; margin-top: 8px; color: #4ade80; }
        .msg.err { color: #f87171; }
        .storico { font-size: 12px; color: rgba(255,255,255,.65); margin-top: 8px; line-height: 1.6; }
        .sub { font-size: 12px; color: rgba(255,255,255,.6); }
      </style>
      <ha-card><h2 id="titolo"></h2><div id="lista"></div></ha-card>`;
    this.shadowRoot.getElementById('lista').addEventListener('click', (e) => {
      const b = e.target.closest('[data-salva]');
      if (b) this._salva(Number(b.dataset.salva));
    });
  }

  _storico() {
    try { return JSON.parse(localStorage.getItem('letture-card-storico') || '{}'); } catch (e) { return {}; }
  }

  _scrivi_storico(st) {
    try { localStorage.setItem('letture-card-storico', JSON.stringify(st)); } catch (e) {}
  }

  _num(v) {
    return Number(String(v).replace(',', '.'));
  }

  _fmt(v) {
    return Number(v).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
  }

  _render() {
    const r = this.shadowRoot;
    r.getElementById('titolo').textContent = this._cfg.titolo;
    const st = this._storico();
    const lista = r.getElementById('lista');
    // render solo se cambiano i valori: così non si cancella quello che stai scrivendo
    const firma = this._cfg.contatori.map((c) => (this._hass.states[c.entity] || {}).state).join('|') + JSON.stringify(st);
    if (firma === this._firma) return;
    this._firma = firma;
    const vecchio = lista.innerHTML;
    lista.innerHTML = this._cfg.contatori.map((c, i) => {
      const s = this._hass.states[c.entity];
      if (!s) return `<div class="blocco"><div class="nome">${c.nome}</div><div class="sub">Entità ${c.entity} non trovata</div></div>`;
      const righe = (st[c.entity] || []).slice(-5).reverse()
        .map((x) => `${x.data}: ${this._fmt(x.valore)} ${c.unita}${x.consumo != null ? ` (consumo ${this._fmt(x.consumo)} ${c.unita})` : ''}`).join('<br>');
      return `<div class="blocco">
        <div class="nome">${c.nome}</div>
        <div class="val">${this._fmt(s.state)}<small>${c.unita}</small></div>
        <div class="riga">
          <input id="in_${i}" type="text" inputmode="decimal" placeholder="Nuova lettura">
          <button type="button" data-salva="${i}">Salva</button>
        </div>
        <div class="msg" id="msg_${i}"></div>
        ${righe ? `<div class="storico"><b>Ultime letture</b><br>${righe}</div>` : ''}
      </div>`;
    }).join('');
    if (vecchio === '') this._firma = firma;
  }

  async _salva(i) {
    const c = this._cfg.contatori[i];
    const r = this.shadowRoot;
    const msg = r.getElementById(`msg_${i}`);
    const input = r.getElementById(`in_${i}`);
    const attuale = this._num(this._hass.states[c.entity].state);
    const nuovo = this._num(input.value);
    if (!isFinite(nuovo)) { msg.className = 'msg err'; msg.textContent = 'Scrivi un numero valido'; return; }
    if (nuovo < attuale) { msg.className = 'msg err'; msg.textContent = `La lettura non può essere più bassa di ${this._fmt(attuale)}`; return; }
    try {
      await this._hass.callService('input_number', 'set_value', { entity_id: c.entity, value: nuovo });
      const consumo = nuovo - attuale;
      const st = this._storico();
      const lista = st[c.entity] || [];
      lista.push({ data: new Date().toLocaleDateString('it-IT'), valore: nuovo, consumo: lista.length || attuale ? consumo : null });
      st[c.entity] = lista.slice(-10);
      this._scrivi_storico(st);
      this._firma = null;
      msg.className = 'msg';
      msg.textContent = `Lettura salvata. Consumo: ${this._fmt(consumo)} ${c.unita}`;
      input.value = '';
      this._render();
    } catch (e) {
      msg.className = 'msg err';
      msg.textContent = 'Errore: ' + ((e && e.message) || 'impossibile salvare');
    }
  }

  static getStubConfig() { return {}; }
}
customElements.define('letture-card', LettureCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'letture-card', name: 'Letture contatori', description: 'Lettura gas e acqua con storico' });
console.info(`%c LETTURE-CARD %c v${LETTURE_VERSION} `, 'color:#fff;background:#fb923c;font-weight:700', 'color:#fb923c;background:#0f2a4a;font-weight:700');
