/**
 * The chat never receives a generic RPC executor or a user-selected name/args.
 * Fixed public V2 reads only, bounded result projection. No user text, IDs,
 * session credentials or conversation history are sent to these RPCs.
 */
const MAX_ROWS = 5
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

  return async function readPublic(intent) {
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
      case 'GAMES':
        return (await load('public_list_upcoming_games',{p_team_id:null,p_from:null,p_until:null,p_limit:MAX_ROWS}))
          .map(x => ({
            home: text(x.home_team_name), away: text(x.away_team_name), starts_at: date(x.scheduled_start_at),
            venue: text(x.venue_name),
          })).filter(x => x.home && x.away && x.starts_at).sort((a,b) => a.starts_at.localeCompare(b.starts_at)).slice(0, MAX_ROWS)
      default:
        throw new Error('Unsupported public intent')
    }
  }
}

export function previewEnabled(flag, backendUrl) {
  // A true flag on a Production or Recovery deployment still fails closed.
  return flag === 'true' && backendUrl === 'https://asrkcguvzscgtysnivsq.supabase.co'
}
