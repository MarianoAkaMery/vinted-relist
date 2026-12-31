# Dati trattati da ReList

ReList usa la sessione già aperta su www.vinted.it. Non richiede accesso ai cookie, credenziali, proxy o un servizio esterno. Non invia telemetria.

| Ambito | Dati e durata |
| --- | --- |
| Memoria locale di Chrome | ID del profilo collegato e preferenze, compresa la scelta di usare Piccolo quando la misura manca. Scollega il profilo per rimuoverli. |
| Sessione dell’estensione | Scheda, identificativi, token casuale dell’operazione, campi dell’articolo e indirizzi foto durante il trasferimento. Ogni fase ha una finestra di validità di due minuti. Il controllo della scadenza avviene al successivo accesso. Fine, annullamento, navigazione incompatibile o chiusura della scheda liberano l’operazione. |
| Protezione dai doppi clic | Un indicatore per articolo resta nella sessione dopo un tentativo di comando nativo o di clic automatico su Carica. |
| Terminale | Vista e registro opzionale in memoria di sessione. Al massimo 200 eventi con orari, codici predefiniti e conteggi delle foto. Nessun titolo, descrizione, prezzo, URL, foto o ID utente nel registro. |
| Copie manuali | Il contenuto copiato o esportato dall’utente resta negli appunti o sul disco anche dopo lo svuotamento del registro. |

Il pulsante **Pulisci** svuota gli eventi. Il comando **off** li cancella e ferma la raccolta. Anche lo scollegamento del profilo azzera il registro. L’estensione non gestisce i dati già inviati a Vinted.

## Permessi e richieste

- `storage` conserva le impostazioni e lo stato dell’operazione. Il codice della pagina viene eseguito su `https://www.vinted.it/*`.
- Il worker recupera le foto selezionate solo da `images1.vinted.net` e `images2.vinted.net`, senza credenziali né reindirizzamenti. Si accettano fino a 20 foto, massimo 8 MiB ciascuna.
- Il flusso può leggere la pagina dell’articolo e il collegamento di modifica dello stesso articolo tramite la sessione di Vinted, per controllare la proprietà e il formato del pacco.
- Inserire i campi e le foto può avviare caricamenti o salvataggi su Vinted. Scollegare ReList non annulla queste operazioni.

Per le segnalazioni controlla il testo esportato. Evita di condividere pagine HTML complete, archivi di rete o schermate con dati del profilo.

Full Process può pubblicare su Vinted. Durante il controllo finale gli indirizzi delle anteprime restano temporaneamente in memoria per rilevare cambiamenti. Non entrano nei log. ReList non memorizza le anteprime in modo permanente.
