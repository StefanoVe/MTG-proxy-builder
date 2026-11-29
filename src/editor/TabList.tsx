import { useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { Icon } from './Icon.js';
import type { IconName } from './Icon.js';

export type TabItem<T extends string> = { id: T; label: string; icon?: IconName; count?: number; visual?: ReactNode;
  /** Set when the tab holds changes; the text names them for assistive technology. */
  changed?: string };

/** Tabs with arrow, Home and End keys; the selected tab is the only one in the tab order. */
export function TabList<T extends string>({ label, items, value, disabled, onChange, className, vertical = false, idPrefix, controls }: {
  label: string; items: TabItem<T>[]; value: T; disabled?: boolean; onChange: (id: T) => void; className?: string;
  vertical?: boolean; idPrefix?: string; controls?: string;
}) {
  const buttons = useRef(new Map<T, HTMLButtonElement>());
  const selectedIndex = items.findIndex(item => item.id === value);
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const steps: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    const step = steps[event.key];
    let index: number | undefined;
    if (step) index = (selectedIndex + step + items.length) % items.length;
    else if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = items.length - 1;
    if (index === undefined) return;
    event.preventDefault();
    const next = items[index];
    buttons.current.get(next.id)?.focus();
    if (next.id !== value) onChange(next.id);
  }
  return <div role="tablist" aria-label={label} aria-orientation={vertical ? 'vertical' : 'horizontal'} className={className} onKeyDown={keyDown}>
    {items.map((item, index) => {
      const selected = item.id === value;
      const focusable = selected || (selectedIndex < 0 && index === 0);
      return <button key={item.id} type="button" role="tab" disabled={disabled} id={idPrefix && `${idPrefix}-${item.id}`}
        aria-controls={controls} ref={node => { if (node) buttons.current.set(item.id, node); else buttons.current.delete(item.id); }}
        aria-selected={selected} tabIndex={focusable ? 0 : -1} onClick={() => onChange(item.id)}>
        {item.visual}
        {item.icon && <Icon name={item.icon} size={16} />}
        <span className="editor-tab-label">{item.label}</span>
        {!!item.count && <span className="editor-tab-count">{item.count}</span>}
        {!!item.changed && <span className="editor-tab-dot" role="img" aria-label={item.changed} title={item.changed} />}
      </button>;
    })}
  </div>;
}
