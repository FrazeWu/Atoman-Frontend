export interface ParsedCoordinateResult {
  lat: number
  lng: number
  orderNote?: string
}

type AxisHint = 'lat' | 'lng' | 'unknown'

interface SingleAxisValue {
  value: number
  axis: AxisHint
}

function parseSingleCoordinatePart(rawPart: string): SingleAxisValue | null {
  const s = rawPart.trim()
  if (!s) return null

  let axis: AxisHint = 'unknown'
  let sign = 1

  if (/[北N]/i.test(s) && !/[东西EW]/i.test(s)) {
    axis = 'lat'
    sign = 1
  } else if (/[南S]/i.test(s) && !/[东西EW]/i.test(s)) {
    axis = 'lat'
    sign = -1
  } else if (/[东E]/i.test(s) && !/[南北NS]/i.test(s)) {
    axis = 'lng'
    sign = 1
  } else if (/[西W]/i.test(s) && !/[南北NS]/i.test(s)) {
    axis = 'lng'
    sign = -1
  }

  if (/纬/.test(s)) axis = 'lat'
  if (/经/.test(s)) axis = 'lng'
  if (s.startsWith('-')) sign = -1

  const cleaned = s
    .replace(/[北南东西纬经NSEW]/gi, ' ')
    .replace(/[°度]/g, ' ')
    .replace(/[′'’分]/g, ' ')
    .replace(/[″"”秒]/g, ' ')
    .trim()

  const nums = cleaned
    .split(/\s+/)
    .filter(Boolean)
    .map((n) => Number(n))

  if (!nums.length || nums.length > 3 || nums.some((n) => !Number.isFinite(n))) {
    return null
  }

  const deg = Math.abs(nums[0])
  const min = nums.length >= 2 ? Math.abs(nums[1]) : 0
  const sec = nums.length >= 3 ? Math.abs(nums[2]) : 0
  if (min >= 60 || sec >= 60) return null

  const absDecimal = deg + min / 60 + sec / 3600
  const finalVal = (nums[0] < 0 ? -1 : sign) * absDecimal
  return {
    value: Number(finalVal.toFixed(6)),
    axis,
  }
}

/**
 * 解析常见经纬度输入格式：
 * - 十进制度：34.6836, 112.4536 / 34.6836 112.4536 / 112.4536, 34.6836
 * - 带方位字母或中文：34.6836°N, 112.4536°E / 北纬34.6836 东经112.4536 / 112.4536E 34.6836N
 * - 度分秒：34°41'01"N 112°27'13"E / 北纬34度41分1秒 东经112度27分13秒
 */
export function parseFlexibleCoordinates(input: string): ParsedCoordinateResult | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  let parts: string[] = []
  if (/[,，;；/｜|]/.test(trimmed)) {
    parts = trimmed.split(/[,，;；/｜|]/).map((p) => p.trim()).filter(Boolean)
  } else {
    const cardinalMatch =
      /^([+-]?\s*(?:[北南东西]纬|[北南东西]经|[北南东西])?[\d.\s°度′'’分″"”秒]+[NSEW]?)\s+([+-]?\s*(?:[北南东西]纬|[北南东西]经|[北南东西])?[\d.\s°度′'’分″"”秒]+[NSEW]?)$/i.exec(
        trimmed,
      )
    if (cardinalMatch) {
      parts = [cardinalMatch[1].trim(), cardinalMatch[2].trim()]
    } else {
      const spaceTokens = trimmed.split(/\s+/).filter(Boolean)
      if (spaceTokens.length === 2) {
        parts = spaceTokens
      }
    }
  }

  if (parts.length !== 2) return null

  const first = parseSingleCoordinatePart(parts[0])
  const second = parseSingleCoordinatePart(parts[1])
  if (!first || !second) return null

  let lat: number
  let lng: number
  let orderNote: string | undefined

  if (first.axis === 'lat' && second.axis !== 'lat') {
    lat = first.value
    lng = second.value
  } else if (first.axis === 'lng' && second.axis !== 'lng') {
    lng = first.value
    lat = second.value
    orderNote = '已按经度在前、纬度在后识别'
  } else if (second.axis === 'lat' && first.axis !== 'lat') {
    lat = second.value
    lng = first.value
    orderNote = '已按经度在前、纬度在后识别'
  } else if (second.axis === 'lng' && first.axis !== 'lng') {
    lat = first.value
    lng = second.value
  } else if (Math.abs(first.value) <= 90 && Math.abs(second.value) <= 180) {
    lat = first.value
    lng = second.value
  } else if (Math.abs(first.value) > 90 && Math.abs(first.value) <= 180 && Math.abs(second.value) <= 90) {
    lng = first.value
    lat = second.value
    orderNote = '已自动识别为 经度, 纬度'
  } else {
    return null
  }

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null
  }

  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    orderNote,
  }
}

export function formatLatLngCN(lat: number, lng: number, digits = 4): string {
  const latLabel = lat >= 0 ? `北纬 ${lat.toFixed(digits)}°` : `南纬 ${Math.abs(lat).toFixed(digits)}°`
  const lngLabel = lng >= 0 ? `东经 ${lng.toFixed(digits)}°` : `西经 ${Math.abs(lng).toFixed(digits)}°`
  return `${latLabel} · ${lngLabel}`
}

function toDMSString(val: number, posChar: string, negChar: string): string {
  const dir = val >= 0 ? posChar : negChar
  const abs = Math.abs(val)
  const deg = Math.floor(abs)
  const minFloat = (abs - deg) * 60
  const min = Math.floor(minFloat)
  const sec = Math.round((minFloat - min) * 60)
  const safeSec = sec === 60 ? 59 : sec
  return `${deg}°${String(min).padStart(2, '0')}′${String(safeSec).padStart(2, '0')}″${dir}`
}

export function formatLatLngDMS(lat: number, lng: number): string {
  return `${toDMSString(lat, 'N', 'S')}, ${toDMSString(lng, 'E', 'W')}`
}
