import { ESP32_S3_PINS } from './esp32s3'
import type { BoardId, ComponentKind, Hole, Point, ToolKind, TwoPinComponentKind } from './types'

export const BOARD_ID = 'dual-830-trimmed-v1' as const
export const BOARD_WIDTH = 1188
export const BOARD_HEIGHT = 662
export const HOLE_PITCH = 18
export const HOLE_RADIUS = 3.8
export const HOLE_SLEEVE_RADIUS = 6.4
export const RAIL_GROUP_SIZE = 5
export const RAIL_GROUP_GAP = HOLE_PITCH

const terminalStartX = 36
const terminalStartY = 103
const zoneGap = 56
const terminalSpan = (63 - 1) * HOLE_PITCH
const railSpan = (50 - 1) * HOLE_PITCH + 9 * RAIL_GROUP_GAP
const railStartX = terminalStartX + Math.round((terminalSpan - railSpan) / 2)

export const holes: Hole[] = []

for (let zone = 0; zone < 4; zone += 1) {
  const zoneY = terminalStartY + zone * (4 * HOLE_PITCH + zoneGap)
  for (let row = 0; row < 5; row += 1) {
    for (let column = 0; column < 63; column += 1) {
      holes.push({
        id: `t-${zone}-${row}-${column}`,
        nodeId: `terminal-${zone}-${column}`,
        region: 'terminal',
        zone,
        row,
        column,
        x: terminalStartX + column * HOLE_PITCH,
        y: zoneY + row * HOLE_PITCH,
      })
    }
  }
}

const railRows = [
  { side: 'top' as const, polarity: 'negative' as const, y: 34 },
  { side: 'top' as const, polarity: 'positive' as const, y: 54 },
  { side: 'bottom' as const, polarity: 'negative' as const, y: 608 },
  { side: 'bottom' as const, polarity: 'positive' as const, y: 628 },
]

for (const rail of railRows) {
  for (let column = 0; column < 50; column += 1) {
    holes.push({
      id: `rail-${rail.side}-${rail.polarity}-${column}`,
      nodeId: `rail-${rail.side}-${rail.polarity}`,
      region: 'rail',
      side: rail.side,
      polarity: rail.polarity,
      column,
      x: railStartX + column * HOLE_PITCH + Math.floor(column / RAIL_GROUP_SIZE) * RAIL_GROUP_GAP,
      y: rail.y,
    })
  }
}

// The single board shares the first two banks and upper rails. Its lower
// rails have distinct physical IDs but retain the same electrical node names.
const singleHeight = BOARD_HEIGHT - 2 * (4 * HOLE_PITCH + zoneGap)
const singleHoles = holes.filter(h => (h.zone ?? 0) < 2).map(h =>
  h.side === 'bottom' ? { ...h, id: 'single-' + h.id, y: h.y - BOARD_HEIGHT + singleHeight } : h)

// Render the original horizontal model rotated -90° about its USB end.
// Derive both the drawing and the snap targets from the same header points.
const espBoardWidth = 202
const espHeaderInset = 10
const padWidth = 32
const padExtension = padWidth + 6
export const espBodyPoints = ESP32_S3_PINS.map(({ header, number }) => ({
  x: (number - 1) * HOLE_PITCH, y: header === 'J1' ? espBoardWidth - espHeaderInset : espHeaderInset,
}))
export const espUsbOrigin = 21 * HOLE_PITCH + 15
const espHeaders: Hole[] = espBodyPoints.map((point, i) => {
  const { header, number } = ESP32_S3_PINS[i]!
  const id = 'esp-' + header + '-' + number
  const x = header === 'J1' ? espBoardWidth + padExtension : -padExtension
  return { id, nodeId: id, region: 'header', column: i, x, y: espUsbOrigin - point.x }
})

// The connection sits at the outer edge, leaving the pin name visible.
export function espPadBounds(pin: Point) {
  return { x: pin.x < 0 ? pin.x : pin.x - padWidth, y: pin.y - 7, width: padWidth, height: 14 }
}

