// Resize on device and re-encode, excluding EXIF (including location) from storage.
async function preparePhoto(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type))
    throw new Error('JPG, PNG, WebP 또는 HEIC 사진을 선택해 주세요.')
  if (file.size > 25 * 1024 * 1024) throw new Error('25MB 이하의 사진을 선택해 주세요.')
  const source = URL.createObjectURL(file)
  const image = new Image()
  try {
    image.src = source
    try { await image.decode() }
    catch { throw new Error('기기에서 사진을 읽을 수 없어요. JPG로 변환한 뒤 다시 선택해 주세요.') }
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('사진 처리에 필요한 메모리가 부족해요.')
    for (const side of [1440, 1080, 800, 600]) {
      const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight))
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/jpeg', side >= 1080 ? .82 : .74)
      if (data.startsWith('data:image/jpeg;base64,') && data.length <= 350000) return data
    }
    throw new Error('사진 크기를 줄이지 못했어요. 다른 사진을 선택해 주세요.')
  } finally {
    URL.revokeObjectURL(source)
  }
}

const currencies = ['KRW', 'JPY', 'USD', 'EUR', 'CNY', 'TWD', 'HKD', 'VND', 'THB', 'PHP', 'SGD', 'GBP', 'AUD', 'NZD', 'CAD', 'CHF', 'MYR', 'IDR', 'INR', 'AED', 'TRY', 'CZK', 'HUF', 'NOK', 'SEK', 'DKK', 'MOP', 'MXN', 'BRL']
const kinds = ['여기 왔어', '이거 먹었어', '메모']
const selected = (a, b) => a === b ? ' selected' : ''
const stamp = r => r.date + 'T' + r.time
const chronological = (a,b) => stamp(a).localeCompare(stamp(b))
const digits = code => new Intl.NumberFormat('ko-KR', {style:'currency',currency:code}).resolvedOptions().maximumFractionDigits
const money = (amount, code) => amount.toLocaleString('ko-KR', {maximumFractionDigits:digits(code)}) + ' ' + code
function totals(rows) {
  const sums = new Map()
  for (const {currency,amount} of rows) {
    if (!amount) continue
    const factor = 10 ** digits(currency)
    sums.set(currency, (sums.get(currency) || 0) + Math.round(amount * factor))
  }
  return [...sums].map(([code, sum]) => money(sum / 10 ** digits(code), code)).join(' · ')
}
function dayName(date) {
  return new Date(date + 'T12:00:00').toLocaleDateString('ko-KR', {month:'long', day:'numeric',weekday:'short'})
}

export function record(trip, api, item) {
  edit(trip, api, item)
}

