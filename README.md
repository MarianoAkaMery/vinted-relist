![ReList](docs/armadio.png)

# ReList per Vinted Italia

Estensione Chrome Manifest V3 per preparare un annuncio e, se abilitata, inviare il modulo di vendita. Interfaccia italiana in pixel art, terminale locale e un solo profilo collegato. Progetto indipendente distribuito con [licenza MIT](LICENSE).

## Installazione

1. Estrai l’archivio **ReList-Chrome-0.6.0.zip** in una cartella dedicata e permanente.
2. Apri `chrome://extensions/`, attiva **Modalità sviluppatore** e seleziona **Carica estensione non pacchettizzata**.
3. Scegli la cartella che contiene direttamente `manifest.json`. Apri o aggiorna Vinted Italia e accedi con il tuo profilo.

**Aggiornamento da una versione precedente**. Conserva una copia della vecchia cartella. Sostituisci i file nella cartella già caricata in Chrome, di solito `dist`, con il contenuto dello ZIP Chrome. Mantieni lo stesso percorso e premi **Ricarica** sulla scheda di ReList. Aggiorna anche le schede Vinted. Usa una sola installazione.

## Primo utilizzo

Apri il tuo armadio e fai clic sull’icona di ReList. Se richiesto, conferma il profilo dopo averlo controllato. Scegli **Repost** per rivedere la bozza. La prima installazione parte in pausa. Se il profilo non è riconosciuto, apri il menu del tuo avatar. Per cambiare account usa **Impostazioni → Scollega profilo**.

| Modalità | Cosa succede |
| --- | --- |
| Pausa | Nasconde i pulsanti sulle schede e interrompe l’operazione corrente. |
| Repost | Cerca un comando nativo univoco. Se manca, propone di compilare il modulo Vendi. |
| Full Process | **Repost · AUTO** attiva il comando nativo univoco se disponibile. Altrimenti prepara Vendi e preme Carica una sola volta dopo i controlli. |

### Pubblicazione automatica

**Seleziona Full Process e conferma l’attivazione una volta.** Le vecchie impostazioni di compilazione automatica restano in Repost manuale. Chi usava Verifica passa a Pausa. I controlli interni sul profilo restano attivi.

