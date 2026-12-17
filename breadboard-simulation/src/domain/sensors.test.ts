import { describe, expect, it } from 'vitest'
import { createEmptyDocument, parseDocument, serializeDocument } from './document'
import { BOARD_HEIGHT, BOARD_WIDTH, holeById } from './board'
import { buildCircuitJsNetlist } from './netlist'
import { PALETTE_SENSOR_KINDS, SENSOR_MODELS, MIN_PARALLEL_WIRE_GAP, cleanOrthogonalPoints, endpointPoint, roundedOrthogonalPath, sensorBounds, sensorOutsideBoard, sensorPinLocal, sensorPinPoint, sensorWirePoints, sensorWireRoutes, wireSegments, parallelConflict, wireSegmentHandles, moveWireLane, editWireSegment, sensorPcbTop, type ExternalSensor, type SensorWire } from './sensors'
import type { Point } from './types'

const orthogonal = (points: Point[]) => {
  expect(points.length).toBeGreaterThan(1)
  for (let i = 1; i < points.length; i++) expect(points[i]!.x === points[i - 1]!.x || points[i]!.y === points[i - 1]!.y).toBe(true)
  expect(roundedOrthogonalPath(points)).not.toMatch(/NaN|Infinity/)
}
const noBacktracking = (points: Point[]) => {
  orthogonal(points)
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1]!, b = points[i]!, c = points[i + 1]!
    expect((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y), JSON.stringify(points)).toBeGreaterThanOrEqual(0)
  }
  const segments = wireSegments(points)
  for (let i = 0; i < segments.length; i++) for (let j = i + 2; j < segments.length; j++) {
    const a = segments[i]!, b = segments[j]!
    const overlapX = Math.min(Math.max(a.from.x, a.to.x), Math.max(b.from.x, b.to.x)) - Math.max(Math.min(a.from.x, a.to.x), Math.min(b.from.x, b.to.x))
    const overlapY = Math.min(Math.max(a.from.y, a.to.y), Math.max(b.from.y, b.to.y)) - Math.max(Math.min(a.from.y, a.to.y), Math.min(b.from.y, b.to.y))
    expect(overlapX >= 0 && overlapY >= 0, JSON.stringify(points)).toBe(false)
  }
}
const sensor: ExternalSensor = { id: 's1', kind: 'dht11', position: { x: 220, y: -180 }, rotation: 0 }
const wire: SensorWire = { id: 'w1', from: { type: 'sensor', sensorId: 's1', pin: 1 }, to: { type: 'hole', holeId: 't-0-0-6' }, color: '#f28c28' }

