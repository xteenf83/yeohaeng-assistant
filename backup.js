// Match the fields written by plan.js and journal.js. No untrusted object merges.
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
const string = (v,max) => typeof v === 'string' && v.length <= max
const required = (v,max) => string(v,max) && !!v.trim()
const kinds = ['가볼 곳','먹을 곳','숙소','교통','기타']
const currencies = 'KRW JPY USD EUR CNY TWD HKD VND THB PHP SGD GBP AUD NZD CAD CHF MYR IDR INR AED TRY CZK HUF NOK SEK DKK MOP MXN BRL'.split(' ')
function check(ok) {
  if (!ok) throw Error('백업 형식이 올바르지 않아요. 여행비서에서 내보낸 원본 파일을 선택해 주세요.')
}
function date(value) {
  return string(value,10) && /^\d{4}-\d\d-\d\d$/.test(value) && value.slice(0,4)!=='0000' &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value
}
function photo(value) {
  if (value==='') return true
  if (!string(value,350000) || !value.startsWith('data:image/jpeg;base64,/9j/')) return false
  try {
    const bytes = atob(value.slice(23))
    return bytes.endsWith('\xff\xd9')
  } catch { return false }
}
function safeSource(value) {
  if (value==='') return true
  if (!string(value,1500)) return false
  try {
    const u=new URL(value)
    return u.protocol==='https:' && !u.username && !u.password
  } catch { return false }
}
export function validate(trip) {
  const ids = new Set()
  function entity(value, keys) {
    check(value && Object.getPrototypeOf(value)===Object.prototype && uuid(value.id) && !ids.has(value.id))
    ids.add(value.id)
    const allowed = new Set(['id',...keys.split(' ')])
    check(Object.keys(value).every(k=>allowed.has(k)))
  }
  entity(trip,'name city start end people items candidates notes records brief')
  check(trip.brief===undefined || string(trip.brief,1500))
  check(required(trip.name,80) && required(trip.city,80) && string(trip.notes,20000))
  check(Number.isInteger(trip.people) && trip.people>=1 && trip.people<=99)
  check(date(trip.start) && date(trip.end) && trip.end>=trip.start && Date.parse(trip.end)-Date.parse(trip.start)<=365*86400000)
  for (const list of [trip.items,trip.candidates,trip.records]) check(Array.isArray(list) && list.length<=50000)
  function stamp(x) {
    check(date(x.date) && x.date>=trip.start && x.date<=trip.end &&
      string(x.time,5) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x.time))
  }
  const common='title address memo kind source'
  function place(x) {
    check(required(x.title,100) && string(x.address,250) && string(x.memo,1000))
    if ('kind' in x) check(kinds.includes(x.kind))
    if ('source' in x) check(safeSource(x.source))
  }
  for (const x of trip.candidates) {
    entity(x,common)
    place(x)
    check(kinds.includes(x.kind))
  }
  for (const x of trip.items) {
    entity(x,common+' date time move locked skipped')
    place(x)
    stamp(x)
    check(string(x.move,150) && typeof x.locked==='boolean' && typeof x.skipped==='boolean' && !(x.locked && x.skipped))
  }
  for (const r of trip.records) {
    entity(r,'itemId kind date time place memo photo amount currency')
    stamp(r)
    // Deleting a schedule entry deliberately keeps its records.
    check(r.itemId==='' || uuid(r.itemId))
    check(['여기 왔어','이거 먹었어','메모'].includes(r.kind) && string(r.place,150) && string(r.memo,2000) && photo(r.photo))
    check(currencies.includes(r.currency) && Number.isFinite(r.amount) && r.amount>=0 && r.amount<=999999999999)
    check(r.place.trim() || r.memo.trim() || r.photo || r.amount)
  }
  return trip
}
