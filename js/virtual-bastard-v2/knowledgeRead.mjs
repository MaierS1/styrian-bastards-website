import { findPublicKnowledge } from './core.mjs?v=vb2-20261225-r2'
export function answerPublishedKnowledge(message, rows, allowInternal = false) {
  if(typeof message!=='string'||message.length>400)return null
  const match=/^vereinswissen\s*:\s*(.*)$/i.exec(message.trim())
  if(!match)return null
  const question=match[1].trim()
  const entries=(Array.isArray(rows)?rows:[]).slice(0,200).filter(row=>
    row&&row.state==='published'&&(row.audience==='public'||(allowInternal===true&&row.audience==='internal'))&&
    typeof row.entry_key==='string'&&typeof row.title==='string'&&typeof row.answer==='string'&&typeof row.source==='string'
  ).map(row=>({id:row.entry_key,title:row.title,answer:row.answer.slice(0,1600),keywords:Array.isArray(row.keywords)?row.keywords.slice(0,20):[],source:row.source.slice(0,250),audience:row.audience}))
  const entry=findPublicKnowledge(question,entries)
  return {intent:'KNOWLEDGE',source:'central-knowledge',message:entry?entry.answer+'\n\nQuelle: '+entry.source:'Im freigegebenen zentralen Wissensbestand wurde kein passender Eintrag gefunden. Entwürfe und archivierte Versionen werden nicht verwendet.',links:[],suggestions:[]}
}