function edit(trip, api, item, old) {
  const {esc:e} = api
  const date = old?.date || item?.date || [trip.start, api.today, trip.end].sort()[1]
  const time = old?.time || (date === api.today ? new Date().toTimeString().slice(0,5) : item?.time || '12:00')
  const currency = old?.currency || trip.records.at(-1)?.currency || (/가고시마|오사카|도쿄|교토|후쿠오카|일본/.test(trip.city) ? 'JPY' : 'KRW')
  const events = [...trip.items].sort(chronological)
  const body = api.modal(old ? '기록 수정' : '기록 남기기', `
    <form class="stack" data-story>
      <label>어떤 순간인가요?
        <select name="kind">${kinds.map(k => `<option${selected(k,old?.kind)}>${k}</option>`).join('')}</select>
      </label>
      <div style="display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:10px">
        <label>날짜<input type="date" name="date" required min="${e(trip.start)}" max="${e(trip.end)}" value="${e(date)}"></label>
        <label>현지 시각<input type="time" name="time" required value="${e(time)}"></label>
      </div>
      <label>연결할 일정
        <select name="itemId"><option value="">일정과 연결하지 않음</option>
          ${events.map(i=>`<option value="${e(i.id)}"${selected(i.id,old?.itemId || item?.id)}>${e(i.date.slice(5))} · ${e(i.time)} ${e(i.title)}</option>`).join('')}
        </select>
      </label>
      <label>장소<input name="place" maxlength="150" value="${e(old?.place ?? item?.title ?? '')}" placeholder="장소 또는 음식 이름"></label>
      <label>메모<textarea name="memo" rows="3" maxlength="2000" placeholder="오늘 기억하고 싶은 이야기">${e(old?.memo || '')}</textarea></label>
      <div style="display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:10px">
        <label>지출 금액<input type="number" inputmode="decimal" min="0" max="999999999999" name="amount" placeholder="0" value="${e(String(old?.amount || ''))}"></label>
        <label>통화<select name="currency">${[...new Set([...currencies,currency])].map(code=>`<option${selected(code,currency)}>${e(code)}</option>`).join('')}</select></label>
      </div>
      <label>사진 한 장 · 기기에 축소 저장<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" name="picture"></label>
      <div data-preview hidden><img alt="사진 미리보기" style="display:block;width:100%;max-height:200px;object-fit:contain;border-radius:12px"><button type="button" data-remove>사진 빼기</button></div>
      <span role="status" class="muted"></span>
      <button class="primary" type="submit" style="position:sticky;bottom:0;box-shadow:0 0 0 5px white">기록 저장</button>
      ${old ? '<button type="button" class="danger" data-delete>기록 삭제</button>' : ''}
    </form>`)
  const form = body.querySelector('[data-story]')
  const fields = form.elements
  const status = form.querySelector('[role=status]')
  const preview = form.querySelector('[data-preview]')
  let photo = old?.photo || ''
  let busy = false
  function showPhoto() {
    preview.hidden = !photo
    if (photo) preview.querySelector('img').src = photo
    else preview.querySelector('img').removeAttribute('src')
  }
  function setBusy(value) {
    busy = value
    for (const element of fields) element.disabled = value
  }
  const step = () => fields.amount.step = String(10 ** -digits(fields.currency.value))
  fields.currency.onchange = step
  step()
  showPhoto()
  fields.itemId.onchange = () => {
    const chosen = events.find(i=>i.id === fields.itemId.value)
    if (!chosen) return
    fields.place.value = chosen.title
    fields.date.value = chosen.date
    if (chosen.date !== api.today && chosen.time) fields.time.value = chosen.time
  }
  fields.date.onchange = () => {
    if (!events.some(i=>i.id === fields.itemId.value && i.date === fields.date.value))
      fields.itemId.value = ''
  }
  form.querySelector('[data-remove]').onclick = () => {
    fields.picture.value = ''
    photo = ''
    showPhoto()
    status.textContent = ''
  }
  fields.picture.onchange = async () => {
    const file = fields.picture.files[0]
    if (!file) return
    setBusy(true)
    status.textContent = '사진을 준비하고 있어요…'
    try {
      photo = await preparePhoto(file)
      showPhoto()
      status.textContent = ''
    } catch (err) {
      status.textContent = err.message
      fields.picture.value = ''
    } finally { setBusy(false) }
  }
  async function persist(next) {
    const previous = trip.records
    trip.records = next
    setBusy(true)
    try { await api.save() }
    catch (err) {
      api.toast(err.message)
      trip.records = previous
      status.textContent = '저장하지 못했어요. 기기 저장 공간을 확인하고 다시 시도해 주세요.'
      setBusy(false)
    }
  }
  if (old) form.querySelector('[data-delete]').onclick = () => {
    if (!busy && confirm('이 기록과 첨부 사진을 삭제할까요? 삭제한 기록은 복구할 수 없어요.'))
      persist(trip.records.filter(r=>r.id !== old.id))
  }
  form.onsubmit = event => {
    event.preventDefault()
    if (busy) return
    const val = name => fields.namedItem(name).value.trim()
    const row = {
      id:old?.id || api.uid(), itemId:val('itemId'), kind:val('kind'), date:val('date'), time:val('time'),
      place:val('place'), memo:val('memo'), photo, amount:Number(val('amount')), currency:val('currency')
    }
    if (!row.place && !row.memo && !photo && !row.amount) {
      status.textContent = '장소, 메모, 사진, 금액 중 하나를 남겨 주세요.'
      fields.place.focus()
      return
    }
    persist(old ? trip.records.map(r=>r.id === old.id ? row : r) : [...trip.records, row])
  }
}

