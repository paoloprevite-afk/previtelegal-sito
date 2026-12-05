(function () {
  'use strict';
  // Tasso di riferimento BCE in vigore il 1° gennaio e il 1° luglio di ogni semestre
  // (art. 5 d.lgs. 231/2002, comunicati MEF in Gazzetta Ufficiale). Maggiorazione: 8 punti.
  var SEMESTRI = [
    ['2013-01-01', 0.75], ['2013-07-01', 0.50], ['2014-01-01', 0.25], ['2014-07-01', 0.15],
    ['2015-01-01', 0.05], ['2015-07-01', 0.05], ['2016-01-01', 0.05], ['2016-07-01', 0.00],
    ['2017-01-01', 0.00], ['2017-07-01', 0.00], ['2018-01-01', 0.00], ['2018-07-01', 0.00],
    ['2019-01-01', 0.00], ['2019-07-01', 0.00], ['2020-01-01', 0.00], ['2020-07-01', 0.00],
    ['2021-01-01', 0.00], ['2021-07-01', 0.00], ['2022-01-01', 0.00], ['2022-07-01', 0.00],
    ['2023-01-01', 2.50], ['2023-07-01', 4.00], ['2024-01-01', 4.50], ['2024-07-01', 4.25],
    ['2025-01-01', 3.15], ['2025-07-01', 2.15], ['2026-01-01', 2.15], ['2026-07-01', 2.40]
  ];
  var MAGG = 8;
  var ULTIMO = '2026-12-31'; // fine dell'ultimo semestre con tasso pubblicato
  var FORFAIT = 40;
  var DAY = 86400000;
  var RIDOTTO = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function utc(s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function iso(t) { return new Date(t).toISOString().slice(0, 10); }
  function oggi() { var d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function it(t) { var s = iso(t).split('-'); return s[2] + '/' + s[1] + '/' + s[0]; }
  function fmt(v, dec) {
    dec = dec === undefined ? 2 : dec;
    var p = Math.abs(v).toFixed(dec).split('.');
    return (v < 0 ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dec ? ',' + p[1] : '');
  }
  function euro(v) { return fmt(v) + ' €'; }
  function pct(v) { return fmt(v) + '%'; }
  function semNome(i) { var s = SEMESTRI[i][0]; return (s.slice(5, 7) === '01' ? 'I' : 'II') + ' ' + s.slice(0, 4); }

  // Date: gg/mm/aaaa, aaaa-mm-gg o numero di serie di Excel
  function data(v) {
    if (typeof v === 'number') return v > 20000 && v < 80000 ? Date.UTC(1899, 11, 30) + Math.round(v) * DAY : null;
    var s = String(v || '').trim();
    if (/^\d{5}(\.\d+)?$/.test(s)) return data(parseFloat(s));
    var m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
    if (m) { var y = +m[3]; if (y < 100) y += 2000; return Date.UTC(y, +m[2] - 1, +m[1]); }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return null;
  }
  function importo(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v || '').replace(/[€\s]/g, '');
    if (!s) return null;
    if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    else s = s.replace(/,/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    var n = parseFloat(s);
    return isFinite(n) ? n : null;
  }

  // Interessi dal giorno dopo la scadenza al giorno del pagamento, semestre per semestre.
  function interessi(capitale, scad, pag) {
    var tot = 0, giorni = 0, oltre = false, parti = [];
    var start = scad + DAY;
    if (pag < start) return { tot: 0, giorni: 0, oltre: false, parti: parti };
    for (var i = 0; i < SEMESTRI.length; i++) {
      var a = utc(SEMESTRI[i][0]);
      var b = i + 1 < SEMESTRI.length ? utc(SEMESTRI[i + 1][0]) - DAY : utc(ULTIMO);
      var lo = Math.max(a, start), hi = Math.min(b, pag);
      if (hi >= lo) {
        var g = Math.round((hi - lo) / DAY) + 1, t = SEMESTRI[i][1] + MAGG, v = capitale * t * g / 36500;
        tot += v; giorni += g; parti.push({ i: i, giorni: g, valore: v, dal: lo, al: hi });
      }
    }
    if (pag > utc(ULTIMO)) {
      var lo2 = Math.max(utc(ULTIMO) + DAY, start), g2 = Math.round((pag - lo2) / DAY) + 1;
      if (g2 > 0) {
        var v2 = capitale * (SEMESTRI[SEMESTRI.length - 1][1] + MAGG) * g2 / 36500;
        tot += v2; giorni += g2; oltre = true; parti.push({ i: SEMESTRI.length - 1, giorni: g2, valore: v2, dal: lo2, al: pag, oltre: true });
      }
    }
    return { tot: tot, giorni: giorni, oltre: oltre, parti: parti };
  }

  var $ = function (id) { return document.getElementById(id); };
  var form = $('calc');
  if (!form) return;
  var righe = [];
  var corsa = 0;
  var modo = 'mano';      // mano | file
  var scadModo = 'unica'; // unica | piu
  var daFile = [];        // righe lette dal file

  // ---------- inserimento a mano: slot ----------
  function nuovoSlot(vals) {
    var n = $('t-slot').content.firstElementChild.cloneNode(true);
    vals = vals || {};
    n.querySelector('[name=importo]').value = vals.importo || '';
    n.querySelector('[name=data]').value = vals.data || '';
    n.querySelector('[name=pagato]').value = vals.pagato || '';
    n.querySelector('[name=nf]').value = vals.nf || 1;
    n.querySelector('.rm').addEventListener('click', function () { n.remove(); numera(); });
    $('slots').append(n);
    numera();
    return n;
  }
  function numera() {
    var s = $('slots').children;
    for (var i = 0; i < s.length; i++) {
      s[i].querySelector('.sn').textContent = scadModo === 'unica' ? 'Credito' : 'Scadenza ' + (i + 1);
      s[i].querySelector('.rm').hidden = scadModo === 'unica' || s.length < 2;
      s[i].querySelector('.ld').textContent = form.tipodata.value === 'ric' ? 'Data di ricevimento' : 'Scadenza';
    }
  }
  function setScad(m) {
    scadModo = m;
    form.querySelectorAll('[data-scad]').forEach(function (b) { var on = b.getAttribute('data-scad') === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $('h-unica').hidden = m !== 'unica'; $('h-piu').hidden = m !== 'piu';
    $('aggiungi').hidden = m !== 'piu';
    var s = $('slots');
    if (m === 'unica') { while (s.children.length > 1) s.lastElementChild.remove(); }
    if (!s.children.length) nuovoSlot();
    if (m === 'piu' && s.children.length < 2) nuovoSlot();
    numera();
  }
  function setModo(m) {
    modo = m;
    form.querySelectorAll('[data-modo]').forEach(function (b) { var on = b.getAttribute('data-modo') === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    $('p-mano').hidden = m !== 'mano'; $('p-file').hidden = m !== 'file';
  }
  function setTipoData(v) {
    form.tipodata.value = v;
    var ric = v === 'ric';
    $('l-tipo').hidden = !ric; $('l-termine').hidden = !ric;
    numera();
  }

  // ---------- lettura dei file ----------
  function leggiCSV(testo) {
    testo = testo.replace(/^﻿/, '');
    var prima = testo.split(/\r?\n/)[0] || '';
    var sep = ['\t', ';', ','].map(function (c) { return [c, prima.split(c).length]; }).sort(function (a, b) { return b[1] - a[1]; })[0][0];
    var out = [], riga = [], cella = '', q = false;
    for (var i = 0; i < testo.length; i++) {
      var ch = testo[i];
      if (q) {
        if (ch === '"') { if (testo[i + 1] === '"') { cella += '"'; i++; } else q = false; }
        else cella += ch;
      } else if (ch === '"') q = true;
      else if (ch === sep) { riga.push(cella); cella = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && testo[i + 1] === '\n') i++;
        riga.push(cella); out.push(riga); riga = []; cella = '';
      } else cella += ch;
    }
    if (cella || riga.length) { riga.push(cella); out.push(riga); }
    return out;
  }
  function leggiXLSX(buf) {
    var u = new Uint8Array(buf), dv = new DataView(buf);
    var e = u.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) return Promise.reject(new Error('zip'));
    var n = dv.getUint16(e + 10, true), off = dv.getUint32(e + 16, true), files = {};
    for (var i = 0; i < n; i++) {
      var comp = dv.getUint16(off + 10, true), cs = dv.getUint32(off + 20, true);
      var fl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true);
      var lho = dv.getUint32(off + 42, true);
      files[new TextDecoder().decode(u.subarray(off + 46, off + 46 + fl))] = { comp: comp, cs: cs, lho: lho };
      off += 46 + fl + xl + cl;
    }
    function leggi(nome) {
      var f = files[nome];
      if (!f) return Promise.resolve(null);
      var s = f.lho + 30 + dv.getUint16(f.lho + 26, true) + dv.getUint16(f.lho + 28, true);
      var d = u.slice(s, s + f.cs);
      if (f.comp === 0) return Promise.resolve(new TextDecoder().decode(d));
      if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('browser'));
      return new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    var foglio = Object.keys(files).filter(function (k) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(k); })
      .sort(function (a, b) { return parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)); })[0];
    return Promise.all([leggi('xl/sharedStrings.xml'), leggi(foglio)]).then(function (x) {
      var p = new DOMParser(), ss = [];
      if (x[0]) { var si = p.parseFromString(x[0], 'application/xml').getElementsByTagName('si'); for (var k = 0; k < si.length; k++) ss.push(si[k].textContent); }
      var doc = p.parseFromString(x[1] || '', 'application/xml'), rows = [];
      var rr = doc.getElementsByTagName('row');
      for (var r = 0; r < rr.length; r++) {
        var row = [], cc = rr[r].getElementsByTagName('c');
        for (var c = 0; c < cc.length; c++) {
          var ref = cc[c].getAttribute('r') || '', col = 0, lettere = ref.replace(/\d+/g, '');
          for (var j = 0; j < lettere.length; j++) col = col * 26 + lettere.charCodeAt(j) - 64;
          var t = cc[c].getAttribute('t'), vEl = cc[c].getElementsByTagName('v')[0], val;
          if (t === 's') val = ss[+(vEl ? vEl.textContent : 0)];
          else if (t === 'inlineStr' || t === 'str') val = cc[c].textContent;
          else val = vEl ? parseFloat(vEl.textContent) : '';
          row[(col || c + 1) - 1] = val;
        }
        rows.push(row);
      }
      return rows;
    });
  }
  function colonne(rows) {
    // cerca l'intestazione nelle prime righe
    var map = { imp: -1, scad: -1, ric: -1, pag: -1 }, h = -1;
    for (var r = 0; r < Math.min(rows.length, 6) && h < 0; r++) {
      var row = rows[r] || [];
      row.forEach(function (v, c) {
        if (typeof v !== 'string') return;
        var s = v.toLowerCase();
        if (map.imp < 0 && /(importo|totale|ammontare|valore|euro|€|dovuto|residuo)/.test(s)) map.imp = c;
        else if (map.scad < 0 && /scaden/.test(s)) map.scad = c;
        else if (map.pag < 0 && /(pagat|pagament|incass|saldat)/.test(s)) map.pag = c;
        else if (map.ric < 0 && /(data|ricev|emiss|fattura|documento)/.test(s)) map.ric = c;
      });
      if (map.imp >= 0 && (map.scad >= 0 || map.ric >= 0)) h = r;
      else map = { imp: -1, scad: -1, ric: -1, pag: -1 };
    }
    if (h < 0) {
      // senza intestazione: prima colonna di importi, poi le colonne di date in ordine
      var campione = rows.find(function (r) { return r && r.length; }) || [];
      var date = [];
      campione.forEach(function (v, c) {
        if (map.imp < 0 && importo(v) !== null && !(typeof v === 'number' && data(v) !== null && v > 30000)) map.imp = c;
        else if (data(v) !== null) date.push(c);
      });
      map.scad = date.length ? date[0] : -1;
      map.pag = date.length > 1 ? date[1] : -1;
    }
    return { map: map, h: h };
  }
  function caricaFile(file) {
    var box = $('letto');
    box.hidden = false; box.className = 'letto';
    box.textContent = 'Lettura di ' + file.name + '...';
    var xlsx = /\.xlsx$/i.test(file.name);
    var p = xlsx ? file.arrayBuffer().then(leggiXLSX) : file.text().then(leggiCSV);
    p.then(function (rows) {
      var c = colonne(rows), m = c.map;
      var intest = c.h >= 0 ? rows[c.h] : null;
      if (m.imp < 0 || (m.scad < 0 && m.ric < 0)) throw new Error('colonne');
      var usaRic = m.scad < 0;
      var colData = usaRic ? m.ric : m.scad;
      daFile = [];
      var scartate = 0;
      rows.forEach(function (r, i) {
        if (i <= c.h || !r) return;
        var imp = importo(r[m.imp]), d = data(r[colData]);
        if (imp === null && d === null) return;
        if (imp === null || d === null || imp <= 0) { scartate++; return; }
        daFile.push({ voce: 'Riga ' + (i + 1), importo: imp, data: d, pagato: m.pag >= 0 ? data(r[m.pag]) : null, nf: 1 });
      });
      if (!daFile.length) throw new Error('vuoto');
      setTipoData(usaRic ? 'ric' : 'scad');
      var nome = function (k) { return intest && typeof intest[k] === 'string' ? '«' + intest[k].trim() + '»' : 'colonna ' + String.fromCharCode(65 + k); };
      box.replaceChildren();
      var b = document.createElement('b');
      b.textContent = daFile.length + ' importi letti per ' + euro(daFile.reduce(function (s, x) { return s + x.importo; }, 0));
      var p1 = document.createElement('span');
      p1.textContent = 'Importo da ' + nome(m.imp) + ', ' + (usaRic ? 'data della fattura da ' : 'scadenza da ') + nome(colData) +
        (m.pag >= 0 ? ', pagamento da ' + nome(m.pag) : '') + '.' + (scartate ? ' ' + scartate + ' righe senza importo o data valida sono state saltate.' : '');
      box.append(b, p1);
      box.classList.add('ok');
    }).catch(function (err) {
      daFile = [];
      box.classList.add('no');
      box.textContent = err && err.message === 'browser' ? 'Questo browser non riesce ad aprire i file Excel: salva il file come CSV e riprova.' :
        'Non ho trovato una colonna con gli importi e una con le date. Controlla il file, oppure salvalo come CSV con le colonne Importo e Scadenza.';
    });
  }

  // ---------- raccolta dei dati ----------
  function leggi() {
    var tipo = form.tipo.value;
    var termine = parseInt(form.termine.value, 10);
    if (!isFinite(termine) || termine < 0) termine = tipo === 'ssn' ? 60 : 30;
    var ric = form.tipodata.value === 'ric';
    var alData = data(form.aldata.value) || oggi();
    var voci = [], errori = [];
    if (modo === 'file') {
      voci = daFile.slice();
      if (!voci.length) errori.push('Carica prima un file con importi e date.');
    } else {
      var s = $('slots').children;
      for (var i = 0; i < s.length; i++) {
        var nome = scadModo === 'unica' ? 'Credito' : 'Scadenza ' + (i + 1);
        var vi = s[i].querySelector('[name=importo]').value, vd = s[i].querySelector('[name=data]').value;
        if (!vi && !vd) continue;
        var imp = importo(vi), d = data(vd);
        if (imp === null || imp <= 0) { errori.push(nome + ': importo non leggibile.'); continue; }
        if (d === null) { errori.push(nome + ': manca la data.'); continue; }
        var vp = s[i].querySelector('[name=pagato]').value;
        var nf = parseInt(s[i].querySelector('[name=nf]').value, 10);
        voci.push({ voce: nome, importo: imp, data: d, pagato: vp ? data(vp) : null, nf: isFinite(nf) && nf > 0 ? nf : 1 });
      }
      if (!voci.length && !errori.length) errori.push('Inserisci almeno un importo con la sua data.');
    }
    var out = [];
    voci.forEach(function (v) {
      var scad = ric ? v.data + termine * DAY : v.data;
      var fine = v.pagato === null || v.pagato === undefined ? alData : v.pagato;
      if (scad + DAY < utc('2013-01-01')) { errori.push(v.voce + ': ritardo iniziato prima del 2013, fuori dal calcolo (vale la disciplina precedente).'); return; }
      var r = interessi(v.importo, scad, fine);
      out.push({ voce: v.voce, importo: v.importo, nf: v.nf, scad: scad, fine: fine, pagata: v.pagato !== null && v.pagato !== undefined, giorni: r.giorni, interessi: r.tot, oltre: r.oltre, parti: r.parti });
    });
    return { righe: out, errori: errori, lette: voci.length, termine: ric ? termine : null, forfait: form.forfait.checked };
  }

  function td(tr, txt, cls) { var c = tr.insertCell(); c.textContent = txt; if (cls) c.className = cls; return c; }

  // ---------- motore: mostra i passaggi reali del calcolo ----------
  function semGriglia() {
    var g = $('m-sem');
    g.replaceChildren();
    SEMESTRI.forEach(function (s, i) { var c = document.createElement('i'); c.title = semNome(i); g.append(c); });
  }
  function riga(testo) {
    var li = document.createElement('li');
    var t = document.createElement('span'); t.textContent = testo;
    var e = document.createElement('em'); e.textContent = '...';
    li.append(t, e);
    $('m-log').append(li);
    return e;
  }
  function attendi(ms, id) { return new Promise(function (res) { setTimeout(function () { res(id === corsa); }, RIDOTTO ? 0 : ms); }); }
  function anima(dur, fn, id) {
    return new Promise(function (res) {
      if (RIDOTTO) { fn(1); return res(id === corsa); }
      var t0 = performance.now();
      (function step(t) {
        if (id !== corsa) return res(false);
        var k = Math.min(1, (t - t0) / dur);
        fn(1 - Math.pow(1 - k, 3));
        if (k < 1) requestAnimationFrame(step); else res(true);
      })(t0);
    });
  }
  function avanza(p) { $('m-bar').style.width = (p * 100) + '%'; $('m-pct').textContent = Math.round(p * 100) + '%'; }

  function motore(r, tot) {
    var id = ++corsa;
    var n = r.righe.length;
    var extra = Math.min(1400, n * 6);
    $('m-log').replaceChildren();
    $('m-giorni').textContent = '0';
    semGriglia();
    var chips = $('m-sem').children;
    var usati = {};
    r.righe.forEach(function (x) { x.parti.forEach(function (p) { usati[p.i] = true; }); });
    var idx = Object.keys(usati).map(Number).sort(function (a, b) { return a - b; });
    var motoreEl = $('motore');
    motoreEl.hidden = false; motoreEl.classList.add('on');
    $('esito').hidden = true;
    avanza(0);
    motoreEl.scrollIntoView({ behavior: RIDOTTO ? 'auto' : 'smooth', block: 'start' });

    var e;
    return attendi(150, id).then(function (ok) {
      if (!ok) return false;
      e = riga('Lettura dei crediti');
      return anima(450 + extra * 0.3, function (k) { avanza(k * 0.15); e.textContent = Math.round(k * r.lette) + ' voci'; }, id);
    }).then(function (ok) {
      if (!ok) return false;
      e.textContent = n + (n === 1 ? ' voce' : ' voci') + ' per ' + euro(tot.capitale) + (r.errori.length ? ', ' + r.errori.length + ' da correggere' : '');
      e.parentNode.classList.add('ok');
      var prima = Math.min.apply(null, r.righe.map(function (x) { return x.scad; }));
      var ultima = Math.max.apply(null, r.righe.map(function (x) { return x.scad; }));
      e = riga(r.termine === null ? 'Verifica delle scadenze' : 'Calcolo delle scadenze a ' + r.termine + ' giorni');
      return anima(450, function (k) { avanza(0.15 + k * 0.1); }, id).then(function (ok2) {
        if (ok2) { e.textContent = prima === ultima ? 'scadenza ' + it(prima) : 'dal ' + it(prima) + ' al ' + it(ultima); e.parentNode.classList.add('ok'); }
        return ok2;
      });
    }).then(function (ok) {
      if (!ok) return false;
      e = riga('Ricostruzione dei tassi BCE semestre per semestre');
      return anima(700 + extra * 0.3, function (k) {
        avanza(0.25 + k * 0.25);
        var m = Math.round(k * idx.length);
        for (var j = 0; j < idx.length; j++) chips[idx[j]].classList.toggle('on', j < m);
        if (m) e.textContent = semNome(idx[m - 1]) + ' · ' + pct(SEMESTRI[idx[m - 1]][1] + MAGG);
      }, id);
    }).then(function (ok) {
      if (!ok) return false;
      if (idx.length) {
        var tassi = idx.map(function (i) { return SEMESTRI[i][1] + MAGG; });
        e.textContent = idx.length + (idx.length === 1 ? ' semestre' : ' semestri') + ', tasso da ' + pct(Math.min.apply(null, tassi)) + ' a ' + pct(Math.max.apply(null, tassi));
      } else e.textContent = 'nessun ritardo maturato';
      e.parentNode.classList.add('ok');
      e = riga('Interessi giorno per giorno');
      return anima(1000 + extra * 0.4, function (k) {
        avanza(0.5 + k * 0.35);
        $('m-giorni').textContent = fmt(Math.round(k * tot.giorni), 0);
        e.textContent = euro(k * tot.interessi);
      }, id);
    }).then(function (ok) {
      if (!ok) return false;
      e.textContent = euro(tot.interessi); e.parentNode.classList.add('ok');
      e = riga('Importi forfettari per costi di recupero');
      return anima(350, function (k) { avanza(0.85 + k * 0.1); }, id).then(function (ok2) {
        if (ok2) { e.textContent = r.forfait ? tot.nf + ' × 40 € = ' + euro(tot.forfait) : 'esclusi'; e.parentNode.classList.add('ok'); }
        return ok2;
      });
    }).then(function (ok) {
      if (!ok) return false;
      e = riga('Composizione del prospetto');
      return anima(300, function (k) { avanza(0.95 + k * 0.05); }, id).then(function (ok2) {
        if (ok2) { e.textContent = 'pronto'; e.parentNode.classList.add('ok'); motoreEl.classList.remove('on'); }
        return ok2;
      });
    });
  }

  // ---------- risultato ----------
  function grafico(r) {
    var el = $('grafico');
    el.replaceChildren();
    el.classList.remove('vis');
    var per = {};
    r.righe.forEach(function (x) { x.parti.forEach(function (p) { per[p.i] = (per[p.i] || 0) + p.valore; }); });
    var idx = Object.keys(per).map(Number).sort(function (a, b) { return a - b; });
    var max = Math.max.apply(null, idx.map(function (i) { return per[i]; })) || 1;
    idx.forEach(function (i, k) {
      var col = document.createElement('div'); col.className = 'col';
      var v = document.createElement('span'); v.className = 'v'; v.textContent = fmt(per[i], 0) + ' €';
      var wrap = document.createElement('div'); wrap.className = 'bw';
      var b = document.createElement('i'); b.style.height = Math.max(2, per[i] / max * 100) + '%';
      b.style.transitionDelay = (RIDOTTO ? 0 : k * 60) + 'ms';
      wrap.append(b);
      var l = document.createElement('span'); l.className = 'l'; l.textContent = semNome(i);
      var t = document.createElement('span'); t.className = 't'; t.textContent = pct(SEMESTRI[i][1] + MAGG);
      col.append(v, wrap, l, t);
      el.append(col);
    });
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('vis'); }); });
  }

  function contatore(el, val, dur, f) {
    if (RIDOTTO) { el.textContent = f(val); return; }
    var t0 = performance.now();
    (function step(t) {
      var k = Math.min(1, (t - t0) / dur);
      el.textContent = f(val * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }

  function mostra(r, tot) {
    var tb = $('esito-righe');
    tb.replaceChildren();
    var maxg = Math.max.apply(null, r.righe.map(function (x) { return x.giorni; })) || 1;
    r.righe.forEach(function (x) {
      var tr = tb.insertRow();
      td(tr, x.voce + (x.nf > 1 ? ' (' + x.nf + ' fatture)' : '')); td(tr, euro(x.importo), 'r'); td(tr, it(x.scad), 'r');
      td(tr, (x.pagata ? 'pagata il ' : 'al ') + it(x.fine), 'r');
      var c = tr.insertCell(); c.className = 'rit';
      var bar = document.createElement('i'); bar.style.width = 'calc((100% - 92px) * ' + (x.giorni / maxg).toFixed(4) + ')';
      var g = document.createElement('span'); g.textContent = x.giorni + ' gg';
      c.append(bar, g);
      td(tr, euro(x.interessi), 'r'); td(tr, x.forfait ? euro(x.forfait) : '-', 'r');
    });
    $('t-n').textContent = String(tot.fatture);
    $('t-capitale').textContent = euro(tot.capitale);
    $('t-interessi').textContent = euro(tot.interessi);
    $('t-forfait').textContent = euro(tot.forfait);
    $('k-giorni').textContent = fmt(tot.giorni, 0);
    $('k-medio').textContent = fmt(r.righe.length ? tot.giorni / r.righe.length : 0, 0) + ' gg';
    $('k-sem').textContent = String(tot.semestri);
    $('k-quota').textContent = pct(tot.capitale ? (tot.interessi + tot.forfait) / tot.capitale * 100 : 0);
    $('nota-oltre').hidden = !tot.oltre;
    var es = $('esito');
    es.hidden = false;
    es.classList.remove('vis');
    requestAnimationFrame(function () { requestAnimationFrame(function () { es.classList.add('vis'); }); });
    grafico(r);
    contatore($('t-totale'), tot.interessi + tot.forfait, 1200, euro);
  }

  var ultimoTot = null;
  var ver = $('verifica');
  if (ver) ver.addEventListener('click', function () {
    var f = document.querySelector('form.sf2');
    if (!f || !ultimoTot) return;
    var arg = f.querySelector('select[name=Argomento]');
    if (arg) Array.prototype.forEach.call(arg.options, function (o) { if (o.text === 'Crediti') arg.value = o.value; });
    var msg = f.querySelector('textarea[name=Messaggio]');
    if (msg && !msg.value.trim()) {
      var t = ultimoTot;
      msg.value = 'Vorrei far verificare il calcolo degli interessi di mora fatto sul sito: ' + t.fatture + (t.fatture === 1 ? ' fattura' : ' fatture') +
        ' per ' + euro(t.capitale) + ' di capitale, interessi ' + euro(t.interessi) + (t.forfait ? ' e risarcimento forfettario ' + euro(t.forfait) : '') +
        ', totale ' + euro(t.interessi + t.forfait) + '.';
    }
    setTimeout(function () { var n = f.querySelector('input[name=Nome]'); if (n) n.focus({ preventScroll: true }); }, 600);
  });

  function calcola(ev) {
    if (ev) ev.preventDefault();
    var r = leggi();
    righe = r.righe;
    var err = $('errori');
    err.replaceChildren();
    r.errori.forEach(function (m) { var li = document.createElement('li'); li.textContent = m; err.append(li); });
    err.hidden = !r.errori.length;
    if (!righe.length) { corsa++; $('motore').hidden = true; $('esito').hidden = true; return; }
    var tot = { capitale: 0, interessi: 0, forfait: 0, giorni: 0, nf: 0, fatture: 0, oltre: false, semestri: 0 };
    var sem = {};
    righe.forEach(function (x) {
      x.forfait = r.forfait && x.giorni > 0 ? FORFAIT * x.nf : 0;
      if (x.forfait) tot.nf += x.nf;
      tot.fatture += x.nf;
      tot.capitale += x.importo; tot.interessi += x.interessi; tot.forfait += x.forfait; tot.giorni += x.giorni;
      tot.oltre = tot.oltre || x.oltre;
      x.parti.forEach(function (p) { sem[p.i] = 1; });
    });
    tot.semestri = Object.keys(sem).length;
    var btn = form.querySelector('.go');
    btn.disabled = true;
    motore(r, tot).then(function (ok) {
      btn.disabled = false;
      if (ok) { ultimoTot = tot; mostra(r, tot); }
    });
  }

  // ---------- eventi ----------
  form.addEventListener('submit', calcola);
  form.querySelectorAll('[data-modo]').forEach(function (b) { b.addEventListener('click', function () { setModo(b.getAttribute('data-modo')); }); });
  form.querySelectorAll('[data-scad]').forEach(function (b) { b.addEventListener('click', function () { setScad(b.getAttribute('data-scad')); }); });
  $('aggiungi').addEventListener('click', function () { var n = nuovoSlot(); n.querySelector('[name=importo]').focus(); });
  form.tipodata.addEventListener('change', function () { setTipoData(form.tipodata.value); });
  form.tipo.addEventListener('change', function () { form.termine.value = form.tipo.value === 'ssn' ? 60 : 30; });
  $('file').addEventListener('change', function () { if (this.files[0]) caricaFile(this.files[0]); });
  var drop = $('drop');
  ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('hov'); }); });
  ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('hov'); }); });
  drop.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) caricaFile(f); });

  $('esempio').addEventListener('click', function () {
    setModo('mano'); setTipoData('scad'); setScad('piu');
    $('slots').replaceChildren();
    nuovoSlot({ importo: '12.400,00', data: '2025-03-16', nf: 3 });
    nuovoSlot({ importo: '8.950,50', data: '2025-05-19', nf: 2 });
    nuovoSlot({ importo: '21.300,00', data: '2025-07-09', pagato: '2025-11-30', nf: 4 });
    nuovoSlot({ importo: '4.780,00', data: '2026-03-13', nf: 1 });
    calcola();
  });
  function num(v) { return v.toFixed(2).replace('.', ','); }
  function esc(v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function totali() {
    var t = { capitale: 0, interessi: 0, forfait: 0, fatture: 0 };
    righe.forEach(function (x) { t.capitale += x.importo; t.interessi += x.interessi; t.forfait += x.forfait; t.fatture += x.nf; });
    return t;
  }

  // Prospetto dettagliato in Excel (CSV): una riga per ogni periodo di tasso
  $('scarica').addEventListener('click', function () {
    if (!righe.length) return;
    var rows = [['Prospetto di calcolo degli interessi moratori (d.lgs. 231/2002)'], ['Calcolo eseguito il', it(oggi())], [],
      ['Voce', 'Fatture', 'Capitale', 'Scadenza', 'Periodo dal', 'Periodo al', 'Giorni', 'Tasso BCE', 'Maggiorazione', 'Tasso applicato', 'Interessi del periodo']];
    righe.forEach(function (x) {
      x.parti.forEach(function (q) {
        var b = SEMESTRI[q.i][1];
        rows.push([x.voce, x.nf, num(x.importo), it(x.scad), it(q.dal), it(q.al), q.giorni, num(b) + '%', num(MAGG) + '%', num(b + MAGG) + '%', num(q.valore)]);
      });
      rows.push([x.voce + ' - totale interessi', '', '', '', '', '', x.giorni, '', '', '', num(x.interessi)]);
      if (x.forfait) rows.push([x.voce + ' - importo forfettario art. 6 (40 € x ' + x.nf + ')', '', '', '', '', '', '', '', '', '', num(x.forfait)]);
      rows.push([]);
    });
    var t = totali();
    rows.push(['Totale capitale', '', num(t.capitale)], ['Totale interessi moratori', '', '', '', '', '', '', '', '', '', num(t.interessi)],
      ['Totale importi forfettari', '', '', '', '', '', '', '', '', '', num(t.forfait)], ['TOTALE DOVUTO OLTRE AL CAPITALE', '', '', '', '', '', '', '', '', '', num(t.interessi + t.forfait)], [],
      ['Criteri: interesse semplice, senza capitalizzazione; capitale x tasso x giorni / 36.500; decorrenza dal giorno successivo alla scadenza; tasso di riferimento BCE del semestre maggiorato di 8 punti (art. 5 d.lgs. 231/2002).']);
    var csv = rows.map(function (r) { return r.map(function (v) { v = String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';'); }).join('\r\n');
    var url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    var a = document.createElement('a'); a.href = url; a.download = 'prospetto-interessi-di-mora.csv';
    document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });

  // Prospetto da allegare (pagina da stampare o salvare in PDF)
  var stp = $('stampa');
  if (stp) stp.addEventListener('click', function () {
    if (!righe.length) return;
    var w = window.open('', '_blank');
    if (!w) { alert('Il browser ha bloccato la finestra del prospetto: consenti i popup per questo sito e riprova.'); return; }
    var t = totali(), h = [];
    h.push('<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>Prospetto di calcolo degli interessi moratori</title><style>',
      '@page{size:A4;margin:18mm 16mm}body{font:10.5pt/1.45 Georgia,"Times New Roman",serif;color:#111;margin:0 auto;max-width:180mm;padding:12mm 0}',
      'h1{font-size:14pt;text-align:center;margin:0 0 2mm;text-transform:uppercase;letter-spacing:.04em}.sub{text-align:center;margin:0 0 8mm;font-size:10pt}',
      'h2{font-size:11pt;margin:7mm 0 2mm;border-bottom:1px solid #111;padding-bottom:1mm}table{width:100%;border-collapse:collapse;font-size:9.5pt;margin:2mm 0}',
      'th,td{border:1px solid #999;padding:1.2mm 1.6mm;text-align:right;white-space:nowrap}td.l,th.l{white-space:normal}th{background:#eee;font-weight:bold}td.l,th.l{text-align:left}tr.tot td{font-weight:bold;background:#f6f6f6}',
      '.crit{font-size:9.5pt}.crit li{margin:0 0 1mm}.riep td{font-size:10.5pt}.fin td{font-size:11.5pt;font-weight:bold}.firma{margin-top:12mm;font-size:9pt;color:#444}',
      '.no{margin:0 0 8mm;text-align:center}.no button{font:inherit;padding:2mm 6mm;cursor:pointer}@media print{.no{display:none}}tr{page-break-inside:avoid}</style></head><body>',
      '<p class="no"><button onclick="window.print()">Stampa o salva in PDF</button></p>',
      '<h1>Prospetto di calcolo degli interessi moratori</h1><p class="sub">ai sensi del d.lgs. 9 ottobre 2002, n. 231 - calcolo al ' + esc(it(data(form.aldata.value) || oggi())) + '</p>',
      '<h2>Criteri di calcolo</h2><ul class="crit">',
      '<li>Tasso: tasso di riferimento della Banca centrale europea in vigore il primo giorno di ciascun semestre, maggiorato di ' + num(MAGG) + ' punti percentuali (art. 5, d.lgs. 231/2002).</li>',
      '<li>Decorrenza: dal giorno successivo alla scadenza del termine di pagamento, fino al pagamento o alla data del calcolo.</li>',
      '<li>Formula: capitale x tasso annuo x giorni / 36.500, per ciascun periodo a tasso costante. Interesse semplice, senza capitalizzazione.</li>',
      t.forfait ? '<li>Importo forfettario di 40 euro per ciascuna fattura pagata in ritardo, a titolo di risarcimento dei costi di recupero (art. 6, d.lgs. 231/2002).</li>' : '',
      '</ul>');
    righe.forEach(function (x, n) {
      h.push('<h2>' + (n + 1) + '. ' + esc(x.voce) + (x.nf > 1 ? ' (' + x.nf + ' fatture)' : '') + '</h2>',
        '<p>Capitale ' + esc(euro(x.importo)) + ' - scadenza ' + esc(it(x.scad)) + ' - ' + (x.pagata ? 'pagata il ' : 'calcolo al ') + esc(it(x.fine)) + '</p>',
        '<table><thead><tr><th class="l">Periodo dal</th><th class="l">al</th><th>Giorni</th><th>Tasso BCE</th><th>Maggioraz.</th><th>Tasso applicato</th><th>Calcolo</th><th>Interessi</th></tr></thead><tbody>');
      x.parti.forEach(function (q) {
        var b = SEMESTRI[q.i][1];
        h.push('<tr><td class="l">' + it(q.dal) + '</td><td class="l">' + it(q.al) + '</td><td>' + q.giorni + '</td><td>' + esc(pct(b)) + '</td><td>' + esc(pct(MAGG)) + '</td><td>' + esc(pct(b + MAGG)) +
          (q.oltre ? '*' : '') + '</td><td>' + esc(fmt(x.importo)) + ' x ' + esc(fmt(b + MAGG)) + ' x ' + q.giorni + ' / 36.500</td><td>' + esc(euro(q.valore)) + '</td></tr>');
      });
      h.push('<tr class="tot"><td class="l" colspan="2">Totale interessi</td><td>' + x.giorni + '</td><td colspan="4"></td><td>' + esc(euro(x.interessi)) + '</td></tr>');
      if (x.forfait) h.push('<tr class="tot"><td class="l" colspan="7">Importo forfettario art. 6 (40 € x ' + x.nf + ')</td><td>' + esc(euro(x.forfait)) + '</td></tr>');
      h.push('</tbody></table>');
    });
    h.push('<h2>Riepilogo</h2><table class="riep"><tbody>',
      '<tr><td class="l">Capitale complessivo (' + t.fatture + (t.fatture === 1 ? ' fattura' : ' fatture') + ')</td><td>' + esc(euro(t.capitale)) + '</td></tr>',
      '<tr><td class="l">Interessi moratori</td><td>' + esc(euro(t.interessi)) + '</td></tr>',
      t.forfait ? '<tr><td class="l">Importi forfettari art. 6</td><td>' + esc(euro(t.forfait)) + '</td></tr>' : '',
      '<tr class="fin"><td class="l">Totale dovuto oltre al capitale</td><td>' + esc(euro(t.interessi + t.forfait)) + '</td></tr></tbody></table>',
      righe.some(function (x) { return x.oltre; }) ? '<p class="crit">* Semestre per cui il tasso non è ancora pubblicato: applicato l\'ultimo tasso noto.</p>' : '',
      '<p class="firma">Prospetto generato con il calcolatore di previtelegal.it il ' + esc(it(oggi())) + '. Tassi BCE: comunicati del Ministero dell\'economia e delle finanze pubblicati in Gazzetta Ufficiale.</p>',
      '</body></html>');
    w.document.open(); w.document.write(h.join('')); w.document.close();
  });

  // Tabella dei tassi
  var tt = $('tassi-righe');
  if (tt) {
    SEMESTRI.slice().reverse().forEach(function (s) {
      var t = utc(s[0]), tr = tt.insertRow();
      td(tr, (iso(t).slice(5, 7) === '01' ? '1° semestre ' : '2° semestre ') + iso(t).slice(0, 4));
      td(tr, pct(s[1]), 'r'); td(tr, pct(s[1] + MAGG), 'r');
    });
  }
  form.aldata.value = iso(oggi());
  setScad('unica');
  setTipoData('scad');
})();