function layout(width: number, height: number, points: Hole[], sideExtension = 0) {
  return {
    width, height, sideExtension, holes: points, byId: new Map(points.map(h => [h.id, h])),
    terminals: points.filter(h => h.region === 'terminal'),
    rails: points.filter(h => h.region === 'rail'),
  }
}
export const boards = {
  [BOARD_ID]: layout(BOARD_WIDTH, BOARD_HEIGHT, holes),
  'single-830-v1': layout(BOARD_WIDTH, singleHeight, singleHoles),
  'esp32-s3-v1': layout(espBoardWidth, espUsbOrigin + 47, espHeaders, padExtension),
} satisfies Record<BoardId, ReturnType<typeof layout>>
export const holeById = new Map([...boards[BOARD_ID].byId, ...boards['single-830-v1'].byId, ...boards['esp32-s3-v1'].byId])

export const intrinsicNodeCount = new Set(holes.map((hole) => hole.nodeId)).size

export function nearestHole(point: Point, maxDistance = 16, excluded = new Set<string>(), boardId: BoardId = BOARD_ID): Hole | null {
  let best: Hole | null = null
  let bestDistance = maxDistance
  for (const hole of boards[boardId].holes) {
    if (excluded.has(hole.id)) continue
    // Snap anywhere on the label to its outer edge.
    let dx = point.x - hole.x
    if (hole.region === 'header') {
      const inward = hole.x < 0 ? dx : -dx
      if (inward > 0) dx = Math.max(0, inward - padWidth)
    }
    const distance = Math.hypot(dx, point.y - hole.y)
    if (distance < bestDistance) {
      best = hole
      bestDistance = distance
    }
  }
  return best
}

export function defaultPinCount(kind: ComponentKind): number {
  if (kind === 'esp32-s3') return 44
  if (kind === 'cd4017' || kind === 'cd4026') return 16
  if (kind === 'seven-segment') return 10
  return kind === 'npn' || kind === 'pnp' ? 3 : 2
}

export function isTwoPinComponent(kind: ComponentKind): kind is TwoPinComponentKind {
  return defaultPinCount(kind) === 2
}

export type RigidModuleKind = Extract<ComponentKind, 'seven-segment' | 'cd4017' | 'cd4026' | 'esp32-s3'>

export function isRigidModule(kind: ToolKind): kind is RigidModuleKind {
  return kind === 'seven-segment' || kind === 'cd4017' || kind === 'cd4026' || kind === 'esp32-s3'
}

export function placementFootprintAt(kind: ComponentKind, point: Point, occupied: Set<string>, boardId: BoardId = BOARD_ID): string[] | null {
  if (boardId === 'esp32-s3-v1') return null
  const anchor = nearestHole(point, 20, isRigidModule(kind) ? undefined : occupied, boardId)
  return anchor ? defaultPlacement(kind, anchor, occupied, boardId) : null
}

export function defaultPlacement(kind: ComponentKind, anchor: Hole, occupied: Set<string>, boardId: BoardId = BOARD_ID): string[] | null {
  if (kind === 'esp32-s3') {
    if (anchor.region !== 'terminal' || anchor.zone === undefined || anchor.row === undefined) return null
    // Match either header to the pointer, including footprints spanning two gaps.
    const candidates: { pins: string[]; distance: number }[] = []
    for (let zone = 1; zone < (boardId === 'single-830-v1' ? 2 : 4); zone += 1) {
      for (let row = 0; row < 5; row += 1) {
        const lower = holeById.get(`t-${zone}-${row}-${anchor.column}`)!
        const pins = esp32S3PlacementFromPin(lower, new Set())
        if (!pins) continue
        const upper = holeById.get(pins[43]!)!
        candidates.push({ pins, distance: Math.min(Math.abs(anchor.y - lower.y), Math.abs(anchor.y - upper.y)) })
      }
    }
    candidates.sort((a, b) => a.distance - b.distance)
    const chosen = candidates[0]?.pins
    if (chosen) return chosen.some((pin) => occupied.has(pin)) ? null : chosen
    return null
  }
  if (isRigidModule(kind)) {
    const pins = dualRowPlacement(anchor, occupied, defaultPinCount(kind) / 2, kind === 'seven-segment' ? 1 : 2, boardId)
    return pins?.every(id => boards[boardId].byId.has(id)) ? pins : null
  }
  const count = defaultPinCount(kind)
  const candidates: string[][] = []

  if (anchor.region === 'terminal' && anchor.zone !== undefined && anchor.row !== undefined) {
    const spans = count === 3 ? [0, 1, 2] : kind === 'button' || kind === 'buzzer' ? [0, 2] : [0, 5]
    for (const direction of [1, -1]) {
      const pins = spans.map((span) => `t-${anchor.zone}-${anchor.row}-${anchor.column + direction * span}`)
      candidates.push(pins)
    }
    if (count === 2) {
      for (let targetZone = 0; targetZone < 4; targetZone += 1) {
        if (targetZone === anchor.zone) continue
        candidates.push([anchor.id, `t-${targetZone}-${anchor.row}-${anchor.column}`])
      }
    }
  } else if (anchor.region === 'rail' && kind !== 'button') {
    const opposite = anchor.polarity === 'positive' ? 'negative' : 'positive'
    candidates.push([anchor.id, anchor.id.replace(anchor.polarity!, opposite)])
  }

  for (const pins of candidates) {
    if (pins.length !== count) continue
    const resolved = pins.map((id) => boards[boardId].byId.get(id))
    if (resolved.some((hole) => !hole)) continue
    if (pins.some((id) => occupied.has(id))) continue
    if (new Set(resolved.map((hole) => hole?.nodeId)).size !== pins.length) continue
    return pins
  }
  return null
}

