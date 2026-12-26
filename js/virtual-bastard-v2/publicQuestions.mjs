// Website version of the deterministic phrase matcher. No private V2 RPC,
// no user identifiers, no prompt or raw question transmitted to a service.
import { answerVirtualBastard } from './core.mjs?v=vb2-20261225-r3'
import { answerPublishedKnowledge } from './knowledgeRead.mjs?v=vb2-20261225-r3'
const normalize=v=>v.toLocaleLowerCase('de-AT').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/[.!?]+$/,'').replace(/\s+/g,' ').trim()
const aliases=new Map([
 ['wann ist das nachste spiel','Spielplan'],['wann spielt der atse wieder','Spielplan'],['wann spielt atse graz wieder','Spielplan'],['was sind die nachsten spiele','Spielplan'],['wann spielen die 99ers','Spielplan Graz99ers'],['wann spielen die huskies','Spielplan Huskies'],['gibt es termine fur heimspiele','Spielplan Heimspiele'],['spielplna','Spielplan'],['spielplann','Spielplan'],['welche veranstaltungen gibt es','Events'],['was ist als nachstes geplant','Events'],['gibt es neue veranstaltungen','Events'],['welche fanartikel gibt es','Shop'],['was gibt es im fanshop','Shop'],['welche sponsoren habt ihr','Sponsoren'],['wer unterstutzt den verein','Sponsoren'],['gibt es neuigkeiten','News'],['wie werde ich mitglied','Mitglied werden'],['wie kann ich mitglied werden','Mitglied werden'],['welche vereinsfarben habt ihr','Vereinswissen: Vereinsfarben'],['wann wurde der verein gegrundet','Vereinswissen: Gründung'],['was kostet die mitgliedschaft','Vereinswissen: Mitgliedsbeiträge'],['wie hoch ist der mitgliedsbeitrag','Vereinswissen: Mitgliedsbeiträge'],['wer ist im vorstand','Vereinswissen: Vorstand'],
])
const privatePhrases=new Set(['wo ist mein profil','wo finde ich mein profil','ist mein mitgliedsbeitrag schon bezahlt','ist mein beitrag bezahlt','wie ist mein beitragsstatus','welche mitgliedschaft habe ich','was ist mein mitgliedsstatus','wo sind meine bestellungen','was habe ich bestellt','wo bin ich angemeldet','welche dokumente sind fur mich freigegeben','meine aufgaben','was muss ich heute erledigen','was steht heute an','was ist fur mich offen','welche aufgaben habe ich','meine termine und aufgaben','offene aufgaben'])
const ambiguous=new Map([['beitrage',['Vereinswissen: Mitgliedsbeiträge','Mitglied werden','Mein Profil']],['dokumente',['FAQ','Mein Profil']],['bestellungen',['Shop','Mein Profil']],['hilfe',['Suche','Mitglied werden','Mein Profil']]])
export async function answerExpandedPublicQuestion(input,reader,readKnowledge,knowledge){
 if(typeof input!=='string'||input.length>400||!input.trim())return answerVirtualBastard(input,reader,knowledge)
 const q=normalize(input.trim())
 if(privatePhrases.has(q))return {intent:'PROFILE',source:'privacy-boundary',message:'Persönliche Daten und Aufgaben bleiben im geschützten V2-Mitgliederbereich. Ich frage nicht nach Zugangsdaten und greife auf der Homepage keine privaten Daten ab.',links:[],suggestions:[]}
 if(ambiguous.has(q))return {intent:'CLARIFY',source:'navigation',message:'Welche dieser öffentlichen Informationen meinst du? Für eigene Daten nutze dein geschütztes Profil.',links:[],suggestions:ambiguous.get(q)}
 const question=aliases.get(q)??input
 return /^vereinswissen\s*:/i.test(question.trim())?answerPublishedKnowledge(question,await readKnowledge(),false):answerVirtualBastard(question,reader,knowledge)
}
