import { useRef, useState } from 'react'
import type { BoardId } from '@/domain/types'
import {
  ChevronDown, Cpu, PanelsTopLeft, RectangleHorizontal, Cloud, FilePlus2, FolderOpen, Moon, Pause, Play,
  RotateCcw, Save, Sun,
} from 'lucide-react'
import logoUrl from '../../imgs/logo.svg'
import { useWorkbenchStore } from '@/store/useWorkbenchStore'

interface Props {
  onNew: (boardId: BoardId) => void
  onOpen: () => void
  onSave: () => void
  onSaveAs: () => void
  saving: boolean
  theme: 'dark' | 'light'
  onToggleTheme: () => void
}

const templates = [
  { id: 'dual-830-trimmed-v1', label: 'CYCORE实验板', Icon: PanelsTopLeft },
  { id: 'single-830-v1', label: '普通实验板', Icon: RectangleHorizontal },
  { id: 'esp32-s3-v1', label: '嵌入式芯片', Icon: Cpu },
] as const

function NewProjectMenu({ onNew }: Pick<Props, 'onNew'>) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  return <div className="new-project" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }} onKeyDown={event => {
    if (open && event.key === 'Escape') {
      event.stopPropagation()
      close()
    }
  }}>
    <button ref={trigger} type="button" className="icon-button" title="新建" aria-label="新建"
      aria-expanded={open} aria-controls={open ? 'new-project-options' : undefined}
      onClick={event => { event.currentTarget.focus(); setOpen(!open) }}>
      <FilePlus2 size={17} /><ChevronDown size={12} />
    </button>
    {open && <div className="new-project-options" id="new-project-options" role="group" aria-label="新建项目">
      <strong>新建项目</strong>
      {templates.map(({ id, label, Icon }) => (
        <button key={id} type="button" aria-label={label} onMouseDown={event => event.preventDefault()}
          onClick={() => { close(); onNew(id) }}>
          <Icon size={21} strokeWidth={1.6} />
          <span>{label}</span>
        </button>
      ))}
    </div>}
  </div>
}

export function Toolbar({ onNew, onOpen, onSave, onSaveAs, saving, theme, onToggleTheme }: Props) {
  const document = useWorkbenchStore((state) => state.document)
  const projectId = useWorkbenchStore((state) => state.projectId)
  const dirty = useWorkbenchStore((state) => state.dirty)
  const running = useWorkbenchStore((state) => state.running)
  const toggleRunning = useWorkbenchStore((state) => state.toggleRunning)
  const status = useWorkbenchStore((state) => state.simulationStatus)

  return (
    <header className="toolbar">
      <div className="brand-block">
        <img className="brand-logo" src={logoUrl} alt="CyCore logo" />
        <div>
          <div className="brand-name">CYCORE <em>BREADBOARD</em></div>
          <div className="brand-subtitle">INTERACTIVE CIRCUIT LAB</div>
        </div>
      </div>

      <div className="project-title-wrap">
        <span className={`save-dot ${dirty ? 'is-dirty' : ''}`} />
        <div>
          <strong>{document.projectName}</strong>
          <small>{`${projectId ? `云端项目 #${projectId}` : '本地草稿'} · ${dirty ? '有未保存更改' : '已保存'}`}</small>
        </div>
        <ChevronDown size={15} />
      </div>

      <nav className="tool-actions" aria-label="项目操作">
        <div className="tool-cluster">
          <NewProjectMenu onNew={onNew} />
          <button type="button" className="icon-button" onClick={onOpen} title="打开云端项目"><FolderOpen size={17} /></button>
          <button type="button" className="icon-button" onClick={onSave} disabled={saving} title="保存到云端"><Save size={17} /></button>
          <button type="button" className="text-button" onClick={onSaveAs} disabled={saving} title="另存到云端">另存</button>
        </div>
        <button type="button" className={`run-button ${running ? 'is-running' : ''}`} onClick={toggleRunning}>
          {running ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
          {running ? '暂停仿真' : '运行仿真'}
        </button>
      </nav>

      <div className="toolbar-status">
        <div className={`engine-pill status-${status}`} title="CircuitJS 求解器状态">
          {status === 'running' || status === 'ready' ? <Cloud size={14} /> : <RotateCcw size={14} />}
          <span>{status === 'running' ? '实时求解' : status === 'ready' ? '求解器就绪' : status === 'paused' ? '已暂停' : status === 'offline' ? '求解器离线' : status === 'error' ? '电路异常' : '正在连接'}</span>
        </div>
        <button
          type="button"
          className="theme-button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
          aria-pressed={theme === 'dark'}
          title={theme === 'dark' ? '当前为深色模式，点击切换到浅色模式' : '当前为浅色模式，点击切换到深色模式'}
        >
          {theme === 'dark' ? <Moon size={22} fill="currentColor" /> : <Sun size={22} fill="currentColor" />}
        </button>
      </div>
    </header>
  )
}
