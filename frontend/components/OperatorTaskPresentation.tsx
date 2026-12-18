"use client";

import { useId, useState, type ReactNode } from 'react';

export function OperatorTaskShell({ completed, disabled, className, taskId, children }: {
  completed: boolean; disabled: boolean; className: string; taskId: string;
  children: (expanded: boolean, toggle: ReactNode) => ReactNode;
}) {
  const [state, setState] = useState({ completed, expanded: false });
  if (state.completed !== completed) setState({ completed, expanded: false });
  const expanded = !completed || state.completed === completed && state.expanded;
  return <fieldset data-operator-task={taskId} disabled={disabled} className={className}>
    {children(expanded, completed && <button type="button" aria-expanded={expanded} onClick={() => setState({ completed, expanded: !expanded })} className="mt-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">
      {expanded ? 'Restrânge lucrarea' : 'Vezi detaliile lucrării'}
    </button>)}
  </fieldset>;
}

export function OperatorTaskText({ text, className = '', textRole = 'operatorDescription' }: { text: string; className?: string; textRole?: 'operatorDescription' | 'operatorInstructions' }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const long = text.length > 140 || text.split('\n').length > 3;
  return <div className={className}>
    <p data-ui-type={textRole} id={id} className={`whitespace-pre-wrap break-words ${long && !expanded ? 'line-clamp-3' : ''}`}>{text}</p>
    {long && <button type="button" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(value => !value)} className="mt-1 rounded px-1 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
      {expanded ? 'Restrânge textul' : 'Vezi mai mult'}
    </button>}
  </div>;
}
