import { memo } from 'react'
import { Group, Image, Rect } from 'react-konva'
import { SENSOR_MODELS, sensorPcbTop, type ExternalSensor } from '@/domain/sensors'
import { ART_SCALE, sensorArtwork } from './sensorArtwork'

export const SensorBody = memo(function SensorBody({ sensor, selected, invalid }: {
  sensor: ExternalSensor; selected?: boolean; invalid?: boolean
}) {
  const image = sensorArtwork(sensor.kind)
  const width = image.width / ART_SCALE, height = image.height / ART_SCALE
  const m = SENSOR_MODELS[sensor.kind], top = sensorPcbTop(sensor.kind)
  return <Group rotation={sensor.rotation} listening={false}>
    <Image image={image} x={-width / 2} y={-height / 2} width={width} height={height} perfectDrawEnabled={false} />
    {(invalid || selected) && <Rect x={-m.width / 2 - 2} y={top - 2} width={m.width + 4}
      height={(sensor.kind === 'motor' ? 26 : m.height / 2) - top + 4}
      cornerRadius={sensor.kind === 'inmp441' ? m.width / 2 + 2 : 7} stroke={invalid ? '#ff5a50' : '#f5b83b'} strokeWidth={2.5} />}
  </Group>
})