function dualRowPlacement(anchor: Hole, occupied: Set<string>, rowPins: number, upperRowOffset: number, boardId: BoardId): string[] | null {
  if (anchor.region !== 'terminal' || anchor.zone === undefined || anchor.row === undefined) return null

  const lowerAnchorBelow = boards[boardId].byId.get(`t-${anchor.zone + 1}-${anchor.row - upperRowOffset}-${anchor.column}`)
  // Prefer the nearest gap; at equal distance retain the original A-B/C-D preference.
  const preferBelow = anchor.row > 2 || (anchor.row === 2 && anchor.zone % 2 === 0)
  const candidates = preferBelow ? [lowerAnchorBelow, anchor] : [anchor, lowerAnchorBelow]
  for (const lowerAnchor of candidates) {
    if (!lowerAnchor) continue
    const pins = dualRowPlacementFromLowerPin(lowerAnchor, new Set(), rowPins, upperRowOffset)
    // Occupied holes block the chosen footprint instead of flipping it to another gap.
    if (pins) return pins.some((pin) => occupied.has(pin)) ? null : pins
  }
  return null
}

export function sevenSegmentPlacementFromLowerPin(anchor: Hole, occupied: Set<string>): string[] | null {
  return dualRowPlacementFromLowerPin(anchor, occupied, 5)
}

export function halfTurnPins<T>(pins: T[]): T[] {
  const half = pins.length / 2
  return [...pins.slice(half), ...pins.slice(0, half)]
}

export function rigidModulePlacementFromLowerPin(kind: RigidModuleKind, anchor: Hole, occupied: Set<string>, rotation = 0): string[] | null {
  if (kind === 'esp32-s3') return esp32S3PlacementFromPin(anchor, occupied, rotation)
  const rowPins = defaultPinCount(kind) / 2
  const rowOffset = kind === 'seven-segment' ? 1 : 2
  const lowerAnchor = rotation === 180
    ? holeById.get(`t-${(anchor.zone ?? -2) + 1}-${(anchor.row ?? -1) - rowOffset}-${anchor.column - rowPins + 1}`)
    : anchor
  if (!lowerAnchor) return null
  const pins = dualRowPlacementFromLowerPin(lowerAnchor, occupied, rowPins, rowOffset)
  return pins && rotation === 180 ? halfTurnPins(pins) : pins
}

