import {
  MAINTENANCE_PRIORITY_LABELS,
  MAINTENANCE_STATUS_LABELS,
  type MaintenancePriority,
  type MaintenanceStatus,
  ASSET_STATUS_LABELS,
  type AssetStatus,
  PROJECT_STATUS_LABELS,
  type ProjectStatus,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  type TaskPriority,
  type TaskStatus,
  TIME_ENTRY_STATUS_LABELS,
  type TimeEntryStatus,
} from '@flowera/contracts';
import { Badge, type Tone } from '@flowera/ui';

const PROJECT_TONES: Record<ProjectStatus, Tone> = {
  planned: 'info',
  active: 'success',
  on_hold: 'warning',
  completed: 'neutral',
  cancelled: 'neutral',
};

const ASSET_TONES: Record<AssetStatus, Tone> = {
  planned: 'info',
  in_operation: 'success',
  out_of_service: 'warning',
  decommissioned: 'neutral',
};

const TIME_TONES: Record<TimeEntryStatus, Tone> = {
  draft: 'neutral',
  submitted: 'info',
  approved: 'success',
  rejected: 'danger',
};

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge tone={PROJECT_TONES[status]}>{PROJECT_STATUS_LABELS[status]}</Badge>;
}

export function TimeStatusBadge({ status }: { status: TimeEntryStatus }) {
  return <Badge tone={TIME_TONES[status]}>{TIME_ENTRY_STATUS_LABELS[status]}</Badge>;
}

export function AssetStatusBadge({ status }: { status: AssetStatus }) {
  return <Badge tone={ASSET_TONES[status]}>{ASSET_STATUS_LABELS[status]}</Badge>;
}

const MAINTENANCE_TONES: Record<MaintenanceStatus, Tone> = {
  open: 'neutral',
  planned: 'info',
  in_progress: 'warning',
  completed: 'success',
  cancelled: 'neutral',
};

const PRIORITY_TONES: Record<MaintenancePriority, Tone> = { low: 'neutral', normal: 'neutral', high: 'warning', urgent: 'danger' };

export function MaintenanceStatusBadge({ status }: { status: MaintenanceStatus }) {
  return <Badge tone={MAINTENANCE_TONES[status]}>{MAINTENANCE_STATUS_LABELS[status]}</Badge>;
}

export function PriorityBadge({ priority }: { priority: MaintenancePriority }) {
  return <Badge tone={PRIORITY_TONES[priority]}>{MAINTENANCE_PRIORITY_LABELS[priority]}</Badge>;
}

export function OverdueBadge() {
  return <Badge tone="danger">Überfällig</Badge>;
}

const TASK_TONES: Record<TaskStatus, Tone> = { open: 'neutral', in_progress: 'warning', done: 'success' };

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <Badge tone={TASK_TONES[status]}>{TASK_STATUS_LABELS[status]}</Badge>;
}

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  return <Badge tone={priority === 'high' ? 'warning' : 'neutral'}>{TASK_PRIORITY_LABELS[priority]}</Badge>;
}
