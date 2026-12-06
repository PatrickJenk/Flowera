import {
  ASSET_STATUS_LABELS,
  type AssetStatus,
  PROJECT_STATUS_LABELS,
  type ProjectStatus,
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