// A second gap adds 2px because the board's 56px gaps are not whole 18px pitches.
// Snap to real terminal holes rather than stretching or inventing attachment points.
function esp32S3PlacementFromPin(anchor: Hole, occupied: Set<string>, rotation = 0): string[] | null {
  if (anchor.region !== 'terminal') return null
  const opposite = holes.find((hole) => hole.region === 'terminal'
    && hole.column === anchor.column
    && Math.abs(hole.y - (anchor.y + (rotation === 180 ? 182 : -182))) <= 2)
  if (!opposite) return null
  const lower = rotation === 180 ? opposite : anchor
  const upper = rotation === 180 ? anchor : opposite
  const column = anchor.column - (rotation === 180 ? 21 : 0)
  const bottomPins = Array.from({ length: 22 }, (_, index) => `t-${lower.zone}-${lower.row}-${column + index}`)
  const topPins = Array.from({ length: 22 }, (_, index) => `t-${upper.zone}-${upper.row}-${column + index}`).reverse()
  const pins = [...bottomPins, ...topPins]
  if (pins.some((pin) => !holeById.has(pin) || occupied.has(pin))) return null
  return rotation === 180 ? halfTurnPins(pins) : pins
}

export function legacyCd4017PlacementFromLowerPin(anchor: Hole, occupied: Set<string>, rotation = 0): string[] | null {
  const lower = rotation === 180
    ? holeById.get(`t-${(anchor.zone ?? -2) + 1}-${(anchor.row ?? -1) - 1}-${anchor.column - 7}`)
    : anchor
  const pins = lower ? dualRowPlacementFromLowerPin(lower, occupied, 8) : null
  return pins && rotation === 180 ? halfTurnPins(pins) : pins
}

export function isLegacyCd4017Footprint(pins: string[]): boolean {
  if (pins.length === 16 && (holeById.get(pins[0]!)?.y ?? Infinity) < (holeById.get(pins[8]!)?.y ?? -Infinity)) pins = halfTurnPins(pins)
  const anchor = holeById.get(pins[0] ?? '')
  const expected = anchor ? legacyCd4017PlacementFromLowerPin(anchor, new Set()) : null
  return pins.length === 16 && expected !== null && expected.every((pin, index) => pin === pins[index])
}

function dualRowPlacementFromLowerPin(anchor: Hole, occupied: Set<string>, rowPins: number, upperRowOffset = 1): string[] | null {
  if (anchor.region !== 'terminal' || anchor.zone === undefined || anchor.row === undefined) return null
  if (anchor.zone < 1 || anchor.zone > 3 || anchor.row < 0 || anchor.row > 4 || anchor.row + upperRowOffset < 0 || anchor.row + upperRowOffset > 4 || anchor.column + rowPins - 1 >= 63) return null

  // Every adjacent zone pair has the same spacing, including the B-C board join.
  const { zone, row, column } = anchor
  const lower = Array.from({ length: rowPins }, (_, offset) => `t-${zone}-${row}-${column + offset}`)
  // 16-pin chip modules use a 92px row span, one 18px hole pitch less than the display.
  const upper = Array.from({ length: rowPins }, (_, offset) => `t-${zone - 1}-${row + upperRowOffset}-${column + offset}`)
  // Physical numbering runs left-to-right below, then right-to-left above.
  const pins = [...lower, ...upper.reverse()]
  if (pins.some((pin) => !holeById.has(pin) || occupied.has(pin))) return null
  return pins
}

export function isValidButtonPinPair(first: Hole, second: Hole): boolean {
  return first.region === 'terminal'
    && second.region === 'terminal'
    && first.zone === second.zone
    && first.row === second.row
    && Math.abs(first.column - second.column) === 2
    && first.nodeId !== second.nodeId
}

export function boardPointLabel(holeId: string): string {
  const hole = holeById.get(holeId)
  if (!hole) return '未连接'
  if (hole.region === 'header') {
    const pin = ESP32_S3_PINS[hole.column]!
    return pin.header + '-' + pin.number + ' · ' + pin.name
  }
  if (hole.region === 'rail') {
    return `${hole.side === 'top' ? '上' : '下'}${hole.polarity === 'positive' ? '红' : '蓝'}轨 · ${hole.column + 1}`
  }
  const zoneName = ['A', 'B', 'C', 'D'][hole.zone ?? 0]
  return `${zoneName}${(hole.row ?? 0) + 1}-${hole.column + 1}`
}

export function holesForNode(nodeId: string): Hole[] {
  return holes.filter((hole) => hole.nodeId === nodeId)
}
