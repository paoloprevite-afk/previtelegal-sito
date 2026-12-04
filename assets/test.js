(function () {
  var box = document.querySelector('form.tst');
  if (!box) return;

  var T = {
    tr: {
      nome: 'sulla trasparenza retributiva',
      gate: function (a) { return a.q1 === 'no' ? 'Per ora il decreto non ti riguarda: gli obblighi nascono con il primo dipendente. Quando assumerai, annunci e colloqui dovranno già rispettare le nuove regole.' : null; },
      checks: function (a) {
        var r = [];
        if (a.q3 === 'no') r.push(['ko', 'Negli annunci va indicata la retribuzione iniziale o la fascia, insieme al contratto collettivo applicato.']);
        else if (a.q3 === 'si') r.push(['ok', 'Annunci con retribuzione e contratto collettivo.']);
        if (a.q4 === 'si' || a.q4 === 'avolte') r.push(['ko', 'Ai candidati non si può più chiedere quanto guadagnavano nei lavori precedenti.']);
        else if (a.q4 === 'no') r.push(['ok', 'Nessuna domanda sugli stipendi precedenti.']);
        if (a.q5 === 'no') r.push(['ko', 'Servono criteri oggettivi e neutri, accessibili ai dipendenti, per stipendi, premi e avanzamenti.']);
        else if (a.q5 === 'ccnl') r.push(['at', 'Il contratto collettivo è la base, ma va verificato che basti a spiegare le differenze di trattamento in azienda (premi, superminimi, avanzamenti).']);
        else if (a.q5 === 'si') r.push(['ok', 'Criteri retributivi scritti.']);
        if (a.q6 === 'si') r.push(['ko', 'Le clausole che vietano di parlare del proprio stipendio vanno tolte dai contratti.']);
        else if (a.q6 === 'nonso') r.push(['at', 'Conviene controllare i contratti: le clausole di riservatezza sulla retribuzione non sono più ammesse.']);
        else if (a.q6 === 'no') r.push(['ok', 'Nessuna clausola di riservatezza sulla retribuzione.']);
        if (a.q7 === 'no') r.push(['ko', 'Serve una procedura per rispondere per iscritto, entro due mesi, a chi chiede i livelli retributivi medi.']);
        else if (a.q7 === 'si') r.push(['ok', 'Procedura per le richieste dei dipendenti.']);
        var d = { m100: 'Sotto i 100 dipendenti non c’è il report sul divario retributivo, ma valgono tutti gli altri obblighi.', d100: 'Con 100-149 dipendenti il primo report sul divario retributivo va fatto entro il 7 giugno 2031, poi ogni tre anni.', d150: 'Con 150-249 dipendenti il primo report sul divario retributivo va fatto entro il 7 giugno 2027, poi ogni tre anni.', d250: 'Con 250 dipendenti o più il primo report sul divario retributivo va fatto entro il 7 giugno 2027, poi ogni anno.' };
        if (d[a.q2]) r.push(['at', d[a.q2]]);
        return r;
      }
    },
    wb: {
      nome: 'sul whistleblowing',
      gate: function (a) {
        var obb = a.q1 === 'si' || a.q2 === 'si' || a.q3 === 'si';
        if (obb) return null;
        if (a.q3 === 'nonso') return 'Dipende dal settore: alcune attività (servizi finanziari, antiriciclaggio, trasporti, ambiente) sono obbligate anche sotto i 50 dipendenti. Conviene una verifica.';
        return 'Dalle risposte non risulta un obbligo. Il canale resta comunque consigliato a chi vuole adottare un modello 231, perché il modello deve prevederlo.';
      },
      checks: function (a) {
        var r = [['at', 'Dalle risposte l’azienda rientra tra i soggetti obbligati ad avere un canale interno di segnalazione.']];
        if (a.q4 === 'no') r.push(['ko', 'Manca il canale. Quando il canale non c’è o la procedura non è conforme, ANAC può applicare sanzioni pecuniarie pesanti.']);
        else if (a.q4 === 'mail') r.push(['ko', 'Una casella mail o PEC ordinaria difficilmente garantisce la riservatezza richiesta: di regola serve una piattaforma dedicata.']);
        else if (a.q4 === 'piatt') r.push(['ok', 'Piattaforma dedicata.']);
        if (a.q5 === 'nessuno' || a.q5 === 'nonso') r.push(['ko', 'Va individuato chi gestisce le segnalazioni: una persona o un ufficio interno autonomo e formato, oppure un soggetto esterno.']);
        else if (a.q5 === 'interno') r.push(['at', 'Il gestore interno deve essere autonomo e formato, e va previsto chi lo sostituisce se la segnalazione riguarda lui o chi gli è vicino.']);
        else if (a.q5 === 'esterno') r.push(['ok', 'Gestione affidata a un soggetto esterno.']);
        if (a.q6 === 'no') r.push(['ko', 'Serve una procedura scritta, comunicata al personale e pubblicata, con i tempi di legge (avviso entro sette giorni, riscontro entro tre mesi).']);
        else if (a.q6 === 'si') r.push(['ok', 'Procedura scritta e comunicata.']);
        return r;
      }
    },
    sg: {
      nome: 'sul safeguarding',
      gate: function (a) { return a.q1 === 'no' ? 'Gli obblighi riguardano le associazioni e le società sportive affiliate a federazioni, discipline associate o enti di promozione. Se l’affiliazione è in arrivo, conviene organizzarsi da subito.' : null; },
      checks: function (a) {
        var r = [];
        if (a.q2 === 'no' || a.q2 === 'nonso') r.push(['ko', 'Vanno adottati il modello organizzativo e il codice di condotta, secondo le linee guida del vostro ente di affiliazione.']);
        else if (a.q2 === 'si') r.push(['ok', 'Modello e codice di condotta adottati.']);
        if (a.q3 === 'no') r.push(['ko', 'Va nominato il responsabile contro abusi, violenze e discriminazioni, e la nomina va comunicata all’ente di affiliazione.']);
        else if (a.q3 === 'si') r.push(['ok', 'Responsabile nominato e comunicato.']);
        if (a.q4 === 'si') r.push(['ko', 'Il responsabile non dovrebbe essere un istruttore o un allenatore: serve indipendenza dalla parte tecnica. La giustizia sportiva ha già sanzionato presidenti per scelte non adeguate.']);
        else if (a.q4 === 'no') r.push(['ok', 'Responsabile indipendente dalla parte tecnica.']);
        if (a.q5 === 'si' && a.q6 === 'no') r.push(['ko', 'Per chi lavora a contatto con i minori va acquisito il certificato del casellario giudiziale.']);
        else if (a.q5 === 'si' && a.q6 === 'si') r.push(['ok', 'Certificati del casellario raccolti.']);
        if (a.q7 === 'no') r.push(['ko', 'Tesserati e famiglie devono sapere chi è il responsabile e come contattarlo (sito, bacheca, comunicazioni).']);
        else if (a.q7 === 'si') r.push(['ok', 'Responsabile conosciuto da tesserati e famiglie.']);
        return r;
      }
    }
  };

  var cfg = T[box.getAttribute('data-test')];
  var out = document.getElementById('esito');
  var NOTE = 'È un primo orientamento sulle tue risposte, non una consulenza: le risposte restano sul tuo dispositivo e non vengono inviate.';

  function esc(t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML; }

  box.addEventListener('submit', function (e) {
    e.preventDefault();
    var a = {}, miss = [];
    [].forEach.call(box.querySelectorAll('fieldset'), function (fs) {
      var n = fs.getAttribute('data-q'), c = fs.querySelector('input:checked');
      if (fs.hidden) return;
      if (c) a[n] = c.value; else miss.push(fs.querySelector('legend').textContent);
    });
    if (miss.length) {
      out.innerHTML = '<p class="tw">Manca la risposta a: ' + esc(miss[0]) + '</p>';
      out.hidden = false; out.focus();
      return;
    }
    var g = cfg.gate(a), html, sum;
    if (g) {
      html = '<h3>Il risultato</h3><p class="tg">' + esc(g) + '</p>';
      sum = g;
    } else {
      var r = cfg.checks(a), ko = r.filter(function (x) { return x[0] === 'ko'; }).length;
      html = '<h3>' + (ko ? (ko === 1 ? 'C’è un punto da sistemare' : 'Ci sono ' + ko + ' punti da sistemare') : 'Sembra tutto in ordine') + '</h3><ul class="tl">' +
        r.map(function (x) { return '<li class="' + x[0] + '"><b>' + (x[0] === 'ko' ? 'Da sistemare' : x[0] === 'ok' ? 'In regola' : 'Da sapere') + '</b><span>' + esc(x[1]) + '</span></li>'; }).join('') + '</ul>';
      sum = r.filter(function (x) { return x[0] !== 'ok'; }).map(function (x) { return '- ' + x[1]; }).join('\n');
    }
    html += '<p class="tn">' + NOTE + '</p><a class="btn" href="#scrivici" id="tsend">Scrivici per una verifica</a>';
    out.innerHTML = html; out.hidden = false; out.focus();
    document.getElementById('tsend').addEventListener('click', function () {
      var m = document.querySelector('form.sf2 textarea[name=Messaggio]');
      if (m && !m.value) m.value = 'Ho fatto il test ' + cfg.nome + ' sul sito. Vorrei una verifica.' + (sum ? '\n\nIl test segnalava:\n' + sum : '');
    });
  });

  // domande che dipendono da una risposta precedente
  [].forEach.call(box.querySelectorAll('fieldset[data-if]'), function (fs) {
    var p = fs.getAttribute('data-if').split('='), src = box.querySelectorAll('input[name=' + p[0] + ']');
    function upd() { var c = box.querySelector('input[name=' + p[0] + ']:checked'); fs.hidden = !(c && c.value === p[1]); }
    [].forEach.call(src, function (i) { i.addEventListener('change', upd); });
    upd();
  });
})();
