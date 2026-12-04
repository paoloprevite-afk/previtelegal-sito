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
    if (pag < start) return { tot: 0, giorni: 0, oltre: false, parti: parti };
    for (var i = 0; i < SEMESTRI.length; i++) {
      var a = utc(SEMESTRI[i][0]);
      var b = i + 1 < SEMESTRI.length ? utc(SEMESTRI[i + 1][0]) - DAY : utc(ULTIMO);
      var lo = Math.max(a, start), hi = Math.min(b, pag);
      if (hi >= lo) {
        var g = Math.round((hi - lo) / DAY) + 1, t = SEMESTRI[i][1] + MAGG, v = capitale * t * g / 36500;
        tot += v; giorni += g; parti.push({ i: i, giorni: g, valore: v });
      }
    }
    if (pag > utc(ULTIMO)) {
      var lo2 = Math.max(utc(ULTIMO) + DAY, start), g2 = Math.round((pag - lo2) / DAY) + 1;
      if (g2 > 0) {
        var v2 = capitale * (SEMESTRI[SEMESTRI.length - 1][1] + MAGG) * g2 / 36500;
        tot += v2; giorni += g2; oltre = true; parti.push({ i: SEMESTRI.length - 1, giorni: g2, valore: v2 });
      }
    }
    return { tot: tot, giorni: giorni, oltre: oltre, parti: parti };
  }

  var $ = function (id) { return document.getElementById(id); };
  var form = $('calc');
  if (!form) return;
  var righe = [];
  var corsa = 0;

  function leggi() {
    var tipo = form.tipo.value;
    var termine = parseInt(form.termine.value, 10);
    if (!isFinite(termine) || termine < 0) termine = tipo === 'ssn' ? 60 : 30;
    var alData = data(form.aldata.value) || oggi();
    var out = [], errori = [], lette = 0;
    form.fatture.value.split(/\r?\n/).forEach(function (riga, n) {
      if (!riga.trim()) return;
      lette++;
      var c = riga.split(/\t|;/).map(function (x) { return x.trim(); });
      if (c.length < 3) { errori.push('Riga ' + (n + 1) + ': servono almeno numero, importo e data.'); return; }
      var imp = importo(c[1]), dataf = data(c[2]);
      if (imp === null || dataf === null) {
        if (n === 0) { lette--; return; } // intestazione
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
      out.push({ numero: c[0], importo: imp, scad: scad, fine: fine, pagata: pag !== null, giorni: r.giorni, interessi: r.tot, oltre: r.oltre, parti: r.parti });
    });
    return { righe: out, errori: errori, lette: lette, termine: termine, forfait: form.forfait.checked };
  }

  function td(tr, txt, cls) { var c = tr.insertCell(); c.textContent = txt; if (cls) c.className = cls; return c; }

  // ---- motore: mostra i passaggi reali del calcolo ----
  function semGriglia() {
    var g = $('m-sem');
    g.replaceChildren();
    SEMESTRI.forEach(function (s, i) {
      var c = document.createElement('i');
      c.title = semNome(i);
      g.append(c);
    });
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
      e = riga('Lettura delle righe incollate');
      return anima(450 + extra * 0.3, function (k) { avanza(k * 0.15); e.textContent = Math.round(k * r.lette) + ' righe'; }, id);
    }).then(function (ok) {
      if (!ok) return false;
      e.textContent = n + ' fatture riconosciute' + (r.errori.length ? ', ' + r.errori.length + ' da correggere' : '');
      e.parentNode.classList.add('ok');
      var prima = Math.min.apply(null, r.righe.map(function (x) { return x.scad; }));
      var ultima = Math.max.apply(null, r.righe.map(function (x) { return x.scad; }));
      e = riga('Calcolo delle scadenze a ' + r.termine + ' giorni');
      return anima(450, function (k) { avanza(0.15 + k * 0.1); }, id).then(function (ok2) {
        if (ok2) { e.textContent = 'dal ' + it(prima) + ' al ' + it(ultima); e.parentNode.classList.add('ok'); }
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
      var tassi = idx.map(function (i) { return SEMESTRI[i][1] + MAGG; });
      e.textContent = idx.length + (idx.length === 1 ? ' semestre' : ' semestri') + ', tasso da ' + pct(Math.min.apply(null, tassi)) + ' a ' + pct(Math.max.apply(null, tassi));
      e.parentNode.classList.add('ok');
      e = riga('Interessi giorno per giorno su ogni fattura');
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

  // ---- risultato ----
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
      td(tr, x.numero); td(tr, euro(x.importo), 'r'); td(tr, it(x.scad), 'r');
      td(tr, (x.pagata ? 'pagata il ' : 'al ') + it(x.fine), 'r');
      var c = tr.insertCell(); c.className = 'rit';
      var bar = document.createElement('i'); bar.style.width = 'calc((100% - 92px) * ' + (x.giorni / maxg).toFixed(4) + ')';
      var g = document.createElement('span'); g.textContent = x.giorni + ' gg';
      c.append(bar, g);
      td(tr, euro(x.interessi), 'r'); td(tr, x.forfait ? euro(x.forfait) : '-', 'r');
    });
    $('t-n').textContent = String(r.righe.length);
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

  function calcola(ev) {
    if (ev) ev.preventDefault();
    var r = leggi();
    righe = r.righe;
    var err = $('errori');
    err.replaceChildren();
    r.errori.forEach(function (m) { var li = document.createElement('li'); li.textContent = m; err.append(li); });
    err.hidden = !r.errori.length;
    if (!righe.length) { corsa++; $('motore').hidden = true; $('esito').hidden = true; return; }
    var tot = { capitale: 0, interessi: 0, forfait: 0, giorni: 0, nf: 0, oltre: false, semestri: 0 };
    var sem = {};
    righe.forEach(function (x) {
      x.forfait = r.forfait && x.giorni > 0 ? FORFAIT : 0;
      if (x.forfait) tot.nf++;
      tot.capitale += x.importo; tot.interessi += x.interessi; tot.forfait += x.forfait; tot.giorni += x.giorni;
      tot.oltre = tot.oltre || x.oltre;
      x.parti.forEach(function (p) { sem[p.i] = 1; });
    });
    tot.semestri = Object.keys(sem).length;
    var btn = form.querySelector('.go');
    btn.disabled = true;
    motore(r, tot).then(function (ok) {
      btn.disabled = false;
      if (ok) mostra(r, tot);
    });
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
