import { detectIntent } from './legacy/intentRouter.js'
import { composeResponse } from './legacy/responseComposer.js'
import { Personality } from './legacy/personality.js'

// Adapted from the existing website knowledge matcher and its public navigation.
const WEBSITE = 'https://styrian-bastards.at'
const navigation = Object.freeze({
  EVENTS: ['/index.html#events','Veranstaltungen'],
  GAMES: ['/atse-kalender.html','Spielplan'],
  SHOP: ['/merch.html','Fanartikel'],
  SPONSORS: ['/sponsoren.html','Sponsoren'],
  MEDIA: ['/presse.html','Presse & News'],
  MEMBERSHIP: ['/mitglied-werden.html','Mitglied werden'],
  FEES: ['/faq.html','Mitgliedsbeiträge'],
  PROFILE: ['/mitgliederbereich.html','Mitgliederbereich'],
  CONTACT: ['/kontakt.html','Kontakt'],
  ABO: ['/abo.html','Abo-Karten'],
  DOCUMENTS: ['/faq.html','FAQ'],
  SEARCH: ['/faq.html','FAQ & Vereinsinformationen'],
  UNKNOWN: ['/faq.html','FAQ'],
})
const allowedPaths = new Set([...Object.values(navigation).map(([path])=>path),'/datenschutz.html','/impressum.html'])
const liveIntents = new Set(['EVENTS','SHOP','SPONSORS','MEDIA','GAMES'])
// The historic FAQ includes contribution amounts and an ambiguous 2023
// founding date. Preserve every entry for review, but do not assert these
// potentially time-dependent facts until their authoritative source is verified.
const reviewRequired = new Set(['vollmitglied','foerdermitglied','mitgliedsbeitraege','vereinsgeschichte','gruendung','probejahr-details','foerdermitglied-details','vollmitglied-details','vereinsfarben','cornhole-turnier','radio-helsinki'])
const stop = new Set(['aber','bei','bin','das','der','die','dir','du','ein','eine','euch','fuer','fur','habt','ich','ihr','ist','mit','und','war','was','welche','wer','wie','zu','kann','mir','bitte','sag','zeige','den','dem','des','von','gibt','gib'])
const normalize = value => String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim()
const bounded = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : ''
const words = s => normalize(s).split(' ').filter(x => x.length>2 && !stop.has(x))
const linkFor = intent => {
  const pair = navigation[intent] ?? navigation.UNKNOWN
  return { href: WEBSITE+pair[0], label: pair[1] }
}

function validatedLinks(entry) {
  const result = []
  for (const link of Array.isArray(entry?.links) ? entry.links.slice(0, 3) : []) {
    if (link && allowedPaths.has(link.href) && bounded(link.label, 80)) {
      result.push({ href: WEBSITE+link.href, label: bounded(link.label,80) })
    }
  }
  return result
}

export function findPublicKnowledge(query, knowledge) {
  const q = normalize(query)
  const tokens=words(q)
  if (!tokens.length || !Array.isArray(knowledge)) return null
  let best=null, max=0
  for(const entry of knowledge.slice(0,500)) {
    if (!entry || typeof entry.id !== 'string' || typeof entry.title !== 'string' || typeof entry.answer !== 'string') continue
    const title=normalize(entry.title)
    const keywords=(Array.isArray(entry.keywords)?entry.keywords:[]).filter(x=>typeof x==='string').slice(0,30).map(normalize).filter(Boolean)
    const hay=new Set(words([entry.id,title,...keywords].join(' ')))
    const score = q===title ? 100 : keywords.includes(q) ? 80 :
      title && (' '+q+' ').includes(' '+title+' ') ? 30+words(title).length :
      tokens.filter(x=>hay.has(x)).length
    // A one-word overlap in an unrelated sentence is not reliable.
    if(score>max && (score>=2 || tokens.length===1)) { max=score; best=entry }
  }
  return best
}

