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

  function utc(s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function iso(t) { return new Date(t).toISOString().slice(0, 10); }
  function oggi() { var d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function it(t) { var s = iso(t).split('-'); return s[2] + '/' + s[1] + '/' + s[0]; }
  function fmt(v) {
    var p = Math.abs(v).toFixed(2).split('.');
    return (v < 0 ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1];
  }
  function euro(v) { return fmt(v) + ' €'; }
  function pct(v) { return fmt(v) + '%'; }

  function data(s) {
    s = (s || '').trim();
    var m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
    if (m) { var y = +m[3]; if (y < 100) y += 2000; return Date.UTC(y, +m[2] - 1, +m[1]); }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return null;
  }
  function importo(s) {
    s = (s || '').replace(/[€\s]/g, '');
    if (!s) return null;
    if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    else s = s.replace(/,/g, '');
    var v = parseFloat(s);
    return isFinite(v) ? v : null;
  }

  // Interessi dal giorno dopo la scadenza al giorno del pagamento, semestre per semestre.
  function interessi(capitale, scad, pag) {
    var tot = 0, giorni = 0, oltre = false, parti = [];
    var start = scad + DAY;
    if (pag < start) return { tot: 0, giorni: 0, oltre: false };
    for (var i = 0; i < SEMESTRI.length; i++) {
      var a = utc(SEMESTRI[i][0]);
      var b = i + 1 < SEMESTRI.length ? utc(SEMESTRI[i + 1][0]) - DAY : utc(ULTIMO);
      var lo = Math.max(a, start), hi = Math.min(b, pag);
      if (hi >= lo) {
        var g = Math.round((hi - lo) / DAY) + 1, t = SEMESTRI[i][1] + MAGG;
        tot += capitale * t * g / 36500; giorni += g;
      }
    }
    if (pag > utc(ULTIMO)) {
      var lo2 = Math.max(utc(ULTIMO) + DAY, start), g2 = Math.round((pag - lo2) / DAY) + 1;
      if (g2 > 0) { tot += capitale * (SEMESTRI[SEMESTRI.length - 1][1] + MAGG) * g2 / 36500; giorni += g2; oltre = true; }
    }
    return { tot: tot, giorni: giorni, oltre: oltre };
  }

  var $ = function (id) { return document.getElementById(id); };
  var form = $('calc');
  if (!form) return;
  var righe = [];

  function leggi() {
    var tipo = form.tipo.value;
    var termine = parseInt(form.termine.value, 10);
    if (!isFinite(termine) || termine < 0) termine = tipo === 'ssn' ? 60 : 30;
    var alData = data(form.aldata.value) || oggi();
    var testo = form.fatture.value.split(/\r?\n/);
    var out = [], errori = [];
    testo.forEach(function (riga, n) {
      if (!riga.trim()) return;
      var c = riga.split(/\t|;/).map(function (x) { return x.trim(); });
      if (c.length < 3) { errori.push('Riga ' + (n + 1) + ': servono almeno numero, importo e data.'); return; }
      var imp = importo(c[1]), dataf = data(c[2]);
      if (imp === null || dataf === null) {
        if (n === 0) return; // intestazione
        errori.push('Riga ' + (n + 1) + ': importo o data non leggibili.'); return;
      }
      var scad = c[3] ? data(c[3]) : null;
      if (c[3] && scad === null) { errori.push('Riga ' + (n + 1) + ': data di scadenza non leggibile.'); return; }
      if (scad === null) scad = dataf + termine * DAY;
      var pag = c[4] ? data(c[4]) : null;
      if (c[4] && pag === null) { errori.push('Riga ' + (n + 1) + ': data di pagamento non leggibile.'); return; }
      var fine = pag === null ? alData : pag;
      if (scad + DAY < utc('2013-01-01')) { errori.push('Riga ' + (n + 1) + ': ritardo iniziato prima del 2013, fuori dal calcolo (vale la disciplina precedente).'); return; }
      var r = interessi(imp, scad, fine);
      out.push({ numero: c[0], importo: imp, dataf: dataf, scad: scad, fine: fine, pagata: pag !== null, giorni: r.giorni, interessi: r.tot, oltre: r.oltre });
    });
    return { righe: out, errori: errori, forfait: form.forfait.checked, alData: alData };
  }

  function td(tr, txt, cls) { var c = tr.insertCell(); c.textContent = txt; if (cls) c.className = cls; return c; }

  function calcola(e) {
    if (e) e.preventDefault();
    var r = leggi();
    righe = r.righe;
    var err = $('errori');
    err.replaceChildren();
    r.errori.forEach(function (m) { var li = document.createElement('li'); li.textContent = m; err.append(li); });
    err.hidden = !r.errori.length;
    var tb = $('esito-righe');
    tb.replaceChildren();
    var tc = 0, ti = 0, tf = 0, oltre = false;
    righe.forEach(function (x) {
      var f = r.forfait && x.giorni > 0 ? FORFAIT : 0;
      x.forfait = f;
      tc += x.importo; ti += x.interessi; tf += f; oltre = oltre || x.oltre;
      var tr = tb.insertRow();
      td(tr, x.numero); td(tr, euro(x.importo), 'r'); td(tr, it(x.scad), 'r');
      td(tr, (x.pagata ? 'pagata il ' : 'al ') + it(x.fine), 'r');
      td(tr, String(x.giorni), 'r'); td(tr, euro(x.interessi), 'r'); td(tr, f ? euro(f) : '-', 'r');
    });
    $('t-n').textContent = String(righe.length);
    $('t-capitale').textContent = euro(tc);
    $('t-interessi').textContent = euro(ti);
    $('t-forfait').textContent = euro(tf);
    $('t-totale').textContent = euro(ti + tf);
    $('nota-oltre').hidden = !oltre;
    $('esito').hidden = !righe.length;
    if (righe.length) $('esito').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  form.addEventListener('submit', calcola);
  form.tipo.addEventListener('change', function () { form.termine.value = form.tipo.value === 'ssn' ? 60 : 30; });
  $('esempio').addEventListener('click', function () {
    form.tipo.value = 'ssn'; form.termine.value = 60;
    form.fatture.value = 'FT 101/2025\t12.400,00\t15/01/2025\n' +
      'FT 188/2025\t8.950,50\t20/03/2025\n' +
      'FT 240/2025\t21.300,00\t10/05/2025\t\t30/11/2025\n' +
      'FT 015/2026\t4.780,00\t12/01/2026';
    calcola();
  });
  $('scarica').addEventListener('click', function () {
    var rows = [['Fattura', 'Capitale', 'Scadenza', 'Fine calcolo', 'Giorni di ritardo', 'Interessi', 'Forfait 40 euro']];
    righe.forEach(function (x) {
      rows.push([x.numero, x.importo.toFixed(2).replace('.', ','), it(x.scad), it(x.fine), x.giorni, x.interessi.toFixed(2).replace('.', ','), x.forfait ? '40,00' : '0,00']);
    });
    var csv = rows.map(function (r) { return r.map(function (v) { v = String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';'); }).join('\r\n');
    var url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    var a = document.createElement('a'); a.href = url; a.download = 'interessi-di-mora.csv';
    document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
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
})();