describe('external module geometry and persistence', () => {
  it('defines all 17 models and both relay terminal banks from one catalog', () => {
    expect(PALETTE_SENSOR_KINDS).toHaveLength(17)
    expect(new Set(PALETTE_SENSOR_KINDS).size).toBe(17)
    expect(SENSOR_MODELS.potentiometer.pins).toEqual(['GND', 'VCC', 'OUT'])
    expect(SENSOR_MODELS.relay.pins).toEqual(['VCC', 'GND', 'IN', 'NC', 'COM', 'NO'])
    expect(sensorPinLocal({ kind: 'relay' }, 0).direction.y).toBe(1)
    expect(sensorPinLocal({ kind: 'relay' }, 3).direction.y).toBe(-1)
  })
  it('clears the board when restoring speakers with old bottom leads', () => {
    const speaker = { ...sensor, kind: 'speaker-3070', position: { x: -99, y: 200 } }
    const restored = parseDocument({ ...createEmptyDocument(), sensors: [speaker] })
    expect(restored.sensors![0]!.position).toEqual({ x: -207.5, y: 200 })
    expect(parseDocument(restored)).toEqual(restored)
  })
  it('routes the amplifier to the right-side speaker leads and preserves audio and LCD pin layouts', () => {
    const amp = SENSOR_MODELS.max98357a
    expect(sensorPinLocal({ kind: 'max98357a' }, amp.pins.indexOf('OUT−')).x).toBe(-13)
    expect(sensorPinLocal({ kind: 'max98357a' }, amp.pins.indexOf('OUT+')).x).toBe(13)
    expect(SENSOR_MODELS.st7789.pins).toEqual(['GND', 'VCC', 'SCL', 'SDA', 'RST', 'DC', 'CS', 'BL'])
    const sensors: ExternalSensor[] = [
      { id: 'amp', kind: 'max98357a', position: { x: 170, y: -160 }, rotation: 0 },
      { id: 'sp', kind: 'speaker-3070', position: { x: 170, y: -360 }, rotation: 0 },
      { id: 'mic', kind: 'inmp441', position: { x: 560, y: -350 }, rotation: 0 },
      { id: 'lcd', kind: 'st7789', position: { x: 420, y: -145 }, rotation: 0 },
    ]
    const sensorWires = [0, 1].map<SensorWire>(pin => ({
      id: 'audio-' + pin, color: '#ff4433',
      from: { type: 'sensor', sensorId: 'amp', pin: 7 + pin }, to: { type: 'sensor', sensorId: 'sp', pin },
    }))
    const doc = { ...createEmptyDocument(), sensors, sensorWires }
    expect(parseDocument(JSON.parse(serializeDocument(doc)))).toEqual(doc)
    const paths = sensorWireRoutes(doc)
    for (const i of [0, 1]) {
      const path = paths.get('audio-' + i)!
      noBacktracking(path)
      expect(path.at(-2)!.x).toBeGreaterThan(path.at(-1)!.x)
      expect(path.at(-1)!.x).toBeGreaterThan(sensors[1]!.position.x + SENSOR_MODELS['speaker-3070'].width / 2)
      expect(path.at(-1)!.y).toBe(sensors[1]!.position.y + (i === 0 ? -9 : 9))
    }
    for (const module of sensors) for (const rotation of [0, 90, 180, 270] as const) {
      const rotated = { ...module, rotation }
      SENSOR_MODELS[module.kind].pins.forEach((_, pin) => {
        const p = sensorPinPoint(rotated, pin), bounds = sensorBounds(rotated, false)
        expect(p.x < bounds.x || p.x > bounds.x + bounds.width || p.y < bounds.y || p.y > bounds.y + bounds.height).toBe(true)
        const route = sensorWirePoints({ ...createEmptyDocument(), sensors: [rotated] }, { ...wire, from: { type: 'sensor', sensorId: module.id, pin } })
        noBacktracking(route)
      })
    }
  })
  for (const rotation of [0, 90, 180, 270] as const) it(`routes board and module connections at ${rotation} degrees on all board sides`, () => {
    for (const position of [{ x: 300, y: -180 }, { x: 300, y: BOARD_HEIGHT + 180 }, { x: -200, y: 300 }, { x: BOARD_WIDTH + 200, y: 300 }]) {
      const a = { ...sensor, rotation, position }
      expect(sensorOutsideBoard(a)).toBe(true)
      const b: ExternalSensor = { id: 's2', kind: 'relay', position: { x: -220, y: -200 }, rotation: ((rotation + 90) % 360) as ExternalSensor['rotation'] }
      const doc = { ...createEmptyDocument(), sensors: [a, b] }
      for (const to of [wire.to, { type: 'sensor' as const, sensorId: b.id, pin: 4 }]) {
        const w = { ...wire, to }, points = sensorWirePoints(doc, w)
        noBacktracking(points)
        expect(points[0]).toEqual(sensorPinPoint(a, 1))
        expect(points.at(-1)).toMatchObject({ x: endpointPoint(doc, to)!.x, y: endpointPoint(doc, to)!.y })
        // Sample straight segments to ensure routes never pass through endpoint bodies.
        for (const module of to.type === 'sensor' ? [a, b] : [a]) {
          const bounds = sensorBounds(module, false)
          for (let i = 1; i < points.length; i++) for (let step = 1; step < 10; step++) {
            const p = points[i - 1]!, q = points[i]!, x = p.x + (q.x - p.x) * step / 10, y = p.y + (q.y - p.y) * step / 10
            expect(x > bounds.x && x < bounds.x + bounds.width && y > bounds.y && y < bounds.y + bounds.height).toBe(false)
          }
        }
      }
      noBacktracking(sensorWirePoints(doc, wire, { end: 'to', point: { x: 711.3, y: 38.7 } }))
    }
  })
  it('includes all terminal extents in the eight-pixel board clearance', () => {
    expect(sensorOutsideBoard({ ...sensor, position: { x: 300, y: -76 } })).toBe(true)
    expect(sensorOutsideBoard({ ...sensor, position: { x: 300, y: -75.99 } })).toBe(false)
    expect(sensorOutsideBoard({ ...sensor, position: { x: 300, y: 300 } })).toBe(false)
  })
  it('keeps manual bends on movement and cleans repeated/collinear points', () => {
    const doc = { ...createEmptyDocument(), sensors: [sensor], sensorWires: [{ ...wire, waypoints: [{ x: 500, y: -70 }, { x: 500, y: 50 }] }] }
    const points = sensorWirePoints(doc, doc.sensorWires[0]!)
    orthogonal(points)
    expect(points.some(p => p.x === 500)).toBe(true)
    doc.sensors[0] = { ...sensor, position: { x: 280, y: -230 } }
    const moved = sensorWirePoints(doc, doc.sensorWires[0]!)
    orthogonal(moved)
    expect(moved.some(p => p.x === 500)).toBe(true)
    expect(cleanOrthogonalPoints([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 10 }, { x: 0, y: 20 }, { x: 20, y: 20 }])).toEqual([{ x: 0, y: 0 }, { x: 0, y: 20 }, { x: 20, y: 20 }])
    expect(roundedOrthogonalPath([{ x: 0, y: 0 }, { x: 0, y: 2 }, { x: 2, y: 2 }])).toContain('Q 0 2 1 2')
  })
  it('round trips modern documents and migrates the legacy lane format', () => {
    const document = { ...createEmptyDocument(), sensors: [sensor], sensorWires: [{ ...wire, waypoints: [{ x: 500, y: 20 }] }] }
    expect(parseDocument(JSON.parse(serializeDocument(document)))).toEqual(document)
    const migrated = parseDocument({ ...document, sensorWires: [{ id: 'old', source: { sensorId: sensor.id, pin: 1 }, holeId: 't-0-0-6', color: '#ffffff', lane: 600 }] })
    expect(migrated.sensorWires![0]).toMatchObject({ from: wire.from, to: wire.to, waypoints: [{ x: 600, y: holeById.get('t-0-0-6')!.y }] })
    expect(parseDocument(createEmptyDocument()).components).toEqual([])
  })
  it('rejects dangling, repeated or occupied endpoints and leaves simulation unchanged', () => {
    const document = { ...createEmptyDocument(), sensors: [sensor], sensorWires: [wire] }
    expect(() => parseDocument({ ...document, sensors: [] })).toThrow('无效端点')
    expect(() => parseDocument({ ...document, sensorWires: [wire, { ...wire, id: 'w2' }] })).toThrow('占用')
    expect(() => parseDocument({ ...document, sensors: [sensor, sensor] })).toThrow('重复')
    expect(() => parseDocument({ ...document, sensorWires: [{ ...wire, from: { type: 'sensor', sensorId: sensor.id, pin: 99 } }] })).toThrow('无效端点')
    const before = buildCircuitJsNetlist(createEmptyDocument())
    expect(buildCircuitJsNetlist(document)).toEqual(before)
    expect(buildCircuitJsNetlist({ ...document, sensors: [{ ...sensor, rotation: 90 }], sensorWires: [{ ...wire, waypoints: [{ x: 400, y: -100 }] }] })).toEqual(before)
  })
})

