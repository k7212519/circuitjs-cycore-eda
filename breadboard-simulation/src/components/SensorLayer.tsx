import { useMemo, useState } from 'react'
import { Circle, Group, Path, Rect, Text } from 'react-konva'
import { nextSensorWireColor, useWorkbenchStore } from '@/store/useWorkbenchStore'
import { SENSOR_MODELS, endpointPoint, nearestSensorEndpoint, roundedOrthogonalPath, sensorBounds, sensorOutsideBoard, sensorPinPoint, sensorWireRoutes, wireSegmentHandles, editWireSegment, type SensorWire } from '@/domain/sensors'
import { boardPointLabel, espPadBounds, nearestHole } from '@/domain/board'
import type { BreadboardDocument, Point } from '@/domain/types'
import { SensorBody } from './SensorBody'

type DragPreview = { leaderId: string; delta: Point } | null
export function SensorLayer({ isDark, pointer, selectionDrag, onSelectionDrag }: { isDark: boolean; pointer: Point | null; selectionDrag: DragPreview; onSelectionDrag: (preview: DragPreview) => void }) {
  const document = useWorkbenchStore(s => s.document)
  const activeTool = useWorkbenchStore(s => s.activeTool)
  const activeSensor = useWorkbenchStore(s => s.activeSensor)
  const start = useWorkbenchStore(s => s.connectionStart)
  const selectedIds = useWorkbenchStore(s => s.selectedIds)
  const select = useWorkbenchStore(s => s.select)
  const moveSelectionTo = useWorkbenchStore(s => s.moveSelectionTo)
  const updateWire = useWorkbenchStore(s => s.updateSensorWire)
  const reconnect = useWorkbenchStore(s => s.reconnectSensorWire)
  const wireColor = useWorkbenchStore(nextSensorWireColor)
  const [laneDrag, setLaneDrag] = useState<{ id: string; index: number; path: NonNullable<ReturnType<typeof editWireSegment>> } | null>(null)
  const [edit, setEdit] = useState<{ id: string; end: 'from' | 'to'; point: Point } | null>(null)
  const [routingSnapshot, setRoutingSnapshot] = useState<{ document: BreadboardDocument; routes: Map<string, Point[]> } | null>(null)
  const baseRoutes = useMemo(() => routingSnapshot?.document === document ? routingSnapshot.routes : sensorWireRoutes(document), [document, routingSnapshot])
  const interactive = activeTool === 'select' && !activeSensor
  const previewDocument = useMemo(() => selectionDrag ? { ...document, sensors: document.sensors?.map(s => selectedIds.includes(s.id) ? { ...s, position: { x: s.position.x + selectionDrag.delta.x, y: s.position.y + selectionDrag.delta.y } } : s) } : document, [document, selectionDrag, selectedIds])
  const targetSensor = useMemo(() => pointer ? nearestSensorEndpoint(document, pointer) : undefined, [document, pointer])
  const targetHole = useMemo(() => pointer ? nearestHole(pointer, 12, undefined, document.boardId) : undefined, [pointer, document.boardId])
  const target = useMemo(() => targetSensor ?? (targetHole ? { type: 'hole' as const, holeId: targetHole.id } : undefined), [targetSensor, targetHole])
  const pending = useMemo<SensorWire | null>(() => start && pointer && (start.type === 'sensor' || target?.type === 'sensor') ? { id: 'pending', from: start, to: target ?? { type: 'hole', holeId: '' }, color: wireColor } : null, [start, pointer, target, wireColor])
  const routedDocument = useMemo(() => pending
    ? { ...previewDocument, sensorWires: [...(previewDocument.sensorWires ?? []), pending] }
    : previewDocument, [previewDocument, pending])
  const endpointPreview = useMemo(() => edit ? { wireId: edit.id, end: edit.end, point: edit.point }
    : pending && pointer && !target ? { wireId: pending.id, end: 'to' as const, point: pointer } : undefined, [edit, pending, pointer, target])
  const routes = useMemo(() => selectionDrag || edit || pending ? sensorWireRoutes(routedDocument, endpointPreview, baseRoutes) : baseRoutes, [routedDocument, endpointPreview, baseRoutes, selectionDrag, edit, pending])
  const retainRoutes = () => {
    const committed = useWorkbenchStore.getState().document
    setRoutingSnapshot({ document: committed, routes: sensorWireRoutes(committed, undefined, routes) })
  }
  return <>
    {(document.sensorWires ?? []).map(wire => {
      const selected = selectedIds.includes(wire.id)
      const current = edit?.id === wire.id ? edit : null
      const handlePoints = routes.get(wire.id) ?? []
      const drag = laneDrag?.id === wire.id ? laneDrag : null
      const points = drag?.path.points ?? handlePoints
      const endPoint = (end: 'from' | 'to') => endpointPoint(previewDocument, wire[end])
      return <Group key={wire.id} id={wire.id} name="selectable" listening={interactive} onPointerDown={e => { if (e.evt.button !== 0) return; e.cancelBubble = true; select(wire.id, e.evt.shiftKey) }}>
        <Group name="selection-bounds"><Path data={roundedOrthogonalPath(points)} stroke="#102325" strokeWidth={selected ? 9 : 7} lineCap="round" lineJoin="round" hitStrokeWidth={14} />
          <Path data={roundedOrthogonalPath(points)} stroke={wire.color} strokeWidth={selected ? 6 : 4.5} lineCap="round" lineJoin="round" hitStrokeWidth={14} />
        </Group>
        {selected && interactive && (['from', 'to'] as const).map(end => {
          const p = current?.end === end && current.point ? current.point : endPoint(end)
          return p ? <Circle key={end} x={p.x} y={p.y} radius={6} fill="#f5b83b" stroke="#233536" strokeWidth={2} draggable
            onDragStart={e => { e.cancelBubble = true }}
            onDragMove={e => { e.cancelBubble = true; setEdit({ id: wire.id, end, point: e.target.position() }) }}
            onDragEnd={e => { e.cancelBubble = true; const moved = reconnect(wire.id, end, e.target.position()); if (moved) retainRoutes(); setEdit(null); if (!moved) e.target.position(endPoint(end)!) }} /> : null
        })}
        {selected && interactive && wireSegmentHandles(handlePoints).map(({ index, vertical, center }) => {
          if (drag && drag.index !== index) return null
          const handleCenter = drag?.path.handle ?? center
          return <Circle key={`lane-${index}`} name="wire-segment-handle" x={handleCenter.x} y={handleCenter.y} radius={4} fill="#f6d78d" stroke="#2e413e" strokeWidth={1} hitStrokeWidth={8} draggable
            onDragStart={e => { e.cancelBubble = true }}
            onDragMove={e => {
              e.cancelBubble = true
              const point = vertical ? { x: e.target.x(), y: center.y } : { x: center.x, y: e.target.y() }
              const path = editWireSegment(document, wire, baseRoutes, index, point)
              if (path) setLaneDrag({ id: wire.id, index, path })
              e.target.position(path?.handle ?? handleCenter)
            }}
            onDragEnd={e => {
              e.cancelBubble = true
              e.target.position(center)
              if (drag?.path.changed) {
                updateWire(wire.id, { waypoints: undefined, lanes: drag.path.lanes })
                setRoutingSnapshot({ document: useWorkbenchStore.getState().document, routes: new Map(baseRoutes).set(wire.id, drag.path.points) })
              }
              setLaneDrag(null)
            }} />
        })}
      </Group>
    })}
    {(document.sensors ?? []).map(sensor => {
      const selected = selectedIds.includes(sensor.id)
      const delta = selected && selectionDrag?.leaderId !== sensor.id ? selectionDrag?.delta : undefined
      const shown = previewDocument.sensors?.find(s => s.id === sensor.id) ?? sensor
      const bounds = sensorBounds(sensor)
      // Leave the upward speaker connections unobstructed.
      const labelBelow = sensor.kind === 'max98357a' && sensor.rotation === 0
      const labelY = bounds.y - sensor.position.y + (labelBelow ? bounds.height + 10 : -23)
      return <Group key={sensor.id} id={sensor.id} name="selectable" x={sensor.position.x + (delta?.x ?? 0)} y={sensor.position.y + (delta?.y ?? 0)} draggable={interactive} listening={interactive}
        onPointerDown={e => { if (e.evt.button !== 0) return; e.cancelBubble = true; select(sensor.id, e.evt.shiftKey) }}
        onDragStart={e => { e.cancelBubble = true }}
        onDragMove={e => { e.cancelBubble = true; onSelectionDrag({ leaderId: sensor.id, delta: { x: e.target.x() - sensor.position.x, y: e.target.y() - sensor.position.y } }) }}
        onDragEnd={e => { e.cancelBubble = true; const point = e.target.position(); const moved = moveSelectionTo(sensor.id, point); if (moved) retainRoutes(); onSelectionDrag(null); if (!moved) e.target.position(sensor.position) }}>
        <Rect name="selection-bounds" x={bounds.x - sensor.position.x} y={bounds.y - sensor.position.y} width={bounds.width} height={bounds.height} fill="rgba(0,0,0,0)" />
        <SensorBody sensor={sensor} selected={selected} invalid={!sensorOutsideBoard(shown, document.boardId)} />
        <Text x={-95} y={labelY} width={190} align="center" text={SENSOR_MODELS[sensor.kind].name} fontSize={13} fontStyle="bold" fill={isDark ? '#e0e8e2' : '#263b30'} listening={false} />
      </Group>
    })}
    {targetHole?.region === 'header' && !activeSensor && (activeTool === 'wire' || activeTool === 'select') &&
      <Group listening={false}>
        <Rect {...espPadBounds(targetHole)} cornerRadius={2} stroke="#ffc341" strokeWidth={2}
          fill="rgba(255,235,140,0.22)" />
        <Group x={targetHole.x + (targetHole.x < 0 ? -103 : 13)} y={targetHole.y - 10}>
          <Rect width={90} height={20} cornerRadius={4} fill="#17201b" stroke="#b59756" strokeWidth={0.8} />
          <Text text={boardPointLabel(targetHole.id)} width={90} height={20} verticalAlign="middle"
            align="center" fontSize={10} fontFamily="monospace" fill="#ffe09c" />
        </Group>
      </Group>}
    {/* Terminal highlights are above the bodies and do not consume pointer gestures. */}
    {(document.sensors ?? []).flatMap(sensor => SENSOR_MODELS[sensor.kind].pins.map((_, pin) => {
      const shown = previewDocument.sensors?.find(s => s.id === sensor.id) ?? sensor
      const p = sensorPinPoint(shown, pin)
      const hover = targetSensor?.type === 'sensor' && targetSensor.sensorId === sensor.id && targetSensor.pin === pin
      const started = start?.type === 'sensor' && start.sensorId === sensor.id && start.pin === pin
      return <Circle key={`${sensor.id}:${pin}`} x={p.x} y={p.y} radius={hover || started ? 6 : 3.5} fill={hover || started ? '#f5b83b' : '#ead199'} stroke="#4c4636" strokeWidth={1} listening={false} />
    }))}
    {pending && pointer && <Path data={roundedOrthogonalPath(routes.get(pending.id) ?? [])} stroke={wireColor} strokeWidth={4} dash={[7, 5]} listening={false} />}
  </>
}
