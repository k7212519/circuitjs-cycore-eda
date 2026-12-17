import { SENSOR_MODELS, sensorPcbTop, sensorPinLocal, type SensorKind } from '@/domain/sensors'

// One lazily drawn surface per catalog entry, shared across instances and rotations.
// Only static hardware is baked in. Interaction, wiring and status stay in Konva.
const artwork = new Map<SensorKind, HTMLCanvasElement>()
export const ART_SCALE = 3
const steel = ['#627681', '#f6fafc', '#a2b1bc', '#eef3f5', '#657885']
const brass = ['#95632c', '#ffe6a1', '#efbc60', '#95602c']
const graphite = ['#46515c', '#212831', '#101419']
type Paint = string | CanvasGradient

export function sensorArtwork(kind: SensorKind) {
  const cached = artwork.get(kind)
  if (cached) return cached
  const model = SENSOR_MODELS[kind], w = model.width, h = model.height
  const top = sensorPcbTop(kind), bottom = h / 2
  const canvas = document.createElement('canvas')
  const pins = model.pins.map((_, pin) => sensorPinLocal({ kind }, pin))
  const halfWidth = Math.max(w / 2, ...pins.map(p => Math.abs(p.x)))
  canvas.width = (halfWidth + 12) * 2 * ART_SCALE
  canvas.height = (h + 54) * ART_SCALE
  const c = canvas.getContext('2d')!
  c.translate(canvas.width / 2, canvas.height / 2)
  c.scale(ART_SCALE, ART_SCALE)
  c.lineJoin = 'round'

  function gradient(g: CanvasGradient, colors: string[]) {
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }
  const linear = (x: number, y: number, dx: number, dy: number, colors: string[]) =>
    gradient(c.createLinearGradient(x, y, x + dx, y + dy), colors)
  const radial = (x: number, y: number, r: number, colors: string[]) =>
    gradient(c.createRadialGradient(x - r * .32, y - r * .38, 0, x, y, r), colors)
  function paint(fill: Paint, edge?: Paint, width = .7) {
    c.fillStyle = fill
    c.fill()
    if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke() }
  }
  function rect(x: number, y: number, width: number, height: number, r: number, fill: Paint, edge?: Paint) {
    c.beginPath()
    c.roundRect(x, y, width, height, r)
    paint(fill, edge)
  }
  function disc(x: number, y: number, r: number, fill: Paint, edge?: Paint, width?: number) {
    c.beginPath()
    c.arc(x, y, r, 0, 2 * Math.PI)
    paint(fill, edge, width)
  }
  function line(color: Paint, width: number, ...points: number[]) {
    c.beginPath()
    c.moveTo(points[0]!, points[1]!)
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!)
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  function label(text: string, x: number, y: number, size: number, width: number, color = '#eff9f7') {
    c.fillStyle = color
    c.font = 'bold ' + size + 'px sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, x, y, width)
  }
  function screw(x: number, y: number, r: number) {
    disc(x, y + 1, r + 1, '#07131c99')
    disc(x, y, r, linear(x - r, y - r, r * 2, r, steel), '#495866')
    line('#32424d', r * .3, x - .7 * r, y + .4 * r, x + .7 * r, y - .4 * r)
  }
  function smd(x: number, y: number, color = '#222930') {
    rect(x - 4, y - 2, 8, 4, .6, linear(x, y - 2, 0, 4, steel))
    rect(x - 2.5, y - 2, 5, 4, .3, color)
  }
  function lens(x: number, y: number, r: number, color: string, shade: string) {
    disc(x, y, r, radial(x, y, r, ['#fff8eb', color, shade]), '#151f29')
    disc(x - r * .32, y - r * .4, r * .2, '#ffffff99')
  }
  function grille(x: number, y: number, r: number, gas = false) {
    disc(x, y + 2, r + 1, '#011727ac')
    disc(x, y, r, linear(x - r, y - r, 2 * r, r, steel), '#d8e3e5')
    disc(x, y, r - 3, linear(x, y - r, 0, r * 2, ['#42525e', '#edf5f8']), '#788a90')
    disc(x, y, r - 5, radial(x, y, r, gas ? ['#a09f91', '#5a5650', '#262629'] : ['#384654', '#1e2935', '#090f16']))
    c.save()
    c.clip()
    for (let i = -2 * r; i <= 2 * r; i += gas ? 2 : 3) {
      line('#c1d1dc80', .65, x + i - r, y - r, x + i + r, y + r)
      line('#ddebf158', .58, x + i + r, y - r, x + i - r, y + r)
    }
    c.restore()
    if (gas) disc(x, y, r - 8, '#0000', '#cec8ac', 1.2)
  }

  const motor = kind === 'motor', buzzer = kind === 'buzzer'
  const green = model.color === '#285b43', servo = kind === 'sg90'
  for (const { x, y, direction } of pins) {
    if (direction.x) continue
    const start = motor ? 0 : buzzer ? 22 : y - direction.y * 17
    rect(x - 2.5, Math.min(start, y), 5, Math.abs(y - start), 1, linear(x - 2.5, y, 5, 0, buzzer ? steel : brass))
    if (!motor && !buzzer) rect(x - 7, direction.y > 0 ? bottom - 3 : top - 6, 14, 9, 1.5, linear(x - 7, y, 14, 0, graphite))
  }

  if (!motor && !buzzer && !servo && kind !== 'inmp441' && kind !== 'speaker-3070') {
    const left = -w / 2, height = bottom - top
    c.shadowColor = '#03131b70'
    c.shadowBlur = 5 * ART_SCALE
    c.shadowOffsetY = 3 * ART_SCALE
    rect(left, top + 2, w, height, 5, '#071a25')
    c.shadowColor = 'transparent'
    const board = kind === 'max98357a' ? ['#8664bf', model.color, '#38245b'] : green ? ['#2d856b', '#175344', '#093b35'] : ['#2382aa', model.color, '#0d335a']
    rect(left, top, w, height, 5, linear(left, top, w * .6, height, board), '#092534')
    rect(left + 1.4, top + 1.4, w - 2.8, height - 2.8, 4, '#0000', '#abf0ff59')
    for (const [i, p] of pins.entries()) {
      const y = p.direction.y > 0 ? bottom : top
      const dx = (i % 2 ? 1 : -1) * 5, dy = -p.direction.y
      line('#86ccda4a', 1.1, p.x, y + dy * 9, p.x, y + dy * 20, p.x + dx, y + dy * 25, p.x + dx, y + dy * 41)
      disc(p.x + dx, y + dy * 25, 1.2, '#082239', '#8ec2bf')
    }
    for (const sign of [-1, 1]) {
      const x = sign * (w / 2 - 6)
      if (kind !== 'relay' && kind !== 'max98357a') {
        disc(x, top + 6, 3.4, linear(x - 3, top + 3, 6, 6, brass))
        disc(x, top + 6, 2, '#092432')
      }
      line('#a4dcef52', .8, x, top + 12, x, bottom - 27, x - sign * 6, bottom - 21)
    }
  }

  switch (kind) {
    case 'st7789': {
      const glass = linear(-74, -80, 148, 148, ['#09111e', '#1d2e42', '#152539', '#0a1424', '#132135'])
      rect(-78, -83, 156, 158, 4, '#070c15', '#69737b')
      rect(-72, -77, 144, 144, 1, glass, '#314355')
      c.fillStyle = '#b3deff0a'
      c.fill(new Path2D('M-71 -76 H70 L-71 32 Z'))
      rect(-31, 75, 62, 6, 1, '#b27039')
      for (let x = -27; x <= 27; x += 3) line('#e9a955', 1.5, x, 75, x, 81)
      label('ST7789   •   240 × 240', 0, -89, 6, 110)
      break
    }
    case 'speaker-3070': {
      // The two insulated leads leave the right edge together, then fan out
      // to individually selectable terminals.
      for (const [i, pin] of pins.entries()) {
        const y = i === 0 ? 0 : 4
        const lead = new Path2D()
        lead.moveTo(w / 2 - 2, y)
        lead.bezierCurveTo(w / 2 + 17, y, pin.x - 15, pin.y, pin.x, pin.y)
        c.lineWidth = 4.6
        c.strokeStyle = '#08090e'
        c.stroke(lead)
        c.lineWidth = 3.5
        c.strokeStyle = i === 0 ? '#dc303d' : '#24232a'
        c.stroke(lead)
        c.lineWidth = .7
        c.strokeStyle = '#ffffff40'
        c.stroke(lead)
      }
      c.save()
      c.scale(w / 182, h / 78)
      rect(-91, -39, 182, 78, 5, linear(-40, 39, 22, -78, ['#101116', '#25282e', '#464a52']), '#16181e')
      for (const x of [-82, 82]) for (const y of [-30, 30]) {
        disc(x, y, 5.6, linear(x, y - 5, 0, 10, ['#090a0f', '#696c73']))
        c.globalCompositeOperation = 'destination-out'
        disc(x, y, 4.7, '#000')
        c.globalCompositeOperation = 'source-over'
      }
      // Offset oval suspension with a round dust cap.
      rect(-41, -34, 101, 68, 34, '#0a0d13', '#565960')
      rect(-38, -31, 95, 62, 31, linear(0, -31, 0, 62, ['#343943', '#0a0c12', '#252b33']), '#030406')
      rect(-35, -28, 89, 56, 28, '#101218', '#474d56')
      rect(-31, -25, 81, 50, 25, linear(0, -25, 0, 50, ['#090a0e', '#32363d', '#080a0e']), '#05070b')
      rect(-25, -22, 69, 44, 22, '#21242b', '#080a0d')
      disc(9, 0, 21, radial(9, 0, 21, ['#34373e', '#080a0d', '#282c34']), '#08090d', 1.6)
      disc(9, 0, 16, radial(9, 0, 16, ['#3c4047', '#26292f', '#16191e']), '#090a0f', 1.4)
      c.restore()
      break
    }
    case 'max98357a': {
      label('MAX98357A', 0, 30, 7, 62)
      for (const x of [-13, 13]) {
        rect(x - 13, -37, 26, 29, 2, linear(x, -37, 0, 29, ['#86d6ac', '#14765a']), '#124733')
        rect(x - 8, -36, 16, 5, 1, '#164436')
        screw(x, -20, 7)
      }
      for (const side of [-1, 1]) {
        const ringX = side * (w / 2 - 9), ringY = top + 9
        disc(ringX, ringY, 7, linear(ringX, ringY - 7, 0, 14, brass))
        disc(ringX, ringY, 4.6, '#111b2c')
        for (const y of [2, 11, 20]) {
          smd(side * 39, y, y === 2 ? '#292633' : '#d2aa72')
          smd(side * 27, y)
        }
      }
      for (let i = -2; i <= 2; i++) {
        rect(-15, 10 + i * 4, 30, 2.3, .3, '#cad6de')
        rect(i * 4 - 1, -3, 2.3, 28, .3, '#cad6de')
      }
      rect(-11, 0, 22, 22, 2, linear(-10, 0, 20, 22, graphite), '#101018')
      disc(-7, 4, 1.2, '#c7cdda')
      label('98357', 0, 12, 5, 17, '#c1c5ce')
      break
    }
    case 'inmp441': {
      disc(0, 1, 48, '#171633')
      disc(0, 0, 47, linear(-34, -39, 55, 79, ['#806bc2', '#583f96', '#302358']), '#bea3ec')
      disc(0, 0, 44, '#0000', '#a590d4')
      for (const p of pins) {
        const side = p.direction.x
        const x = side * 37
        line('#c2a6eb70', 1.2, x, p.y, x * .56, p.y, side * 11, p.y / 2)
        rect(side < 0 ? p.x : x, p.y - 2.3, 23, 4.6, .6, linear(x, p.y - 2, 0, 4, brass))
        disc(x, p.y, 5.5, linear(x, p.y - 5, 0, 10, brass), '#352050')
        disc(x, p.y, 3.1, '#13142e')
      }
      rect(-13, -10, 26, 21, 2, '#241f39')
      rect(-12, -11, 24, 20, 2, linear(-10, -11, 18, 22, steel), '#d5e2ef')
      disc(-6, -5, 1.2, '#546071')
      label('441', 1, 1, 5, 13, '#56626b')
      smd(0, 17, '#dba566')
      label('INMP441', 0, -29, 7, 36)
      label('I²S', 0, 31, 7, 20)
      break
    }
    case 'dht11':
      for (const x of [-15, 0, 15]) rect(x - 1.7, 8, 3.4, 15, 1, linear(x - 2, 8, 4, 0, steel))
      rect(-26, -49, 52, 66, 4, '#073962')
      rect(-26, -50, 52, 63, 4, linear(-26, -50, 45, 60, ['#84e4ff', '#2ba9e6', '#0f7cc3']), '#a6e6fb')
      for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) {
        const x = -21 + i * 11, y = -44 + j * 6
        rect(x, y, 9, 4, 1, linear(x, y, 0, 4, ['#043357', '#086cab']), '#93dbf7')
      }
      label('DHT11', 0, 5, 7, 40, '#075180')
      smd(-13, 30); smd(0, 30, '#c9a470'); lens(15, 30, 3, '#ed5638', '#711b22')
      break
    case 'hc-sr04':
      grille(-43, -4, 30); grille(43, -4, 30)
      rect(-8, -20, 16, 32, 8, linear(-8, 0, 16, 0, steel), '#363d43')
      label('T', -64, 31, 8, 10); label('R', 64, 31, 8, 10)
      label('HC-SR04', 0, -33, 7, 43)
      smd(0, 20)
      break
    case 'mq2':
      grille(0, -19, 33, true)
      label('MQ-2', 0, 28, 8, 26)
      smd(-26, 28); smd(26, 28, '#d6b583')
      break
    case 'motor':
      disc(0, -18, 24, linear(-21, -38, 44, 41, steel), '#566976')
      disc(0, -18, 17, '#526678', '#c0d6de')
      for (let i = 0; i < 3; i++) {
        c.save()
        c.translate(0, -18)
        c.rotate(i * Math.PI * 2 / 3)
        const blade = new Path2D('M-6 -3 C-17 -9 -35 -28 -21 -38 C-10 -46 18 -42 19 -33 C21 -23 10 -12 5 -4 Z')
        c.fillStyle = linear(-23, -38, 32, 26, ['#fffcad', '#ffde38', '#f8b812', '#cc7810'])
        c.fill(blade)
        c.strokeStyle = '#aa720e'; c.lineWidth = 1; c.stroke(blade)
        c.strokeStyle = '#fff3a8'; c.stroke(new Path2D('M-20 -35 Q-9 -43 13 -36'))
        c.restore()
      }
      disc(0, -18, 11, radial(0, -18, 11, ['#fff6a1', '#ffc229', '#cd7b00']), '#a57015')
      screw(0, -18, 4)
      break
    case 'sg90': {
      // Top view: narrow gearbox with an offset output spline. The horn
      // overhangs the case; only the mounting ears extend along its length.
      const shell = linear(-22, 0, 44, 0, ['#0a327c', '#227adc', '#1d60c6', '#0d439f', '#082961'])
      c.shadowColor = '#02163866'
      c.shadowBlur = 4 * ART_SCALE
      c.shadowOffsetY = 2 * ART_SCALE
      rect(-21, -60, 42, 104, 3, shell, '#092657')
      c.shadowColor = 'transparent'
      for (const y of [-54.5, 38.5]) {
        rect(-19, y - 4.5, 38, 9, 2, '#2f81dd', '#6ba7eb')
        disc(0, y, 4, '#09295f', '#88b7f1')
        disc(0, y, 2.7, '#09192c')
        for (const x of [-13, 13]) rect(x - 1, y - 4, 2, 8, .5, '#1753ad')
      }
      rect(-22, -49, 44, 82, 4, shell, '#07224d')
      rect(-20, -47, 40, 77, 3, linear(-20, -46, 32, 76, ['#459bfb', '#175cbf', '#0c378b']), '#669ee1')
      for (const x of [-16, 16]) for (const y of [-43, 26]) screw(x, y, 2.1)
      for (const y of [10, 14, 18]) line('#113884', 1.2, -17, y, 17, y)
      disc(0, -10, 11, '#1959ac', '#60a1fb')
      disc(0, -28, 19, shell, '#75baff')
      disc(0, -28, 15, '#0a367d', '#092960')
      disc(0, -28, 12, '#498ce3', '#729ed1')
      label('SG90', 0, 5, 7, 29)
      c.shadowColor = '#02123680'
      c.shadowBlur = 2 * ART_SCALE
      c.shadowOffsetY = 2 * ART_SCALE
      const horn = new Path2D('M-36 -33 L-6 -36 H6 L36 -33 A5 5 0 0 1 36 -23 L6 -20 H-6 L-36 -23 A5 5 0 0 1 -36 -33 Z')
      c.fillStyle = linear(0, -36, 0, 16, ['#fff', '#eef2f4', '#b6c3d2'])
      c.fill(horn)
      c.shadowColor = 'transparent'
      for (const side of [-1, 1]) for (let i = 0; i < 5; i++) disc(side * (14 + i * 5.5), -28, 1.55, '#364765', '#fff')
      disc(0, -28, 10, '#f5f6ef', '#a6b0ba')
      screw(0, -28, 5)
      for (const [i, color] of ['#6a3729', '#eb4434', '#ff9c22'].entries()) {
        const x = (i - 1) * 18
        line('#312527', 5, x / 3, 32, x / 3, 40, x, 48, x, 54)
        line(color, 3.5, x / 3, 32, x / 3, 40, x, 48, x, 54)
      }
      rect(-27, 46, 54, 15, 2, linear(0, 46, 0, 15, graphite), '#101925')
      break
    }
    case 'traffic-light':
      rect(-26, -75, 52, 131, 12, linear(-26, -75, 52, 0, graphite), '#6c8685')
      for (const [i, [color, shade]] of [['#ff413b', '#8f0f1d'], ['#ffcb22', '#bc6309'], ['#4cdb80', '#036540']].entries()) {
        const y = -51 + i * 41
        disc(0, y, 18, '#111b21', '#50605e')
        lens(0, y, 14, color!, shade!)
      }
      break
    case 'relay':
      for (const x of [-18, 0, 18]) {
        rect(x - 8.5, -49, 17, 24, 2, linear(x, -49, 0, 24, ['#6bcab5', '#247765']), '#113f3d')
        screw(x, -38, 6)
      }
      rect(-26, -21, 52, 56, 3, linear(-25, -21, 40, 52, ['#379be2', '#116bb5', '#0b498d']), '#76bdea')
      label('RELAY', 0, -7, 8, 35)
      line('#d0eef9', 1, -17, 18, -12, 18, -2, 10)
      for (const x of [-12, 1, 12]) disc(x, x === 1 ? 10 : 18, 1.5, '#145999', '#e7f9ff')
      smd(-13, 42); lens(13, 42, 2.8, '#ff594b', '#8a2929')
      break
    case 'potentiometer':
      disc(0, -7, 37, linear(-34, -41, 65, 70, steel), '#0e312d')
      disc(0, -7, 32, '#111922')
      for (let i = 0; i < 40; i++) {
        const a = i * Math.PI / 20, x = Math.cos(a), y = Math.sin(a)
        line('#6d7781', 1.6, 27 * x, 27 * y - 7, 31 * x, 31 * y - 7)
      }
      disc(0, -7, 26, radial(0, -7, 26, graphite), '#77828b')
      line('#fff0d3', 3, 0, -15, 0, -31)
      label('−', -29, 28, 10, 10); label('+', 29, 28, 10, 10)
      break
    case 'hc-sr501':
      disc(0, -7, 38, radial(0, -7, 38, ['white', '#e3edee', '#9db3b6']), '#68838c')
      for (let r = 6; r < 38; r += 6) disc(0, -7, r, '#0000', '#ffffff98')
      break
    case 'buzzer':
      disc(0, 0, 37, radial(0, 0, 37, graphite), '#060810')
      disc(0, -3, 32, '#0000', '#616975')
      disc(0, -3, 8, '#05090d', '#707780')
      label('+', -21, -3, 15, 15)
      break
    default: {
      // The small comparator boards share a trimmer and an eight-lead package.
      const y = bottom - 29
      for (const x of [-18, -13, -8, -3]) rect(x - 1.3, y - 9, 2.6, 18, .5, linear(x, y - 9, 0, 18, steel))
      rect(-23, y - 6, 25, 12, 1, linear(-23, y - 6, 22, 12, graphite), '#060e17')
      disc(-20, y + 3, 1, '#c5ced2')
      label('393', -10, y, 5, 14, '#c5cfda')
      smd(14, y - 4); smd(14, y + 4, '#c59762')
      rect(2, y - 35, 21, 21, 2, linear(2, y - 35, 21, 21, ['#54bfff', '#076bcc']), '#7db9e0')
      screw(12.5, y - 24.5, 6.8)
      lens(-17, y - 21, 3, '#f55a3c', '#831f20')
      smd(-7, y - 21)
      if (kind === 'sound') {
        disc(0, top + 24, 20, linear(-20, top, 28, 42, steel), '#384656')
        disc(0, top + 24, 16, radial(0, top + 24, 16, graphite))
        disc(0, top + 24, 4, '#080d12', '#798189')
      } else if (kind === 'light') {
        disc(0, top - 7, 16, radial(0, top - 7, 16, ['#ffedbb', '#dfa960']), '#8e5029')
        line('#9d4925', 2.4, -8, top - 16, 8, top - 16, 8, top - 10, -10, top - 10, -10, top - 4, 9, top - 4, 9, top + 2, -7, top + 2)
      } else if (kind === 'vibration') {
        rect(-25, -bottom + 1, 50, 23, 10, linear(0, -bottom, 0, 24, ['#093b82', '#56bfff', '#1875bd', '#133569']), '#184868')
        for (const x of [-17, 14]) rect(x, -bottom + 2, 3, 21, 1, linear(0, -bottom, 0, 24, steel))
      } else {
        for (const x of kind === 'obstacle' ? [-15, 15] : [0]) {
          for (const dx of [-4, 4]) rect(x + dx - 1.4, -bottom + 10, 2.8, top + bottom - 3, 0, linear(x + dx - 2, 0, 4, 0, steel))
          if (kind === 'obstacle') {
            rect(x - 10, -bottom, 20, 30, 9, linear(x - 10, 0, 20, 0, x < 0 ? ['#597e97', '#efffff', '#92c4da', '#4c7a93'] : ['#0b1427', '#43516a', '#070d19']), '#526577')
            rect(x - 11, -bottom + 24, 22, 5, 1, '#364d63')
          } else disc(x, -bottom + 10, 10, radial(x, -bottom + 10, 10, ['#8394a1', '#252b35', '#0b0d15']))
        }
      }
    }
  }
  model.pins.forEach((name, i) => {
    const p = pins[i]!
    if (kind === 'speaker-3070') {
      label(name, w / 2 - 7, p.y, 9, 10)
      return
    }
    if (p.direction.x) {
      label(name, p.direction.x * 22, p.y, 6.5, 15)
      return
    }
    if (kind === 'max98357a' && p.direction.y < 0) {
      label(name, p.x, top + 7, 7, 22)
      return
    }
    const y = motor ? 41 : buzzer ? p.y + 7 : p.direction.y < 0 ? top + 8 : servo ? 53 : bottom - 9
    if (motor || buzzer) rect(p.x - 8, y - 5, 16, 10, 2, '#22313e')
    label(name, p.x, y, 7, Math.min(kind === 'max98357a' ? 13 : 16, w - 2 * Math.abs(p.x) - 4))
  })
  artwork.set(kind, canvas)
  return canvas
}