describe('parallel lanes and one handle per segment', () => {
  it('uses a straight run for aligned terminals and at most two bends for a clear bundle', () => {
    const module = { ...sensor, kind: 'hc-sr04' as const, position: { x: 207, y: -180 } }
    const doc = { ...createEmptyDocument(), sensors: [module] }
    const aligned = sensorWirePoints(doc, { ...wire, to: { type: 'hole', holeId: 't-0-0-9' } })
    expect(aligned).toHaveLength(2)
    const wires = [0, 1, 2, 3].map<SensorWire>(pin => ({
      ...wire, id: String(pin), from: { type: 'sensor', pin, sensorId: sensor.id },
      to: { type: 'hole', holeId: 't-0-0-' + (20 + pin) },
    }))
    const routes = sensorWireRoutes({ ...doc, sensorWires: wires })
    for (const route of routes.values()) {
      noBacktracking(route)
      expect(route).toHaveLength(4)
      expect(route[1]!.y).toBeLessThan(0)
    }
    expect(new Set([...routes.values()].map(route => route[1]!.y)).size).toBe(4)
  })

  for (const reverse of [false, true]) it(`slides and collapses a lane without adding turns after reload (reverse=${reverse})`, () => {
    const w = reverse ? { ...wire, from: wire.to, to: wire.from } : { ...wire }
    const doc = { ...createEmptyDocument(), sensors: [sensor], sensorWires: [w] }
    for (const y of [-50, -35, 12, -80, -130, 102]) {
      const routes = sensorWireRoutes(doc)
      const edit = editWireSegment(doc, w, routes, 1, { x: 185, y })!
      expect(edit.points).toHaveLength(y === 102 ? 3 : 4)
      expect(edit.lanes).toEqual([{ axis: 'y', value: y === 102 ? 103 : Math.max(y, -90) }])
      w.lanes = edit.lanes
      const restored = parseDocument(JSON.parse(serializeDocument(doc)))
      const result = sensorWireRoutes(restored).get(w.id)!
      expect(result).toEqual(edit.points)
      noBacktracking(result)
    }
  })

  it('only moves adjacent corners and rejects an edit that would overlap a neighbor', () => {
    const peer: SensorWire = { ...wire, id: 'peer', from: { type: 'sensor', sensorId: sensor.id, pin: 0 }, to: { type: 'hole', holeId: 't-0-0-4' } }
    const doc = { ...createEmptyDocument(), sensors: [sensor], sensorWires: [wire, peer] }
    const routes = sensorWireRoutes(doc)
    const y = routes.get(peer.id)![1]!.y
    expect(editWireSegment(doc, wire, routes, 1, { x: 190, y })).toBeNull()
    const shifted = editWireSegment(doc, wire, routes, 2, { x: 260, y: 20 })!
    expect(shifted.points).toHaveLength(5)
    expect(shifted.points.slice(0, 2)).toEqual(routes.get(wire.id)!.slice(0, 2))
    const saved = { ...wire, lanes: shifted.lanes }
    const rerouted = sensorWireRoutes({ ...doc, sensorWires: [saved, peer] })
    expect(rerouted.get(wire.id)).toEqual(shifted.points)
    expect(rerouted.get(peer.id)).toEqual(routes.get(peer.id))
  })

  it('keeps an edited horizontal lane without stale end corners after a two-unit move', () => {
    const module = { ...sensor }
    const ground: SensorWire = { ...wire, from: { type: 'sensor', sensorId: module.id, pin: 2 }, to: { type: 'hole', holeId: 't-0-0-0' } }
    const doc = { ...createEmptyDocument(), sensors: [module], sensorWires: [ground] }
    const original = sensorWirePoints(doc, ground)
    const horizontal = wireSegments(original).findIndex(s => s.from.y === s.to.y)
    ground.lanes = moveWireLane(ground, original, horizontal, { x: 0, y: -60 })
    expect(ground.lanes).toEqual([{ axis: 'y', value: -60 }])
    for (const x of [218, 210, 200, 180, 220]) {
      module.position = { ...module.position, x }
      const points = sensorWirePoints(doc, ground)
      noBacktracking(points)
      expect(points).toHaveLength(4)
      expect(wireSegments(points).some(s => s.from.y === -60 && s.to.y === -60)).toBe(true)
    }
    expect(parseDocument(JSON.parse(serializeDocument(doc)))).toEqual(doc)
  })
  it('repairs old saved connector corners without losing their lane', () => {
    const module = { ...sensor, position: { x: 218, y: -180 } }
    const ground: SensorWire = { ...wire, from: { type: 'sensor', sensorId: module.id, pin: 2 }, to: { type: 'hole', holeId: 't-0-0-0' }, waypoints: [{ x: 238, y: -60 }, { x: 58, y: -60 }, { x: 58, y: 103 }] }
    const points = sensorWirePoints({ ...createEmptyDocument(), sensors: [module] }, ground)
    noBacktracking(points)
    expect(points.some(p => p.x === 238)).toBe(false)
    expect(wireSegments(points).some(s => s.from.y === -60 && s.to.y === -60)).toBe(true)
  })
  for (const rotation of [0, 90, 180, 270] as const) it(`preserves safe edited lanes throughout movement at ${rotation} degrees`, () => {
    const module = { ...sensor, rotation, position: { x: -180, y: -180 } }
    const ground: SensorWire = { ...wire, from: { type: 'sensor', sensorId: module.id, pin: 2 } }
    const doc = { ...createEmptyDocument(), sensors: [module], sensorWires: [ground] }
    const original = sensorWirePoints(doc, ground)
    const handle = wireSegments(original).findIndex(s => Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) > 40)
    const segment = wireSegments(original)[handle]!
    ground.lanes = moveWireLane(ground, original, handle, { x: segment.from.x - 24, y: segment.from.y + 24 })
    let previous = sensorWireRoutes(doc)
    for (const delta of [-2, -12, 2, 24, 0]) {
      module.position = { x: -180 + delta, y: -180 + delta / 2 }
      const routes = sensorWireRoutes(doc, undefined, previous)
      const points = routes.get(ground.id)!
      noBacktracking(points)
      expect(points[0]).toEqual(sensorPinPoint(module, 2))
      expect(points.length).toBeLessThanOrEqual(8)
      previous = routes
    }
  })
  it('updates just the dragged lane and keeps other edited lanes in order', () => {
    const points = [{ x: 0, y: 0 }, { x: 0, y: 40 }, { x: 80, y: 40 }, { x: 80, y: 120 }, { x: 160, y: 120 }]
    const adjusted: SensorWire = { ...wire, lanes: [{ axis: 'y', value: 40 }, { axis: 'x', value: 80 }] }
    expect(moveWireLane(adjusted, points, 1, { x: 0, y: 60 })).toEqual([{ axis: 'y', value: 60 }, { axis: 'x', value: 80 }])
  })
  it('moves three connected pins around an edited GND lane without hooks or overlap', () => {
    for (const columns of [[0, 20, 1], [20, 21, 22]]) {
      const module = { ...sensor }
      const wires: SensorWire[] = columns.map((column, pin) => ({ ...wire, id: `wire-${pin}`, from: { type: 'sensor', sensorId: module.id, pin }, to: { type: 'hole', holeId: `t-0-0-${column}` } }))
      wires[2]!.lanes = [{ axis: 'y', value: -60 }]
      const doc = { ...createEmptyDocument(), sensors: [module], sensorWires: wires }
      let previous = sensorWireRoutes(doc)
      for (const x of [218, 180, 260, 300, 220]) {
        module.position = { x, y: -180 }
        const routes = sensorWireRoutes(doc, undefined, previous), values = [...routes.values()]
        for (const points of values) { noBacktracking(points); expect(points.length).toBeLessThanOrEqual(7) }
        for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) {
          for (const a of wireSegments(values[i]!)) for (const b of wireSegments(values[j]!)) expect(parallelConflict(a, b, MIN_PARALLEL_WIRE_GAP)).toBe(false)
        }
        expect(wireSegments(routes.get('wire-2')!).some(s => s.from.y === -60 && s.to.y === -60)).toBe(true)
        previous = routes
      }
    }
  })
  it('keeps a fan-out within two bends per peer independently of creation order', () => {
    const doc = { ...createEmptyDocument(), sensors: [sensor], sensorWires: [0, 1, 2].map(pin => ({ ...wire, id: `wire-${pin}`, from: { type: 'sensor' as const, sensorId: sensor.id, pin }, to: { type: 'hole' as const, holeId: `t-0-0-${20 + pin}` } })) }
    const routes = sensorWireRoutes(doc)
    for (const points of routes.values()) { noBacktracking(points); expect(points.length).toBeLessThanOrEqual(4) }
    expect(sensorWireRoutes({ ...doc, sensorWires: [...doc.sensorWires].reverse() })).toEqual(routes)
    const values = [...routes.values()]
    for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) {
      for (const a of wireSegments(values[i]!)) for (const b of wireSegments(values[j]!)) expect(parallelConflict(a, b, MIN_PARALLEL_WIRE_GAP)).toBe(false)
    }
    const moved = { ...doc, sensors: [{ ...sensor, position: { x: sensor.position.x + 2, y: sensor.position.y } }] }
    const stable = sensorWireRoutes(moved, undefined, routes)
    for (const [id, points] of stable) {
      noBacktracking(points)
      expect(points.slice(1, -1).map(p => p.y)).toEqual(routes.get(id)!.slice(1, -1).map(p => p.y))
    }
  })
  for (const reverse of [false, true]) it(`does not double back at GND when adjacent wires go left and GND goes right (reverse=${reverse})`, () => {
    const module = { ...sensor, position: { x: 500, y: -180 } }
    const doc = { ...createEmptyDocument(), sensors: [module], sensorWires: [0, 1, 40].map((column, pin) => {
      const from = { type: 'sensor' as const, sensorId: module.id, pin }
      const to = { type: 'hole' as const, holeId: `t-0-0-${column}` }
      return { ...wire, id: `wire-${pin}`, from: reverse ? to : from, to: reverse ? from : to }
    }) }
    const routes = [...sensorWireRoutes(doc).values()]
    for (const points of routes) noBacktracking(points)
    for (let i = 0; i < routes.length; i++) for (let j = i + 1; j < routes.length; j++) {
      for (const a of wireSegments(routes[i]!)) for (const b of wireSegments(routes[j]!)) expect(parallelConflict(a, b)).toBe(false)
    }
  })
  for (const reverse of [false, true]) it(`separates adjacent pin wires without backtracking at any rotation (reverse=${reverse})`, () => {
    for (const rotation of [0, 90, 180, 270] as const) {
      const module = { ...sensor, rotation, position: { x: -180, y: -180 } }
      const doc = { ...createEmptyDocument(), sensors: [module], sensorWires: [0, 1, 2].map(pin => ({ ...wire, id: `wire-${pin}`, from: { type: 'sensor' as const, sensorId: module.id, pin }, to: { type: 'hole' as const, holeId: `t-0-0-${20 + pin}` } })) }
      const routedDoc = reverse ? { ...doc, sensorWires: doc.sensorWires.map(w => ({ ...w, from: w.to, to: w.from })) } : doc
      const routes = sensorWireRoutes(routedDoc)
      for (const points of routes.values()) noBacktracking(points)
      const values = [...routes.values()]
      for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) {
        for (const a of wireSegments(values[i]!)) for (const b of wireSegments(values[j]!)) expect(parallelConflict(a, b, MIN_PARALLEL_WIRE_GAP), JSON.stringify({rotation,a,b})).toBe(false)
      }
      expect(sensorWireRoutes(routedDoc)).toEqual(routes)
      const pending = routedDoc.sensorWires.at(-1)!
      const end = reverse ? 'from' : 'to'
      noBacktracking(sensorWirePoints(routedDoc, pending, { end, point: { x: 711.3, y: 38.7 } }))
    }
  })
  it('assigns exactly one midpoint per straight segment, including long end segments', () => {
    const points = [{ x: 0, y: 0 }, { x: 0, y: 200 }, { x: 200, y: 200 }, { x: 200, y: 400 }]
    expect(wireSegmentHandles(points).map(h => h.center)).toEqual([{ x: 0, y: 100 }, { x: 100, y: 200 }, { x: 200, y: 300 }])

  })
  it('keeps the microphone on the PCB while exposing the IR heads above a narrow board', () => {
    expect(SENSOR_MODELS.sound.width).toBeLessThan(75)
    expect(sensorPcbTop('sound')).toBe(-SENSOR_MODELS.sound.height / 2)
    expect(SENSOR_MODELS.obstacle.width).toBe(62)
    expect(sensorPcbTop('obstacle')).toBeGreaterThan(-SENSOR_MODELS.obstacle.height / 2 + 31)
    for (const kind of ['light', 'thermistor', 'vibration'] as const) {
      expect(SENSOR_MODELS[kind].width).toBeLessThan(75)
      expect(sensorPcbTop(kind)).toBeGreaterThan(-SENSOR_MODELS[kind].height / 2)
    }
  })
})
