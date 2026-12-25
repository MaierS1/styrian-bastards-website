/**
 * The chat never receives a generic RPC executor or a user-selected name/args.
 * Fixed public V2 reads only, bounded result projection. No user text, personal IDs,
 * session credentials or conversation history are sent to these RPCs.
 */
const MAX_ROWS = 5
const scopes=Object.freeze({'atse-graz':['atse-graz'],'graz99ers':['graz99ers'],'huskies':['graz99ers-huskies-i','graz99ers-huskies-ii','graz99ers-huskies-iii'],'huskies-i':['graz99ers-huskies-i'],'huskies-ii':['graz99ers-huskies-ii'],'huskies-iii':['graz99ers-huskies-iii'],all:[]})
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
const text = (value, limit = 180) => typeof value === 'string' ? value.trim().slice(0, limit) : ''
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null
const price = value => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
const rows = value => Array.isArray(value) ? value.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : []

export function createPublicReader(rpc) {
  async function load(name, args) {
    const result = await rpc(name, args)
    if (!result || result.error || !Array.isArray(result.data)) throw new Error('Public data unavailable')
    return rows(result.data)
  }

  return async function readPublic(intent,gameScope='atse-graz',side='any') {
    switch (intent) {
      case 'EVENTS':
        return (await load('get_public_events', { p_limit: MAX_ROWS, p_after: null, p_after_id: null }))
          .map(x => ({
            title: text(x.title), starts_at: date(x.starts_at), location: text(x.location_name),
            registration_status: x.registration_state === 'open' ? 'open' : 'closed',
          })).filter(x => x.title && x.starts_at).sort((a,b) => a.starts_at.localeCompare(b.starts_at)).slice(0, MAX_ROWS)
      case 'SHOP':
        return (await load('get_public_shop_products', { p_limit: MAX_ROWS, p_offset: 0, p_category: null }))
          .filter(x => x.availability === 'available' || x.availability === 'low_stock')
          .map(x => ({title: text(x.name), display_price_cents: x.currency === 'EUR' ? price(x.display_price_cents) : null}))
          .filter(x => x.title).slice(0, MAX_ROWS)
      case 'SPONSORS':
        return (await load('get_public_sponsors', {}))
          .map(x => ({name: text(x.public_name)})).filter(x => x.name).slice(0, MAX_ROWS)
      case 'MEDIA': {
        const [press, news] = await Promise.all([
          load('get_public_press', { p_limit: MAX_ROWS, p_after: null }),
          load('news_public_feed_v2', { p_limit: MAX_ROWS, p_after: null }),
        ])
        const items = [...press, ...news].map(x => ({title: text(x.title), publication_date: date(x.published_at)}))
          .filter(x => x.title && x.publication_date)
          .sort((a,b) => b.publication_date.localeCompare(a.publication_date))
        return [...new Map(items.map(item => [item.title+'|'+item.publication_date,item])).values()].slice(0, MAX_ROWS)
      }
      case 'GAMES': {
        if(!Object.hasOwn(scopes,gameScope)||!['any','home','away'].includes(side))throw new Error('Unsupported game scope')
        const gamesArgs={p_from:null,p_until:null,p_limit:side==='any'?MAX_ROWS:50}
        let result=[]
        if(gameScope==='all'&&side==='any'){
          result=await load('public_list_upcoming_games',{p_team_id:null,...gamesArgs})
        }else{
          // Resolve ONLY fixed public team slugs from the published team index; never
          // accept an arbitrary identifier or send chat text to an RPC.
          const teams=(await load('public_list_game_center_teams',{p_tracked_only:true})).filter(t=>
            t.is_tracked===true&&uuid(t.team_id)&&typeof t.slug==='string'&&
            (gameScope==='all'?Object.values(scopes).flat().includes(t.slug):scopes[gameScope].includes(t.slug)))
          const unique=new Map(teams.map(t=>[t.slug,t.team_id]))
          if(gameScope!=='all'&&unique.size!==scopes[gameScope].length)throw new Error('Public team unavailable')
          if(gameScope==='all'&&!unique.size)throw new Error('Public team unavailable')
          const batches=await Promise.all([...unique.values()].map(async id=>{
            const games=await load('public_list_upcoming_games',{p_team_id:id,...gamesArgs})
            return games.filter(g=>
              side==='home'?g.home_team_id===id:side==='away'?g.away_team_id===id:g.home_team_id===id||g.away_team_id===id)
          }))
          result=batches.flat()
        }
        // A shared fixture is returned once if two selected tracked teams play each other.
        return [...new Map(result.filter(x=>uuid(x.game_id)).map(x=>[x.game_id,x])).values()]
          .map(x=>({home:text(x.home_team_name),away:text(x.away_team_name),starts_at:date(x.scheduled_start_at),venue:text(x.venue_name)}))
          .filter(x=>x.home&&x.away&&x.starts_at).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)).slice(0,MAX_ROWS)
      }
      default:
        throw new Error('Unsupported public intent')
    }
  }
}

export function previewEnabled(flag, backendUrl) {
  // A true flag on a Production or Recovery deployment still fails closed.
  return flag === 'true' && backendUrl === 'https://asrkcguvzscgtysnivsq.supabase.co'
}

// Production is never enabled by the Staging flag. Exact backend plus a separate,
// explicitly configured production release flag; all recovery/unknown hosts fail closed.
export function productionEnabled(flag, backendUrl) {
  return flag === 'true' && backendUrl === 'https://yktioliukcrrccrfwxad.supabase.co'
}
