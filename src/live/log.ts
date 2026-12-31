/** Only this vocabulary can cross into the session journal. Never accept
 * error messages, DOM text, IDs, field values, or raw diagnostic objects. */
export const labels={
  preflight:'Controllo prima di Carica',clicked:'Carica premuto · verifica esito su Vinted',
  blocked:'Invio automatico fermato',
  recording:'Log attivo',full:'Avvio Full Process',fallback:'Pacco Piccolo · predefinito',
  finalView:'Carica in vista · conferma manuale',priceEdit:'Modifica prezzo',wardrobe:'Armadio aperto',start:'Avvio Repost',
  item:'Lettura articolo',owner:'Proprietà verificata',denied:'Proprietà non verificata',
  source:'Foto originali',incomplete:'Scheda incompleta',
  native:'Comando nativo attivato',prepare:'Apertura Vendi',waiting:'Conferma richiesta',
  form:'Modulo Vendi',profile:'Profilo verificato',text:'Testi e prezzo',
  correction:'Modulo da correggere',photo:'Foto scaricata',delivered:'Foto passate al modulo',
  photoError:'Errore foto',picker:'Selettore foto assente',retry:'Ricontrollo modulo',
  details:'Compilazione dettagli',apply:'Correzione condizioni',row:'Clic riga condizioni',
  categoria:'Categoria',condizioni:'Condizioni',colore:'Colore',pacco:'Pacco',
  review:'Controlla la bozza',cancel:'Operazione annullata',expiry:'Tempo scaduto',
  fail:'Operazione interrotta',archive:'Scheda chiusa',
  pause:'Estensione in pausa',settings:'Preferenze aggiornate'
} as const;
export type Code=keyof typeof labels;
export type Entry={at:number;code:Code;value?:string|number};
export type Journal={enabled:boolean;events:Entry[]};
export const capacity=200;
const states=['ok','gia_presente','diverso','senza_origine','non_supportato','assente','ambiguo',
  'menu_assente','opzione_assente','non_confermato','interrotto','attende_categoria','da_controllare'];
const allowed:Partial<Record<Code,string[]>>={
  blocked:['foto','dettagli','campi','promozione','pulsante','modulo','interazione','sessione'],
  categoria:states,condizioni:states,colore:states,pacco:states,profile:['menu','annuncio'],
  text:['ok'],correction:['titolo','descrizione','prezzo','foto_presenti'],
  fail:['profilo','compilazione','controllo','selettore','download','consegna','consegnate','dettagli','riepilogo','articolo','armadio'],
  photoError:['download','consegna','selettore','dettagli','controllo','consegnate']
};
export function record(raw:unknown,value?:unknown):Entry|null {
  if(typeof raw!=='string'||!Object.hasOwn(labels,raw))return null;
  const code=raw as Code;
  const item:Entry={at:Date.now(),code};
  if(typeof value==='number' && ['photo','delivered','source'].includes(code) &&
    Number.isInteger(value) && value>=0 && value<=20)item.value=value;
  if(typeof value==='string' && allowed[code]?.includes(value))item.value=value;
  return item;
}
export function level(e:Entry){
  if(['denied','fail','photoError','expiry'].includes(e.code))return 'ERR';
  if(['blocked','correction','incomplete','picker','cancel'].includes(e.code) ||
     (typeof e.value==='string' && states.includes(e.value) && !['ok','gia_presente'].includes(e.value)))return 'WARN';
  if(['owner','text','profile','delivered'].includes(e.code) || e.value==='ok'||e.value==='gia_presente')return 'OK';
  return 'INFO';
}
export function format(e:Entry) {
  const time=new Date(e.at).toTimeString().slice(0,8);
  const suffix=e.value===undefined?'':' · '+String(e.value).replace(/_/g,' ');
  return {time,tag:level(e),line:labels[e.code]+suffix};
}
export function plain(entries:Entry[]){
  return entries.map(e=>{const p=format(e);return p.time+' ['+p.tag+'] '+p.line;}).join('\n');
}
export function parseCommand(raw:string){
  const cmd=raw.trim().toLowerCase();
  if(['help','status','on','off','clear','copy','export','errors','live'].includes(cmd))return {cmd};
  const match=/^tail(?:\s+(\d{1,3}))?$/.exec(cmd);
  const limit=Number(match?.[1]||10);
  return match && limit>0 && limit<=capacity?{cmd:'tail',limit}:{cmd:'unknown'};
}
