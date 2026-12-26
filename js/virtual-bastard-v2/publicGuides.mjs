import {sourceLink,websiteSourceOrigin} from './sourceIndex.mjs?v=vb3-20261226-r1'
// Public visitor orientation only: no accounts, submissions, checkout, data
// reads, personal IDs, system status or administrative workflows.
const guides=[
 ['Mitglied werden',[['/faq.html','FAQ','Lies nach, welche Mitgliedschaftsarten und Voraussetzungen veröffentlicht sind.'],['/mitglied-werden.html','Mitglied werden','Prüfe die aktuellen Angaben auf der Mitgliedsseite. Dort findest du den regulären Weg zur Antragstellung.']]],
 ['Spiel und Veranstaltungen',[['/','Startseite','Öffne die Startseite mit den aktuell veröffentlichten Spiel- und Veranstaltungshinweisen.'],['/faq.html','FAQ','Informiere dich über die Möglichkeiten, am Vereinsleben teilzunehmen.']]],
 ['Fanartikel finden',[['/merch.html','Shop & Fanartikel','Prüfe die veröffentlichten Fanartikel und die jeweiligen Produktinformationen.'],['/kontakt.html','Kontakt','Bei offenen Fragen kannst du über die offizielle Kontaktseite selbst Kontakt aufnehmen.']]],
 ['Sponsor oder Partner werden',[['/sponsoren.html','Partner & Sponsoren','Informiere dich über die veröffentlichten Möglichkeiten der Unterstützung.'],['/kontakt.html','Kontakt','Nutze bei Interesse den offiziellen Kontaktweg und kläre weitere Einzelheiten mit dem Verein.']]],
 ['Vereinsinformationen finden',[['/faq.html','FAQ','Lies die veröffentlichten Antworten zu Mitgliedschaft und Vereinsleben.'],['/presse.html','Presse','Sieh dir die veröffentlichten Presseinformationen an.'],['/kontakt.html','Kontakt','Für offene Fragen findest du dort den offiziellen Kontaktweg.']]],
]
const norm=value=>String(value??'').toLocaleLowerCase('de-AT').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim()
export function publicGuideQuestion(input){
 if(typeof input!=='string'||input.length>400)return null
 const m=/^vereinswegweiser\s*:\s*(.*)$/i.exec(input.trim())
 if(m)return m[1]
 return /^(vereinswegweiser|gefuhrte vereinsinformationen)$/.test(norm(input))?'':null
}
export function answerPublicGuide(query,origin,staging){
 const base={intent:'PUBLIC_GUIDE',source:'v3-public-guide',links:[],suggestions:[]}
 if(staging!==true||!websiteSourceOrigin(origin,staging))return {...base,message:'Der Vereinswegweiser ist in dieser Umgebung nicht freigegeben.'}
 if(typeof query!=='string'||query.length>400)return {...base,message:'Bitte wähle einen öffentlichen Wegweiser.'}
 const q=norm(query)
 const match=guides.find(([title])=>norm(title)===q)
 if(!q||!match)return {...base,message:'Ich kann dich zu folgenden öffentlichen Vereinsinformationen führen. Wähle einen Bereich. Persönliche Mitgliedsdaten und interne Verwaltung bleiben in V2 geschützt.',suggestions:guides.map(([title])=>'Vereinswegweiser: '+title)}
 const [title,steps]=match
 return {...base,message:title+':\n'+steps.map(([,label,instruction],i)=>(i+1)+'. '+label+' – '+instruction).join('\n')+'\n\nDer Wegweiser informiert nur. Er sendet keine Anfrage, Anmeldung oder Bestellung ab.',links:steps.map(([path,label])=>({href:sourceLink(origin,staging,path),label})).filter(l=>l.href)}
}