function reply(intent, message, source, links=[linkFor(intent)], suggestions=[]) {
  return { intent, message, source, links, suggestions: (Array.isArray(suggestions)?suggestions:[]).filter(x=>typeof x==='string').slice(0,3).map(x=>x.slice(0,80)) }
}
const gameScopeLabels=Object.freeze({'atse-graz':'ATSE Graz','graz99ers':'Graz99ers','huskies':'Graz99ers Huskies','huskies-i':'Huskies I','huskies-ii':'Huskies II','huskies-iii':'Huskies III',all:'alle Teams'})
function gameSelection(normalized){
  const team=/\b(alle teams|alle mannschaften|alle spiele|gesamter spielplan|gesamtspielplan)\b/.test(normalized)?'all':
    /\bhuskies (iii|3)\b/.test(normalized)?'huskies-iii':
    /\bhuskies (ii|2)\b/.test(normalized)?'huskies-ii':
    /\bhuskies (i|1)\b/.test(normalized)?'huskies-i':
    /\bhuskies\b/.test(normalized)?'huskies':
    /\b(graz ?99ers|99ers|g99)\b/.test(normalized)?'graz99ers':'atse-graz'
  const home=/\bheimspiel\w*\b/.test(normalized),away=/\bauswartsspiel\w*\b/.test(normalized)
  return {team,side:home===away?'any':home?'home':'away'}
}
const gameSuggestions=['Spielplan Graz99ers','Spielplan Huskies','Spielplan alle Teams']
function routeOnly(message) {
  return /\b(losch\w*|entfern\w*|uberweis\w*|bezahl\w*|buch\w*|bestell\w*|versend\w*|send\w*|speicher\w*|erstell\w*|trag\w*|ander\w*|stornier\w*|registrier\w*|meld\w* an)\b/.test(message)
}
function personal(message) {
  return /\b(mein\w*|eigene\w*|ander\w*|mitgliedsnummer|passwort|kennwort|zugangsdaten|privat\w*|iban|bankkonto|mfa|token)\b/.test(message)
    && /\b(profil\w*|daten|adresse\w*|telefon\w*|mail\w*|beitrag\w*|zahlung\w*|rechnung\w*|bestellung\w*|dokument\w*|mitglied\w*|kont\w*|passwort|kennwort|zugangsdaten|iban|mfa|token)\b/.test(message)
}

