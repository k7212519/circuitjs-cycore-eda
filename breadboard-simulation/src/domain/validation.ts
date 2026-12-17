import { isSimulationComponent } from './simulation'
import { endpointKey } from './sensors'
import { boards, isLegacyCd4017Footprint, isRigidModule } from './board'
import { CD4017_PHYSICAL_PIN_NAMES, CD4017_REQUIRED_PHYSICAL_INDICES } from './cd4017'
import { CD4026_PHYSICAL_PIN_NAMES, CD4026_REQUIRED_PHYSICAL_INDICES } from './cd4026'
import type { BreadboardDocument, ValidationIssue } from './types'

class DisjointSet {
  private readonly parent = new Map<string, string>()

  add(value: string): void {
    if (!this.parent.has(value)) this.parent.set(value, value)
  }

  find(value: string): string {
    this.add(value)
    const parent = this.parent.get(value) as string
    if (parent === value) return value
    const root = this.find(parent)
    this.parent.set(value, root)
    return root
  }

  union(left: string, right: string): void {
    const leftRoot = this.find(left)
    const rightRoot = this.find(right)
    if (leftRoot !== rightRoot) this.parent.set(rightRoot, leftRoot)
  }
}

export interface Connectivity {
  rootForHole: Map<string, string>
  rootForNode: Map<string, string>
}

export function buildConnectivity(document: BreadboardDocument): Connectivity {
  const holeById = boards[document.boardId].byId
  const set = new DisjointSet()
  for (const hole of holeById.values()) set.add(hole.nodeId)

  for (const wire of document.wires) {
    const from = holeById.get(wire.from)
    const to = holeById.get(wire.to)
    if (from && to) set.union(from.nodeId, to.nodeId)
  }

  const rootForNode = new Map<string, string>()
  const rootForHole = new Map<string, string>()
  for (const hole of holeById.values()) {
    const root = set.find(hole.nodeId)
    rootForNode.set(hole.nodeId, root)
    rootForHole.set(hole.id, root)
  }
  return { rootForHole, rootForNode }
}

