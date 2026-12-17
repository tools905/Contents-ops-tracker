export const PIPELINE = [
  'Idea',
  'Script',
  'Shoot',
  'Production',
  'Upload',
  'Post-Upload',
] as const;
export type Stage = (typeof PIPELINE)[number];
export type AppRole =
  | 'Owner'
  | 'Admin'
  | 'Content Producer'
  | 'Content Approver'
  | 'Monitoring'
  | 'Read-only Stakeholder';
export type StageStatus =
  | 'In progress'
  | 'Pending approval'
  | 'Changes requested'
  | 'Approved';
export type ContentPillar = 'Knowledge' | 'Promotional' | 'AAFM India Insider';
export type WorkflowRoute =
  | 'Full production'
  | 'Design route'
  | 'Ad hoc fast track';

export const STAGE_STEPS: Record<Stage, readonly string[]> = {
  Idea: ['Topic research', 'HOD input', 'Calendar slot'],
  Script: ['Drafting', 'Subject-matter validation', 'Financial compliance'],
  Shoot: ['Shoot brief', 'Recording'],
  Production: [
    'Ad hoc publish check',
    'Edit or design',
    'Harshit quality check',
    'Chahal final approval',
  ],
  Upload: ['Platform scheduling', 'Publishing'],
  'Post-Upload': [
    'Publish confirmation',
    'Live link captured',
    'Learning note',
  ],
};

export const ROUTE_STAGES: Record<WorkflowRoute, readonly Stage[]> = {
  'Full production': PIPELINE,
  'Design route': ['Idea', 'Production', 'Upload', 'Post-Upload'],
  'Ad hoc fast track': ['Production', 'Upload', 'Post-Upload'],
};

export function nextRouteStage(
  item: Pick<ContentItem, 'stage' | 'workflowRoute'>,
) {
  const route = ROUTE_STAGES[item.workflowRoute];
  const index = route.indexOf(item.stage);
  return index >= 0 ? route[index + 1] : undefined;
}

export const PLATFORM_CONTENT_TYPES: Record<string, readonly string[]> = {
  Instagram: ['Reel', 'Post', 'Carousel'],
  YouTube: ['Short', 'Video'],
  LinkedIn: ['Post', 'Carousel'],
  Facebook: ['Post', 'Carousel'],
  X: ['Post'],
  'Multi-platform': ['Post', 'Carousel'],
};

export type Person = {
  id: string;
  name: string;
  email: string;
  initials: string;
  roles: AppRole[];
  isActive?: boolean;
  hasLogin?: boolean;
  responsibility?: string;
  accessStatus?:
    | 'preconfigured'
    | 'pending'
    | 'active'
    | 'paused'
    | 'rejected'
    | 'deleted';
  phone?: string;
};
export type RaciAssignment = {
  responsible: Person[];
  accountable: Person[];
  consulted: Person[];
  informed: Person[];
};
export type ItemLink = { label: string; kind: string; url: string };
export type HistoryEvent = {
  action: string;
  actor: string;
  at: string;
  occurredAt?: string;
  fromStage?: Stage;
  toStage?: Stage;
  note?: string;
  flagged?: boolean;
};
export type Comment = {
  id: string;
  author: string;
  initials: string;
  body: string;
  at: string;
  parentId?: string;
  stage: Stage;
  kind: 'Update' | 'Feedback' | 'Decision';
  resolved: boolean;
  resolvedAt?: string;
  resolvedBy?: string;
};
export type MetricEntry = {
  id: string;
  platform: string;
  contentUrl?: string;
  views: number;
  reach: number;
  impressions: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  watchTimeMinutes: number;
  followerChange: number;
  notes?: string;
  source: 'Manual' | 'Zoho Social' | 'Zoho Analytics';
  recordedOn: string;
};
export type ContentItem = {
  id: string;
  title: string;
  contentType: string;
  platform: string;
  pillar: ContentPillar;
  workflowRoute: WorkflowRoute;
  sourceLabel?: string;
  workflowStep: string;
  stage: Stage;
  status: StageStatus;
  dueAt?: string;
  reminderHours: number;
  lifecycle: 'Active' | 'Closed' | 'Archived';
  responsible: Person[];
  accountable: Person[];
  consulted: Person[];
  informed: Person[];
  raci: Record<Stage, RaciAssignment>;
  secondLens:
    | 'Not needed'
    | 'Awaiting review'
    | 'Approved'
    | 'Changes requested'
    | 'Overridden';
  links: ItemLink[];
  history: HistoryEvent[];
  comments: Comment[];
  metrics: MetricEntry[];
  publishedAt?: string;
  archivedAt?: string;
  archivedBy?: Person;
  createdAt?: string;
  updatedAt?: string;
};

export type CalendarImportBatch = {
  id: string;
  sourceName: string;
  importedBy: Person;
  importedAt: string;
  rowCount: number;
  importedCount: number;
  skippedCount: number;
  windowStart?: string;
  windowEnd?: string;
};

export type CadenceFrequency = 'Weekly' | 'Monthly';
export type OperatingCadence = {
  id: string;
  name: string;
  purpose: string;
  frequency: CadenceFrequency;
  weekday?: number;
  dayOfMonth?: number;
  time: string;
  timezone: 'Asia/Kolkata';
  owner: Person;
  participants: Person[];
  stage?: Stage;
  deliverable: string;
  reminderHours: number;
  active: boolean;
};

export type CadenceRun = {
  cadenceId: string;
  scheduledFor: string;
  status: 'Upcoming' | 'Complete' | 'Skipped';
  completedAt?: string;
  completedBy?: Person;
  notes?: string;
};

export type DepartmentRequest = {
  id: string;
  department: string;
  requester: string;
  request: string;
  priority: 'Normal' | 'Urgent';
  neededBy: string;
  status: 'New' | 'Accepted' | 'Scheduled';
};
