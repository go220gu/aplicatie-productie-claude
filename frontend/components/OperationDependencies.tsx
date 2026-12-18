"use client";
export { WorkflowBadge as DependencyBadge, WorkflowButtons as DependencySettingsButton } from '@/components/WorkflowControls';
import WorkflowEditor from '@/components/WorkflowEditor';
export function DependencyDialog({orderId,onClose}:{orderId:string;operationKey:string;onClose:()=>void}) { return <WorkflowEditor target={orderId} onClose={onClose}/>; }
