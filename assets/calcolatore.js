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
    ['2025-01-01', 3.15], ['2025-07-01', 2.15], ['2026-01-01', 2.15], ['2026-07-01', 2.40],
    ['2027-01-01', 2.90] // BCE 17.12.2026, in vigore dal 23.12.2026
  ];
  var MAGG = 8;
  var ULTIMO = '2027-06-30'; // fine dell'ultimo semestre con tasso pubblicato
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

  // Prospetto Excel (.xlsx) con la grafica del PDF e formule verificabili
  function rifCodice(al) {
    var hsh = 0, key = JSON.stringify(righe.map(function (x) { return [x.importo, x.scad, x.fine, x.nf]; })) + al;
    for (var k = 0; k < key.length; k++) hsh = (hsh * 31 + key.charCodeAt(k)) >>> 0;
    return 'PV-' + iso(oggi()).replace(/-/g, '') + '-' + ('0000' + hsh.toString(16).toUpperCase()).slice(-5);
  }
  var excelLib = null;
  function caricaExcel() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    if (excelLib) return excelLib;
    excelLib = new Promise(function (ok, ko) {
      var s = document.createElement('script'); s.src = 'assets/vendor/exceljs-4.4.0.min.js';
      s.onload = function () { ok(window.ExcelJS); }; s.onerror = function () { excelLib = null; ko(); };
      document.head.append(s);
    });
    return excelLib;
  }
  $('scarica').addEventListener('click', function () {
    if (!righe.length) return;
    var btn = this, lbl = btn.textContent;
    btn.disabled = true; btn.textContent = 'Preparo il file…';
    caricaExcel().then(function (X) { return creaExcel(X); }).then(function (buf) {
      var url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      var a = document.createElement('a'); a.href = url; a.download = 'Prospetto interessi di mora ' + rifCodice(data(form.aldata.value) || oggi()) + '.xlsx';
      document.body.append(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }).catch(function () { alert('Non sono riuscito a preparare il file Excel. Riprova tra poco.'); })
      .then(function () { btn.disabled = false; btn.textContent = lbl; });
  });

  function creaExcel(X) {
    var al = data(form.aldata.value) || oggi(), rif = rifCodice(al), t = totali();
    var INK = 'FF1F2126', RED = 'FFE5352B', GR = 'FF9A9DA5', GR2 = 'FF5A5D66', LN = 'FFE3E3E6', BG = 'FFF4F2EE';
    var EUR = '#,##0.00 "€"', PCT = '0.00"%"', DT = 'dd/mm/yyyy';
    var wb = new X.Workbook(); wb.creator = 'previtelegal.it'; wb.created = new Date();
    var ws = wb.addWorksheet('Prospetto', {
      views: [{ showGridLines: false }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: .6, right: .6, top: .7, bottom: .7, header: .3, footer: .3 } },
      headerFooter: { oddFooter: '&L&"Arial"&7&K9A9DA5' + rif + '  -  previtelegal.it&R&"Arial"&7&K9A9DA5Pagina &P di &N' }
    });
    ws.columns = [3, 14, 13, 13, 9, 11, 14, 15, 16, 16].map(function (w) { return { width: w }; });
    var f = function (o) { var b = { name: 'Arial', size: 9, color: { argb: INK } }; for (var k in o) b[k] = o[k]; return b; };
    var lab = function (c, v, col) { c.value = v.toUpperCase(); c.font = f({ size: 7, bold: true, color: { argb: col || GR } }); };
    var fill = function (c, argb) { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb } }; };
    var bot = function (row, c1, c2, argb, st) { for (var c = c1; c <= c2; c++) ws.getCell(row, c).border = { bottom: { style: st || 'thin', color: { argb: argb } } }; };
    var top = function (row, c1, c2, argb, st) { for (var c = c1; c <= c2; c++) { var b = ws.getCell(row, c).border || {}; b.top = { style: st || 'medium', color: { argb: argb } }; ws.getCell(row, c).border = b; } };
    var r = 1;
    // Fascia e intestazione
    ws.getRow(1).height = 5; for (var c = 2; c <= 10; c++) fill(ws.getCell(1, c), INK);
    ws.getRow(2).height = 8;
    ws.getRow(3).height = 30;
    ws.getCell('B3').value = { richText: [{ text: 'previte', font: f({ size: 20 }) }, { text: '.', font: f({ size: 20, bold: true, color: { argb: RED } }) }] };
    ws.getCell('B3').alignment = { vertical: 'middle' };
    [['G', 'Prospetto', rif], ['I', 'Calcolo al', it(al)], ['J', 'Generato il', it(oggi())]].forEach(function (m) {
      lab(ws.getCell(m[0] + '2'), m[1]); ws.getCell(m[0] + '2').alignment = { horizontal: 'right', vertical: 'bottom' };
      var cc = ws.getCell(m[0] + '3'); cc.value = m[2]; cc.font = f({ bold: true }); cc.alignment = { horizontal: 'right', vertical: 'top' };
    });
    ws.getRow(2).height = 14;
    // 01 Sintesi
    r = 6;
    ws.getCell(r, 2).value = { richText: [{ text: '01   ', font: f({ size: 7, bold: true, color: { argb: RED } }) }, { text: 'PROSPETTO DI CALCOLO', font: f({ size: 7, bold: true, color: { argb: GR } }) }] };
    r = 7; ws.getRow(r).height = 34; ws.mergeCells(r, 2, r, 10);
    ws.getCell(r, 2).value = 'Interessi moratori sulle transazioni commerciali'; ws.getCell(r, 2).font = f({ size: 22 }); ws.getCell(r, 2).alignment = { vertical: 'middle' };
    r = 8; ws.mergeCells(r, 2, r, 10);
    ws.getCell(r, 2).value = 'D.lgs. 9 ottobre 2002, n. 231 - interessi al ' + it(al) + ' - tasso BCE + ' + fmt(MAGG, 0) + ' punti'; ws.getCell(r, 2).font = f({ size: 9.5, color: { argb: GR2 } });
    var sintesi = 10;
    // posizioni: riempite dopo il dettaglio
    // 02 Dettaglio
    r = 19;
    ws.getCell(r, 2).value = { richText: [{ text: '02   ', font: f({ size: 7, bold: true, color: { argb: RED } }) }, { text: 'DETTAGLIO', font: f({ size: 7, bold: true, color: { argb: GR } }) }] };
    lab(ws.getCell(r, 10), 'Importi in euro'); ws.getCell(r, 10).alignment = { horizontal: 'right' };
    r = 20; ws.getRow(r).height = 24; ws.getCell(r, 2).value = 'Calcolo periodo per periodo'; ws.getCell(r, 2).font = f({ size: 15 }); ws.getCell(r, 2).alignment = { vertical: 'middle' };
    bot(r, 2, 10, INK, 'medium');
    r = 22;
    var totInt = [], totForf = [], totCap = [];
    righe.forEach(function (x, n) {
      ws.getRow(r).height = 22;
      var ix = ws.getCell(r, 2); ix.value = (n < 9 ? '0' : '') + (n + 1); ix.font = f({ size: 16, color: { argb: RED } }); ix.alignment = { vertical: 'middle' };
      ws.mergeCells(r, 3, r, 5); var nm = ws.getCell(r, 3); nm.value = x.voce + (x.nf > 1 ? ' - ' + x.nf + ' fatture' : ''); nm.font = f({ size: 11, bold: true }); nm.alignment = { vertical: 'middle' };
      [['Capitale', euro(x.importo), 7], ['Scadenza', it(x.scad), 8], [x.pagata ? 'Pagata il' : 'Calcolo al', it(x.fine), 9], ['Ritardo', fmt(x.giorni, 0) + ' giorni', 10]].forEach(function (k) {
        var c1 = ws.getCell(r - 1, k[2]); lab(c1, k[0]); c1.alignment = { horizontal: 'right', vertical: 'bottom' };
        var c2 = ws.getCell(r, k[2]); c2.value = k[1]; c2.font = f({ bold: true }); c2.alignment = { horizontal: 'right', vertical: 'middle' };
      });
      r += 2;
      var hd = ['Semestre', 'Dal', 'Al', 'Giorni', 'Tasso BCE', 'Maggiorazione', 'Tasso applicato', 'Capitale', 'Interessi'];
      ws.getRow(r).height = 18;
      hd.forEach(function (v, i) { var c = ws.getCell(r, i + 2); c.value = v.toUpperCase(); c.font = f({ size: 7, bold: true, color: { argb: 'FFFFFFFF' } }); fill(c, INK); c.alignment = { horizontal: i < 3 ? 'left' : 'right', vertical: 'middle', indent: i === 0 ? 1 : 0 }; });
      r++;
      var r0 = r;
      x.parti.forEach(function (q) {
        var b = SEMESTRI[q.i][1];
        ws.getRow(r).height = 17;
        var v = [semNome(q.i) + (q.oltre ? ' *' : ''), new Date(q.dal), new Date(q.al), { formula: 'D' + r + '-C' + r + '+1', result: q.giorni }, b, MAGG,
          { formula: 'F' + r + '+G' + r, result: b + MAGG }, x.importo, { formula: 'I' + r + '*H' + r + '*E' + r + '/36500', result: q.valore }];
        v.forEach(function (val, i) {
          var c = ws.getCell(r, i + 2); c.value = val; c.font = f({ bold: i === 8 }); c.alignment = { horizontal: i < 3 ? 'left' : 'right', vertical: 'middle', indent: i === 0 ? 1 : 0 };
          c.numFmt = i === 1 || i === 2 ? DT : i === 3 ? '0' : i >= 4 && i <= 6 ? PCT : i >= 7 ? EUR : '@';
          c.border = { bottom: { style: 'thin', color: { argb: LN } } };
        });
        r++;
      });
      ws.getRow(r).height = 19;
      top(r, 2, 10, INK);
      ws.getCell(r, 2).value = 'Totale interessi'; ws.getCell(r, 2).font = f({ bold: true }); ws.getCell(r, 2).alignment = { indent: 1, vertical: 'middle' };
      ws.getCell(r, 5).value = { formula: 'SUM(E' + r0 + ':E' + (r - 1) + ')', result: x.giorni }; ws.getCell(r, 5).font = f({ bold: true }); ws.getCell(r, 5).alignment = { horizontal: 'right', vertical: 'middle' };
      var ti = ws.getCell(r, 10); ti.value = { formula: 'SUM(J' + r0 + ':J' + (r - 1) + ')', result: x.interessi }; ti.font = f({ bold: true }); ti.numFmt = EUR; ti.alignment = { horizontal: 'right', vertical: 'middle' };
      totInt.push('J' + r); totCap.push('I' + r0);
      r++;
      if (x.forfait) {
        ws.getCell(r, 2).value = 'Importo forfettario art. 6 (40 € x ' + x.nf + ')'; ws.getCell(r, 2).font = f({ color: { argb: GR2 } }); ws.getCell(r, 2).alignment = { indent: 1 };
        var fo = ws.getCell(r, 10); fo.value = { formula: '40*' + x.nf, result: x.forfait }; fo.numFmt = EUR; fo.font = f({ color: { argb: GR2 } }); fo.alignment = { horizontal: 'right' };
        totForf.push('J' + r); r++;
      }
      r += 2;
    });
    // Sintesi (in alto, con formule sul dettaglio)
    var sum = function (arr) { return arr.length ? 'SUM(' + arr.join(',') + ')' : '0'; };
    var vInt = t.interessi;
    lab(ws.getCell(sintesi + 1, 2), 'Totale dovuto oltre al capitale');
    ws.mergeCells(sintesi + 2, 2, sintesi + 4, 5);
    var big = ws.getCell(sintesi + 2, 2); big.value = { formula: sum(totInt) + '+' + sum(totForf), result: vInt + t.forfait }; big.numFmt = EUR; big.font = f({ size: 30, bold: true }); big.alignment = { vertical: 'middle', horizontal: 'left' };
    var kv = [['Capitale', { formula: sum(totCap), result: t.capitale }, EUR], ['Interessi moratori', { formula: sum(totInt), result: vInt }, EUR], ['Importi forfettari art. 6', { formula: sum(totForf), result: t.forfait }, EUR],
      [t.fatture === 1 ? 'Fattura' : 'Fatture', t.fatture, '0'], ['Totale oltre al capitale', { formula: 'B' + (sintesi + 2), result: vInt + t.forfait }, EUR]];
    top(sintesi, 8, 10, INK);
    kv.forEach(function (k, i) {
      var rr = sintesi + i; ws.getRow(rr).height = 19;
      ws.mergeCells(rr, 8, rr, 9); var a = ws.getCell(rr, 8); a.value = k[0]; a.font = f({ color: { argb: GR2 }, bold: i === 4 }); a.alignment = { vertical: 'middle' };
      var b = ws.getCell(rr, 10); b.value = k[1]; b.numFmt = k[2]; b.font = f({ bold: true, size: 10 }); b.alignment = { horizontal: 'right', vertical: 'middle' };
      for (var c = 8; c <= 10; c++) { var bb = ws.getCell(rr, c).border || {}; bb.bottom = { style: 'thin', color: { argb: LN } }; ws.getCell(rr, c).border = bb; }
    });
    // 03 Criteri
    ws.getCell(r, 2).value = { richText: [{ text: '03   ', font: f({ size: 7, bold: true, color: { argb: RED } }) }, { text: 'CRITERI', font: f({ size: 7, bold: true, color: { argb: GR } }) }] };
    r++; ws.getRow(r).height = 24; ws.getCell(r, 2).value = 'Criteri di calcolo e tassi applicati'; ws.getCell(r, 2).font = f({ size: 15 }); ws.getCell(r, 2).alignment = { vertical: 'middle' };
    bot(r, 2, 10, INK, 'medium'); r += 2;
    var crit = [['Tasso', 'Tasso di riferimento BCE in vigore il primo giorno di ciascun semestre, maggiorato di ' + fmt(MAGG, 0) + ' punti percentuali (art. 5, d.lgs. 231/2002).'],
      ['Decorrenza', 'Dal giorno successivo alla scadenza del termine di pagamento, fino al pagamento o alla data del calcolo.'],
      ['Formula', 'Per ogni periodo a tasso costante: capitale x tasso annuo x giorni / 36.500 (colonna Interessi). Interesse semplice, senza capitalizzazione.'],
      ['Importo forfettario', t.forfait ? '40 euro per ciascuna fattura pagata in ritardo, per i costi di recupero (art. 6, d.lgs. 231/2002).' : 'Importo forfettario di 40 euro per fattura (art. 6) non incluso nel calcolo.']];
    crit.forEach(function (c, i) {
      ws.getRow(r).height = 28;
      var n = ws.getCell(r, 2); n.value = '0' + (i + 1); n.font = f({ size: 14, color: { argb: RED } }); n.alignment = { vertical: 'top' };
      ws.mergeCells(r, 3, r, 10); var d = ws.getCell(r, 3);
      d.value = { richText: [{ text: c[0] + '\n', font: f({ bold: true }) }, { text: c[1], font: f({ color: { argb: 'FF3A3C42' } }) }] }; d.alignment = { wrapText: true, vertical: 'top' };
      r++;
    });
    r++;
    lab(ws.getCell(r, 2), 'Tassi dei semestri considerati'); r++;
    ['Semestre', 'Tasso BCE', 'Tasso applicato'].forEach(function (v, i) { var c = ws.getCell(r, i + 2); c.value = v.toUpperCase(); c.font = f({ size: 7, bold: true, color: { argb: 'FFFFFFFF' } }); fill(c, INK); c.alignment = { horizontal: i ? 'right' : 'left', indent: i ? 0 : 1, vertical: 'middle' }; });
    ws.getRow(r).height = 17; r++;
    var usati = {}; righe.forEach(function (x) { x.parti.forEach(function (q) { usati[q.i] = 1; }); });
    Object.keys(usati).map(Number).sort(function (a, b) { return a - b; }).forEach(function (i) {
      [semNome(i), SEMESTRI[i][1], SEMESTRI[i][1] + MAGG].forEach(function (v, j) { var c = ws.getCell(r, j + 2); c.value = v; c.numFmt = j ? PCT : '@'; c.font = f({ bold: j === 2 }); c.alignment = { horizontal: j ? 'right' : 'left', indent: j ? 0 : 1 }; c.border = { bottom: { style: 'thin', color: { argb: LN } } }; });
      r++;
    });
    ws.mergeCells(r, 2, r, 10); ws.getCell(r, 2).value = 'Fonte: tasso di riferimento BCE pubblicato ogni semestre dal Ministero dell\'economia e delle finanze in Gazzetta Ufficiale.' + (righe.some(function (x) { return x.oltre; }) ? ' * Semestre con tasso non ancora pubblicato: applicato l\'ultimo tasso noto.' : '');
    ws.getCell(r, 2).font = f({ size: 7.5, color: { argb: GR } }); r += 2;
    // Avvertenza
    ws.mergeCells(r, 2, r, 10); ws.getRow(r).height = 52;
    var av = ws.getCell(r, 2);
    av.value = { richText: [{ text: 'AVVERTENZA   ', font: f({ size: 7, bold: true, color: { argb: RED } }) }, { text: 'Prospetto generato in automatico dal calcolatore di previtelegal.it sulla base dei soli dati inseriti da chi lo ha usato. Ha valore indicativo: non è una perizia né un conteggio asseverato e non costituisce di per sé prova del credito o della sua misura. Non tiene conto di tassi pattuiti, termini diversi, contestazioni, sospensioni, pagamenti parziali o note di credito, che vanno verificati sui documenti. Lo studio non risponde dell\'esattezza dei dati inseriti né dell\'uso che si fa del prospetto.', font: f({ size: 8, color: { argb: GR2 } }) }] };
    av.alignment = { wrapText: true, vertical: 'middle', indent: 1 }; fill(av, BG);
    av.border = { left: { style: 'thick', color: { argb: RED } } };
    ws.pageSetup.printArea = 'A1:J' + r;
    return wb.xlsx.writeBuffer();
  }

  // Prospetto da allegare (A4 orizzontale, 3 sezioni: sintesi, dettaglio, criteri)
  var stp = $('stampa');
  if (stp) stp.addEventListener('click', function () {
    if (!righe.length) return;
    var w = window.open('', '_blank');
    if (!w) { alert('Il browser ha bloccato la finestra del prospetto: consenti i popup per questo sito e riprova.'); return; }
    var t = totali(), al = data(form.aldata.value) || oggi(), oggiT = oggi();
    var hsh = 0, key = JSON.stringify(righe.map(function (x) { return [x.importo, x.scad, x.fine, x.nf]; })) + al;
    for (var k = 0; k < key.length; k++) hsh = (hsh * 31 + key.charCodeAt(k)) >>> 0;
    var rif = 'PV-' + iso(oggiT).replace(/-/g, '') + '-' + ('0000' + hsh.toString(16).toUpperCase()).slice(-5);
    var F = function (f) { return new URL('assets/fonts/' + f, location.href).href; };
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var usati = {}, primo = Infinity, ultimo = 0;
    righe.forEach(function (x) { x.parti.forEach(function (q) { usati[q.i] = 1; primo = Math.min(primo, q.dal); ultimo = Math.max(ultimo, q.al); }); });
    var idx = Object.keys(usati).map(Number).sort(function (a, b) { return a - b; });
    var tmin = Math.min.apply(null, idx.map(function (i) { return SEMESTRI[i][1] + MAGG; })), tmax = Math.max.apply(null, idx.map(function (i) { return SEMESTRI[i][1] + MAGG; }));
    var oltre = righe.some(function (x) { return x.oltre; });
    var css = [
      "@font-face{font-family:'Outfit';font-weight:400;src:url(" + F('outfit-400.woff2') + ") format('woff2')}",
      "@font-face{font-family:'SG';font-weight:400;src:url(" + F('schibsted-grotesk-400.woff2') + ") format('woff2')}",
      "@font-face{font-family:'SG';font-weight:600;src:url(" + F('schibsted-grotesk-600.woff2') + ") format('woff2')}",
      "@font-face{font-family:'SG';font-weight:700;src:url(" + F('schibsted-grotesk-700.woff2') + ") format('woff2')}",
      "@font-face{font-family:'SG';font-weight:800;src:url(" + F('schibsted-grotesk-800.woff2') + ") format('woff2')}",
      "@page{size:A4 landscape;margin:18mm 20mm 17mm;@bottom-left{content:'" + rif + "    -    previtelegal.it';font:600 6.6pt SG,Arial,sans-serif;color:#9A9DA5;letter-spacing:.12em}@bottom-right{content:'Pagina ' counter(page) ' di ' counter(pages);font:600 6.6pt SG,Arial,sans-serif;color:#9A9DA5;letter-spacing:.12em}}",
      "*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
      "html{background:#E7E5E0}body{margin:0;font:400 9pt/1.55 SG,Arial,sans-serif;color:#1F2126}",
      ".pg{width:257mm;height:174mm;position:relative;break-after:page;overflow:hidden}.pg.flow{height:auto;overflow:visible}.pg:last-child{break-after:auto}",
      "@media screen{.pg{width:297mm;height:210mm;padding:18mm 20mm 17mm;margin:10mm auto;background:#fff;box-shadow:0 8px 40px rgba(0,0,0,.10)}.pg.flow{min-height:210mm}.s1{left:20mm!important;right:20mm!important;top:52mm!important;bottom:29mm!important}.nx{left:20mm!important;bottom:17mm!important}.disc{left:20mm!important;right:20mm!important;bottom:17mm!important}}",
      ".lab{font:700 6.5pt SG,Arial,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#9A9DA5}",
      ".sec{display:flex;align-items:baseline;gap:3mm}.sec b{font:700 6.5pt SG,Arial,sans-serif;letter-spacing:.18em;color:#E5352B}",
      ".lg{font-family:Outfit,Arial,sans-serif;font-size:17pt;letter-spacing:-.3px;line-height:1;display:inline-flex;align-items:baseline;gap:1px}.lg i{display:inline-block;width:3.2px;height:3.2px;background:#E5352B}",
      ".band{height:1.4mm;background:#1F2126}",
      ".hd{display:flex;justify-content:space-between;align-items:center;padding:4.5mm 0 0}.hd .r{display:flex;gap:10mm}.hd .r div{display:flex;flex-direction:column;gap:.8mm;text-align:right}.hd .r b{font:600 8pt SG,Arial,sans-serif;letter-spacing:.01em}",
      ".s1{position:absolute;left:0;right:0;top:34mm;bottom:12mm;display:grid;grid-template-columns:7fr 1fr 4fr}",
      ".s1 .a{display:flex;flex-direction:column;justify-content:space-between}",
      ".s1 h1{font-family:Outfit,Arial,sans-serif;font-weight:400;font-size:31pt;line-height:1.04;letter-spacing:-.03em;margin:5mm 0 0;max-width:150mm}",
      ".s1 .st{margin:4.5mm 0 0;font-size:9.5pt;color:#5A5D66}",
      ".tot .lab{display:block;margin-bottom:2.5mm}.big{font:800 58pt/.9 SG,Arial,sans-serif;letter-spacing:-.045em;white-space:nowrap}.big span{color:#E5352B}.big small{font:400 24pt Outfit,Arial,sans-serif;color:#9A9DA5;margin-left:3mm;letter-spacing:0}",
      ".s1 .c{grid-column:3;border-top:1.4px solid #1F2126;align-self:end}",
      ".kv{display:flex;justify-content:space-between;align-items:baseline;padding:2.8mm 0;border-bottom:1px solid #E3E3E6}.kv span{font-size:8.6pt;color:#5A5D66}.kv b{font:600 10pt SG,Arial,sans-serif;white-space:nowrap}",
      ".kv.em b{font-weight:800}",
      ".nx{position:absolute;left:0;bottom:0;font-size:7.6pt;color:#9A9DA5}",
      ".ph{display:flex;justify-content:space-between;align-items:baseline;padding-bottom:3.5mm;border-bottom:1.4px solid #1F2126}.ph h2{font:400 17pt Outfit,Arial,sans-serif;letter-spacing:-.02em;margin:1.5mm 0 0}",
      ".cr{margin-top:9mm;break-inside:avoid}",
      ".ch{display:grid;grid-template-columns:14mm 1fr auto;align-items:baseline;margin-bottom:4mm}.ch .ix{font:400 18pt Outfit,Arial,sans-serif;color:#E5352B;line-height:1}.ch h3{font:700 11.5pt SG,Arial,sans-serif;margin:0;letter-spacing:-.01em}",
      ".fx{display:flex;gap:9mm}.fx div{display:flex;flex-direction:column;gap:.6mm;text-align:right}.fx b{font:600 9pt SG,Arial,sans-serif;white-space:nowrap}",
      ".bar{display:flex;height:2.2mm;gap:.8mm;margin:0 0 1.6mm 14mm}.bl{display:flex;margin:0 0 5mm 14mm;gap:.8mm}.bl div{font:600 6.4pt SG,Arial,sans-serif;color:#9A9DA5;letter-spacing:.06em;white-space:nowrap;overflow:hidden}",
      "table{width:calc(100% - 14mm);margin-left:14mm;border-collapse:collapse}",
      "th{font:700 6.3pt SG,Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#9A9DA5;text-align:right;padding:0 2.5mm 2.2mm;border-bottom:1px solid #1F2126;white-space:nowrap}",
      "td{padding:2.3mm 2.5mm;text-align:right;border-bottom:1px solid #EBEBED;white-space:nowrap;font-size:8.8pt}th:first-child,td:first-child{padding-left:0}th:last-child,td:last-child{padding-right:0}",
      ".l{text-align:left}.fm{color:#9A9DA5;font-size:7.8pt}td.v{font-weight:700}.sw{display:inline-block;width:1.8mm;height:1.8mm;margin-right:2.5mm;vertical-align:.2mm}",
      "tr.tt2 td{border-bottom:0;border-top:1.4px solid #1F2126;font-weight:800;padding-top:2.8mm}tr.ff td{border-bottom:0;color:#5A5D66;padding-top:1mm}",
      ".s3{display:grid;grid-template-columns:7fr 1fr 4fr;margin-top:9mm}",
      ".cl{counter-reset:c}.ci{display:grid;grid-template-columns:14mm 1fr;padding:0 0 5.5mm}.ci .n{font:400 18pt Outfit,Arial,sans-serif;color:#E5352B;line-height:1}.ci h4{font:700 9.5pt SG,Arial,sans-serif;margin:0 0 1.2mm}.ci p{margin:0;color:#3A3C42;font-size:8.8pt;max-width:135mm}",
      ".rt{grid-column:3}.rt table{width:100%;margin:2.5mm 0 0}",
      ".disc{position:absolute;left:0;right:0;bottom:0;display:grid;grid-template-columns:14mm 1fr;padding-top:4.5mm;border-top:1px solid #E3E3E6}.disc .m{width:5mm;height:1.4mm;background:#E5352B;margin-top:1.6mm}",
      ".disc p{margin:0;font-size:7.6pt;line-height:1.6;color:#5A5D66;max-width:220mm}.disc p b{color:#1F2126;letter-spacing:.14em;font-size:6.5pt;text-transform:uppercase;margin-right:2mm}",
      ".no{position:fixed;right:8mm;top:8mm;z-index:9}.no button{font:700 9pt SG,Arial,sans-serif;padding:3mm 6mm;cursor:pointer;background:#1F2126;color:#fff;border:0;letter-spacing:.03em}",
      "@media print{.no{display:none}html{background:#fff}}"
    ].join('');
    var SH = ['#1F2126', '#5A5D66', '#9A9DA5', '#C9CACE'];
    var hd = function (n, s) { return '<div class="band"></div><div class="hd"><div class="lg">previte<i></i></div><div class="r"><div><span class="lab">Prospetto</span><b>' + rif + '</b></div><div><span class="lab">Calcolo al</span><b>' + it(al) + '</b></div><div><span class="lab">Sezione</span><b>' + n + ' ' + s + '</b></div></div></div>'; };
    var ip = String(fmt(t.interessi + t.forfait)).split(',');
    var h = [];
    h.push('<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>Prospetto interessi moratori ' + rif + '</title><style>' + css + '</style></head><body>',
      '<div class="no"><button onclick="window.print()">Stampa o salva in PDF</button></div>');
    // 01 Sintesi
    h.push('<section class="pg">' + hd('01', 'Sintesi'),
      '<div class="s1"><div class="a"><div><div class="sec"><b>01</b><span class="lab">Prospetto di calcolo</span></div>',
      '<h1>Interessi moratori sulle transazioni commerciali</h1>',
      '<p class="st">D.lgs. 9 ottobre 2002, n. 231 - interessi al ' + it(al) + ' - tasso BCE + ' + fmt(MAGG, 0) + ' punti</p></div>',
      '<div class="tot"><span class="lab">Totale dovuto oltre al capitale</span><div class="big">' + ip[0] + '<span>,</span>' + ip[1] + '<small>euro</small></div></div></div>',
      '<div></div><div class="c">',
      '<div class="kv"><span>Capitale</span><b>' + esc(euro(t.capitale)) + '</b></div>',
      '<div class="kv"><span>Interessi moratori</span><b>' + esc(euro(t.interessi)) + '</b></div>',
      '<div class="kv"><span>Importi forfettari art. 6</span><b>' + esc(euro(t.forfait)) + '</b></div>',
      '<div class="kv"><span>' + (t.fatture === 1 ? 'Fattura' : 'Fatture') + '</span><b>' + t.fatture + '</b></div>',
      '<div class="kv"><span>Periodo di ritardo</span><b>' + it(primo) + ' - ' + it(ultimo) + '</b></div>',
      '<div class="kv"><span>Tasso applicato</span><b>' + (tmin === tmax ? esc(pct(tmin)) : esc(pct(tmin)) + ' - ' + esc(pct(tmax))) + '</b></div>',
      '<div class="kv em"><span>Totale oltre al capitale</span><b>' + esc(euro(t.interessi + t.forfait)) + '</b></div>',
      '</div></div><div class="nx">Dettaglio periodo per periodo nella sezione 02. Criteri di calcolo e avvertenza nella sezione 03.</div></section>');
    // 02 Dettaglio
    h.push('<section class="pg flow">' + hd('02', 'Dettaglio'), '<div style="height:9mm"></div><div class="ph"><div><div class="sec"><b>02</b><span class="lab">Dettaglio</span></div><h2>Calcolo periodo per periodo</h2></div><span class="lab">Importi in euro</span></div>');
    righe.forEach(function (x, n) {
      h.push('<div class="cr"><div class="ch"><span class="ix">' + pad(n + 1) + '</span><h3>' + esc(x.voce) + (x.nf > 1 ? ' - ' + x.nf + ' fatture' : '') + '</h3>',
        '<div class="fx"><div><span class="lab">Capitale</span><b>' + esc(euro(x.importo)) + '</b></div><div><span class="lab">Scadenza</span><b>' + it(x.scad) + '</b></div><div><span class="lab">' + (x.pagata ? 'Pagata il' : 'Calcolo al') + '</span><b>' + it(x.fine) + '</b></div><div><span class="lab">Ritardo</span><b>' + fmt(x.giorni, 0) + ' giorni</b></div></div></div>');
      var bar = [], bl = [];
      x.parti.forEach(function (q, j) {
        bar.push('<div style="flex:' + q.giorni + ';background:' + SH[j % SH.length] + '"></div>');
        bl.push('<div style="flex:' + q.giorni + '">' + (q.giorni / x.giorni > .1 ? esc(semNome(q.i)) : '') + '</div>');
      });
      h.push('<div class="bar">' + bar.join('') + '</div><div class="bl">' + bl.join('') + '</div>');
      h.push('<table><thead><tr><th class="l">Semestre</th><th class="l">Dal</th><th class="l">Al</th><th>Giorni</th><th>Tasso BCE</th><th>Maggiorazione</th><th>Tasso applicato</th><th>Calcolo</th><th>Interessi</th></tr></thead><tbody>');
      x.parti.forEach(function (q, j) {
        var b = SEMESTRI[q.i][1];
        h.push('<tr><td class="l"><span class="sw" style="background:' + SH[j % SH.length] + '"></span>' + esc(semNome(q.i)) + (q.oltre ? ' *' : '') + '</td><td class="l">' + it(q.dal) + '</td><td class="l">' + it(q.al) + '</td><td>' + q.giorni + '</td><td>' + esc(pct(b)) + '</td><td>' + esc(pct(MAGG)) + '</td><td>' + esc(pct(b + MAGG)) +
          '</td><td class="fm">' + esc(fmt(x.importo)) + ' x ' + esc(fmt(b + MAGG)) + '% x ' + q.giorni + ' / 36.500</td><td class="v">' + esc(fmt(q.valore)) + '</td></tr>');
      });
      h.push('<tr class="tt2"><td class="l" colspan="3">Totale interessi</td><td>' + x.giorni + '</td><td colspan="4"></td><td>' + esc(fmt(x.interessi)) + '</td></tr>');
      if (x.forfait) h.push('<tr class="ff"><td class="l" colspan="8">Importo forfettario art. 6 (40 euro x ' + x.nf + ')</td><td>' + esc(fmt(x.forfait)) + '</td></tr>');
      h.push('</tbody></table></div>');
    });
    h.push('</section>');
    // 03 Criteri e avvertenza
    var crit = [
      ['Tasso', 'Tasso di riferimento della Banca centrale europea in vigore il primo giorno di ciascun semestre, maggiorato di ' + fmt(MAGG, 0) + ' punti percentuali (art. 5, d.lgs. 231/2002).'],
      ['Decorrenza', 'Gli interessi decorrono dal giorno successivo alla scadenza del termine di pagamento e corrono fino al pagamento o, se non c\'è stato, fino alla data del calcolo.'],
      ['Formula', 'Per ogni periodo a tasso costante: capitale x tasso annuo x giorni / 36.500. Interesse semplice, senza capitalizzazione degli interessi maturati.'],
      ['Importo forfettario', t.forfait ? '40 euro per ciascuna fattura pagata in ritardo, a titolo di risarcimento dei costi di recupero (art. 6, d.lgs. 231/2002).' : 'L\'importo forfettario di 40 euro per fattura previsto dall\'art. 6 non è incluso in questo calcolo.']
    ];
    h.push('<section class="pg">' + hd('03', 'Criteri'), '<div style="height:9mm"></div><div class="ph"><div><div class="sec"><b>03</b><span class="lab">Criteri</span></div><h2>Criteri di calcolo e tassi applicati</h2></div><span class="lab"></span></div>',
      '<div class="s3"><div class="cl">');
    crit.forEach(function (c, i) { h.push('<div class="ci"><span class="n">' + pad(i + 1) + '</span><div><h4>' + c[0] + '</h4><p>' + esc(c[1]) + '</p></div></div>'); });
    h.push('</div><div></div><div class="rt"><span class="lab">Tassi dei semestri considerati</span><table><thead><tr><th class="l">Semestre</th><th>BCE</th><th>Applicato</th></tr></thead><tbody>');
    idx.forEach(function (i) { h.push('<tr><td class="l">' + esc(semNome(i)) + '</td><td>' + esc(pct(SEMESTRI[i][1])) + '</td><td class="v">' + esc(pct(SEMESTRI[i][1] + MAGG)) + '</td></tr>'); });
    h.push('</tbody></table><p class="fm" style="margin:3mm 0 0;line-height:1.5">Fonte: tasso di riferimento BCE pubblicato ogni semestre dal Ministero dell\'economia e delle finanze in Gazzetta Ufficiale.' + (oltre ? ' * Semestre con tasso non ancora pubblicato: applicato l\'ultimo tasso noto.' : '') + '</p></div></div>',
      '<div class="disc"><div class="m"></div><p><b>Avvertenza</b>Prospetto generato in automatico dal calcolatore di previtelegal.it sulla base dei soli dati inseriti da chi lo ha usato. Ha valore indicativo: non è una perizia né un conteggio asseverato e non costituisce di per sé prova del credito o della sua misura. Non tiene conto di tassi pattuiti, termini diversi, contestazioni, sospensioni, pagamenti parziali o note di credito, che vanno verificati sui documenti. Lo studio non risponde dell\'esattezza dei dati inseriti né dell\'uso che si fa del prospetto. Generato il ' + it(oggiT) + '.</p></div></section>',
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
