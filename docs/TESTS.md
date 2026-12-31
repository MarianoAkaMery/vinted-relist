# Verifica di una release

## Test ripetibili

1. Con Node 24 esegui `npm test`. La suite Node verifica riconoscimento degli URL, prezzi italiani, foto consentite, concorrenza, profili, scadenze, conferme e limiti del registro. La trasformazione TypeScript della build non esegue il controllo dei tipi.
2. Apri `tests/offline.html` in primo piano e attendi il titolo PASS. Il file carica i moduli compilati con pagine sintetiche e un ponte Chrome simulato. Una policy blocca le richieste di rete. Sono normali gli avvisi di immagini bloccate. Un titolo FAIL indica una regressione.
3. Esegui `npm run release`. Controlla che il manifest sia alla radice dello ZIP Chrome e che lo ZIP GitHub contenga sorgenti, licenza e workflow. Ricompila dalla copia estratta in una directory vuota.
4. In CI, `scripts/browser-ci.mjs` carica lo ZIP estratto in un profilo temporaneo di Chromium, prova il popup e il worker, quindi esegue i test offline. Le dipendenze Playwright servono solo per questa prova.

## Controlli prima della distribuzione

- Carica la cartella estratta in Chrome. Verifica icona, grafica, tabulazione, impostazioni, stato di pausa e riapertura del popup.
- Attiva il terminale e aprilo in una scheda. Apri l’armadio in Repost senza confermare azioni. Prova `tail 5`, `errors`, `live`, copia ed esportazione. Controlla che i dati dell’articolo siano assenti. Verifica lo svuotamento con `off`.
- Nel tuo armadio verifica che il cambio di modalità non crei pulsanti doppi. Un altro profilo deve restare escluso.
- Solo su un articolo proprio e con un flusso consentito, verifica l’ordine delle foto e il prezzo dopo la formattazione. Controlla categoria, condizioni, colore e pacco. Una correzione delle condizioni deve lasciare intatti gli altri campi e le foto.
- Per un test evita di confermare azioni native reali e di pubblicare copie. I dati sintetici non dimostrano che la versione corrente del sito continui a esporre gli stessi controlli.

## Regressioni 0.6.0

- Verificare che il pannello resti in alto a sinistra, che si possa ridurre e che non mostri JSON.
- Provare Full Process e Repost separatamente. La prima modalità salta la conferma di preparazione, la seconda la richiede.
- Provare la misura mancante con l’opzione Piccolo attiva e disattiva. Una misura esplicita dell’originale ha priorità. Non dedurre la misura dal badge Consigliato.
- Con due pulsanti Carica ambigui evitare lo scorrimento. In Repost con uno solo verificare lo scorrimento senza clic. Modifica prezzo deve lasciare il valore invariato.

- Eseguire i test di pubblicazione soltanto sul modulo locale simulato. Il pulsante Carica è un contatore senza connessione di rete. Una prova valida deve produrre un solo clic e nessun invio generico.
- Controllare che la selezione Piccola sia rilevata anche se il radio viene nascosto o disabilitato dopo il clic. Il badge Consigliato non costituisce conferma.
- Un prezzo cambiato durante il conto alla rovescia, un Boost selezionato, un tentativo duplicato e un profilo diverso devono impedire l’azione.
- L’aggiornamento dalla compilazione automatica 0.5.1 non deve autorizzare il clic automatico.
