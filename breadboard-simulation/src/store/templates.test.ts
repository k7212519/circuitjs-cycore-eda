import { describe, expect, it } from 'vitest'
import { boards, boardPointLabel, espPadBounds, nearestHole } from '@/domain/board'
import { serializeDocument } from '@/domain/document'
import { sensorPinPoint, sensorWireRoutes } from '@/domain/sensors'
import { buildConnectivity } from '@/domain/validation'
import { useWorkbenchStore } from './useWorkbenchStore'

const state = () => useWorkbenchStore.getState()

describe('project templates', () => {
  it('limits single-board placement to 830 sockets and preserves the lower rail network', () => {
    state().newProject('single-830-v1')
    const board = boards['single-830-v1']
    expect(board.holes).toHaveLength(830)
    expect(state().wireAt({ x: 36, y: 487 })).toBe(false)
    const rail = board.byId.get('single-rail-bottom-positive-0')!
    expect(state().wireAt(rail)).toBe(true)
    expect(state().wireAt(board.byId.get('t-1-4-0')!)).toBe(true)
    const { rootForHole } = buildConnectivity(state().document)
    expect(rootForHole.size).toBe(830)
    expect(rootForHole.get('single-rail-bottom-positive-49')).toBe(rootForHole.get('t-1-4-0'))
    expect(state().placeSensorAt('dht11', { x: 500, y: 520 })).toBe(true)
    state().loadProject(1, JSON.parse(serializeDocument(state().document)))
    expect(state().document.boardId).toBe('single-830-v1')
  })

  it('snaps the entire face of every ESP32 pad to its own header', () => {
    const boardId = 'esp32-s3-v1'
    for (const pin of boards[boardId].holes) {
      const pad = espPadBounds(pin)
      for (const x of [pad.x, pin.x, pad.x + pad.width]) {
        for (const y of [pad.y, pin.y, pad.y + pad.height]) {
          expect(nearestHole({ x, y }, 12, undefined, boardId)).toBe(pin)
        }
      }
    }
  })

  it('connects a module to a USB-up header and keeps the outward exit after reloading', () => {
    state().newProject('esp32-s3-v1')
    const board = boards['esp32-s3-v1']
    expect(board.holes).toHaveLength(44)
    const pin = board.byId.get('esp-J1-22')!
    expect(pin.y).toBeLessThan(board.byId.get('esp-J1-1')!.y)
    expect(pin.x).toBeGreaterThan(board.byId.get('esp-J3-22')!.x)
    expect(boardPointLabel(pin.id)).toContain('GND')
    expect(state().wireAt({ x: 72, y: 103 })).toBe(false)
    expect(state().placeSensorAt('dht11', { x: 330, y: 140 })).toBe(true)
    expect(state().wireAt(pin)).toBe(true)
    expect(state().wireAt(sensorPinPoint(state().document.sensors![0]!, 0))).toBe(true)
    state().loadProject(2, JSON.parse(serializeDocument(state().document)))
    const doc = state().document
    expect(doc.boardId).toBe('esp32-s3-v1')
    const wire = doc.sensorWires![0]!
    const path = sensorWireRoutes(doc).get(wire.id)!
    expect(path[0]).toMatchObject({ x: pin.x, y: pin.y })
    expect(path[1]!.x).toBeGreaterThan(board.width)
    expect(path[1]!.y).toBe(pin.y)
    state().newProject()
    expect(state().document.boardId).toBe('dual-830-trimmed-v1')
    expect(state().document.sensorWires).toBeUndefined()
  })
})