export function validateDocument(document: BreadboardDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const occupied = new Map<string, string>()

  const occupy = (holeId: string, targetId: string) => {
    const existing = occupied.get(holeId)
    if (existing && existing !== targetId) {
      issues.push({
        level: 'error',
        code: 'OCCUPIED_HOLE',
        message: '一个物理孔只能插入一根引脚。',
        targetId,
      })
    }
    occupied.set(holeId, targetId)
  }

  for (const component of document.components) {
    for (const pin of component.pins) occupy(pin, component.id)
  }
  for (const wire of document.wires) {
    occupy(wire.from, wire.id)
    occupy(wire.to, wire.id)
  }

  for (const wire of document.sensorWires ?? []) {
    occupy(endpointKey(wire.from), wire.id)
    occupy(endpointKey(wire.to), wire.id)
  }

  const connectivity = buildConnectivity(document)
  const attachmentCount = new Map<string, number>()
  for (const component of document.components) {
    if (!isSimulationComponent(component)) continue
    for (const pin of component.pins) {
      const root = connectivity.rootForHole.get(pin)
      if (root) attachmentCount.set(root, (attachmentCount.get(root) ?? 0) + 1)
    }
  }
  const suppliedRoots = new Set([
    'rail-top-positive', 'rail-bottom-positive', 'rail-top-negative', 'rail-bottom-negative',
  ].map((node) => connectivity.rootForNode.get(node)).filter((root): root is string => Boolean(root)))
  for (const component of document.components) {
    if (!isSimulationComponent(component)) continue
    const roots = component.pins.map((pin) => connectivity.rootForHole.get(pin)).filter(Boolean)
    if (!isRigidModule(component.kind) && new Set(roots).size !== roots.length) {
      issues.push({
        level: 'error',
        code: 'SAME_NODE',
        message: '元件的多个引脚落在同一电气节点，元件已被旁路。',
        targetId: component.id,
      })
    }
    if (component.pins.some((pin) => !boards[document.boardId].byId.has(pin))) {
      issues.push({
        level: 'warning',
        code: 'FLOATING_PIN',
        message: '元件存在未连接的引脚。',
        targetId: component.id,
      })
    }
    if (component.kind === 'cd4017') {
      if (isLegacyCd4017Footprint(component.pins)) {
        issues.push({
          level: 'warning',
          code: 'OCCUPIED_HOLE',
          message: 'CD4017 仍使用旧脚距；新脚距所需孔位被占用，请腾出相邻孔位或整体移动芯片后更新。',
          targetId: component.id,
        })
      }
      const missingPins = CD4017_REQUIRED_PHYSICAL_INDICES.filter((index) => {
        const root = connectivity.rootForHole.get(component.pins[index]!)
        // Tying several chip inputs together alone does not supply a logic level.
        const ownAttachments = component.pins.filter((pin) => connectivity.rootForHole.get(pin) === root).length
        return !root || (!suppliedRoots.has(root) && (attachmentCount.get(root) ?? 0) <= ownAttachments)
      })
      if (missingPins.length > 0) {
        issues.push({
          level: 'warning',
          code: 'FLOATING_PIN',
          message: `CD4017 请连接 ${missingPins.map((index) => `${index + 1} 脚 ${CD4017_PHYSICAL_PIN_NAMES[index]}`).join('、')}；INH 低电平允许计数，RESET 高电平复位。`,
          targetId: component.id,
        })
      }
    } else if (component.kind === 'cd4026') {
      const missingPins = CD4026_REQUIRED_PHYSICAL_INDICES.filter((index) => {
        const root = connectivity.rootForHole.get(component.pins[index]!)
        const ownAttachments = component.pins.filter((pin) => connectivity.rootForHole.get(pin) === root).length
        return !root || (!suppliedRoots.has(root) && (attachmentCount.get(root) ?? 0) <= ownAttachments)
      })
      if (missingPins.length > 0) {
        issues.push({
          level: 'warning',
          code: 'FLOATING_PIN',
          message: `CD4026 请连接 ${missingPins.map((index) => `${index + 1} 脚 ${CD4026_PHYSICAL_PIN_NAMES[index]}`).join('、')}；INH 低电平允许计数，DEI 高电平开启显示，RESET 复位。`,
          targetId: component.id,
        })
      }
    } else if (!isRigidModule(component.kind) && roots.some((root) => root && !suppliedRoots.has(root) && (attachmentCount.get(root) ?? 0) < 2)) {
      issues.push({
        level: 'warning',
        code: 'FLOATING_PIN',
        message: '元件存在悬空引脚，该节点尚未形成完整回路。',
        targetId: component.id,
      })
    }
  }

  const poweredRoots = ['rail-top-positive', 'rail-bottom-positive']
    .map((node) => connectivity.rootForNode.get(node))
  const groundRoots = new Set(['rail-top-negative', 'rail-bottom-negative']
    .map((node) => connectivity.rootForNode.get(node)))
  if (poweredRoots.some((root) => root && groundRoots.has(root))) {
    issues.push({
      level: 'error',
      code: 'SHORT_CIRCUIT',
      message: '检测到 +5V 与 GND 直接短接，仿真已暂停。',
    })
  }

  return issues
}

export function occupiedHoles(document: BreadboardDocument, ignoreId?: string): Set<string> {
  const result = new Set<string>()
  for (const component of document.components) {
    if (component.id !== ignoreId) component.pins.forEach((pin) => result.add(pin))
  }
  for (const wire of document.wires) {
    if (wire.id !== ignoreId) {
      result.add(wire.from)
      result.add(wire.to)
    }
  }
  for (const wire of document.sensorWires ?? []) {
    if (wire.id !== ignoreId) for (const endpoint of [wire.from, wire.to]) result.add(endpointKey(endpoint))
  }
  return result
}