Un clic su **Repost · AUTO** può pubblicare un annuncio reale. La modalità resta attiva fino a quando ne scegli un’altra. Nel flusso Vendi ReList non rimuove l’originale. Le [regole del catalogo](https://www.vinted.it/catalog-rules) prevedono un solo annuncio per articolo. Evita duplicati e verifica le [condizioni di Vinted](https://www.vinted.it/terms_and_conditions) prima dell’uso.

Nel flusso Vendi, ReList rilegge profilo, titolo, descrizione, prezzo e quattro dettagli, controlla il numero di anteprime caricate e cerca il pulsante Carica. Quando sono pronti, hai **3 secondi** per annullare o scegliere **Modifica prezzo**. Cambiare scheda o interagire con il modulo durante il conto alla rovescia disattiva l’invio automatico per quella prova. Anche i tentativi manuali di correzione restano manuali. Se è selezionato un Boost, il pulsante è ambiguo o i dati cambiano, ReList si ferma.

Un comando nativo Ripubblica può essere immediato in Full Process. In Repost la sua conferma è attiva per impostazione iniziale. Vinted può ricevere le foto e salvare una bozza già durante la compilazione.

Nel modulo vuoto ReList inserisce titolo, descrizione e prezzo e passa le foto in ordine. Per categoria, condizioni, colore e pacco cerca corrispondenze univoche e controlla il risultato. Se un campo è incerto, completalo a mano. **Applica Ottime** o l’equivalente per la condizione originale riprova quel campo separatamente. **Ricontrolla dettagli** evita di trasferire di nuovo le foto.

**Pacco**. ReList dà priorità alla misura dell’annuncio e cerca una misura esplicita nella pagina di modifica. Se manca, prova Piccolo, indicato come predefinito nel riepilogo. Non sostituisce una misura diversa già selezionata. Controlla che il pacco sia adatto alla spedizione. Per lasciare vuota la scelta quando manca l’originale, disattiva **Impostazioni → Pacco Piccolo se manca la misura**.

**Modifiche prima di Carica**. Il pannello è in alto a sinistra. Riducilo con il pulsante meno. **Modifica prezzo** mette il cursore nel campo senza cambiarne il valore. **Vai a Carica** scorre al pulsante senza premerlo. Entrambi chiudono il riepilogo e interrompono eventuali tentativi in attesa. Puoi modificare anche gli altri campi direttamente sulla pagina.

**Esito**. La voce «Carica premuto» conferma un singolo clic. Controlla il risultato su Vinted, che può richiedere altri campi o rifiutare l’invio. I dettagli aggiuntivi, ad esempio un materiale suggerito, possono richiedere una modifica manuale. Per rivedere copertina, misura, prezzo o altri attributi prima della pubblicazione usa Repost. ReList non ripete automaticamente il clic per lo stesso articolo nella sessione.

## Terminale

Apri **Terminale**, attiva **LOG MODE** e scegli **Espandi ↗** per seguire le operazioni in una scheda separata. Il registro parte spento. Mostra fino a 200 eventi della sessione con orario, stato e fase. Attivalo prima di premere Repost. La console accetta solo i comandi locali elencati qui.

| Comando | Risultato |
| --- | --- |
| `on` · `off` | Avvia la raccolta oppure la interrompe e svuota il registro. |
| `status` · `help` | Mostra lo stato o la guida. |
| `errors` · `live` | Filtra avvisi ed errori o ripristina la vista completa. |
| `tail 10` | Segue gli ultimi 10 eventi. Puoi scegliere da 1 a 200. |
| `copy` · `export` | Copia gli eventi della vista o salva un file TXT. |
| `clear` | Svuota il registro mantenendo l’impostazione di raccolta. |

Il registro usa codici predefiniti e contatori. La diagnostica utente è raccolta nel terminale. Il riquadro JSON è stato rimosso. Consulta [Privacy](PRIVACY.md) prima di condividere informazioni.

## Sviluppo e rilascio

Dalla radice del progetto, con Node.js 24 e Python 3.10 o successivo, esegui i comandi seguenti. La build e i test Node funzionano senza scaricare dipendenze.

```sh
npm run build
npm test
npm run release
```

La build rigenera `dist/`. I test generano anche `tests/offline.html`, da aprire nel browser. Il rilascio ripete i test Node e crea entrambi gli archivi in `releases/`. Se su Windows Python si avvia con `py`, usa `npm test` e poi `py -3 scripts/release.py`. Il controllo statico opzionale richiede `npm install` e `npm run typecheck`.

Per GitHub estrai lo ZIP sorgenti nella radice di un repository, includendo `.github` e `.gitignore`. Il workflow prepara gli archivi e prova il pacchetto in un profilo Chromium isolato. Non effettua pubblicazioni. Consulta il [piano dei test](docs/TESTS.md).

## Struttura

- `src/live/content.ts` coordina armadio, scheda articolo e modulo. `worker.ts` autorizza una singola operazione per profilo, scheda e articolo.
- `domain.ts`, `dom.ts`, `form.ts`, `details.ts` e `choices.ts` contengono convalida, selettori, gestione dei file e verifica dei campi.
- `src/live/panel.ts` isola gli elementi della pagina in Shadow DOM. `src/popup/`, `pages/` e `src/styles/` definiscono la finestra dell’estensione.
- `src/live/log.ts` definisce eventi e comandi ammessi. `scripts/art.mjs` genera icone e panorama in pixel art.
- `tests/` contiene dati sintetici. Per segnalare regressioni usa un esempio minimo privo di dati personali.

La 0.6.0 separa la compilazione manuale dalla pubblicazione automatica. Il modulo `src/live/finish.ts` gestisce controlli finali e conto alla rovescia. Le modifiche all’interfaccia di Vinted possono richiedere nuovi selettori.

# vinted-relist