export async function answerVirtualBastard(message, readPublic, knowledge = []) {
  if(typeof message !== 'string' || !message.trim() || message.length>400) {
    return reply('UNKNOWN','Bitte stelle eine kurze Frage (maximal 400 Zeichen).','input')
  }
  const normalized=normalize(message)
  const detected=detectIntent(message)
  let intent = /\b(spielplan|eishockey|match|heimspiel\w*|auswartsspiel\w*|spieltermin\w*|spielcenter|game center|spiel(?:e|en|t))\b/.test(normalized) ? 'GAMES'
    : /\b(abo|abos|abokarte\w*|saisonkarte\w*)\b/.test(normalized) ? 'ABO' : detected.intent
  if (personal(normalized) || intent==='PROFILE') {
    return reply('PROFILE','Persönliche Daten kann ich in dieser ersten Ausbaustufe nicht abrufen. Bitte nutze den geschützten Mitgliederbereich; ich frage niemals nach Zugangsdaten.','privacy-boundary')
  }
  if (routeOnly(normalized)) {
    return reply(intent,'Ich kann dir den Weg zum zuständigen Bereich zeigen. Änderungen, Anmeldungen, Bestellungen, Zahlungen und Nachrichten führst du dort selbst aus. Ich löse keine Aktion aus.','read-only-boundary')
  }
  if (/^(suche|such|finde|wo finde ich)\b/.test(normalized)) {
    const term=normalized.replace(/^(suche|such|finde|wo finde ich)\b\s*/, '').trim()
    if (!term) return reply('SEARCH','Was möchtest du finden? Zum Beispiel Spielplan, Veranstaltungen, Fanartikel oder Vereinsinfos.','navigation',[linkFor('SEARCH')],['Suche Spielplan','Suche Veranstaltungen','Suche Mitgliedschaft'])
    const matches=Object.entries(navigation).filter(([id,[,label]])=>!['UNKNOWN','PROFILE','SEARCH'].includes(id)&&words(term).some(word=>normalize(label).includes(word)))
    const entry=findPublicKnowledge(term,knowledge)
    const links=[...matches.map(([id])=>linkFor(id)),...(entry?validatedLinks(entry):[])]
    const unique=[...new Map(links.map(link=>[link.href,link])).values()].slice(0,4)
    if (unique.length) return reply('SEARCH','Hier findest du passende öffentliche Vereinsseiten. Die Suche zeigt nur öffentliche Navigation, keine persönlichen oder internen Daten.','navigation',unique)
    // Let recognized public topics use the existing bounded read/navigation rules.
    if (intent==='UNKNOWN'||intent==='GENERAL') return reply('SEARCH','Ich habe keine passende öffentliche Seite gefunden. Versuche ein genaueres Stichwort oder öffne die FAQ.','navigation')
  }
  if (intent==='ABO') return reply(intent,'Informationen und den regulären Ablauf für Abo-Karten findest du auf der Abo-Seite.','navigation')
  if (liveIntents.has(intent)) {
    try {
      const game=intent==='GAMES'?gameSelection(normalized):null
      const rows=game?await readPublic(intent,game.team,game.side):await readPublic(intent)
      if(!Array.isArray(rows))throw new Error('Invalid public data')
      if(intent==='GAMES'){
        const label=gameScopeLabels[game.team]
        const matchType=game.side==='home'?'Heimspiele':game.side==='away'?'Auswärtsspiele':'Spiele'
        if(!rows.length)return reply(intent,'Derzeit sind keine kommenden '+matchType+' für '+label+' im öffentlichen V2-Spielplan verfügbar. Nicht veröffentlichte Termine zeige ich nicht an.','v2-public',[linkFor(intent)],gameSuggestions)
        const formatted=rows.slice(0,5).map(x=>{
          const when=new Intl.DateTimeFormat('de-AT',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Vienna'}).format(new Date(x.starts_at))
          return '- '+x.home+' – '+x.away+', '+when+(x.venue?' · '+x.venue:'')
        }).join('\n')
        return reply(intent,'Die nächsten veröffentlichten '+matchType+' – '+label+':\n'+formatted,'v2-public',[linkFor(intent)],gameSuggestions)
      }
      if(!rows.length)return reply(intent,'Derzeit wurden keine passenden veröffentlichten Einträge gefunden. Bitte prüfe auch die Vereinsseite.','v2-public')
      const result=composeResponse({intent:detected,context:{message},toolResult:{tool:'v2-public',success:true,data:rows},personality:Personality})
      // V1 composer counts the bounded sample; do not imply it is the entire shop.
      let answer=result.message
      if(intent==='SHOP') answer=answer.replace(/^Im Shop sind aktuell .*? Artikel verfuegbar\./,'Hier sind einige derzeit verfügbare Fanartikel:')
      return reply(intent,answer,'v2-public',[linkFor(intent)],result.followUps)
    } catch {
      return reply(intent,'Die aktuellen öffentlichen V2-Daten sind gerade nicht verfügbar. Ich erfinde keine Termine, Preise oder Verfügbarkeiten. Bitte prüfe die Vereinsseite.','unavailable')
    }
  }
  const entry=findPublicKnowledge(message,knowledge)
  if(entry) {
    if(reviewRequired.has(entry.id)) return reply(intent,'Diese historische FAQ-Angabe muss vor der Veröffentlichung mit dem aktuellen Vereinsstand abgeglichen werden. Verbindliche Auskunft findest du auf der Vereinsseite.','knowledge-review',validatedLinks(entry))
    return reply(intent, bounded(entry.answer, 1600), 'legacy-public-faq', validatedLinks(entry), entry.quickReplies??[])
  }
  if(intent==='FEES') return reply(intent,'Allgemeine Beitragsinformationen stehen in der FAQ. Persönliche Beitragsdaten werden hier nicht gelesen.','navigation')
  if(intent==='DOCUMENTS') return reply(intent,'Öffentliche Informationen findest du in der FAQ. Interne Dokumente stehen nur über die berechtigten V2-Module zur Verfügung.','navigation')
  const result=composeResponse({intent:detected,context:{message},personality:Personality})
  return reply(intent,result.message,'rule-template',[linkFor(intent)],result.followUps)
}