export function records(root, trip, api) { render(root, trip, api, false) }
export function journal(root, trip, api) { render(root, trip, api, true) }

function render(root, trip, api, book) {
  const {esc:e} = api
  const rows = [...trip.records].sort(chronological)
  if (!book) rows.reverse()
  const days = new Map()
  for (const row of rows) {
    if (!days.has(row.date)) days.set(row.date, [])
    days.get(row.date).push(row)
  }
  const sum = totals(rows)
  const count = rows.filter(r=>r.photo).length
  function card(row) {
    const photo = row.photo ? `<img loading="${book?'eager':'lazy'}" style="width:${book?'100%':'100px'};max-height:${book?'65vh':'100px'};object-fit:${book?'contain':'cover'};border-radius:14px" alt="${e(row.place || '여행')} 사진" src="${e(row.photo)}">` : ''
    return `<article class="card stack" style="break-inside:avoid;overflow-wrap:anywhere">
      <div class="row"><time>${e(row.time)}</time><span class="chip">${e(row.kind)}</span>${row.amount ? `<strong style="margin-left:auto">${e(money(row.amount,row.currency))}</strong>` : ''}</div>
      ${row.place ? `<h3>${e(row.place)}</h3>` : ''}
      ${photo}
      ${row.memo ? `<div style="white-space:pre-wrap;line-height:1.7">${e(row.memo)}</div>` : ''}
      <div class="row no-print"><button data-edit="${e(row.id)}">수정</button>
      ${row.place ? `<button data-map="${e(row.id)}">지도 열기 ↗</button>` : ''}</div>
    </article>`
  }
  root.innerHTML = `<div class="stack">
    <div class="row"><h2>${book ? '여행기' : '기록'}</h2>
      <button style="margin-left:auto" class="primary no-print" data-write>＋ 기록 남기기</button>
    </div>
    ${rows.length ? `<section class="card stack" style="overflow-wrap:anywhere">
      ${book ? `<h2>${e(trip.name)}</h2><div class="muted">${e(trip.city)} · ${e(trip.start)} – ${e(trip.end)}</div>` : ''}
      <div>${days.size}일간의 기록 ${rows.length}개 · 사진 ${count}장</div>
      ${sum ? `<strong>총 지출 · ${e(sum)}</strong>` : ''}
      ${book ? '<button class="no-print" data-print>인쇄 / PDF로 저장</button>' : ''}
    </section>
    ${Array.from(days, ([date, group])=>`<section class="stack">
      <div class="row"><h3>${book ? (api.dates.indexOf(date)+1)+'일차 · ' : ''}${dayName(date)}</h3>
      <small class="muted">${e(totals(group))}</small></div>
      ${group.map(card).join('')}
    </section>`).join('')}` :
    `<section class="card stack"><h3>${book?'첫 페이지를 채워 보세요':'첫 순간을 남겨 보세요'}</h3>
      <div class="muted">${book?'기록에 사진과 이야기를 남기면 이곳에 날짜순으로 모여요.':'다녀온 곳, 맛본 음식, 지출을 한 번에 기록할 수 있어요.'}</div></section>`}
    </div>`
  root.querySelector('[data-write]').onclick = () => record(trip,api)
  const print = root.querySelector('[data-print]')
  if (print) print.onclick = async () => {
    await Promise.allSettled([...root.querySelectorAll('img')].map(image=>image.decode()))
    if (print.isConnected) window.print()
  }
  const byId = new Map(rows.map(r=>[r.id,r]))
  for (const button of root.querySelectorAll('[data-edit]'))
    button.onclick = () => edit(trip, api, null, byId.get(button.dataset.edit))
  for (const button of root.querySelectorAll('[data-map]')) {
    const row = byId.get(button.dataset.map)
    const place = trip.items.find(i=>i.id === row.itemId && i.title === row.place) || {title:row.place,address:''}
    button.onclick = () => window.open(api.map(place),'_blank','noopener,noreferrer')
  }
}
