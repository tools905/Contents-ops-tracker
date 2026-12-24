'use client';

import Image from 'next/image';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  Archive,
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleGauge,
  CircleHelp,
  Clock3,
  ExternalLink,
  Eye,
  FileDown,
  FileCheck2,
  FileText,
  FileUp,
  GripVertical,
  LayoutDashboard,
  Link2,
  LogOut,
  MessageSquareText,
  Monitor,
  Moon,
  Plus,
  Phone,
  RotateCcw,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  UploadCloud,
  Users2,
  X,
  Zap,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import { Progress } from '@/components/ui/progress';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  demoCadenceRuns,
  demoCadences,
  demoItems,
  demoPeople,
  demoRequests,
  defaultRaci,
} from '@/lib/demo-data';
import {
  LINK_REQUIRED_STEPS,
  PIPELINE,
  PLATFORM_CONTENT_TYPES,
  STAGE_STEPS,
  contentTypeLabel,
  formatLabel,
  itemTargets,
  missingPostLinks,
  uncheckedPosts,
  nextRouteStage,
  platformLabel,
  publishedPost,
  type AppRole,
  type CalendarImportBatch,
  type CadenceFrequency,
  type CadenceRun,
  type Comment,
  type ContentItem,
  type ContentPillar,
  type DepartmentRequest,
  type MetricEntry,
  type OperatingCadence,
  type Person,
  type PlatformTarget,
  type RaciAssignment,
  type Stage,
  type WorkflowRoute,
} from '@/lib/content-types';
import { makeSupabaseClient, type SupabaseConfig } from '@/lib/supabase-client';
import {
  loadAccessState,
  loadLiveSnapshot,
  type AccessState,
} from '@/lib/supabase-data';
import {
  CALENDAR_IMPORT_ROW_LIMIT,
  EXCEL_IMPORT_LIMIT_BYTES,
  PDF_IMPORT_LIMIT_BYTES,
  exportTrackerWorkbook,
  parseCalendarFile,
  type CalendarImportRow,
} from '@/lib/tracker-excel';

type View =
  | 'today'
  | 'pipeline'
  | 'calendar'
  | 'requests'
  | 'people'
  | 'settings';
type MoveIntent = { item: ContentItem; toStage: Stage };
type MetricDraft = Omit<MetricEntry, 'id' | 'source'>;
type InviteDraft = {
  profileId?: string;
  email: string;
  fullName: string;
  roles: Exclude<AppRole, 'Owner'>[];
};
type CadenceDraft = {
  id?: string;
  name: string;
  purpose: string;
  frequency: CadenceFrequency;
  weekday?: number;
  dayOfMonth?: number;
  time: string;
  ownerId: string;
  participantIds: string[];
  stage?: Stage;
  deliverable: string;
  reminderHours: number;
  active: boolean;
};
const ROLE_PERSON: Record<AppRole, string> = {
  Owner: 'p1',
  Admin: 'p2',
  'Content Producer': 'p4',
  'Content Approver': 'p8',
  Monitoring: 'p3',
  'Read-only Stakeholder': 'p9',
};
const stageToDb: Record<Stage, string> = {
  Idea: 'idea',
  Script: 'script',
  Shoot: 'shoot',
  Production: 'production',
  Upload: 'upload',
  'Post-Upload': 'post_upload_metrics',
};
const roleToDb: Record<Exclude<AppRole, 'Owner'>, string> = {
  Admin: 'admin',
  'Content Producer': 'content_producer',
  'Content Approver': 'content_approver',
  Monitoring: 'monitoring',
  'Read-only Stakeholder': 'read_only_stakeholder',
};
const pillarToDb: Record<ContentPillar, string> = {
  Knowledge: 'knowledge',
  Promotional: 'promotional',
  'AAFM India Insider': 'aafm_india_insider',
};

const nav: Array<{ view: View; label: string; icon: typeof LayoutDashboard }> =
  [
    { view: 'today', label: 'Today', icon: LayoutDashboard },
    { view: 'pipeline', label: 'Content pipeline', icon: FileText },
    { view: 'calendar', label: 'Calendar', icon: CalendarDays },
    { view: 'requests', label: 'Content requests', icon: MessageSquareText },
    { view: 'people', label: 'People & access', icon: Users2 },
    { view: 'settings', label: 'Settings', icon: Settings2 },
  ];

export default function ContentOpsApp({
  supabaseConfig,
}: {
  supabaseConfig?: SupabaseConfig;
}) {
  const demoMode = !supabaseConfig;
  const client = useMemo(
    () => (supabaseConfig ? makeSupabaseClient(supabaseConfig) : null),
    [supabaseConfig],
  );
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(demoMode);
  const [activeProfile, setActiveProfile] = useState(demoMode);
  const [accessState, setAccessState] = useState<AccessState>();
  const [people, setPeople] = useState<Person[]>(demoPeople);
  const [items, setItems] = useState<ContentItem[]>(demoItems);
  const [requests, setRequests] = useState<DepartmentRequest[]>(demoRequests);
  const [cadences, setCadences] = useState<OperatingCadence[]>(demoCadences);
  const [cadenceRuns, setCadenceRuns] = useState<CadenceRun[]>(demoCadenceRuns);
  const [raciDefaults, setRaciDefaults] =
    useState<Record<Stage, RaciAssignment>>(defaultRaci);
  const [importBatches, setImportBatches] = useState<CalendarImportBatch[]>([]);
  const [defaultReminderHours, setDefaultReminderHours] = useState(24);
  const [currentUser, setCurrentUser] = useState<Person>(demoPeople[0]);
  const [currentRole, setCurrentRole] = useState<AppRole>('Owner');
  const [previewRole, setPreviewRole] = useState<Exclude<
    AppRole,
    'Owner'
  > | null>(null);
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState(false);
  const [view, setView] = useState<View>('today');
  const [selectedId, setSelectedId] = useState<string>();
  const [createOpen, setCreateOpen] = useState(false);
  const [inviteTarget, setInviteTarget] = useState<Person | 'new'>();
  const [importRows, setImportRows] = useState<CalendarImportRow[]>();
  const [raciStageIntent, setRaciStageIntent] = useState<Stage>();
  const [cadenceEditor, setCadenceEditor] = useState<
    OperatingCadence | 'new'
  >();
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('system');
  const [overrideItem, setOverrideItem] = useState<ContentItem>();
  const [moveIntent, setMoveIntent] = useState<MoveIntent>();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveConfirmItem, setArchiveConfirmItem] = useState<ContentItem>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const reloadLive = useCallback(
    async (supabase: SupabaseClient, user: User) => {
      const access = await loadAccessState(supabase, user);
      setAccessState(access);
      setActiveProfile(access.isActive && access.status === 'active');
      if (!access.isActive || access.status !== 'active') return;
      const snapshot = await loadLiveSnapshot(supabase, user);
      setPeople(snapshot.people);
      setItems(snapshot.items);
      setRequests(snapshot.requests);
      setCadences(snapshot.cadences);
      setCadenceRuns(snapshot.cadenceRuns);
      setRaciDefaults(snapshot.raciDefaults);
      setImportBatches(snapshot.importBatches);
      setDefaultReminderHours(snapshot.defaultReminderHours);
      setCurrentUser(snapshot.currentUser);
      setActiveProfile(snapshot.currentUserActive);
      if (snapshot.currentUser.roles.length)
        setCurrentRole(snapshot.currentUser.roles[0]);
    },
    [],
  );

  useEffect(() => {
    const action = authActionFromLocation();
    // URL is only readable on the client; set after mount to avoid a hydration mismatch.
    if (action === 'invite' || action === 'recovery')
      // oxlint-disable-next-line react/react-compiler
      setNeedsPasswordSetup(true);
  }, []);

  useEffect(() => {
    const stored = window.localStorage.getItem('aafm-theme');
    // localStorage is client-only; set after mount to avoid a hydration mismatch.
    if (stored === 'light' || stored === 'dark' || stored === 'system')
      // oxlint-disable-next-line react/react-compiler
      setTheme(stored);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    };
    applyTheme();
    window.localStorage.setItem('aafm-theme', theme);
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [theme]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [view]);

  useEffect(() => {
    if (!client) return;
    let active = true;
    void client.auth
      .getUser()
      .then(async ({ data }) => {
        if (!active) return;
        setAuthUser(data.user ?? null);
        if (data.user)
          await reloadLive(client, data.user).catch((error) =>
            setNotice(error.message),
          );
        setAuthReady(true);
      })
      .catch((error: Error) => {
        setNotice(error.message);
        setAuthReady(true);
      });
    const { data } = client.auth.onAuthStateChange((event, session) => {
      const user = session?.user ?? null;
      const action = authActionFromLocation();
      if (
        event === 'PASSWORD_RECOVERY' ||
        action === 'invite' ||
        action === 'recovery'
      )
        setNeedsPasswordSetup(true);
      setAuthUser(user);
      if (user)
        void reloadLive(client, user).catch((error) =>
          setNotice(error.message),
        );
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [client, reloadLive]);

  useEffect(() => {
    if (!demoMode && authReady && !authUser) window.location.replace('/login');
  }, [authReady, authUser, demoMode]);

  const isOwner = currentUser.roles.includes('Owner');
  const isPrimaryAccessOwner =
    isOwner && currentUser.email.toLowerCase() === 'aditi@buildablelabs.com';
  const isRolePreview = !demoMode && isOwner && Boolean(previewRole);
  const rolePerson = demoMode
    ? (people.find((person) => person.id === ROLE_PERSON[currentRole]) ??
      currentUser)
    : previewRole
      ? (people.find((person) => person.roles.includes(previewRole)) ??
        currentUser)
      : currentUser;
  const effectiveRoles = useMemo(
    () =>
      demoMode
        ? [currentRole]
        : previewRole
          ? [previewRole]
          : currentUser.roles,
    [demoMode, currentRole, currentUser.roles, previewRole],
  );
  const selected = items.find((item) => item.id === selectedId);
  const visibleItems = useMemo(
    () => filterForRoles(items, effectiveRoles, rolePerson),
    [items, effectiveRoles, rolePerson],
  );
  const myActions = useMemo(
    () => getMyActions(visibleItems, effectiveRoles, rolePerson),
    [visibleItems, effectiveRoles, rolePerson],
  );
  const canManageAdmins =
    isPrimaryAccessOwner && effectiveRoles.includes('Owner');
  const canManageAccess = hasAnyRole(effectiveRoles, ['Owner', 'Admin']);
  const canManageRaci = hasAnyRole(effectiveRoles, ['Owner', 'Admin']);
  const canInvitePeople = hasAnyRole(effectiveRoles, ['Owner', 'Admin']);
  const canCreate = hasAnyRole(effectiveRoles, [
    'Owner',
    'Admin',
    'Content Producer',
  ]);
  const canManageOperations = hasAnyRole(effectiveRoles, ['Owner', 'Admin']);
  const archivedItems = useMemo(
    () => items.filter((item) => item.lifecycle === 'Archived'),
    [items],
  );
  const visibleCadences = useMemo(
    () =>
      canManageOperations || effectiveRoles.includes('Read-only Stakeholder')
        ? cadences
        : cadences.filter(
            (cadence) =>
              cadence.owner.id === rolePerson.id ||
              cadence.participants.some(
                (participant) => participant.id === rolePerson.id,
              ),
          ),
    [cadences, canManageOperations, effectiveRoles, rolePerson.id],
  );
  const visibleNav = nav
    .filter((entry) => entry.view !== 'people' || canInvitePeople)
    .filter(
      (entry) =>
        entry.view !== 'settings' ||
        hasAnyRole(effectiveRoles, ['Owner', 'Admin']),
    );
  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 4000);
  };

  const mutateLive = async (
    work: (supabase: SupabaseClient) => Promise<unknown>,
    success: string,
  ) => {
    if (isRolePreview) {
      showNotice('Role preview is read-only. Exit preview to make changes.');
      return false;
    }
    if (!client || !authUser) return false;
    setBusy(true);
    try {
      await work(client);
      await reloadLive(client, authUser);
      showNotice(success);
      return true;
    } catch (error) {
      showNotice(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submitStage = async (item: ContentItem) => {
    const missing = missingPostLinks(item);
    if (item.stage === 'Post-Upload' && missing.length)
      return showNotice(`Add the post link first: ${missing.join(', ')}`);
    const unchecked = uncheckedPosts(item);
    if (item.stage === 'Post-Upload' && unchecked.length)
      return showNotice(
        `Open the post and tick that it looks right first: ${unchecked.join(', ')}`,
      );
    if (!demoMode)
      return mutateLive(
        async (supabase) => {
          const { error } = await supabase.rpc('submit_current_stage', {
            p_item_id: item.id,
          });
          if (error) throw error;
        },
        item.stage === 'Upload'
          ? 'Moved to Post-Upload. Add the post link next.'
          : 'Sent for approval.',
      );
    if (item.stage === 'Upload') return advance(item);
    setItems((all) =>
      all.map((row) =>
        row.id === item.id
          ? {
              ...row,
              status: 'Pending approval',
              requestedBy: rolePerson,
              requestedAt: 'Just now',
              history: [
                ...row.history,
                {
                  action: `${row.stage} submitted for approval`,
                  actor: rolePerson.name,
                  at: 'Just now',
                },
              ],
            }
          : row,
      ),
    );
    showNotice('Sent for approval.');
  };

  const advance = async (item: ContentItem, reason?: string) => {
    if (!demoMode)
      return mutateLive(async (supabase) => {
        const { error } = await supabase.rpc('advance_content_item', {
          p_item_id: item.id,
          p_override_reason: reason || null,
          p_next_due_at: null,
        });
        if (error) throw error;
      }, 'Approval recorded and item advanced.');
    const nextStage = nextRouteStage(item);
    const last = !nextStage;
    setItems((all) =>
      all.map((row) =>
        row.id === item.id
          ? {
              ...row,
              stage: nextStage ?? row.stage,
              ...raciFor(row, nextStage ?? row.stage),
              workflowStep: last
                ? row.workflowStep
                : STAGE_STEPS[nextStage!][0],
              status: last ? 'Approved' : 'In progress',
              lifecycle: last ? 'Closed' : 'Active',
              dueAt: last
                ? undefined
                : new Date(Date.now() + 48 * 3600_000).toISOString(),
              requestedBy: undefined,
              requestedAt: undefined,
              history: [
                ...row.history,
                {
                  action: last
                    ? 'Item closed'
                    : reason
                      ? `Advanced by Owner override → ${nextStage}`
                      : row.stage === 'Upload'
                        ? `Posted → ${nextStage}`
                        : `${row.stage} approved → ${nextStage}`,
                  actor: rolePerson.name,
                  at: 'Just now',
                  note: reason,
                  flagged: Boolean(reason),
                },
              ],
            }
          : row,
      ),
    );
    setOverrideItem(undefined);
    showNotice(
      last
        ? 'Item closed.'
        : item.stage === 'Upload'
          ? 'Moved to Post-Upload. Add the post link next.'
          : 'Approval recorded and item advanced.',
    );
  };

  const approve = (item: ContentItem) => {
    if (isApprover(item, effectiveRoles, rolePerson)) void advance(item);
    else if (effectiveRoles.includes('Owner')) setOverrideItem(item);
  };

  const requestMove = (item: ContentItem, toStage: Stage) => {
    const next = nextRouteStage(item);
    if (next !== toStage)
      return showNotice(
        `This ${item.workflowRoute.toLowerCase()} moves next to ${next ?? 'closeout'}.`,
      );
    if (
      item.status === 'Pending approval' &&
      !canApproveItem(item, effectiveRoles, rolePerson)
    )
      return showNotice(
        `This can be approved by ${approverNames(item, people)}.`,
      );
    if (
      item.status !== 'Pending approval' &&
      !canSubmitItem(item, effectiveRoles, rolePerson)
    )
      return showNotice('You are not assigned to submit this stage.');
    setMoveIntent({ item, toStage });
  };

  const confirmMove = () => {
    if (!moveIntent) return;
    const item = moveIntent.item;
    setMoveIntent(undefined);
    if (item.status === 'Pending approval') approve(item);
    else void submitStage(item);
  };

  const manageAccess = async (
    person: Person,
    isActive: boolean,
    roles: AppRole[],
  ) => {
    const assignable = roles.filter(
      (role): role is Exclude<AppRole, 'Owner'> => role !== 'Owner',
    );
    if (demoMode) {
      setPeople((all) =>
        all.map((entry) =>
          entry.id === person.id
            ? {
                ...entry,
                isActive,
                roles: entry.roles.includes('Owner') ? ['Owner'] : assignable,
              }
            : entry,
        ),
      );
      return showNotice(`${person.name}'s access was updated in the demo.`);
    }
    return mutateLive(async (supabase) => {
      const { error } = await supabase.rpc('manage_user_access', {
        p_profile_id: person.id,
        p_is_active: isActive,
        p_roles: assignable.map((role) => roleToDb[role]),
      });
      if (error) throw error;
    }, `${person.name}'s access was updated.`);
  };

  const removeProfile = async (person: Person) => {
    if (demoMode) {
      setPeople((all) =>
        all.map((entry) =>
          entry.id === person.id
            ? {
                ...entry,
                isActive: false,
                accessStatus: 'rejected',
                roles: [],
              }
            : entry,
        ),
      );
      return showNotice(`${person.name} was removed from the tracker.`);
    }
    return mutateLive(async (supabase) => {
      const { error } = await supabase.rpc('remove_profile_from_workspace', {
        p_profile_id: person.id,
      });
      if (error) throw error;
    }, `${person.name} was removed from the tracker.`);
  };

  const deleteProfileFromList = async (person: Person) => {
    if (demoMode) {
      setPeople((all) =>
        all.map((entry) =>
          entry.id === person.id
            ? { ...entry, isActive: false, accessStatus: 'deleted', roles: [] }
            : entry,
        ),
      );
      return showNotice(
        `${person.name} was deleted from the list in the demo.`,
      );
    }
    return mutateLive(async (supabase) => {
      const { error } = await supabase.rpc('delete_profile_from_list', {
        p_profile_id: person.id,
      });
      if (error) throw error;
    }, `${person.name} was deleted from the list.`);
  };

  const toggleAkhilOwner = async (person: Person, enabled: boolean) => {
    const isAkhil = person.email.toLowerCase() === 'akhil@buildablelabs.com';
    if (!isAkhil || !isPrimaryAccessOwner)
      return showNotice('Only Aditi can change Akhil Owner access.');
    if (demoMode) {
      setPeople((all) =>
        all.map((entry) =>
          entry.id === person.id
            ? {
                ...entry,
                roles: enabled
                  ? ['Owner', ...entry.roles.filter((role) => role !== 'Owner')]
                  : entry.roles.filter((role) => role !== 'Owner'),
              }
            : entry,
        ),
      );
      return showNotice(
        `Akhil's Owner access was ${enabled ? 'enabled' : 'removed'} in the demo.`,
      );
    }
    return mutateLive(
      async (supabase) => {
        const { error } = await supabase.rpc('set_akhil_owner', {
          p_enabled: enabled,
        });
        if (error) throw error;
      },
      `Akhil's Owner access was ${enabled ? 'enabled' : 'removed'}.`,
    );
  };

  const approveAccess = async (person: Person) => {
    if (demoMode) {
      setPeople((all) =>
        all.map((entry) =>
          entry.id === person.id
            ? { ...entry, isActive: true, accessStatus: 'active' }
            : entry,
        ),
      );
      return showNotice(`${person.name}'s access was approved in the demo.`);
    }
    return mutateLive(async (supabase) => {
      const { error } = await supabase.rpc('approve_profile_access', {
        p_profile_id: person.id,
      });
      if (error) throw error;
    }, `${person.name}'s access is now active.`);
  };

  const rejectAccess = async (person: Person) => {
    if (demoMode) {
      setPeople((all) =>
        all.map((entry) =>
          entry.id === person.id
            ? { ...entry, isActive: false, accessStatus: 'rejected' }
            : entry,
        ),
      );
      return showNotice(`${person.name}'s request was rejected in the demo.`);
    }
    return mutateLive(async (supabase) => {
      const { error } = await supabase.rpc('reject_profile_access', {
        p_profile_id: person.id,
      });
      if (error) throw error;
    }, `${person.name}'s access request was rejected.`);
  };

  const saveMyPhone = async (phone: string) => {
    if (demoMode) {
      setCurrentUser((person) => ({ ...person, phone: phone || undefined }));
      setPeople((all) =>
        all.map((person) =>
          person.id === currentUser.id
            ? { ...person, phone: phone || undefined }
            : person,
        ),
      );
      setContactOpen(false);
      return showNotice('Phone number saved in the demo.');
    }
    const saved = await mutateLive(
      async (supabase) => {
        const { error } = await supabase.rpc('save_my_phone', {
          p_phone: phone || null,
        });
        if (error) throw error;
      },
      phone ? 'Phone number saved.' : 'Phone number removed.',
    );
    if (saved) setContactOpen(false);
  };

  const inviteUser = async (draft: InviteDraft) => {
    if (demoMode) {
      const person: Person = {
        id: draft.profileId ?? crypto.randomUUID(),
        name: draft.fullName,
        email: draft.email,
        initials: draft.fullName
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase())
          .join(''),
        roles: draft.roles,
        isActive: true,
        hasLogin: true,
      };
      setPeople((all) =>
        draft.profileId
          ? all.map((entry) => (entry.id === draft.profileId ? person : entry))
          : [...all, person],
      );
      setInviteTarget(undefined);
      showNotice(`Demo invitation prepared for ${draft.email}.`);
      return undefined;
    }
    let failure: string | undefined;
    const saved = await mutateLive(async (supabase) => {
      const { error } = await supabase.functions.invoke('invite-user', {
        body: {
          email: draft.email,
          fullName: draft.fullName,
          profileId: draft.profileId,
          roles: draft.roles.map((role) => roleToDb[role]),
        },
      });
      if (error) {
        failure = await edgeFunctionError(error);
        throw new Error(failure);
      }
    }, `Invitation sent to ${draft.email}.`);
    if (saved) setInviteTarget(undefined);
    return saved ? undefined : (failure ?? 'The invitation could not be sent.');
  };

  const requestChanges = async (item: ContentItem, note: string) => {
    if (!note.trim()) return showNotice('Add a short change note first.');
    if (!demoMode)
      return mutateLive(async (supabase) => {
        const { error } = await supabase.rpc('request_stage_changes', {
          p_item_id: item.id,
          p_note: note,
        });
        if (error) throw error;
      }, 'Changes requested.');
    setItems((all) =>
      all.map((row) =>
        row.id === item.id
          ? {
              ...row,
              status: 'Changes requested',
              history: [
                ...row.history,
                {
                  action: `${row.stage} changes requested`,
                  actor: rolePerson.name,
                  at: 'Just now',
                  note,
                },
              ],
            }
          : row,
      ),
    );
    showNotice('Changes requested.');
  };

  const setWorkflowStep = async (item: ContentItem, step: string) => {
    if (!STAGE_STEPS[item.stage].includes(step)) return;
    const missing = missingPostLinks(item);
    if (LINK_REQUIRED_STEPS.includes(step) && missing.length)
      return showNotice(`Add the post link first: ${missing.join(', ')}`);
    if (!demoMode)
      return mutateLive(async (supabase) => {
        const { error } = await supabase.rpc('update_workflow_step', {
          p_item_id: item.id,
          p_workflow_step: step,
        });
        if (error) throw error;
      }, `Checkpoint moved to ${step}.`);
    setItems((all) =>
      all.map((row) =>
        row.id === item.id
          ? {
              ...row,
              workflowStep: step,
              history: [
                ...row.history,
                {
                  action: `Checkpoint moved to ${step}`,
                  actor: rolePerson.name,
                  at: 'Just now',
                },
              ],
            }
          : row,
      ),
    );
    showNotice(`Checkpoint moved to ${step}.`);
  };

  const savePostLink = async (
    item: ContentItem,
    platform: string,
    url: string,
  ) => {
    if (!demoMode)
      return mutateLive(async (supabase) => {
        const { error } = await supabase.rpc('save_post_link', {
          p_item_id: item.id,
          p_platform: platform,
          p_url: url,
        });
        if (error) throw error;
      }, `${platform} post link saved.`);
    setItems((all) =>
      all.map((row) =>
        row.id === item.id
          ? {
              ...row,
              links: [
                ...row.links.filter(
                  (link) =>
                    link.kind !== 'published_post' ||
                    link.platform !== platform,
                ),
                {
                  label: `${platform} post`,
                  kind: 'published_post',
                  url,
                  platform,
                },
              ],
            }
          : row,
      ),
    );
    showNotice(`${platform} post link saved.`);
  };

  const setPostChecked = async (
    item: ContentItem,
    platform: string,
    checked: boolean,
  ) => {
    const message = checked
      ? `${platform} post checked.`
      : `${platform} post check removed.`;
    if (!demoMode)
      return mutateLive(async (supabase) => {
        const { error } = await supabase.rpc('set_post_checked', {
          p_item_id: item.id,
          p_platform: platform,
          p_checked: checked,
        });
        if (error) throw error;
      }, message);
    setItems((all) =>
      all.map((row) =>
        row.id === item.id
          ? {
              ...row,
              links: row.links.map((link) =>
                link.kind === 'published_post' && link.platform === platform
                  ? {
                      ...link,
                      checkedBy: checked ? rolePerson.name : undefined,
                    }
                  : link,
              ),
            }
          : row,
      ),
    );
    showNotice(message);
  };

  const addComment = async (
    item: ContentItem,
    body: string,
    kind: Comment['kind'],
    stage: Stage,
    parentId?: string,
  ) => {
    if (!body.trim()) return;
    if (!demoMode)
      return mutateLive(async (supabase) => {
        const { error } = await supabase.from('comments').insert({
          content_item_id: item.id,
          parent_id: parentId ? Number(parentId) : null,
          author_id: currentUser.id,
          body: body.trim(),
          stage: stageToDb[stage],
          kind: kind.toLowerCase(),
          mentioned_profile_ids: [],
        });
        if (error) throw error;
      }, 'Comment added.');
    setItems((all) =>
      all.map((row) =>
        row.id === item.id
          ? {
              ...row,
              comments: [
                ...row.comments,
                {
                  id: crypto.randomUUID(),
                  author: rolePerson.name,
                  initials: rolePerson.initials,
                  body: body.trim(),
                  at: 'Just now',
                  parentId,
                  stage,
                  kind,
                  resolved: false,
                },
              ],
            }
          : row,
      ),
    );
    showNotice('Comment added.');
  };

  const setCommentResolution = async (
    item: ContentItem,
    commentId: string,
    resolved: boolean,
  ) => {
    if (!demoMode)
      return mutateLive(
        async (supabase) => {
          const { error } = await supabase.rpc('set_comment_resolution', {
            p_comment_id: Number(commentId),
            p_resolved: resolved,
          });
          if (error) throw error;
        },
        resolved ? 'Feedback resolved.' : 'Feedback reopened.',
      );
    setItems((all) =>
      all.map((row) =>
        row.id === item.id
          ? {
              ...row,
              comments: row.comments.map((entry) =>
                entry.id === commentId
                  ? {
                      ...entry,
                      resolved,
                      resolvedAt: resolved ? 'Just now' : undefined,
                      resolvedBy: resolved ? rolePerson.name : undefined,
                    }
                  : entry,
              ),
            }
          : row,
      ),
    );
    showNotice(resolved ? 'Feedback resolved.' : 'Feedback reopened.');
  };

  const createItem = async (draft: {
    title: string;
    contentType: string;
    platform: string;
    platformTargets?: PlatformTarget[];
    pillar: ContentPillar;
    dueAt: string;
    workflowRoute: WorkflowRoute;
    accountableIds: string[];
  }) => {
    const creator = rolePerson;
    if (!demoMode) {
      const saved = await mutateLive(async (supabase) => {
        const { error } = await supabase.rpc('create_content_item', {
          p_title: draft.title,
          p_content_type: draft.contentType,
          p_platform: draft.platform,
          p_pillar: pillarToDb[draft.pillar],
          p_due_at: draft.dueAt
            ? new Date(`${draft.dueAt}:00+05:30`).toISOString()
            : null,
          p_workflow_route:
            draft.workflowRoute === 'Ad hoc fast track'
              ? 'ad_hoc'
              : draft.workflowRoute === 'Design route'
                ? 'design'
                : 'full',
          p_accountable_ids: draft.accountableIds,
          p_platform_targets:
            draft.platformTargets?.map((target) => ({
              platform: target.platform,
              content_type: target.contentType,
            })) ?? null,
        });
        if (error) throw error;
      }, 'Content item created.');
      if (saved) setCreateOpen(false);
      return;
    }
    const initialStage: Stage =
      draft.workflowRoute === 'Ad hoc fast track' ? 'Production' : 'Idea';
    const raci = Object.fromEntries(
      PIPELINE.map((stage) => [stage, { ...raciDefaults[stage] }]),
    ) as Record<Stage, RaciAssignment>;
    if (draft.accountableIds.length)
      raci[initialStage] = {
        ...raci[initialStage],
        accountable: people.filter((person) =>
          draft.accountableIds.includes(person.id),
        ),
      };
    const assignment = raci[initialStage];
    setItems((all) => [
      {
        id: crypto.randomUUID(),
        title: draft.title,
        contentType: draft.contentType,
        platform: draft.platform,
        platformTargets: draft.platformTargets,
        pillar: draft.pillar,
        workflowRoute: draft.workflowRoute,
        workflowStep:
          draft.workflowRoute === 'Ad hoc fast track'
            ? 'Ad hoc publish check'
            : STAGE_STEPS.Idea[0],
        stage: initialStage,
        status: 'In progress',
        dueAt: draft.dueAt
          ? new Date(`${draft.dueAt}:00+05:30`).toISOString()
          : undefined,
        reminderHours: defaultReminderHours,
        lifecycle: 'Active',
        responsible: assignment.responsible,
        accountable: assignment.accountable,
        consulted: assignment.consulted,
        informed: assignment.informed,
        raci,
        links: [],
        comments: [],
        metrics: [],
        history: [
          { action: 'Item created', actor: creator.name, at: 'Just now' },
        ],
      },
      ...all,
    ]);
    setCreateOpen(false);
    showNotice('Content item created.');
  };

  const prepareCalendarImport = async (file: File) => {
    try {
      const rows = await parseCalendarFile(file);
      if (!rows.length)
        return showNotice(
          'No dated content was found in the active/future plus prior 30-day window.',
        );
      setImportRows(rows);
    } catch (error) {
      showNotice(
        error instanceof Error
          ? error.message
          : 'The calendar file could not be read.',
      );
    }
  };

  const importCalendar = async () => {
    if (!importRows?.length) return;
    if (!demoMode) {
      const saved = await mutateLive(async (supabase) => {
        const { error } = await supabase.rpc('bulk_import_content', {
          p_items: importRows.map((row) => ({
            import_source: row.importSource,
            source_key: row.sourceKey,
            source_label: row.sourceLabel,
            title: row.title,
            platform: row.platform,
            content_type: row.contentType,
            content_pillar: pillarToDb[row.pillar],
            due_at: row.dueAt,
            current_stage: stageToDb[row.initialStage],
            workflow_step: row.initialStep,
            workflow_route:
              row.workflowRoute === 'Full production' ? 'full' : 'design',
          })),
        });
        if (error) throw error;
      }, 'Master calendar imported. Existing matching rows were skipped.');
      if (saved) setImportRows(undefined);
      return;
    }
    const created: ContentItem[] = importRows.map((row) => {
      const raci = Object.fromEntries(
        PIPELINE.map((stage) => [stage, { ...raciDefaults[stage] }]),
      ) as Record<Stage, RaciAssignment>;
      return {
        id: crypto.randomUUID(),
        title: row.title,
        contentType: row.contentType,
        platform: row.platform,
        pillar: row.pillar,
        workflowRoute: row.workflowRoute,
        sourceLabel: row.sourceLabel,
        workflowStep: row.initialStep,
        stage: row.initialStage,
        status: 'In progress',
        dueAt: row.dueAt,
        reminderHours: defaultReminderHours,
        lifecycle: 'Active',
        ...raciFor({ raci } as ContentItem, row.initialStage),
        raci,
        links: [],
        comments: [],
        metrics: [],
        history: [
          {
            action: 'Imported from master calendar',
            actor: rolePerson.name,
            at: 'Just now',
          },
        ],
      };
    });
    setItems((all) => [...created, ...all]);
    setImportBatches((all) => [
      {
        id: crypto.randomUUID(),
        sourceName: importRows[0]?.importSource ?? 'Monthly calendar.xlsx',
        importedBy: rolePerson,
        importedAt: new Date().toISOString(),
        rowCount: importRows.length,
        importedCount: created.length,
        skippedCount: 0,
        windowStart: importRows.map((row) => row.dueAt).sort()[0],
        windowEnd: importRows
          .map((row) => row.dueAt)
          .sort()
          .at(-1),
      },
      ...all,
    ]);
    setImportRows(undefined);
    showNotice(`${created.length} calendar rows imported into the pipeline.`);
  };

  const exportWorkbook = async () => {
    try {
      await exportTrackerWorkbook({
        items: visibleItems.filter((item) => item.lifecycle !== 'Archived'),
        people,
        cadences,
        requests,
      });
      showNotice('Excel export downloaded.');
    } catch (error) {
      showNotice(
        error instanceof Error ? error.message : 'Excel export failed.',
      );
    }
  };

  const archiveItem = async (item: ContentItem) => {
    if (!demoMode) {
      const saved = await mutateLive(async (supabase) => {
        const { error } = await supabase.rpc('archive_content_item', {
          p_item_id: item.id,
        });
        if (error) throw error;
      }, 'Content moved to Archive.');
      if (saved) {
        setArchiveConfirmItem(undefined);
        setSelectedId(undefined);
      }
      return;
    }
    setItems((all) =>
      all.map((row) =>
        row.id === item.id
          ? {
              ...row,
              lifecycle: 'Archived',
              archivedAt: new Date().toISOString(),
              archivedBy: rolePerson,
              history: [
                ...row.history,
                {
                  action: 'Archived',
                  actor: rolePerson.name,
                  at: 'Just now',
                  note: 'Moved out of the active tracker',
                },
              ],
            }
          : row,
      ),
    );
    setArchiveConfirmItem(undefined);
    setSelectedId(undefined);
    showNotice('Content moved to Archive.');
  };

  const restoreItem = async (item: ContentItem) => {
    if (!demoMode)
      return mutateLive(async (supabase) => {
        const { error } = await supabase.rpc('restore_content_item', {
          p_item_id: item.id,
        });
        if (error) throw error;
      }, 'Content restored.');
    setItems((all) =>
      all.map((row) =>
        row.id === item.id
          ? {
              ...row,
              lifecycle: row.publishedAt ? 'Closed' : 'Active',
              archivedAt: undefined,
              archivedBy: undefined,
              history: [
                ...row.history,
                {
                  action: 'Restored',
                  actor: rolePerson.name,
                  at: 'Just now',
                  note: 'Returned to the tracker',
                },
              ],
            }
          : row,
      ),
    );
    showNotice('Content restored.');
  };

  const saveDefaultReminder = async (hours: number) => {
    if (!Number.isInteger(hours) || hours < 0 || hours > 720)
      return showNotice('Choose a whole number between 0 and 720 hours.');
    if (!demoMode) {
      const saved = await mutateLive(async (supabase) => {
        const { error } = await supabase.rpc('set_default_reminder_hours', {
          p_hours: hours,
        });
        if (error) throw error;
      }, `Default reminder saved at ${hours} hours.`);
      if (saved) setDefaultReminderHours(hours);
      return;
    }
    setDefaultReminderHours(hours);
    showNotice(`Default reminder saved at ${hours} hours in the demo.`);
  };

  const addRequest = async (
    request: Omit<DepartmentRequest, 'id' | 'status'>,
  ) => {
    if (!demoMode)
      return mutateLive(async (supabase) => {
        const { error } = await supabase.from('department_requests').insert({
          department: request.department,
          requester_name: request.requester,
          request_text: request.request,
          priority: request.priority.toLowerCase(),
          needed_by: request.neededBy,
          created_by: currentUser.id,
        });
        if (error) throw error;
      }, 'Content request submitted.');
    setRequests((all) => [
      { ...request, id: crypto.randomUUID(), status: 'New' },
      ...all,
    ]);
    showNotice('Content request submitted.');
  };

  const saveRaciDefault = async (stage: Stage, assignment: RaciAssignment) => {
    if (!demoMode) {
      const saved = await mutateLive(async (supabase) => {
        const { error } = await supabase.rpc('replace_workflow_raci_default', {
          p_stage: stageToDb[stage],
          p_responsible_ids: assignment.responsible.map((person) => person.id),
          p_accountable_ids: assignment.accountable.map((person) => person.id),
          p_consulted_ids: assignment.consulted.map((person) => person.id),
          p_informed_ids: assignment.informed.map((person) => person.id),
        });
        if (error) throw error;
      }, `${stage} ownership updated for active and future content.`);
      if (saved) setRaciStageIntent(undefined);
      return;
    }
    setRaciDefaults((all) => ({ ...all, [stage]: assignment }));
    setItems((all) =>
      all.map((row) =>
        row.lifecycle === 'Active'
          ? {
              ...row,
              raci: { ...row.raci, [stage]: assignment },
              ...(row.stage === stage
                ? {
                    responsible: assignment.responsible,
                    accountable: assignment.accountable,
                    consulted: assignment.consulted,
                    informed: assignment.informed,
                  }
                : {}),
              history: [
                ...row.history,
                {
                  action: `${stage} workflow ownership updated`,
                  actor: rolePerson.name,
                  at: 'Just now',
                },
              ],
            }
          : row,
      ),
    );
    setRaciStageIntent(undefined);
    showNotice(`${stage} ownership updated for active and future content.`);
  };

  const saveCadence = async (draft: CadenceDraft) => {
    const owner = people.find((person) => person.id === draft.ownerId);
    if (!owner) return showNotice('Choose a cadence owner.');
    const participants = people.filter((person) =>
      draft.participantIds.includes(person.id),
    );
    if (!demoMode) {
      const saved = await mutateLive(
        async (supabase) => {
          const { error } = await supabase.rpc('save_operating_cadence', {
            p_cadence_id: draft.id ?? null,
            p_name: draft.name,
            p_purpose: draft.purpose,
            p_frequency: draft.frequency.toLowerCase(),
            p_weekday: draft.frequency === 'Weekly' ? draft.weekday : null,
            p_day_of_month:
              draft.frequency === 'Monthly' ? draft.dayOfMonth : null,
            p_time: draft.time,
            p_owner_id: draft.ownerId,
            p_stage: draft.stage ? stageToDb[draft.stage] : null,
            p_deliverable: draft.deliverable,
            p_reminder_hours: draft.reminderHours,
            p_is_active: draft.active,
            p_participant_ids: draft.participantIds,
          });
          if (error) throw error;
        },
        draft.id ? 'Cadence updated.' : 'Recurring cadence created.',
      );
      if (saved) setCadenceEditor(undefined);
      return;
    }

    const next: OperatingCadence = {
      id: draft.id ?? crypto.randomUUID(),
      name: draft.name,
      purpose: draft.purpose,
      frequency: draft.frequency,
      weekday: draft.frequency === 'Weekly' ? draft.weekday : undefined,
      dayOfMonth: draft.frequency === 'Monthly' ? draft.dayOfMonth : undefined,
      time: draft.time,
      timezone: 'Asia/Kolkata',
      owner,
      participants,
      stage: draft.stage,
      deliverable: draft.deliverable,
      reminderHours: draft.reminderHours,
      active: draft.active,
    };
    setCadences((all) =>
      draft.id
        ? all.map((cadence) => (cadence.id === draft.id ? next : cadence))
        : [...all, next],
    );
    setCadenceEditor(undefined);
    showNotice(draft.id ? 'Cadence updated.' : 'Recurring cadence created.');
  };

  const toggleCadence = async (cadence: OperatingCadence) => {
    if (!demoMode)
      return mutateLive(
        async (supabase) => {
          const { error } = await supabase
            .from('operating_cadences')
            .update({ is_active: !cadence.active })
            .eq('id', cadence.id);
          if (error) throw error;
        },
        cadence.active ? 'Cadence paused.' : 'Cadence activated.',
      );
    setCadences((all) =>
      all.map((entry) =>
        entry.id === cadence.id ? { ...entry, active: !entry.active } : entry,
      ),
    );
    showNotice(cadence.active ? 'Cadence paused.' : 'Cadence activated.');
  };

  const completeCadenceRun = async (
    cadence: OperatingCadence,
    scheduledFor: string,
  ) => {
    if (!demoMode)
      return mutateLive(async (supabase) => {
        const { error } = await supabase.from('cadence_runs').upsert(
          {
            cadence_id: cadence.id,
            scheduled_for: scheduledFor,
            status: 'complete',
            completed_by: currentUser.id,
            completed_at: new Date().toISOString(),
          },
          { onConflict: 'cadence_id,scheduled_for' },
        );
        if (error) throw error;
      }, 'Cadence occurrence completed.');
    setCadenceRuns((all) => [
      ...all.filter(
        (run) =>
          !(run.cadenceId === cadence.id && run.scheduledFor === scheduledFor),
      ),
      {
        cadenceId: cadence.id,
        scheduledFor,
        status: 'Complete',
        completedAt: new Date().toISOString(),
        completedBy: rolePerson,
      },
    ]);
    showNotice('Cadence occurrence completed.');
  };

  useEffect(() => {
    const context = document.modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    const requireEmptyObject = (input: unknown) => {
      if (
        !input ||
        typeof input !== 'object' ||
        Array.isArray(input) ||
        Object.keys(input).length !== 0
      )
        throw new Error('Expected an empty object');
    };
    const tools = [
      {
        name: 'list_my_actions',
        title: 'List my actions',
        description:
          'List the current login’s approvals, feedback and assigned work.',
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        execute: async (input: unknown) => {
          requireEmptyObject(input);
          return myActions.map(({ item, kind, label }) => ({
            id: item.id,
            title: item.title,
            kind,
            label,
            stage: item.stage,
            dueAt: item.dueAt,
          }));
        },
      },
      {
        name: 'start_content_creation',
        title: 'Start content creation',
        description: 'Open the new content form without creating a record.',
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        execute: async (input: unknown) => {
          requireEmptyObject(input);
          if (!canCreate) throw new Error('This login cannot create content');
          setCreateOpen(true);
          return { status: 'form_opened' };
        },
      },
      {
        name: 'submit_content_stage',
        title: 'Submit content stage',
        description:
          'Submit one assigned content item stage for approval. Upload needs no approval and moves straight to Post-Upload.',
        inputSchema: {
          type: 'object',
          properties: { contentItemId: { type: 'string' } },
          required: ['contentItemId'],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        execute: async (input: unknown) => {
          if (
            !input ||
            typeof input !== 'object' ||
            Array.isArray(input) ||
            Object.keys(input).length !== 1 ||
            typeof (input as { contentItemId?: unknown }).contentItemId !==
              'string'
          )
            throw new Error('A contentItemId string is required');
          const id = (input as { contentItemId: string }).contentItemId;
          const item = visibleItems.find((row) => row.id === id);
          if (!item) throw new Error('Visible content item not found');
          if (!canSubmitItem(item, effectiveRoles, rolePerson))
            throw new Error('This login is not assigned to submit the item');
          await submitStage(item);
          return {
            id: item.id,
            status:
              item.stage === 'Upload'
                ? 'moved_to_post_upload'
                : 'pending_approval',
          };
        },
      },
    ];
    for (const tool of tools)
      void Promise.resolve(
        context.registerTool(tool, { signal: lifecycle.signal }),
      ).catch(() => undefined);
    return () => lifecycle.abort();
    // Re-register only when the visible permission context changes; submitStage reads the same current context.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleItems, myActions, canCreate, effectiveRoles, rolePerson]);

  if (!authReady) return <LoadingScreen />;
  if (!demoMode && !authUser) return <LoadingScreen />;
  if (!demoMode && authUser && needsPasswordSetup)
    return (
      <SetPasswordScreen
        client={client!}
        email={authUser.email ?? ''}
        onComplete={() => {
          setNeedsPasswordSetup(false);
          const url = new URL(window.location.href);
          url.searchParams.delete('auth_action');
          url.hash = '';
          window.history.replaceState({}, '', `${url.pathname}${url.search}`);
        }}
        signOut={() => void client?.auth.signOut()}
      />
    );
  if (!demoMode && !activeProfile)
    return (
      <PendingAccess
        access={accessState}
        signOut={() => void client?.auth.signOut()}
      />
    );

  return (
    <SidebarProvider>
      <Sidebar className="border-r-0" collapsible="offcanvas">
        <SidebarHeader className="px-5 pb-6 pt-6">
          <div className="flex items-center gap-3">
            <LogoMonogram />
            <div>
              <p className="brand-name">AAFM India</p>
              <p className="text-xs text-white/55">Content operations</p>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">
              Workspace
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1.5 px-2">
                {visibleNav.map(({ view: target, label, icon: Icon }) => (
                  <SidebarMenuItem key={target}>
                    <SidebarMenuButton
                      isActive={view === target}
                      onClick={() => setView(target)}
                      className="h-10 text-[14px] text-white/70 hover:bg-card/10 hover:text-white data-active:bg-card/12 data-active:text-white"
                    >
                      <Icon />
                      <span>{label}</span>
                      {target === 'today' && myActions.length > 0 && (
                        <Badge className="ml-auto bg-[#dfa126] text-card-foreground">
                          {myActions.length}
                        </Badge>
                      )}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="p-4">
          <div className="rounded-xl border border-white/10 bg-card/6 p-3">
            <div className="flex items-center gap-2.5">
              <Avatar person={rolePerson} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">
                  {rolePerson.name}
                </p>
                <p className="truncate text-xs text-white/45">
                  {effectiveRoles.join(' · ')}
                  {demoMode ? ' · demo' : ''}
                </p>
              </div>
            </div>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0 bg-background">
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-border bg-background/92 px-4 py-2 backdrop-blur-md sm:px-7 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <SidebarTrigger className="md:hidden" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--warning-foreground)]">
                Content operations
              </p>
              <p className="text-sm text-muted-foreground">Asia/Kolkata</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {demoMode && (
              <NativeSelect
                aria-label="Preview login role"
                value={currentRole}
                onChange={(event) => {
                  const role = event.target.value as AppRole;
                  setCurrentRole(role);
                  setCurrentUser(
                    people.find((person) => person.id === ROLE_PERSON[role]) ??
                      currentUser,
                  );
                  setView('today');
                }}
                className="max-w-[190px] bg-card"
              >
                <NativeSelectOption>Owner</NativeSelectOption>
                <NativeSelectOption>Admin</NativeSelectOption>
                <NativeSelectOption>Content Producer</NativeSelectOption>
                <NativeSelectOption>Content Approver</NativeSelectOption>
                <NativeSelectOption>Monitoring</NativeSelectOption>
                <NativeSelectOption>Read-only Stakeholder</NativeSelectOption>
              </NativeSelect>
            )}
            {!demoMode && isOwner && (
              <div className="relative hidden sm:block">
                <Eye className="pointer-events-none absolute left-2.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
                <NativeSelect
                  aria-label="Preview the tracker as another role"
                  value={previewRole ?? 'Owner'}
                  onChange={(event) => {
                    const role = event.target.value as AppRole;
                    setPreviewRole(
                      role === 'Owner'
                        ? null
                        : (role as Exclude<AppRole, 'Owner'>),
                    );
                    setView('today');
                  }}
                  className="w-[224px] bg-card [&_select]:pl-9"
                >
                  <NativeSelectOption value="Owner">
                    Owner view
                  </NativeSelectOption>
                  <NativeSelectOption value="Admin">
                    Preview Admin
                  </NativeSelectOption>
                  <NativeSelectOption value="Content Producer">
                    Preview Content Producer
                  </NativeSelectOption>
                  <NativeSelectOption value="Content Approver">
                    Preview Content Approver
                  </NativeSelectOption>
                  <NativeSelectOption value="Monitoring">
                    Preview Monitoring
                  </NativeSelectOption>
                  <NativeSelectOption value="Read-only Stakeholder">
                    Preview Read-only
                  </NativeSelectOption>
                </NativeSelect>
              </div>
            )}
            <div
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
              role="group"
              aria-label="Theme"
              className="hidden h-9 items-center gap-0.5 rounded-lg border border-border bg-card p-1 shadow-sm sm:flex"
            >
              <Button
                type="button"
                variant={theme === 'system' ? 'default' : 'ghost'}
                size="icon-sm"
                aria-label="Use system theme"
                aria-pressed={theme === 'system'}
                title="System theme"
                onClick={() => setTheme('system')}
              >
                <Monitor />
              </Button>
              <Button
                type="button"
                variant={theme === 'light' ? 'default' : 'ghost'}
                size="icon-sm"
                aria-label="Use light theme"
                aria-pressed={theme === 'light'}
                title="Light theme"
                onClick={() => setTheme('light')}
              >
                <Sun />
              </Button>
              <Button
                type="button"
                variant={theme === 'dark' ? 'default' : 'ghost'}
                size="icon-sm"
                aria-label="Use dark theme"
                aria-pressed={theme === 'dark'}
                title="Dark theme"
                onClick={() => setTheme('dark')}
              >
                <Moon />
              </Button>
            </div>
            <Button
              variant="outline"
              size="icon"
              className="sm:hidden"
              aria-label={`Theme: ${theme}. Change theme`}
              onClick={() =>
                setTheme(
                  theme === 'system'
                    ? 'light'
                    : theme === 'light'
                      ? 'dark'
                      : 'system',
                )
              }
            >
              {theme === 'dark' ? (
                <Moon />
              ) : theme === 'light' ? (
                <Sun />
              ) : (
                <Monitor />
              )}
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Notifications"
              onClick={() => setNotificationsOpen(true)}
            >
              <Bell />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Save my phone number"
              title="My phone number"
              onClick={() => setContactOpen(true)}
            >
              <Phone />
            </Button>
            {canCreate && (
              <Button
                onClick={() => setCreateOpen(true)}
                className="bg-[#1f2342] text-white hover:bg-[#2d3159]"
              >
                <Plus /> <span className="hidden sm:inline">New content</span>
              </Button>
            )}
            {!demoMode && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Sign out"
                onClick={() => void client?.auth.signOut()}
              >
                <LogOut />
              </Button>
            )}
          </div>
        </header>
        {notice && (
          <output className="fixed right-4 top-20 z-[100] max-w-sm rounded-xl bg-[#1f2342] px-4 py-3 text-sm text-white shadow-xl">
            {notice}
          </output>
        )}
        {isRolePreview && (
          <Alert className="mx-4 mt-4 border-[#dfa126]/45 bg-[var(--warning-subtle)] text-[var(--warning-foreground)] sm:mx-7 lg:mx-10">
            <Eye />
            <AlertTitle>Previewing the {previewRole} experience</AlertTitle>
            <AlertDescription>
              This is a read-only preview. Aditi remains signed in as the
              protected Owner.
            </AlertDescription>
          </Alert>
        )}
        <main className="mx-auto w-full max-w-[1480px] px-4 py-7 sm:px-7 lg:px-10 lg:py-9">
          {view === 'today' && (
            <Today
              items={visibleItems}
              actions={myActions}
              roles={effectiveRoles}
              person={rolePerson}
              people={people}
              onOpen={(id) => setSelectedId(id)}
              setView={setView}
            />
          )}
          {view === 'pipeline' && (
            <Pipeline
              items={visibleItems}
              roles={effectiveRoles}
              person={rolePerson}
              people={people}
              archiveCount={archivedItems.length}
              canManageArchive={canManageOperations && !isRolePreview}
              onOpen={(id) => setSelectedId(id)}
              onMove={requestMove}
              onOpenArchive={() => setArchiveOpen(true)}
            />
          )}
          {view === 'calendar' && (
            <ContentCalendar
              items={visibleItems}
              importBatches={importBatches}
              canImport={canManageOperations}
              onImport={prepareCalendarImport}
              onExport={() => void exportWorkbook()}
              onOpen={(id) => setSelectedId(id)}
            />
          )}
          {view === 'requests' && (
            <Requests
              requests={requests}
              canCreate={canCreate}
              onCreate={addRequest}
            />
          )}
          {view === 'people' && (
            <People
              people={people}
              demoMode={demoMode}
              busy={busy}
              canManageAccess={canManageAccess}
              currentUserId={currentUser.id}
              isPrimaryAccessOwner={canManageAdmins}
              onInvite={() => setInviteTarget('new')}
              onInvitePerson={(person) => setInviteTarget(person)}
              onManage={manageAccess}
              onRemovePerson={removeProfile}
              onDeletePerson={deleteProfileFromList}
              onApprove={approveAccess}
              onReject={rejectAccess}
              onToggleAkhilOwner={toggleAkhilOwner}
            />
          )}
          {view === 'settings' && (
            <Settings
              demoMode={demoMode}
              raci={raciDefaults}
              canManage={canManageOperations}
              canManageRaci={canManageRaci}
              onEditRaci={setRaciStageIntent}
              defaultReminderHours={defaultReminderHours}
              onSaveReminder={saveDefaultReminder}
              cadences={visibleCadences}
              cadenceRuns={cadenceRuns}
              currentPerson={rolePerson}
              onCreateCadence={() => setCadenceEditor('new')}
              onEditCadence={(cadence) => setCadenceEditor(cadence)}
              onToggleCadence={toggleCadence}
              onCompleteCadence={completeCadenceRun}
            />
          )}
        </main>
      </SidebarInset>
      <ActionCenter
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        actions={myActions}
        onOpenItem={(id) => {
          setNotificationsOpen(false);
          setSelectedId(id);
        }}
      />
      <PhoneSheet
        key={`${contactOpen}-${currentUser.phone ?? ''}`}
        open={contactOpen}
        onOpenChange={setContactOpen}
        person={currentUser}
        busy={busy}
        onSave={saveMyPhone}
      />
      <CreateDialog
        key={people.map((person) => person.id).join(':')}
        open={createOpen}
        onOpenChange={setCreateOpen}
        people={people}
        raci={raciDefaults}
        onCreate={createItem}
      />
      <InviteUserDialog
        key={inviteTarget === 'new' ? 'new' : (inviteTarget?.id ?? 'closed')}
        open={Boolean(inviteTarget)}
        onOpenChange={(open) => !open && setInviteTarget(undefined)}
        person={inviteTarget === 'new' ? undefined : inviteTarget}
        onInvite={inviteUser}
        busy={busy}
        canAssignAccess={canManageAccess}
        canGrantAdmin={canManageAdmins}
      />
      <CalendarImportDialog
        rows={importRows}
        onOpenChange={(open) => !open && setImportRows(undefined)}
        onImport={() => void importCalendar()}
        busy={busy}
      />
      <ArchiveSheet
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        items={archivedItems}
        onOpen={(id) => {
          setArchiveOpen(false);
          setSelectedId(id);
        }}
      />
      <ItemDetail
        open={Boolean(selected)}
        item={selected}
        roles={effectiveRoles}
        person={rolePerson}
        people={people}
        busy={busy}
        canManageArchive={canManageOperations && !isRolePreview}
        onOpenChange={(open) => !open && setSelectedId(undefined)}
        onStepChange={setWorkflowStep}
        onSavePostLink={savePostLink}
        onCheckPost={setPostChecked}
        onSubmit={submitStage}
        onApprove={approve}
        onRequestChanges={requestChanges}
        onComment={addComment}
        onResolveComment={setCommentResolution}
        onArchive={(item) => setArchiveConfirmItem(item)}
        onRestore={restoreItem}
      />
      <Dialog
        open={Boolean(archiveConfirmItem)}
        onOpenChange={(open) => !open && setArchiveConfirmItem(undefined)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive this content?</DialogTitle>
            <DialogDescription>
              It will no longer appear in the active Pipeline or Calendar. Its
              RACI, comments, feedback and history stay safely stored and can be
              restored later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setArchiveConfirmItem(undefined)}
            >
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                archiveConfirmItem && void archiveItem(archiveConfirmItem)
              }
            >
              <Archive /> Archive content
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <RaciDefaultDialog
        stage={raciStageIntent}
        assignment={raciStageIntent ? raciDefaults[raciStageIntent] : undefined}
        people={people}
        onOpenChange={(open) => !open && setRaciStageIntent(undefined)}
        onSave={saveRaciDefault}
      />
      <CadenceDialog
        cadence={cadenceEditor}
        people={people}
        onOpenChange={(open) => !open && setCadenceEditor(undefined)}
        onSave={saveCadence}
      />
      <OverrideDialog
        item={overrideItem}
        onOpenChange={(open) => !open && setOverrideItem(undefined)}
        onConfirm={advance}
      />
      <MoveDialog
        intent={moveIntent}
        onOpenChange={(open) => !open && setMoveIntent(undefined)}
        onConfirm={confirmMove}
      />
    </SidebarProvider>
  );
}

// supabase.functions.invoke hides the function's JSON error behind a
// generic "non-2xx status code" message; read the real one.
async function edgeFunctionError(error: unknown) {
  const response = (error as { context?: unknown }).context;
  if (response instanceof Response) {
    const body = await response
      .clone()
      .json()
      .catch(() => undefined);
    if (typeof body?.error === 'string') return body.error as string;
  }
  return errorMessage(error);
}
// Supabase errors are plain objects, not Error instances, so read their message
// directly instead of hiding the database's explanation.
function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string' &&
    error.message
  )
    return error.message;
  return 'Something went wrong';
}
function hasAnyRole(roles: AppRole[], expected: AppRole[]) {
  return expected.some((role) => roles.includes(role));
}

function isAssigned(
  item: ContentItem,
  person: Person,
  kind:
    | 'responsible'
    | 'accountable'
    | 'consulted'
    | 'informed'
    | 'either' = 'either',
) {
  const assigned =
    kind === 'responsible'
      ? item.responsible
      : kind === 'accountable'
        ? item.accountable
        : kind === 'consulted'
          ? item.consulted
          : kind === 'informed'
            ? item.informed
            : [
                ...item.responsible,
                ...item.accountable,
                ...item.consulted,
                ...item.informed,
              ];
  return assigned.some((owner) => owner.id === person.id);
}
function canSubmitItem(item: ContentItem, roles: AppRole[], person: Person) {
  return (
    hasAnyRole(roles, ['Owner', 'Admin']) ||
    isAssigned(item, person, 'responsible')
  );
}
/** Script and Production need one approval from someone other than the submitter. */
function needsSecondPerson(item: ContentItem) {
  return ['Script', 'Production'].includes(item.stage);
}
/** Mirrors private.stage_approvers in the database, which enforces the rule. */
function isApprover(item: ContentItem, roles: AppRole[], person: Person) {
  const submittedIt = item.requestedBy?.id === person.id;
  return (
    (isAssigned(item, person, 'accountable') &&
      !(submittedIt && needsSecondPerson(item))) ||
    (roles.includes('Content Approver') && !submittedIt)
  );
}
function canApproveItem(item: ContentItem, roles: AppRole[], person: Person) {
  return roles.includes('Owner') || isApprover(item, roles, person);
}
function approverNames(item: ContentItem, people: Person[]) {
  const names = people
    .filter(
      (person) =>
        person.isActive !== false && isApprover(item, person.roles, person),
    )
    .map((person) => person.name)
    .sort();
  return names.length
    ? new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(names)
    : 'the Owner';
}
function filterForRoles(
  items: ContentItem[],
  roles: AppRole[],
  person: Person,
) {
  if (
    hasAnyRole(roles, [
      'Owner',
      'Admin',
      'Content Approver',
      'Read-only Stakeholder',
    ])
  )
    return items;
  return items.filter(
    (item) =>
      isAssigned(item, person) ||
      (roles.includes('Monitoring') &&
        (item.stage === 'Post-Upload' || Boolean(item.publishedAt))),
  );
}

type ActionItem = {
  item: ContentItem;
  kind: 'approval' | 'work' | 'consultation' | 'feedback';
  label: string;
  priority: number;
};
function getMyActions(
  items: ContentItem[],
  roles: AppRole[],
  person: Person,
): ActionItem[] {
  const actions: ActionItem[] = [];
  for (const item of items.filter((row) => row.lifecycle === 'Active')) {
    const openFeedback = item.comments.filter(
      (comment) =>
        comment.kind === 'Feedback' &&
        !comment.resolved &&
        comment.stage === item.stage,
    ).length;
    if (
      openFeedback > 0 &&
      (isAssigned(item, person, 'responsible') ||
        isAssigned(item, person, 'accountable'))
    )
      actions.push({
        item,
        kind: 'feedback',
        label: `${openFeedback} open feedback ${openFeedback === 1 ? 'item' : 'items'} to close`,
        priority: 1,
      });
    if (isAssigned(item, person, 'consulted'))
      actions.push({
        item,
        kind: 'consultation',
        label: 'Provide your input before approval',
        priority: 2,
      });
    if (item.status === 'Pending approval' && isApprover(item, roles, person))
      actions.push({
        item,
        kind: 'approval',
        label: 'Your approval is needed',
        priority: isOverdue(item) ? 0 : 1,
      });
    if (
      item.status !== 'Pending approval' &&
      isAssigned(item, person, 'responsible')
    )
      actions.push({
        item,
        kind: 'work',
        label:
          item.status === 'Changes requested'
            ? 'Make requested changes'
            : 'Continue your stage work',
        priority: isOverdue(item) ? 0 : 3,
      });
  }
  return actions.sort(
    (a, b) =>
      a.priority - b.priority ||
      (a.item.dueAt ?? '').localeCompare(b.item.dueAt ?? ''),
  );
}

function isOverdue(item: ContentItem) {
  return Boolean(
    item.dueAt &&
    new Date(item.dueAt).getTime() < Date.now() &&
    item.lifecycle === 'Active',
  );
}
function stageAgeHours(item: ContentItem) {
  const stageEntries = item.history
    .filter(
      (event) =>
        event.toStage === item.stage &&
        event.occurredAt &&
        !Number.isNaN(new Date(event.occurredAt).valueOf()),
    )
    .map((event) => new Date(event.occurredAt as string).getTime());
  const enteredAt = stageEntries.length
    ? Math.max(...stageEntries)
    : new Date(item.updatedAt ?? item.createdAt ?? Date.now()).getTime();
  return Math.max(0, (Date.now() - enteredAt) / 3_600_000);
}
function formatFlowAge(hours: number) {
  if (!Number.isFinite(hours) || hours < 1) return '<1h';
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = hours / 24;
  return `${days < 10 ? days.toFixed(1) : Math.round(days)}d`;
}
function isFlowStalled(item: ContentItem) {
  if (item.lifecycle !== 'Active') return false;
  const targetHours = item.workflowRoute === 'Ad hoc fast track' ? 8 : 48;
  return isOverdue(item) || stageAgeHours(item) > targetHours;
}
function ownsCurrentWork(item: ContentItem, person: Person) {
  return (
    isAssigned(item, person, 'responsible') ||
    (item.status === 'Pending approval' &&
      isAssigned(item, person, 'accountable'))
  );
}
function countRecentHandoffs(items: ContentItem[], person: Person) {
  const cutoff = Date.now() - 30 * 24 * 3_600_000;
  return items.reduce(
    (count, item) =>
      count +
      item.history.filter((event) => {
        const action = event.action.toLowerCase();
        return (
          event.actor === person.name &&
          Boolean(event.occurredAt) &&
          new Date(event.occurredAt as string).getTime() >= cutoff &&
          /(submitted|approved|advanced|closed)/.test(action)
        );
      }).length,
    0,
  );
}
function dueLabel(item: ContentItem) {
  if (!item.dueAt) return 'No due date';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(item.dueAt));
}
function stagePercent(stage: Stage) {
  return ((PIPELINE.indexOf(stage) + 1) / PIPELINE.length) * 100;
}
function raciFor(item: ContentItem, stage: Stage): RaciAssignment {
  return (
    item.raci?.[stage] ??
    (stage === item.stage
      ? {
          responsible: item.responsible,
          accountable: item.accountable,
          consulted: item.consulted,
          informed: item.informed,
        }
      : { responsible: [], accountable: [], consulted: [], informed: [] })
  );
}
function localDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}
function getCadenceOccurrences(cadences: OperatingCadence[], days: number) {
  const now = Date.now();
  const occurrences: Array<{
    cadence: OperatingCadence;
    scheduledFor: string;
  }> = [];
  for (let offset = 0; offset <= days; offset += 1) {
    const date = new Date(now + offset * 24 * 3600_000);
    const key = localDateKey(date);
    const noon = new Date(`${key}T12:00:00+05:30`);
    const dayOfWeek = noon.getUTCDay();
    const dayOfMonth = Number(key.slice(-2));
    for (const cadence of cadences.filter((entry) => entry.active)) {
      const matches =
        (cadence.frequency === 'Weekly' && cadence.weekday === dayOfWeek) ||
        (cadence.frequency === 'Monthly' && cadence.dayOfMonth === dayOfMonth);
      if (!matches) continue;
      const scheduledFor = new Date(
        `${key}T${cadence.time}:00+05:30`,
      ).toISOString();
      if (new Date(scheduledFor).getTime() >= now - 60 * 60_000)
        occurrences.push({ cadence, scheduledFor });
    }
  }
  return occurrences.sort((a, b) =>
    a.scheduledFor.localeCompare(b.scheduledFor),
  );
}
function formatCadenceDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}
function cadenceScheduleLabel(cadence: OperatingCadence) {
  const weekdays = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  return cadence.frequency === 'Weekly'
    ? `Every ${weekdays[cadence.weekday ?? 1]} at ${cadence.time}`
    : `Day ${cadence.dayOfMonth ?? 1} monthly at ${cadence.time}`;
}
function LogoMonogram() {
  return (
    <div className="relative size-11 shrink-0 overflow-hidden rounded-md bg-card shadow-sm">
      <Image
        src="/aafm-india-logo.png"
        alt=""
        width={1684}
        height={594}
        className="absolute -left-[3px] -top-[3px] h-[58px] w-auto max-w-none"
      />
    </div>
  );
}
function Avatar({ person }: { person: Person }) {
  return (
    <div className="grid size-8 shrink-0 place-items-center rounded-full bg-[#dfa126] text-[11px] font-bold text-card-foreground">
      {person.initials}
    </div>
  );
}
function Owners({ people }: { people: Person[] }) {
  return (
    <div className="flex -space-x-2">
      {people.slice(0, 3).map((person) => (
        <div
          key={person.id}
          title={person.name}
          className="grid size-7 place-items-center rounded-full border-2 border-card bg-muted text-[10px] font-bold text-card-foreground"
        >
          {person.initials}
        </div>
      ))}
      {people.length > 3 && (
        <div className="grid size-7 place-items-center rounded-full border-2 border-card bg-[#30375f] text-[10px] text-white">
          +{people.length - 3}
        </div>
      )}
    </div>
  );
}
function StatusBadge({ item }: { item: ContentItem }) {
  const cls =
    item.status === 'Pending approval'
      ? 'bg-[var(--warning-subtle)] text-[var(--warning-foreground)]'
      : item.status === 'Changes requested'
        ? 'bg-[var(--danger-subtle)] text-[var(--danger-foreground)]'
        : 'bg-muted text-card-foreground';
  return <Badge className={cls}>{item.status}</Badge>;
}
function PillarBadge({ pillar }: { pillar: ContentPillar }) {
  const cls =
    pillar === 'Knowledge'
      ? 'bg-[var(--info-subtle)] text-[var(--info-foreground)]'
      : pillar === 'Promotional'
        ? 'bg-[var(--danger-subtle)] text-[var(--danger-foreground)]'
        : 'bg-[var(--insider-subtle)] text-[var(--insider-foreground)]';
  return <Badge className={cls}>{pillar}</Badge>;
}
function PageTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p className="mb-2 text-sm font-semibold text-[#b27708]">{eyebrow}</p>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-card-foreground sm:text-4xl">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-2xl text-base text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

function HelpTip({ text }: { text: string }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label="More information"
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-card-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dfa126]"
            >
              <CircleHelp className="size-4" />
            </button>
          }
        />
        <TooltipContent side="bottom" className="max-w-72 leading-relaxed">
          {text}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function ActionCenter({
  open,
  onOpenChange,
  actions,
  onOpenItem,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actions: ActionItem[];
  onOpenItem: (id: string) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader className="border-b border-border pr-12">
          <SheetTitle>Action centre</SheetTitle>
          <SheetDescription>
            Work, approvals and feedback that need your attention.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-2 px-4 pb-5">
          {actions.map((action) => (
            <button
              key={`${action.kind}-${action.item.id}`}
              type="button"
              onClick={() => onOpenItem(action.item.id)}
              className="flex w-full items-start justify-between gap-3 rounded-xl border border-border bg-card p-3.5 text-left transition hover:border-[#dfa126] hover:bg-muted/50"
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold text-card-foreground">
                  {action.item.title}
                </span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {action.label}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {action.item.stage} · {dueLabel(action.item)}
                </span>
              </span>
              <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
          {!actions.length && (
            <EmptyState text="You are all caught up. No action is waiting on this login." />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PhoneSheet({
  open,
  onOpenChange,
  person,
  busy,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Person;
  busy: boolean;
  onSave: (phone: string) => void;
}) {
  const [phone, setPhone] = useState(person.phone ?? '');
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>My phone number</SheetTitle>
          <SheetDescription>
            Save a number for urgent manual calls. Only you, Admins and Owners
            can view it.
          </SheetDescription>
        </SheetHeader>
        <div className="p-4 pt-0">
          <Label htmlFor="my-phone" className="mb-1.5">
            Phone number
          </Label>
          <Input
            id="my-phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+91 98765 43210"
          />
          <p className="mt-2 text-xs text-muted-foreground">
            Use 7–15 digits. Country code is recommended.
          </p>
        </div>
        <SheetFooter>
          <Button
            variant="outline"
            disabled={busy || !person.phone}
            onClick={() => onSave('')}
          >
            Remove number
          </Button>
          <Button
            disabled={busy || phone.trim().length < 7}
            onClick={() => onSave(phone.trim())}
          >
            {busy ? 'Saving…' : 'Save number'}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  accent = false,
  warning = false,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof CircleGauge;
  accent?: boolean;
  warning?: boolean;
}) {
  return (
    <Card
      className={`border-0 shadow-[0_10px_30px_rgba(31,35,66,0.045)] ring-1 ring-border ${accent ? 'bg-[#1f2342] text-white' : 'bg-card'}`}
    >
      <CardHeader>
        <CardDescription
          className={accent ? 'text-white/55' : 'text-muted-foreground'}
        >
          {label}
        </CardDescription>
        <CardAction>
          <div
            className={`grid size-9 place-items-center rounded-lg ${warning ? 'bg-[var(--danger-subtle)] text-[var(--danger-foreground)]' : accent ? 'bg-card/10 text-[#f0c254]' : 'bg-[var(--warning-subtle)] text-[var(--warning-foreground)]'}`}
          >
            <Icon className="size-4" />
          </div>
        </CardAction>
      </CardHeader>
      <CardContent>
        <p
          className={`font-display text-3xl font-semibold ${accent ? 'text-white' : 'text-card-foreground'}`}
        >
          {value}
        </p>
        <p
          className={`mt-2 text-xs ${accent ? 'text-white/60' : warning ? 'text-[var(--danger-foreground)]' : 'text-muted-foreground'}`}
        >
          {detail}
        </p>
      </CardContent>
    </Card>
  );
}

function Today({
  items,
  actions,
  roles,
  person,
  people,
  onOpen,
  setView,
}: {
  items: ContentItem[];
  actions: ActionItem[];
  roles: AppRole[];
  person: Person;
  people: Person[];
  onOpen: (id: string) => void;
  setView: (view: View) => void;
}) {
  const active = items.filter(
    (item) => item.lifecycle === 'Active' && isAssigned(item, person),
  );
  const approvals = actions.filter((action) => action.kind === 'approval');
  const assigned = actions.filter(
    (action) =>
      action.kind === 'work' ||
      action.kind === 'consultation' ||
      action.kind === 'feedback',
  );
  const overdue = active.filter(isOverdue);
  const stalled = active.filter(isFlowStalled);
  const averageAge = active.length
    ? active.reduce((sum, item) => sum + stageAgeHours(item), 0) / active.length
    : 0;
  return (
    <>
      <PageTitle
        eyebrow="YOUR WORK"
        title="Today"
        action={
          <HelpTip text="This view uses the signed-in person's stage assignments. It does not show the full workspace unless that work is assigned to them." />
        }
      />
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Your actions"
          value={String(actions.length)}
          detail="Personal to this login"
          icon={Sparkles}
          accent
        />
        <MetricCard
          label="Approval queue"
          value={String(approvals.length)}
          detail="Only sign-offs you can complete"
          icon={FileCheck2}
        />
        <MetricCard
          label="Overdue"
          value={String(overdue.length)}
          detail={
            overdue.length ? 'Needs attention today' : 'Everything on track'
          }
          icon={AlertTriangle}
          warning
        />
        <MetricCard
          label="Average stage age"
          value={formatFlowAge(averageAge)}
          detail={
            stalled.length
              ? `${stalled.length} need attention`
              : 'No bottleneck risk'
          }
          icon={CircleGauge}
          warning={stalled.length > 0}
        />
      </section>
      <section className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,.75fr)]">
        <div className="space-y-5">
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Approval queue</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {approvals.length ? (
                approvals.map(({ item, label }) => (
                  <ActionRow
                    key={item.id}
                    item={item}
                    label={label}
                    onOpen={onOpen}
                  />
                ))
              ) : (
                <EmptyState text="No approvals need you right now." />
              )}
            </CardContent>
          </Card>
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Your work and input</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {assigned.length ? (
                assigned.map(({ item, label, kind }) => (
                  <ActionRow
                    key={`${kind}-${item.id}`}
                    item={item}
                    label={label}
                    onOpen={onOpen}
                  />
                ))
              ) : (
                <EmptyState text="No work or consultations are waiting on you." />
              )}
            </CardContent>
          </Card>
        </div>
        <div className="space-y-5">
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Your flow</CardTitle>
              <CardAction>
                <HelpTip text="Stage age starts when a content item enters its current stage. Ad hoc work is flagged after 8 hours; standard work after 48 hours." />
              </CardAction>
            </CardHeader>
            <CardContent className="grid grid-cols-3 gap-3">
              <FlowNumber label="In progress" value={active.length} />
              <FlowNumber
                label="Stalled"
                value={stalled.length}
                danger={stalled.length > 0}
              />
              <FlowNumber
                label="Overdue"
                value={overdue.length}
                danger={overdue.length > 0}
              />
            </CardContent>
          </Card>
          <Card className="bg-[#202546] text-white ring-0">
            <CardHeader>
              <CardTitle>Pipeline pulse</CardTitle>
              <CardDescription className="text-white/55">
                {active.length} items assigned to {person.name}
              </CardDescription>
              <CardAction>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-white hover:bg-card/10 hover:text-white"
                  onClick={() => setView('pipeline')}
                >
                  Open board <ChevronRight />
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-3">
              {PIPELINE.map((stage) => (
                <button
                  key={stage}
                  onClick={() => setView('pipeline')}
                  className="flex w-full items-center gap-3 rounded-lg text-left"
                >
                  <span className="w-32 truncate text-sm text-white/70">
                    {stage}
                  </span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-card/10">
                    <span
                      className="block h-full rounded-full bg-[#eeaa2c]"
                      style={{
                        width: `${Math.max(8, (active.filter((item) => item.stage === stage).length / Math.max(1, active.length)) * 100)}%`,
                      }}
                    />
                  </span>
                  <strong className="w-4 text-sm">
                    {active.filter((item) => item.stage === stage).length}
                  </strong>
                </button>
              ))}
            </CardContent>
          </Card>
        </div>
      </section>
      {hasAnyRole(roles, ['Owner', 'Admin']) && (
        <TeamFlow people={people} items={items} onOpen={onOpen} />
      )}
    </>
  );
}

function FlowNumber({
  label,
  value,
  danger = false,
}: {
  label: string;
  value: number;
  danger?: boolean;
}) {
  return (
    <div className="rounded-xl bg-muted p-3 text-center">
      <p
        className={`font-display text-2xl font-semibold ${danger ? 'text-[var(--danger-foreground)]' : 'text-card-foreground'}`}
      >
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function TeamFlow({
  people,
  items,
  onOpen,
}: {
  people: Person[];
  items: ContentItem[];
  onOpen: (id: string) => void;
}) {
  const rows = people
    .map((person) => {
      const assigned = items.filter(
        (item) => item.lifecycle === 'Active' && ownsCurrentWork(item, person),
      );
      const oldest = [...assigned].sort(
        (a, b) => stageAgeHours(b) - stageAgeHours(a),
      )[0];
      return {
        person,
        assigned,
        stalled: assigned.filter(isFlowStalled).length,
        overdue: assigned.filter(isOverdue).length,
        averageAge: assigned.length
          ? assigned.reduce((sum, item) => sum + stageAgeHours(item), 0) /
            assigned.length
          : 0,
        handoffs: countRecentHandoffs(items, person),
        oldest,
      };
    })
    .filter((row) => row.assigned.length || row.handoffs)
    .sort(
      (a, b) =>
        b.stalled - a.stalled ||
        b.overdue - a.overdue ||
        b.averageAge - a.averageAge,
    );
  return (
    <Card className="mt-5 bg-card">
      <CardHeader>
        <CardTitle>Team flow</CardTitle>
        <CardDescription>
          Current ownership and handoffs completed in the last 30 days
        </CardDescription>
        <CardAction>
          <HelpTip text="A bottleneck risk means the person owns work that is overdue or has remained in the same stage longer than the route target." />
        </CardAction>
      </CardHeader>
      <CardContent className="overflow-x-auto px-0 sm:px-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Current work</TableHead>
              <TableHead>Average age</TableHead>
              <TableHead>Handoffs · 30d</TableHead>
              <TableHead>Attention</TableHead>
              <TableHead>Oldest item</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={row.person.id}
                className={row.oldest ? 'cursor-pointer' : ''}
                onClick={() => row.oldest && onOpen(row.oldest.id)}
              >
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <Avatar person={row.person} />
                    <span className="font-medium">{row.person.name}</span>
                  </div>
                </TableCell>
                <TableCell>{row.assigned.length}</TableCell>
                <TableCell>{formatFlowAge(row.averageAge)}</TableCell>
                <TableCell>{row.handoffs}</TableCell>
                <TableCell>
                  {row.stalled || row.overdue ? (
                    <Badge variant="destructive">
                      {row.stalled} stalled · {row.overdue} overdue
                    </Badge>
                  ) : (
                    <Badge variant="secondary">On track</Badge>
                  )}
                </TableCell>
                <TableCell className="max-w-64">
                  <p className="truncate text-sm font-medium">
                    {row.oldest?.title ?? '—'}
                  </p>
                  {row.oldest && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {row.oldest.stage} ·{' '}
                      {formatFlowAge(stageAgeHours(row.oldest))}
                    </p>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function ActionRow({
  item,
  label,
  onOpen,
}: {
  item: ContentItem;
  label: string;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      onClick={() => onOpen(item.id)}
      className="flex w-full items-center justify-between gap-4 rounded-xl border border-border p-3.5 text-left transition hover:border-[#dfa126]/60 hover:bg-muted"
    >
      <div className="min-w-0">
        <div className="mb-1.5 flex flex-wrap gap-2">
          <Badge className="bg-[var(--warning-subtle)] text-[var(--warning-foreground)]">
            {label}
          </Badge>
          {isOverdue(item) && <Badge variant="destructive">Overdue</Badge>}
        </div>
        <p className="truncate text-sm font-semibold text-card-foreground">
          {item.title}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {item.stage} · {item.workflowStep} · {dueLabel(item)}
        </p>
        <RequestedBy item={item} />
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}
function RequestedBy({ item }: { item: ContentItem }) {
  if (item.status !== 'Pending approval' || !item.requestedBy) return null;
  return (
    <p className="mt-1 text-xs text-card-foreground">
      Requested by{' '}
      <span className="font-semibold">{item.requestedBy.name}</span>
    </p>
  );
}
/** Who wants the approval and who can give it, so people can reach each other. */
function ApprovalRequest({
  item,
  people,
  className,
}: {
  item: ContentItem;
  people: Person[];
  className?: string;
}) {
  if (item.status !== 'Pending approval') return null;
  return (
    <div
      className={`rounded-lg bg-[var(--warning-subtle)] px-2.5 py-2 text-sm text-[var(--warning-foreground)] ${className ?? ''}`}
    >
      <p>
        Approval requested by{' '}
        <span className="font-semibold">
          {item.requestedBy?.name ?? 'someone not recorded'}
        </span>
        {item.requestedAt && (
          <span className="block text-xs">{item.requestedAt}</span>
        )}
      </p>
      <p className="mt-1.5">
        Can be approved by{' '}
        <span className="font-semibold">{approverNames(item, people)}</span>
      </p>
    </div>
  );
}
function EmptyState({ text }: { text: string }) {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed border-border py-8 text-center">
      <CheckCircle2 className="mb-2 size-6 text-[#3b9171]" />
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

// oxlint-disable-next-line no-unused-vars -- kept as a compact reusable table for future embedded summaries
function ItemTable({
  items,
  onOpen,
}: {
  items: ContentItem[];
  onOpen: (id: string) => void;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Content</TableHead>
          <TableHead>Stage</TableHead>
          <TableHead>Accountable</TableHead>
          <TableHead>Due</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow
            key={item.id}
            className="cursor-pointer"
            onClick={() => onOpen(item.id)}
          >
            <TableCell className="min-w-[250px]">
              <p className="font-medium text-card-foreground">{item.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {contentTypeLabel(item)}
              </p>
            </TableCell>
            <TableCell>
              <div className="space-y-2">
                <StatusBadge item={item} />
                <p className="text-xs text-muted-foreground">{item.stage}</p>
              </div>
            </TableCell>
            <TableCell>
              <Owners people={item.accountable} />
            </TableCell>
            <TableCell
              className={
                isOverdue(item)
                  ? 'font-medium text-[var(--danger-foreground)]'
                  : 'text-muted-foreground'
              }
            >
              {dueLabel(item)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Pipeline({
  items,
  roles,
  person,
  people,
  archiveCount,
  canManageArchive,
  onOpen,
  onMove,
  onOpenArchive,
}: {
  items: ContentItem[];
  roles: AppRole[];
  person: Person;
  people: Person[];
  archiveCount: number;
  canManageArchive: boolean;
  onOpen: (id: string) => void;
  onMove: (item: ContentItem, stage: Stage) => void;
  onOpenArchive: () => void;
}) {
  const stageStyles = [
    'border-t-[#77809b] bg-[var(--pipeline-neutral)]',
    'border-t-[#dfa126] bg-[var(--pipeline-script)]',
    'border-t-[#4e91ad] bg-[var(--pipeline-shoot)]',
    'border-t-[#8b70ab] bg-[var(--pipeline-production)]',
    'border-t-[#3b9171] bg-[var(--pipeline-upload)]',
    'border-t-[#77809b] bg-[var(--pipeline-neutral)]',
  ];
  const columns: Array<
    | { key: Stage; stage: Stage; index: number }
    | { key: 'ad-hoc'; stage: 'Production'; index: 3 }
  > = [
    { key: 'Idea', stage: 'Idea', index: 0 },
    { key: 'Script', stage: 'Script', index: 1 },
    { key: 'Shoot', stage: 'Shoot', index: 2 },
    { key: 'ad-hoc', stage: 'Production', index: 3 },
    { key: 'Production', stage: 'Production', index: 3 },
    { key: 'Upload', stage: 'Upload', index: 4 },
    { key: 'Post-Upload', stage: 'Post-Upload', index: 5 },
  ];
  return (
    <>
      <PageTitle
        eyebrow="WORK"
        title="Content pipeline"
        action={
          <div className="flex items-center gap-2">
            {canManageArchive && (
              <Button variant="outline" size="sm" onClick={onOpenArchive}>
                <Archive /> Archive{archiveCount ? ` (${archiveCount})` : ''}
              </Button>
            )}
            <HelpTip text="Full production uses all six stages. Design work moves from Idea to Production. Same-day work enters the amber ad hoc checkpoint before Upload." />
          </div>
        }
      />
      <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-7 sm:px-7 lg:-mx-10 lg:px-10">
        <div className="grid min-w-max grid-cols-7 gap-4">
          {columns.map((column) => {
            const { stage, index } = column;
            const adHocLane = column.key === 'ad-hoc';
            const rows = items.filter(
              (item) =>
                item.stage === stage &&
                item.lifecycle === 'Active' &&
                (stage !== 'Production' ||
                  (adHocLane
                    ? item.workflowRoute === 'Ad hoc fast track'
                    : item.workflowRoute !== 'Ad hoc fast track')),
            );
            return (
              <section
                key={column.key}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const item = items.find(
                    (entry) =>
                      entry.id ===
                      event.dataTransfer.getData('text/content-item'),
                  );
                  if (item && !adHocLane) onMove(item, stage);
                }}
                className={`w-[286px] rounded-2xl border border-t-4 border-border p-3 ${
                  adHocLane
                    ? 'border-t-[#f0a62b] bg-[var(--warning-subtle)]'
                    : stageStyles[index]
                }`}
              >
                <div className="mb-3 flex items-center justify-between px-1 py-1">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--warning-foreground)]">
                      {adHocLane ? 'FAST TRACK' : `0${index + 1}`}
                    </p>
                    <h2 className="mt-0.5 text-base font-semibold text-card-foreground">
                      {adHocLane ? 'Ad hoc checkpoint' : stage}
                    </h2>
                    <p className="mt-1 max-w-[220px] text-[11px] leading-relaxed text-muted-foreground">
                      {adHocLane
                        ? 'Same-day readiness · approval · direct to Upload'
                        : STAGE_STEPS[stage]
                            .filter((step) => step !== 'Ad hoc publish check')
                            .join(' · ')}
                    </p>
                  </div>
                  <Badge className="bg-card text-card-foreground shadow-sm">
                    {rows.length}
                  </Badge>
                </div>
                <div className="space-y-3">
                  {rows.map((item) => {
                    const movable =
                      item.status === 'Pending approval'
                        ? canApproveItem(item, roles, person)
                        : canSubmitItem(item, roles, person);
                    const next = nextRouteStage(item);
                    const openFeedback = item.comments.filter(
                      (comment) =>
                        comment.stage === item.stage &&
                        comment.kind === 'Feedback' &&
                        !comment.resolved,
                    ).length;
                    const ageHours = stageAgeHours(item);
                    const stalled = isFlowStalled(item);
                    return (
                      <article
                        key={item.id}
                        className={`group rounded-xl border border-border bg-card p-3.5 shadow-[0_5px_18px_rgba(31,35,66,0.07)] transition hover:-translate-y-0.5 hover:shadow-md ${movable && next ? 'cursor-grab active:cursor-grabbing' : ''}`}
                      >
                        <div className="flex items-start gap-2">
                          <button
                            type="button"
                            aria-label={`Drag ${item.title}`}
                            draggable={Boolean(movable && next)}
                            disabled={!movable || !next}
                            onDragStart={(event) => {
                              event.dataTransfer.setData(
                                'text/content-item',
                                item.id,
                              );
                              event.dataTransfer.effectAllowed = 'move';
                            }}
                            className="mt-0.5 shrink-0 cursor-grab text-muted-foreground group-hover:text-muted-foreground disabled:cursor-default"
                          >
                            <GripVertical className="size-4" />
                          </button>
                          <button
                            onClick={() => onOpen(item.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="text-sm font-semibold leading-snug text-card-foreground">
                              {item.title}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {formatLabel(item)}
                            </p>
                          </button>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {item.workflowRoute === 'Ad hoc fast track' && (
                            <Badge className="bg-[#f0a62b] text-[#241a05]">
                              <Zap /> Ad hoc
                            </Badge>
                          )}
                          <PillarBadge pillar={item.pillar} />
                          <StatusBadge item={item} />
                          {openFeedback > 0 && (
                            <Badge variant="destructive">
                              {openFeedback} open feedback
                            </Badge>
                          )}
                          {stalled && (
                            <Badge variant="destructive">
                              <AlertTriangle /> Bottleneck risk
                            </Badge>
                          )}
                        </div>
                        <div className="mt-3 rounded-lg bg-muted px-2.5 py-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--warning-foreground)]">
                            Current checkpoint
                          </p>
                          <p className="mt-0.5 text-sm font-medium text-[var(--checkpoint-foreground)]">
                            {item.workflowStep}
                          </p>
                        </div>
                        <ApprovalRequest
                          item={item}
                          people={people}
                          className="mt-3"
                        />
                        <div className="mt-4 flex items-center justify-between gap-2">
                          <Owners people={item.accountable} />
                          <div className="text-right text-xs">
                            <span
                              className={`flex items-center justify-end gap-1 ${isOverdue(item) ? 'font-semibold text-[var(--danger-foreground)]' : 'text-muted-foreground'}`}
                            >
                              <Clock3 className="size-3.5" />
                              {dueLabel(item)}
                            </span>
                            <span
                              className={
                                stalled
                                  ? 'font-medium text-[var(--danger-foreground)]'
                                  : 'text-muted-foreground'
                              }
                            >
                              {formatFlowAge(ageHours)} in {item.stage}
                            </span>
                          </div>
                        </div>
                        {next && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={!movable}
                            onClick={() => onMove(item, next)}
                            className="mt-3 w-full justify-between text-muted-foreground"
                          >
                            {item.status === 'Pending approval'
                              ? 'Review handoff'
                              : item.stage === 'Upload'
                                ? 'Mark as posted'
                                : 'Submit handoff'}{' '}
                            <ArrowRight />
                          </Button>
                        )}
                      </article>
                    );
                  })}
                  {!rows.length && (
                    <div className="rounded-xl border border-dashed border-border bg-card/45 px-3 py-10 text-center text-sm text-muted-foreground">
                      {adHocLane
                        ? 'New same-day requests appear here'
                        : 'Drop the next item here'}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}

function ArchiveSheet({
  open,
  onOpenChange,
  items,
  onOpen,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: ContentItem[];
  onOpen: (id: string) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b px-5 py-5">
          <SheetTitle className="flex items-center gap-2 font-display text-2xl">
            <Archive className="size-5 text-[#b27708]" /> Archive
          </SheetTitle>
          <SheetDescription>
            Archived content is kept here with its comments, feedback, RACI and
            history. Open a card to restore it when needed.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-3 px-5 py-5">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpen(item.id)}
              className="w-full rounded-xl border border-border bg-card p-4 text-left transition hover:border-[#dfa126] hover:bg-muted"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-card-foreground">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatLabel(item)} · {item.stage}
                  </p>
                </div>
                <Badge variant="secondary" className="shrink-0">
                  Archived
                </Badge>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {item.archivedAt
                  ? `Archived ${new Date(item.archivedAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' })}`
                  : 'Archived record'}
                {item.archivedBy ? ` by ${item.archivedBy.name}` : ''}
              </p>
            </button>
          ))}
          {!items.length && <EmptyState text="No content has been archived." />}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// People deleted from the list stay on past cards but are no longer offered
// as new assignees, unless they are already selected.
function isListed(person: Person) {
  return person.accessStatus !== 'deleted';
}

const RACI_TERMS: Array<[keyof RaciAssignment, string]> = [
  ['responsible', 'Responsible'],
  ['accountable', 'Accountable'],
  ['consulted', 'Consulted'],
  ['informed', 'Informed'],
];

// Each person once per stage, with every part they play written in full,
// e.g. "Chahal: Responsible, Accountable".
function raciByPerson(assignment: RaciAssignment) {
  const rows = new Map<string, { person: Person; terms: string[] }>();
  for (const [key, term] of RACI_TERMS)
    for (const person of assignment[key]) {
      const row = rows.get(person.id) ?? { person, terms: [] };
      row.terms.push(term);
      rows.set(person.id, row);
    }
  return [...rows.values()];
}

function missingRaci(assignment: RaciAssignment) {
  return RACI_TERMS.slice(0, 2)
    .filter(([key]) => !assignment[key].length)
    .map(([, term]) => term);
}

function RaciPeople({ assignment }: { assignment: RaciAssignment }) {
  return (
    <div className="flex min-w-56 flex-col gap-1.5">
      {raciByPerson(assignment).map(({ person, terms }) => (
        <p key={person.id} className="text-sm">
          <span className="font-medium text-card-foreground">
            {person.name}
          </span>
          <span className="text-muted-foreground">: {terms.join(', ')}</span>
        </p>
      ))}
      {missingRaci(assignment).map((term) => (
        <Badge key={term} variant="destructive" className="w-fit">
          No one {term}
        </Badge>
      ))}
    </div>
  );
}

function ContentCalendar({
  items,
  importBatches,
  canImport,
  onImport,
  onExport,
  onOpen,
}: {
  items: ContentItem[];
  importBatches: CalendarImportBatch[];
  canImport: boolean;
  onImport: (file: File) => void;
  onExport: () => void;
  onOpen: (id: string) => void;
}) {
  const [month, setMonth] = useState(() => {
    const today = localDateKey(new Date());
    return new Date(`${today.slice(0, 7)}-01T12:00:00+05:30`);
  });
  const [selectedDay, setSelectedDay] = useState<string>();
  const scheduled = [...items]
    .filter((item) => item.lifecycle === 'Active' && item.dueAt)
    .sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? ''));
  const monthKey = localDateKey(month).slice(0, 7);
  const [year, monthNumber] = monthKey.split('-').map(Number);
  const firstDay = new Date(`${monthKey}-01T12:00:00+05:30`);
  const mondayOffset = (firstDay.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(year, monthNumber, 0).getDate();
  const cells: Array<string | null> = [
    ...Array.from({ length: mondayOffset }, () => null),
    ...Array.from(
      { length: daysInMonth },
      (_, index) => `${monthKey}-${String(index + 1).padStart(2, '0')}`,
    ),
  ];
  while (cells.length % 7) cells.push(null);
  const monthItems = scheduled.filter((item) =>
    localDateKey(new Date(item.dueAt as string)).startsWith(monthKey),
  );
  const selectedDayItems = selectedDay
    ? scheduled.filter(
        (item) => localDateKey(new Date(item.dueAt as string)) === selectedDay,
      )
    : [];
  const moveMonth = (offset: number) => {
    const nextMonth = monthNumber - 1 + offset;
    setMonth(
      new Date(
        `${new Date(Date.UTC(year, nextMonth, 1)).toISOString().slice(0, 7)}-01T12:00:00+05:30`,
      ),
    );
  };
  const resetMonth = () => {
    const today = localDateKey(new Date());
    setMonth(new Date(`${today.slice(0, 7)}-01T12:00:00+05:30`));
  };
  return (
    <>
      <PageTitle
        eyebrow="PLAN"
        title="Content calendar"
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canImport && (
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-medium text-card-foreground shadow-sm transition-colors hover:bg-muted">
                <FileUp className="size-4" /> Import calendar
                <input
                  type="file"
                  accept=".xlsx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) onImport(file);
                    event.currentTarget.value = '';
                  }}
                />
              </label>
            )}
            <Button
              variant="outline"
              size="lg"
              className="h-10 rounded-xl px-4"
              onClick={onExport}
            >
              <FileDown /> Export Excel
            </Button>
            <div className="grid size-10 place-items-center">
              <HelpTip
                text={`Admins can upload Excel up to ${EXCEL_IMPORT_LIMIT_BYTES / 1024 / 1024} MB or a text-based PDF up to ${PDF_IMPORT_LIMIT_BYTES / 1024 / 1024} MB, with at most ${CALENDAR_IMPORT_ROW_LIMIT.toLocaleString('en-IN')} dated rows. Matching rows are skipped safely.`}
              />
            </div>
          </div>
        }
      />
      {canImport && (
        <p className="-mt-4 mb-5 text-sm text-muted-foreground">
          Import .xlsx up to {EXCEL_IMPORT_LIMIT_BYTES / 1024 / 1024} MB or a
          text-based .pdf up to {PDF_IMPORT_LIMIT_BYTES / 1024 / 1024} MB ·
          maximum {CALENDAR_IMPORT_ROW_LIMIT.toLocaleString('en-IN')} dated
          items per upload
        </p>
      )}
      <Card className="bg-card">
        <CardHeader className="flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>
              {new Intl.DateTimeFormat('en-IN', {
                month: 'long',
                year: 'numeric',
                timeZone: 'Asia/Kolkata',
              }).format(month)}
            </CardTitle>
            <CardDescription>
              {monthItems.length} scheduled items
            </CardDescription>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={resetMonth}>
              Today
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous month"
              onClick={() => moveMonth(-1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next month"
              onClick={() => moveMonth(1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto px-0 sm:px-4">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-7 border-b border-border bg-muted/60">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                <div
                  key={day}
                  className="px-2 py-2 text-center text-xs font-semibold text-muted-foreground"
                >
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 border-l border-border">
              {cells.map((key, index) => {
                const dayItems = key
                  ? monthItems.filter(
                      (item) =>
                        localDateKey(new Date(item.dueAt as string)) === key,
                    )
                  : [];
                const today = key === localDateKey(new Date());
                return (
                  <div
                    key={key ?? `blank-${index}`}
                    className={`min-h-32 border-b border-r border-border p-2 ${key ? 'bg-card' : 'bg-muted/25'}`}
                  >
                    {key && (
                      <>
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            aria-label={`Open ${dayItems.length} scheduled item${dayItems.length === 1 ? '' : 's'} for ${key}`}
                            onClick={() => setSelectedDay(key)}
                            className={`grid size-7 place-items-center rounded-full text-sm font-medium ${today ? 'bg-[#dfa126] text-[#211a08]' : 'text-card-foreground'}`}
                          >
                            {Number(key.slice(-2))}
                          </button>
                          {dayItems.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedDay(key)}
                              className="rounded px-1.5 py-0.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-card-foreground"
                            >
                              {dayItems.length} scheduled
                            </button>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          {dayItems.slice(0, 3).map((item) => (
                            <button
                              key={item.id}
                              onClick={() => onOpen(item.id)}
                              className={`w-full rounded-md border px-2 py-1.5 text-left text-xs transition hover:border-[#dfa126] ${item.workflowRoute === 'Ad hoc fast track' ? 'border-[#dfa126]/55 bg-[var(--warning-subtle)]' : 'border-border bg-muted/65'}`}
                            >
                              <span className="block truncate font-medium">
                                {item.title}
                              </span>
                              <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                                {platformLabel(item)} · {item.stage}
                              </span>
                            </button>
                          ))}
                          {dayItems.length > 3 && (
                            <button
                              type="button"
                              onClick={() => setSelectedDay(key)}
                              className="w-full rounded px-1 py-1 text-left text-xs font-medium text-[var(--warning-foreground)] hover:bg-[var(--warning-subtle)]"
                            >
                              +{dayItems.length - 3} more
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>
      <Dialog
        open={Boolean(selectedDay)}
        onOpenChange={(open) => !open && setSelectedDay(undefined)}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              {selectedDay
                ? new Intl.DateTimeFormat('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  }).format(new Date(`${selectedDay}T12:00:00+05:30`))
                : 'Day agenda'}
            </DialogTitle>
            <DialogDescription>
              {selectedDayItems.length} scheduled content{' '}
              {selectedDayItems.length === 1 ? 'item' : 'items'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {selectedDayItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedDay(undefined);
                  onOpen(item.id);
                }}
                className="flex w-full items-start justify-between gap-3 rounded-xl border border-border bg-card p-3.5 text-left transition hover:border-[#dfa126] hover:bg-muted/50"
              >
                <span className="min-w-0">
                  <span className="block font-semibold text-card-foreground">
                    {item.title}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {formatLabel(item)} · {item.stage}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {item.accountable.length
                      ? `Accountable: ${item.accountable.map((person) => person.name).join(', ')}`
                      : 'Accountable owner not assigned'}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {item.workflowRoute === 'Ad hoc fast track' && (
                    <Badge className="bg-[var(--warning-subtle)] text-[var(--warning-foreground)]">
                      Ad hoc
                    </Badge>
                  )}
                  <ChevronRight className="size-4 text-muted-foreground" />
                </span>
              </button>
            ))}
            {!selectedDayItems.length && (
              <EmptyState text="No content is scheduled for this day." />
            )}
          </div>
        </DialogContent>
      </Dialog>
      {canImport && (
        <Collapsible>
          <Card className="mt-5 bg-card">
            <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left">
              <div>
                <p className="font-semibold text-card-foreground">
                  Monthly imports
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {importBatches.length
                    ? `${importBatches.length} recent uploads recorded`
                    : 'No upload recorded yet'}
                </p>
              </div>
              <ChevronDown className="size-4 text-muted-foreground" />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <CardContent className="border-t border-border pt-4">
                <div className="space-y-2">
                  {importBatches.slice(0, 6).map((batch) => (
                    <div
                      key={batch.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
                    >
                      <div>
                        <p className="text-sm font-medium">
                          {batch.sourceName}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {new Intl.DateTimeFormat('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                            timeZone: 'Asia/Kolkata',
                          }).format(new Date(batch.importedAt))}{' '}
                          · {batch.importedBy.name}
                        </p>
                      </div>
                      <div className="text-right text-sm">
                        <p className="font-medium">
                          {batch.importedCount} added
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {batch.skippedCount} matching rows skipped
                        </p>
                      </div>
                    </div>
                  ))}
                  {!importBatches.length && (
                    <EmptyState text="Upload the team's monthly calendar when it is ready." />
                  )}
                </div>
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>
      )}
    </>
  );
}

function Requests({
  requests,
  canCreate,
  onCreate,
}: {
  requests: DepartmentRequest[];
  canCreate: boolean;
  onCreate: (request: Omit<DepartmentRequest, 'id' | 'status'>) => void;
}) {
  const [department, setDepartment] = useState('Admissions');
  const [requester, setRequester] = useState('');
  const [request, setRequest] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [priority, setPriority] = useState<'Normal' | 'Urgent'>('Normal');
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!requester.trim() || !request.trim() || !neededBy) return;
    onCreate({
      department,
      requester: requester.trim(),
      request: request.trim(),
      neededBy,
      priority,
    });
    setRequester('');
    setRequest('');
    setNeededBy('');
  };
  return (
    <>
      <PageTitle
        eyebrow="CONTENT REQUESTS"
        title="A clean front door for every department."
        description="Requests arrive with an owner, deadline and priority before the content team plans them into Idea."
      />
      <div className="grid gap-5 xl:grid-cols-[.78fr_1.22fr]">
        <Card className="h-fit bg-card">
          <CardHeader>
            <CardTitle>New request</CardTitle>
            <CardDescription>
              For admissions, academics, events and other AAFM India teams.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canCreate ? (
              <form onSubmit={submit} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label className="mb-1.5">Department</Label>
                    <NativeSelect
                      value={department}
                      onChange={(event) => setDepartment(event.target.value)}
                      className="w-full"
                    >
                      <NativeSelectOption>Admissions</NativeSelectOption>
                      <NativeSelectOption>Academic Team</NativeSelectOption>
                      <NativeSelectOption>Events</NativeSelectOption>
                      <NativeSelectOption>
                        Corporate Relations
                      </NativeSelectOption>
                      <NativeSelectOption>Other</NativeSelectOption>
                    </NativeSelect>
                  </div>
                  <div>
                    <Label className="mb-1.5">Requested by</Label>
                    <Input
                      value={requester}
                      onChange={(event) => setRequester(event.target.value)}
                      placeholder="Name"
                      required
                    />
                  </div>
                </div>
                <div>
                  <Label className="mb-1.5">What is needed?</Label>
                  <Textarea
                    value={request}
                    onChange={(event) => setRequest(event.target.value)}
                    placeholder="Describe the content and intended outcome"
                    required
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label className="mb-1.5">Needed by</Label>
                    <Input
                      type="date"
                      value={neededBy}
                      onChange={(event) => setNeededBy(event.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label className="mb-1.5">Priority</Label>
                    <NativeSelect
                      value={priority}
                      onChange={(event) =>
                        setPriority(event.target.value as 'Normal' | 'Urgent')
                      }
                      className="w-full"
                    >
                      <NativeSelectOption>Normal</NativeSelectOption>
                      <NativeSelectOption>Urgent</NativeSelectOption>
                    </NativeSelect>
                  </div>
                </div>
                <Button type="submit" className="w-full">
                  <Send /> Submit request
                </Button>
              </form>
            ) : (
              <Alert>
                <ShieldCheck />
                <AlertTitle>Read-only access</AlertTitle>
                <AlertDescription>
                  An Owner, Admin or Content Producer can submit a request.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardHeader>
            <CardTitle>Request queue</CardTitle>
            <CardDescription>
              {requests.length} requests received across departments
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {requests.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-border p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="secondary">{item.department}</Badge>
                      {item.priority === 'Urgent' && (
                        <Badge className="bg-[var(--danger-subtle)] text-[var(--danger-foreground)]">
                          Urgent
                        </Badge>
                      )}
                      <Badge className="bg-muted text-card-foreground">
                        {item.status}
                      </Badge>
                    </div>
                    <p className="mt-3 font-medium text-card-foreground">
                      {item.request}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {item.requester} · Needed {item.neededBy}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

// oxlint-disable-next-line no-unused-vars -- kept as an alternate focused queue component
function MyActions({
  actions,
  onOpen,
}: {
  actions: ActionItem[];
  onOpen: (id: string) => void;
}) {
  const direct = actions.filter(
    (action) =>
      action.kind === 'approval' ||
      action.kind === 'work' ||
      action.kind === 'consultation',
  );
  return (
    <>
      <PageTitle
        eyebrow="MY ACTIONS"
        title="Everything you need to act on."
        description="One personal queue, shaped automatically by your login, roles and assignments."
      />
      {!actions.length && (
        <Card className="border-dashed bg-card">
          <CardContent className="grid place-items-center py-14 text-center">
            <CheckCircle2 className="mb-3 size-8 text-[#3b9171]" />
            <p className="font-medium text-card-foreground">
              You are all caught up.
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              New assignments and approvals will appear here.
            </p>
          </CardContent>
        </Card>
      )}
      {direct.length > 0 && (
        <section className="mb-7">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-base font-semibold text-card-foreground">
              Next up
            </h2>
            <Badge variant="secondary">{direct.length}</Badge>
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
            {direct.map(({ item, label, kind }) => (
              <button
                key={`${kind}-${item.id}`}
                onClick={() => onOpen(item.id)}
                className="flex w-full items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="min-w-0">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Badge
                      className={
                        kind === 'approval'
                          ? 'bg-[#1f2342] text-white'
                          : 'bg-[var(--warning-subtle)] text-[var(--warning-foreground)]'
                      }
                    >
                      {label}
                    </Badge>
                    {isOverdue(item) && (
                      <Badge variant="destructive">Overdue</Badge>
                    )}
                  </div>
                  <p className="font-semibold text-card-foreground">
                    {item.title}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {item.stage} · {dueLabel(item)}
                  </p>
                  <RequestedBy item={item} />
                </div>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

// oxlint-disable-next-line no-unused-vars -- retained for a future standalone monitoring route
function Monitoring({
  items,
  onOpen,
  onSave,
}: {
  items: ContentItem[];
  onOpen: (id: string) => void;
  onSave: (item: ContentItem, values: MetricDraft) => void;
}) {
  const missing = items.filter(
    (item) => item.stage === 'Post-Upload' && item.metrics.length === 0,
  );
  const recorded = items.filter((item) => item.metrics.length > 0);
  return (
    <>
      <PageTitle
        eyebrow="POST-UPLOAD METRICS"
        title="Close the feedback loop."
        description="Add dated performance snapshots now; the model is ready for automated platform pulls later."
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_.75fr]">
        <div className="space-y-4">
          <h2 className="text-base font-semibold text-card-foreground">
            Missing a metrics entry{' '}
            <Badge className="ml-2 bg-[var(--danger-subtle)] text-[var(--danger-foreground)]">
              {missing.length}
            </Badge>
          </h2>
          {missing.map((item) => (
            <MetricsCard
              key={item.id}
              item={item}
              onSave={onSave}
              onOpen={onOpen}
            />
          ))}
        </div>
        <Card className="h-fit bg-card">
          <CardHeader>
            <CardTitle>Latest snapshots</CardTitle>
            <CardDescription>Manually recorded performance</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {recorded.flatMap((item) =>
              item.metrics.slice(0, 1).map((metric) => (
                <button
                  onClick={() => onOpen(item.id)}
                  key={metric.id}
                  className="w-full rounded-xl bg-background p-4 text-left"
                >
                  <p className="text-sm font-medium text-card-foreground">
                    {item.title}
                  </p>
                  <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                    <MiniStat label="Views" value={metric.views} />
                    <MiniStat label="Likes" value={metric.likes} />
                    <MiniStat label="Comments" value={metric.comments} />
                    <MiniStat label="Shares" value={metric.shares} />
                  </div>
                </button>
              )),
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
function MetricsCard({
  item,
  onSave,
  onOpen,
}: {
  item: ContentItem;
  onSave: (item: ContentItem, values: MetricDraft) => void;
  onOpen: (id: string) => void;
}) {
  const [values, setValues] = useState({
    views: 0,
    likes: 0,
    comments: 0,
    shares: 0,
  });
  return (
    <Card className="bg-card">
      <CardHeader>
        <CardTitle>{item.title}</CardTitle>
        <CardDescription>
          {platformLabel(item)} · Posted{' '}
          {item.publishedAt
            ? dueLabel({ ...item, dueAt: item.publishedAt })
            : 'recently'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.keys(values).map((key) => (
            <div key={key}>
              <Label className="mb-1.5 capitalize">{key}</Label>
              <Input
                type="number"
                min="0"
                value={values[key as keyof typeof values]}
                onChange={(event) =>
                  setValues({ ...values, [key]: Number(event.target.value) })
                }
              />
            </div>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <Button
            onClick={() =>
              onSave(item, {
                platform: item.platform,
                contentUrl: publishedPost(item, item.platform)?.url,
                recordedOn: new Date().toISOString().slice(0, 10),
                reach: 0,
                impressions: 0,
                saves: 0,
                watchTimeMinutes: 0,
                followerChange: 0,
                ...values,
              })
            }
          >
            Save quick snapshot
          </Button>
          <Button variant="ghost" onClick={() => onOpen(item.id)}>
            Open item
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="font-display text-lg font-semibold text-card-foreground">
        {new Intl.NumberFormat('en-IN', { notation: 'compact' }).format(value)}
      </p>
      <p className="text-[10px] text-muted-foreground">{label}</p>
    </div>
  );
}

// oxlint-disable-next-line no-unused-vars -- retained for a future stakeholder-only route
function Stakeholder({ items }: { items: ContentItem[] }) {
  const active = items.filter((item) => item.lifecycle === 'Active');
  const overrides = items.flatMap((item) =>
    item.history
      .filter((event) => event.flagged)
      .map((event) => ({ item, event })),
  );
  return (
    <>
      <PageTitle
        eyebrow="READ-ONLY OVERVIEW"
        title="The signal, without the noise."
        description="A clean view of delivery health, current accountability and exceptional overrides."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Active items"
          value={String(active.length)}
          detail="All stages"
          icon={CircleGauge}
        />
        <MetricCard
          label="Posted today"
          value={String(
            items.filter((item) => item.publishedAt?.startsWith('2026-09-07'))
              .length,
          )}
          detail="Asia/Kolkata"
          icon={UploadCloud}
        />
        <MetricCard
          label="Overdue"
          value={String(active.filter(isOverdue).length)}
          detail="Needs intervention"
          icon={AlertTriangle}
          warning
        />
        <MetricCard
          label="Recent overrides"
          value={String(overrides.length)}
          detail="Approved by the Owner instead"
          icon={ShieldCheck}
          accent
        />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card className="bg-card">
          <CardHeader>
            <CardTitle>Who is accountable</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {active.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-4 rounded-xl border border-border p-3"
              >
                <div>
                  <p className="text-sm font-medium text-card-foreground">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.stage}
                  </p>
                </div>
                <Owners people={item.accountable} />
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardHeader>
            <CardTitle>Recent overrides</CardTitle>
            <CardDescription>
              Moved forward by the Owner without the usual approval
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {overrides.map(({ item, event }) => (
              <Alert
                key={item.id}
                className="border-[#dfa126]/40 bg-[var(--warning-subtle)] text-[var(--warning-foreground)]"
              >
                <AlertTriangle />
                <AlertTitle>{item.title}</AlertTitle>
                <AlertDescription>
                  {event.note} · {event.actor}
                </AlertDescription>
              </Alert>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
function People({
  people,
  demoMode,
  busy,
  canManageAccess,
  currentUserId,
  isPrimaryAccessOwner,
  onInvite,
  onInvitePerson,
  onManage,
  onRemovePerson,
  onDeletePerson,
  onApprove,
  onReject,
  onToggleAkhilOwner,
}: {
  people: Person[];
  demoMode: boolean;
  busy: boolean;
  canManageAccess: boolean;
  currentUserId: string;
  isPrimaryAccessOwner: boolean;
  onInvite: () => void;
  onInvitePerson: (person: Person) => void;
  onManage: (person: Person, active: boolean, roles: AppRole[]) => void;
  onRemovePerson: (person: Person) => void;
  onDeletePerson: (person: Person) => void;
  onApprove: (person: Person) => void;
  onReject: (person: Person) => void;
  onToggleAkhilOwner: (person: Person, enabled: boolean) => void;
}) {
  const [selectedPersonId, setSelectedPersonId] = useState<string>();
  const [removeTarget, setRemoveTarget] = useState<Person>();
  const [deleteTarget, setDeleteTarget] = useState<Person>();
  const selectedPerson = people.find(
    (person) => person.id === selectedPersonId,
  );
  const pendingPeople = people.filter(
    (person) => person.hasLogin && person.accessStatus === 'pending',
  );
  const rejectedPeople = people.filter(
    (person) => person.accessStatus === 'rejected',
  );
  const teamPeople = people.filter(
    (person) =>
      person.accessStatus !== 'rejected' && person.accessStatus !== 'deleted',
  );
  return (
    <>
      <PageTitle
        eyebrow="PEOPLE & ACCESS"
        title="Team access"
        action={
          <div className="flex items-center gap-2">
            {demoMode && <Badge variant="outline">Demo data</Badge>}
            <HelpTip text="Admins can approve, reject, restore and revoke access and assign responsibilities for non-Admin teammates. Only Aditi can grant or change the Admin role and Owner access." />
            {canManageAccess ? (
              <Button onClick={onInvite}>
                <Plus /> Add or invite teammate
              </Button>
            ) : (
              <Badge variant="outline">Open a team member to invite</Badge>
            )}
          </div>
        }
      />
      {pendingPeople.length > 0 && (
        <Card className="mb-5 border-[#dfa126]/45 bg-[var(--warning-subtle)]">
          <CardHeader>
            <CardTitle className="text-[var(--warning-foreground)]">
              Pending access requests
            </CardTitle>
            <CardDescription>
              Approve only the person whose identity and saved responsibility
              you recognise. Admin access always requires Aditi.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingPeople.map((person) => {
              const needsOwner = person.roles.includes('Admin');
              const hasRole = person.roles.length > 0;
              const canApprove =
                hasRole && (!needsOwner || isPrimaryAccessOwner);
              return (
                <div
                  key={person.id}
                  className="flex flex-col gap-3 rounded-xl border border-[#dfa126]/35 bg-card p-4 sm:flex-row sm:items-center"
                >
                  <Avatar person={person} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-card-foreground">
                      {person.name}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {person.email}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {person.roles.map((role) => (
                        <Badge key={role} variant="outline">
                          {role}
                        </Badge>
                      ))}
                      {!hasRole && (
                        <Badge variant="outline">
                          Aditi must assign a responsibility
                        </Badge>
                      )}
                      {needsOwner && !isPrimaryAccessOwner && (
                        <Badge variant="outline">Aditi approval required</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      disabled={busy || (needsOwner && !isPrimaryAccessOwner)}
                      onClick={() => onReject(person)}
                    >
                      Reject
                    </Button>
                    <Button
                      disabled={busy || !canApprove}
                      onClick={() => onApprove(person)}
                    >
                      Approve
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
      {canManageAccess && rejectedPeople.length > 0 && (
        <Card className="mb-5 bg-card">
          <CardHeader>
            <CardTitle>Removed and rejected people</CardTitle>
            <CardDescription>
              Rejected by mistake? Restore access to put the person back on the
              team. They need at least one responsibility, and Admin access
              always requires Aditi. Delete removes an entry from this list for
              good; past cards and history keep the name.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {rejectedPeople.map((person) => {
              const needsOwner = person.roles.includes('Admin');
              const hasRole = person.roles.length > 0;
              const canRestore =
                hasRole && (!needsOwner || isPrimaryAccessOwner);
              return (
                <div
                  key={person.id}
                  className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center"
                >
                  <Avatar person={person} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-card-foreground">
                      {person.name}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {person.email}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {person.roles.map((role) => (
                        <Badge key={role} variant="outline">
                          {role}
                        </Badge>
                      ))}
                      {!hasRole && (
                        <Badge variant="outline">
                          Open the person to assign a responsibility
                        </Badge>
                      )}
                      {needsOwner && !isPrimaryAccessOwner && (
                        <Badge variant="outline">Aditi approval required</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setSelectedPersonId(person.id)}
                    >
                      Open
                    </Button>
                    <Button
                      disabled={busy || !canRestore}
                      onClick={() => onApprove(person)}
                    >
                      Restore access
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={busy || (needsOwner && !isPrimaryAccessOwner)}
                      aria-label={`Delete ${person.name} from the list`}
                      onClick={() => setDeleteTarget(person)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
      <Card className="overflow-hidden bg-card">
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Person</TableHead>
                <TableHead>Responsibility</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Access</TableHead>
                <TableHead className="w-20 text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {teamPeople.map((person) => (
                <TableRow
                  key={`${person.id}-${person.hasLogin}-${person.isActive}-${person.roles.join(':')}`}
                  className="cursor-pointer"
                  onClick={() => setSelectedPersonId(person.id)}
                >
                  <TableCell className="min-w-52">
                    <div className="flex items-center gap-3">
                      <Avatar person={person} />
                      <div>
                        <p className="font-medium text-card-foreground">
                          {person.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {person.email || 'Email not added'}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-sm text-sm text-muted-foreground">
                    <span className="line-clamp-2">
                      {person.responsibility || 'Responsibility to be assigned'}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex min-w-40 flex-wrap gap-1.5">
                      {person.roles.map((role) => (
                        <Badge
                          key={role}
                          variant={role === 'Owner' ? 'default' : 'outline'}
                        >
                          {role}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        person.isActive === false || !person.hasLogin
                          ? 'outline'
                          : 'secondary'
                      }
                    >
                      {accessLabel(person)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Open ${person.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedPersonId(person.id);
                      }}
                    >
                      <ChevronRight />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Sheet
        open={Boolean(selectedPerson)}
        onOpenChange={(open) => !open && setSelectedPersonId(undefined)}
      >
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-lg"
        >
          <SheetHeader className="border-b border-border pr-12">
            <SheetTitle>Person and access</SheetTitle>
            <SheetDescription>
              Review responsibilities, invitation status and app permissions.
            </SheetDescription>
          </SheetHeader>
          {selectedPerson && (
            <div className="p-4 pt-0">
              <AccessCard
                person={selectedPerson}
                busy={busy}
                canManage={canManageAccess}
                isSelf={selectedPerson.id === currentUserId}
                isPrimaryAccessOwner={isPrimaryAccessOwner}
                onInvite={() => onInvitePerson(selectedPerson)}
                onManage={onManage}
                onRemove={(person) => setRemoveTarget(person)}
                onApprove={onApprove}
                onToggleAkhilOwner={onToggleAkhilOwner}
              />
            </div>
          )}
        </SheetContent>
      </Sheet>
      <Dialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(undefined)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove this person from the tracker?</DialogTitle>
            <DialogDescription>
              {removeTarget?.name} will be removed from the team list and will
              not be able to use the app. Their past content assignments,
              comments and history stay in the tracker. You can restore them
              later from Removed and rejected people.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRemoveTarget(undefined)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                if (!removeTarget) return;
                onRemovePerson(removeTarget);
                setRemoveTarget(undefined);
              }}
            >
              Remove from tracker
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(undefined)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this person from the list?</DialogTitle>
            <DialogDescription>
              {deleteTarget?.name} will disappear from People &amp; Access and
              can no longer be restored from here. Their name stays on past
              cards, comments and history. If they are still a default owner in
              Settings, replace them there first.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(undefined)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                if (!deleteTarget) return;
                onDeletePerson(deleteTarget);
                setDeleteTarget(undefined);
              }}
            >
              Delete from list
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function AccessCard({
  person,
  busy,
  canManage: canManageAccess,
  isSelf,
  isPrimaryAccessOwner,
  onInvite,
  onManage,
  onRemove,
  onApprove,
  onToggleAkhilOwner,
}: {
  person: Person;
  busy: boolean;
  canManage: boolean;
  isSelf: boolean;
  isPrimaryAccessOwner: boolean;
  onInvite: () => void;
  onManage: (person: Person, active: boolean, roles: AppRole[]) => void;
  onRemove: (person: Person) => void;
  onApprove: (person: Person) => void;
  onToggleAkhilOwner: (person: Person, enabled: boolean) => void;
}) {
  const isOwner = person.roles.includes('Owner');
  const isAkhil = person.email.toLowerCase() === 'akhil@buildablelabs.com';
  // Admins manage everyone except Admins and themselves; only Aditi can.
  const lockedToAditi =
    !isPrimaryAccessOwner && (isSelf || person.roles.includes('Admin'));
  const canManage = canManageAccess && !lockedToAditi;
  const [active, setActive] = useState(person.isActive !== false);
  const [roles, setRoles] = useState<AppRole[]>(
    person.roles.filter((role) => role !== 'Owner'),
  );
  const assignable: Exclude<AppRole, 'Owner'>[] = [
    ...(isPrimaryAccessOwner ? (['Admin'] as const) : []),
    'Content Producer',
    'Content Approver',
    'Monitoring',
    'Read-only Stakeholder',
  ];
  return (
    <Card className={`bg-card ${isOwner ? 'ring-1 ring-[#dfa126]/50' : ''}`}>
      <CardHeader>
        <div className="flex items-start gap-3">
          <Avatar person={person} />
          <div className="min-w-0 flex-1">
            <CardTitle className="truncate">{person.name}</CardTitle>
            <CardDescription className="truncate">
              {person.email || 'No email added yet'}
            </CardDescription>
          </div>
          {isOwner && <Badge className="bg-[#1f2342] text-white">Owner</Badge>}
        </div>
        {person.responsibility && (
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {person.responsibility}
          </p>
        )}
        {person.phone && (
          <a
            href={`tel:${person.phone.replace(/[^+0-9]/g, '')}`}
            className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-card-foreground hover:underline"
          >
            <Phone className="size-4" /> {person.phone}
          </a>
        )}
      </CardHeader>
      <CardContent>
        {canManage && isPrimaryAccessOwner && isAkhil && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-[#dfa126]/45 bg-[var(--warning-subtle)] p-3">
            <div>
              <p className="text-sm font-semibold text-[var(--warning-foreground)]">
                Owner access
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Only you can grant or remove this access for Akhil.
              </p>
            </div>
            <Checkbox
              aria-label="Give Akhil Owner access"
              checked={isOwner}
              disabled={busy || !person.hasLogin || person.isActive === false}
              onCheckedChange={(checked) =>
                onToggleAkhilOwner(person, Boolean(checked))
              }
            />
          </div>
        )}
        {isOwner ? (
          <p className="rounded-xl bg-[var(--warning-subtle)] p-3 text-sm text-[var(--warning-foreground)]">
            {isAkhil && canManage
              ? 'Akhil currently has Owner access. Unchecking the option above removes only Owner access; his Admin role remains.'
              : isAkhil
                ? 'Owner access is active. Only Aditi can remove it.'
                : 'Protected full-access ID. Aditi’s primary Owner access cannot be changed here.'}
          </p>
        ) : canManage ? (
          <>
            {person.hasLogin &&
              (person.accessStatus === 'rejected' ||
                person.accessStatus === 'pending') && (
                <div className="mb-3 rounded-xl border border-[#dfa126]/45 bg-[var(--warning-subtle)] p-3">
                  <p className="text-sm font-semibold text-[var(--warning-foreground)]">
                    {person.accessStatus === 'rejected'
                      ? 'Access was rejected'
                      : 'Awaiting approval'}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {person.roles.includes('Admin') && !isPrimaryAccessOwner
                      ? 'Admin access can only be approved by Aditi.'
                      : person.roles.length === 0
                        ? 'Assign a responsibility below and save, then approve.'
                        : person.accessStatus === 'rejected'
                          ? 'Restore access to let this person sign in again.'
                          : 'Approve to let this person sign in.'}
                  </p>
                  <Button
                    className="mt-2 w-full"
                    disabled={
                      busy ||
                      person.roles.length === 0 ||
                      (person.roles.includes('Admin') && !isPrimaryAccessOwner)
                    }
                    onClick={() => onApprove(person)}
                  >
                    {person.accessStatus === 'rejected'
                      ? 'Restore access'
                      : 'Approve access'}
                  </Button>
                </div>
              )}
            <div className="mb-3 flex items-center justify-between rounded-xl border border-border p-3 text-sm font-medium">
              <span>
                {person.hasLogin
                  ? 'App access (untick to revoke)'
                  : 'Invite required'}
              </span>
              <Checkbox
                aria-label="Toggle app access"
                checked={active}
                disabled={!person.hasLogin}
                onCheckedChange={(checked) => setActive(Boolean(checked))}
              />
            </div>
            <div className="space-y-2">
              {assignable.map((role) => (
                <label
                  key={role}
                  className="flex cursor-pointer items-center gap-2.5 text-sm text-muted-foreground"
                >
                  <Checkbox
                    checked={roles.includes(role)}
                    onCheckedChange={(checked) =>
                      setRoles(
                        checked
                          ? [...roles, role]
                          : roles.filter((entry) => entry !== role),
                      )
                    }
                  />
                  {role}
                </label>
              ))}
            </div>
            <Button
              className="mt-4 w-full"
              disabled={(active && roles.length === 0) || !person.hasLogin}
              onClick={() =>
                onManage(person, person.hasLogin ? active : false, roles)
              }
            >
              {person.hasLogin ? 'Save access' : 'Save after invitation'}
            </Button>
            {person.accessStatus !== 'rejected' && !isOwner && (
              <Button
                variant="destructive"
                className="mt-2 w-full"
                disabled={busy}
                onClick={() => onRemove(person)}
              >
                Remove from tracker
              </Button>
            )}
            <Button
              variant="outline"
              className="mt-2 w-full"
              disabled={busy}
              onClick={onInvite}
            >
              <Send />{' '}
              {person.hasLogin ? 'Resend invitation' : 'Add email & invite'}
            </Button>
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-border p-3 text-sm">
              <span>App access</span>
              <Badge
                variant={person.isActive === false ? 'outline' : 'secondary'}
              >
                {accessLabel(person)}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              {person.roles.map((role) => (
                <Badge key={role} variant="outline">
                  {role}
                </Badge>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              {canManageAccess && lockedToAditi
                ? 'Only Aditi can change an Admin’s access or her own.'
                : 'Admins and Owners manage existing access.'}
            </p>
            {!person.hasLogin && (
              <Button variant="outline" className="w-full" onClick={onInvite}>
                <Send /> Add email & invite
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function accessLabel(person: Person) {
  if (!person.hasLogin) return 'Not invited';
  if (person.accessStatus === 'pending') return 'Awaiting approval';
  if (person.accessStatus === 'rejected') return 'Rejected';
  if (person.accessStatus === 'deleted') return 'Deleted';
  if (person.accessStatus === 'paused' || person.isActive === false)
    return 'Paused';
  return 'Active';
}

function Settings({
  demoMode,
  raci,
  canManage,
  canManageRaci,
  onEditRaci,
  defaultReminderHours,
  onSaveReminder,
  cadences,
  cadenceRuns,
  currentPerson,
  onCreateCadence,
  onEditCadence,
  onToggleCadence,
  onCompleteCadence,
}: {
  demoMode: boolean;
  raci: Record<Stage, RaciAssignment>;
  canManage: boolean;
  canManageRaci: boolean;
  onEditRaci: (stage: Stage) => void;
  defaultReminderHours: number;
  onSaveReminder: (hours: number) => void;
  cadences: OperatingCadence[];
  cadenceRuns: CadenceRun[];
  currentPerson: Person;
  onCreateCadence: () => void;
  onEditCadence: (cadence: OperatingCadence) => void;
  onToggleCadence: (cadence: OperatingCadence) => void;
  onCompleteCadence: (cadence: OperatingCadence, scheduledFor: string) => void;
}) {
  const [hours, setHours] = useState(defaultReminderHours);
  const integrations = [
    {
      name: 'Zoho Social',
      use: 'Publishing and post-performance source',
      status: 'Schema ready',
    },
    {
      name: 'Zoho Analytics',
      use: 'Future automated post-upload metrics feed',
      status: 'Schema ready',
    },
    {
      name: 'Resend',
      use: 'Invitation and password-reset email only (no reminder emails)',
      status: 'Awaiting API key',
    },
  ];
  const upcoming = getCadenceOccurrences(cadences, 45).slice(0, 3);
  return (
    <>
      <PageTitle
        eyebrow="WORKSPACE"
        title="Settings"
        action={
          demoMode ? <Badge variant="outline">Demo data</Badge> : undefined
        }
      />
      <div className="space-y-5">
        <Card className="bg-card">
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle>Workflow ownership (RACI)</CardTitle>
                <HelpTip text="These are the agreed default owners for each stage. Changes update active work and become the starting point for future content." />
              </div>
              <CardDescription className="mt-1">
                The team brief, kept as a workspace setting. Owners and Admins
                can change these defaults.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto px-0 sm:px-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Stage</TableHead>
                  <TableHead>People</TableHead>
                  {canManageRaci && (
                    <TableHead className="text-right">Action</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {PIPELINE.map((stage) => (
                  <TableRow key={stage}>
                    <TableCell className="font-semibold">{stage}</TableCell>
                    <TableCell>
                      <RaciPeople assignment={raci[stage]} />
                    </TableCell>
                    {canManageRaci && (
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onEditRaci(stage)}
                        >
                          Edit
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Collapsible>
          <Card className="bg-card">
            <div className="flex items-center gap-2 pr-4">
              <CollapsibleTrigger className="flex flex-1 items-center justify-between gap-4 px-6 py-5 pr-2 text-left">
                <div>
                  <p className="font-semibold text-card-foreground">
                    Operating cadence
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {cadences.filter((cadence) => cadence.active).length} active
                    recurring checkpoints
                  </p>
                </div>
                <ChevronDown className="size-4 text-muted-foreground" />
              </CollapsibleTrigger>
              <HelpTip text="A cadence is only a recurring reminder for a team checkpoint, such as the weekly content review. It does not create another workflow and can stay paused if the team does not need it." />
            </div>
            <CollapsibleContent>
              <CardContent className="border-t border-border pt-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">
                    Keep only the meetings or handoff checks the team actually
                    uses.
                  </p>
                  {canManage && (
                    <Button size="sm" onClick={onCreateCadence}>
                      <Plus /> Add cadence
                    </Button>
                  )}
                </div>
                <div className="space-y-2">
                  {cadences.map((cadence) => (
                    <div
                      key={cadence.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3.5"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold">
                            {cadence.name}
                          </p>
                          <Badge
                            variant={cadence.active ? 'secondary' : 'outline'}
                          >
                            {cadence.active ? 'Active' : 'Paused'}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {cadenceScheduleLabel(cadence)} · {cadence.owner.name}
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onEditCadence(cadence)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onToggleCadence(cadence)}
                          >
                            {cadence.active ? 'Pause' : 'Activate'}
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                  {!cadences.length && (
                    <EmptyState text="No recurring checkpoint is configured." />
                  )}
                </div>
                {upcoming.length > 0 && (
                  <div className="mt-5 border-t border-border pt-4">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Next checkpoints
                    </p>
                    <div className="space-y-2">
                      {upcoming.map(({ cadence, scheduledFor }) => {
                        const completed = cadenceRuns.some(
                          (run) =>
                            run.cadenceId === cadence.id &&
                            run.scheduledFor === scheduledFor &&
                            run.status === 'Complete',
                        );
                        const canComplete =
                          canManage ||
                          cadence.owner.id === currentPerson.id ||
                          cadence.participants.some(
                            (person) => person.id === currentPerson.id,
                          );
                        return (
                          <div
                            key={`${cadence.id}-${scheduledFor}`}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted p-3 text-sm"
                          >
                            <span>
                              <strong>{cadence.name}</strong> ·{' '}
                              {formatCadenceDate(scheduledFor)}
                            </span>
                            {completed ? (
                              <Badge variant="secondary">Complete</Badge>
                            ) : canComplete ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  onCompleteCadence(cadence, scheduledFor)
                                }
                              >
                                <Check /> Mark complete
                              </Button>
                            ) : (
                              <Badge variant="outline">Upcoming</Badge>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>

        <div className="grid gap-5 xl:grid-cols-2">
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Workspace defaults</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <Label className="mb-2">Default reminder lead time</Label>
                <div className="flex max-w-xs gap-2">
                  <Input
                    type="number"
                    min="0"
                    max="720"
                    value={hours}
                    onChange={(event) => setHours(Number(event.target.value))}
                    disabled={!canManage}
                  />
                  {canManage && (
                    <Button onClick={() => onSaveReminder(hours)}>Save</Button>
                  )}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Saved workspace default: {defaultReminderHours} hours before
                  the due date
                </p>
              </div>
              <div className="grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-muted-foreground">Time zone</p>
                  <strong>Asia/Kolkata</strong>
                </div>
                <div>
                  <p className="text-muted-foreground">Owner</p>
                  <strong>Aditi</strong>
                </div>
                <div>
                  <p className="text-muted-foreground">Authentication</p>
                  <strong>Email + password</strong>
                </div>
              </div>
            </CardContent>
          </Card>
          <Collapsible>
            <Card className="bg-card">
              <CollapsibleTrigger className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left">
                <div>
                  <p className="font-semibold text-card-foreground">
                    Integrations
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Zoho-ready backend and email delivery
                  </p>
                </div>
                <ChevronDown className="size-4 text-muted-foreground" />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <CardContent className="space-y-3 border-t border-border pt-5">
                  {integrations.map((integration) => (
                    <div
                      key={integration.name}
                      className="flex items-center justify-between gap-4 rounded-xl border border-border p-3.5"
                    >
                      <div>
                        <p className="text-sm font-semibold">
                          {integration.name}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {integration.use}
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0">
                        {integration.status}
                      </Badge>
                    </div>
                  ))}
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Metrics remain outside the navigation until Zoho is
                    connected. The database already supports external mappings
                    and sync runs.
                  </p>
                </CardContent>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        </div>
      </div>
    </>
  );
}

function ItemDetail({
  open,
  item,
  roles,
  person,
  people,
  busy,
  canManageArchive,
  onOpenChange,
  onStepChange,
  onSavePostLink,
  onCheckPost,
  onSubmit,
  onApprove,
  onRequestChanges,
  onComment,
  onResolveComment,
  onArchive,
  onRestore,
}: {
  open: boolean;
  item?: ContentItem;
  roles: AppRole[];
  person: Person;
  people: Person[];
  busy: boolean;
  canManageArchive: boolean;
  onOpenChange: (open: boolean) => void;
  onStepChange: (item: ContentItem, step: string) => void;
  onSavePostLink: (item: ContentItem, platform: string, url: string) => void;
  onCheckPost: (item: ContentItem, platform: string, checked: boolean) => void;
  onSubmit: (item: ContentItem) => void;
  onApprove: (item: ContentItem) => void;
  onRequestChanges: (item: ContentItem, note: string) => void;
  onComment: (
    item: ContentItem,
    body: string,
    kind: Comment['kind'],
    stage: Stage,
    parentId?: string,
  ) => void;
  onResolveComment: (
    item: ContentItem,
    commentId: string,
    resolved: boolean,
  ) => void;
  onArchive: (item: ContentItem) => void;
  onRestore: (item: ContentItem) => void;
}) {
  const [comment, setComment] = useState('');
  const [commentKind, setCommentKind] = useState<Comment['kind']>('Update');
  const [commentStage, setCommentStage] = useState<Stage | 'All'>('All');
  const [replyingTo, setReplyingTo] = useState<string>();
  const [changeNote, setChangeNote] = useState('');
  if (!item) return null;
  const otherLinks = item.links.filter(
    (link) => link.kind !== 'published_post',
  );
  const archived = item.lifecycle === 'Archived';
  const readOnly =
    archived || (roles.length === 1 && roles[0] === 'Read-only Stakeholder');
  const canSubmit = canSubmitItem(item, roles, person);
  const canApprove = canApproveItem(item, roles, person);
  const visibleSteps =
    item.workflowRoute === 'Ad hoc fast track' && item.stage === 'Production'
      ? ['Ad hoc publish check']
      : STAGE_STEPS[item.stage].filter(
          (step) => step !== 'Ad hoc publish check',
        );
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader className="border-b px-5 py-5">
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <Badge variant="secondary">{item.stage}</Badge>
            <Badge variant="outline">{item.workflowRoute}</Badge>
            <PillarBadge pillar={item.pillar} />
            <StatusBadge item={item} />
            {isOverdue(item) && <Badge variant="destructive">Overdue</Badge>}
          </div>
          <SheetTitle className="mt-3 font-display text-2xl font-semibold">
            {item.title}
          </SheetTitle>
          <SheetDescription>
            {formatLabel(item)} · Due {dueLabel(item)}
            {item.sourceLabel ? ` · ${item.sourceLabel}` : ''}
          </SheetDescription>
          <ApprovalRequest item={item} people={people} className="mt-3" />
        </SheetHeader>

        <div className="px-5">
          <Tabs
            defaultValue={
              ['Script', 'Production'].includes(item.stage)
                ? 'comments'
                : 'work'
            }
          >
            <TabsList className="mt-2">
              <TabsTrigger value="work">Work</TabsTrigger>
              <TabsTrigger value="comments">
                Discussion ({item.comments.length})
                {item.comments.some(
                  (entry) => entry.kind === 'Feedback' && !entry.resolved,
                ) && (
                  <span className="ml-1 size-1.5 rounded-full bg-destructive" />
                )}
              </TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
            </TabsList>

            <TabsContent value="work" className="space-y-5 py-5">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Pipeline progress
                </p>
                <Progress value={stagePercent(item.stage)} />
                <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                  <span>{item.stage}</span>
                  <span>{Math.round(stagePercent(item.stage))}%</span>
                </div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Checkpoint inside {item.stage}
                </p>
                <div className="grid gap-2">
                  {visibleSteps.map((step, index) => {
                    const currentIndex = visibleSteps.indexOf(
                      item.workflowStep,
                    );
                    const complete = index < currentIndex;
                    const active = step === item.workflowStep;
                    return (
                      <button
                        key={step}
                        disabled={readOnly || !canSubmit}
                        onClick={() => onStepChange(item, step)}
                        className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${active ? 'border-[#dfa126] bg-[var(--warning-subtle)]' : complete ? 'border-border bg-muted' : 'border-border bg-card'} disabled:cursor-default`}
                      >
                        <span
                          className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${active ? 'bg-[#dfa126] text-card-foreground' : complete ? 'bg-[#3b9171] text-white' : 'bg-muted text-muted-foreground'}`}
                        >
                          {complete ? (
                            <Check className="size-3.5" />
                          ) : (
                            index + 1
                          )}
                        </span>
                        <span className="text-sm font-medium">{step}</span>
                        {active && (
                          <Badge className="ml-auto bg-[#1f2342] text-white">
                            Current
                          </Badge>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              {['Upload', 'Post-Upload'].includes(item.stage) && (
                <PostLinks
                  key={item.id}
                  item={item}
                  busy={busy}
                  canEdit={
                    !readOnly &&
                    (hasAnyRole(roles, ['Owner', 'Admin']) ||
                      Object.values(item.raci).some((stage) =>
                        RACI_TERMS.some(([key]) =>
                          stage[key].some((entry) => entry.id === person.id),
                        ),
                      ))
                  }
                  onSave={(platform, url) =>
                    onSavePostLink(item, platform, url)
                  }
                  onCheck={(platform, checked) =>
                    onCheckPost(item, platform, checked)
                  }
                />
              )}
              <OwnershipBlock assignment={item} />
              {needsSecondPerson(item) && (
                <Alert className="border-[#dfa126]/40 bg-[var(--warning-subtle)] text-[var(--warning-foreground)]">
                  <ShieldCheck />
                  <AlertTitle>One approval, from someone else</AlertTitle>
                  <AlertDescription>
                    Can be approved by {approverNames(item, people)}. Whoever
                    submits this stage cannot approve it. The Owner can override
                    only with a recorded reason.
                  </AlertDescription>
                </Alert>
              )}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  External files
                </p>
                <div className="space-y-2">
                  {otherLinks.map((link) => (
                    <a
                      key={link.label}
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-xl border p-3 text-sm hover:bg-background"
                    >
                      <span className="flex items-center gap-2">
                        <Link2 className="size-4 text-[#b27708]" />
                        {link.label}
                      </span>
                      <ExternalLink className="size-4" />
                    </a>
                  ))}
                  {!otherLinks.length && (
                    <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
                      No links added yet.
                    </p>
                  )}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="comments" className="py-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/50 p-3">
                <div>
                  <p className="text-sm font-semibold">Stage discussion</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Updates, feedback and decisions stay attached to the stage
                    where they were recorded.
                  </p>
                </div>
                <NativeSelect
                  aria-label="Filter discussion by stage"
                  value={commentStage}
                  onChange={(event) =>
                    setCommentStage(event.target.value as Stage | 'All')
                  }
                  className="w-48 bg-card"
                >
                  <NativeSelectOption value="All">
                    All stages
                  </NativeSelectOption>
                  {PIPELINE.map((stage) => (
                    <NativeSelectOption key={stage}>{stage}</NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-4">
                {item.comments
                  .filter(
                    (entry) =>
                      commentStage === 'All' || entry.stage === commentStage,
                  )
                  .map((entry) => (
                    <div
                      key={entry.id}
                      className={
                        entry.parentId
                          ? 'ml-8 border-l-2 border-[#dfa126]/30 pl-4'
                          : ''
                      }
                    >
                      <div className="flex gap-3">
                        <div className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-bold text-card-foreground">
                          {entry.initials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex justify-between gap-3">
                            <p className="text-sm font-medium">
                              {entry.author}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {entry.at}
                            </p>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline">{entry.stage}</Badge>
                            <Badge
                              className={
                                entry.kind === 'Feedback'
                                  ? 'bg-[var(--warning-subtle)] text-[var(--warning-foreground)]'
                                  : entry.kind === 'Decision'
                                    ? 'bg-[var(--info-subtle)] text-[var(--info-foreground)]'
                                    : 'bg-muted text-muted-foreground'
                              }
                            >
                              {entry.kind}
                            </Badge>
                            {entry.kind === 'Feedback' && (
                              <Badge
                                variant={
                                  entry.resolved ? 'secondary' : 'destructive'
                                }
                              >
                                {entry.resolved ? 'Resolved' : 'Open feedback'}
                              </Badge>
                            )}
                          </div>
                          <p className="mt-2 text-sm leading-relaxed text-card-foreground">
                            {entry.body}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {!readOnly && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setReplyingTo(entry.id)}
                              >
                                Reply
                              </Button>
                            )}
                            {!readOnly && entry.kind === 'Feedback' && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  onResolveComment(
                                    item,
                                    entry.id,
                                    !entry.resolved,
                                  )
                                }
                              >
                                {entry.resolved ? 'Reopen' : 'Mark resolved'}
                              </Button>
                            )}
                          </div>
                          {entry.resolved && entry.resolvedBy && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Resolved by {entry.resolvedBy} ·{' '}
                              {entry.resolvedAt}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                {!item.comments.filter(
                  (entry) =>
                    commentStage === 'All' || entry.stage === commentStage,
                ).length && (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No discussion recorded for this stage yet.
                  </p>
                )}
              </div>
              {!readOnly && (
                <form
                  className="mt-5"
                  onSubmit={(event) => {
                    event.preventDefault();
                    onComment(
                      item,
                      comment,
                      commentKind,
                      replyingTo
                        ? (item.comments.find(
                            (entry) => entry.id === replyingTo,
                          )?.stage ?? item.stage)
                        : item.stage,
                      replyingTo,
                    );
                    setComment('');
                    setReplyingTo(undefined);
                  }}
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <NativeSelect
                      aria-label="Discussion type"
                      value={commentKind}
                      onChange={(event) =>
                        setCommentKind(event.target.value as Comment['kind'])
                      }
                      className="w-40 bg-card"
                    >
                      <NativeSelectOption>Update</NativeSelectOption>
                      <NativeSelectOption>Feedback</NativeSelectOption>
                      <NativeSelectOption>Decision</NativeSelectOption>
                    </NativeSelect>
                    <Badge variant="outline">{item.stage}</Badge>
                    {replyingTo && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setReplyingTo(undefined)}
                      >
                        Replying · cancel
                      </Button>
                    )}
                  </div>
                  <Textarea
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder={
                      commentKind === 'Feedback'
                        ? 'Describe the change needed and the expected outcome'
                        : commentKind === 'Decision'
                          ? 'Record the decision and why it was made'
                          : 'Share a progress update or context for the team'
                    }
                  />
                  <Button className="mt-2" type="submit">
                    Add comment
                  </Button>
                </form>
              )}
            </TabsContent>

            <TabsContent value="history" className="py-5">
              <div className="relative space-y-5 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-border">
                {item.history.map((event, index) => (
                  <div key={event.at + index} className="relative pl-7">
                    <span
                      className={
                        'absolute left-0 top-1 size-[15px] rounded-full border-4 border-card ' +
                        (event.flagged ? 'bg-[#b34726]' : 'bg-[#dfa126]')
                      }
                    />
                    <p className="text-sm font-medium capitalize text-card-foreground">
                      {event.action}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {event.actor} · {event.at}
                    </p>
                    {event.note && (
                      <p
                        className={
                          'mt-2 rounded-lg p-3 text-sm ' +
                          (event.flagged
                            ? 'bg-[var(--danger-subtle)] text-[var(--danger-foreground)]'
                            : 'bg-background text-muted-foreground')
                        }
                      >
                        {event.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {((!readOnly && item.lifecycle === 'Active') ||
          (archived && canManageArchive)) && (
          <SheetFooter className="sticky bottom-0 border-t bg-card px-5 py-4">
            <div className="w-full space-y-2">
              {archived && canManageArchive ? (
                <Button disabled={busy} onClick={() => onRestore(item)}>
                  <RotateCcw /> Restore to tracker
                </Button>
              ) : item.status === 'Pending approval' && canApprove ? (
                <>
                  <Textarea
                    value={changeNote}
                    onChange={(event) => setChangeNote(event.target.value)}
                    placeholder="Required only when requesting changes"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={busy} onClick={() => onApprove(item)}>
                      <Check /> Approve & move forward
                    </Button>
                    <Button
                      disabled={busy}
                      variant="outline"
                      onClick={() => onRequestChanges(item, changeNote)}
                    >
                      <X /> Request changes
                    </Button>
                  </div>
                </>
              ) : item.lifecycle === 'Active' &&
                item.status !== 'Pending approval' &&
                canSubmit ? (
                <Button disabled={busy} onClick={() => onSubmit(item)}>
                  <FileCheck2 />{' '}
                  {item.stage === 'Upload'
                    ? 'Mark as posted'
                    : `Submit ${item.stage} for approval`}
                </Button>
              ) : null}
              {!archived && canManageArchive && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => onArchive(item)}
                >
                  <Archive /> Archive card
                </Button>
              )}
            </div>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
function PostLinks({
  item,
  busy,
  canEdit,
  onSave,
  onCheck,
}: {
  item: ContentItem;
  busy: boolean;
  canEdit: boolean;
  onSave: (platform: string, url: string) => void;
  onCheck: (platform: string, checked: boolean) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const missing = missingPostLinks(item);
  const unchecked = uncheckedPosts(item);
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Published post links
      </p>
      {missing.length > 0 && (
        <Alert className="mb-3 border-[#dfa126]/40 bg-[var(--warning-subtle)] text-[var(--warning-foreground)]">
          <Link2 />
          <AlertTitle>Post link needed: {missing.join(', ')}</AlertTitle>
          <AlertDescription>
            Add it once the post is live. The card cannot move to “Live link
            captured” or close without it.
          </AlertDescription>
        </Alert>
      )}
      {!missing.length && unchecked.length > 0 && (
        <Alert className="mb-3 border-[#dfa126]/40 bg-[var(--warning-subtle)] text-[var(--warning-foreground)]">
          <Link2 />
          <AlertTitle>Check the post: {unchecked.join(', ')}</AlertTitle>
          <AlertDescription>
            Open the post and tick the box if it looks right. The card cannot
            finish until every platform is ticked.
          </AlertDescription>
        </Alert>
      )}
      <div className="space-y-2">
        {itemTargets(item).map(({ platform }) => {
          const post = publishedPost(item, platform);
          const saved = post?.url;
          const draft = drafts[platform] ?? saved ?? '';
          return (
            <form
              key={platform}
              className="flex flex-wrap items-center gap-2 rounded-xl border p-3"
              onSubmit={(event) => {
                event.preventDefault();
                onSave(platform, draft.trim());
              }}
            >
              <Label htmlFor={`post-link-${platform}`} className="w-24">
                {platform}
              </Label>
              {canEdit ? (
                <>
                  <Input
                    id={`post-link-${platform}`}
                    type="url"
                    required
                    placeholder="https://"
                    className="min-w-40 flex-1"
                    value={draft}
                    onChange={(event) =>
                      setDrafts({ ...drafts, [platform]: event.target.value })
                    }
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={busy || !draft.trim() || draft.trim() === saved}
                  >
                    Save
                  </Button>
                </>
              ) : (
                !saved && (
                  <span className="text-sm text-muted-foreground">
                    Not added yet
                  </span>
                )
              )}
              {saved && (
                <a
                  href={saved}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
                >
                  Open post <ExternalLink className="size-3.5" />
                </a>
              )}
              {saved && (
                <label className="flex w-full items-center gap-2 text-sm">
                  <Checkbox
                    checked={Boolean(post?.checkedBy)}
                    disabled={busy || !canEdit || item.lifecycle !== 'Active'}
                    onCheckedChange={(checked) =>
                      onCheck(platform, checked === true)
                    }
                  />
                  Post is live and looks right
                  {post?.checkedBy && (
                    <span className="text-muted-foreground">
                      · {post.checkedBy}
                    </span>
                  )}
                </label>
              )}
            </form>
          );
        })}
      </div>
    </div>
  );
}

function OwnershipBlock({ assignment }: { assignment: RaciAssignment }) {
  return (
    <div className="rounded-xl bg-background p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Ownership
      </p>
      <div className="mt-3 space-y-2">
        {raciByPerson(assignment).map(({ person, terms }) => (
          <div key={person.id} className="flex items-center gap-2">
            <Avatar person={person} />
            <span className="text-sm">
              <span className="font-medium">{person.name}</span>
              <span className="text-muted-foreground">
                : {terms.join(', ')}
              </span>
            </span>
          </div>
        ))}
        {missingRaci(assignment).map((term) => (
          <p key={term} className="text-sm text-muted-foreground">
            No one {term} yet
          </p>
        ))}
      </div>
    </div>
  );
}

function RaciDefaultDialog({
  stage,
  assignment,
  people,
  onOpenChange,
  onSave,
}: {
  stage?: Stage;
  assignment?: RaciAssignment;
  people: Person[];
  onOpenChange: (open: boolean) => void;
  onSave: (stage: Stage, assignment: RaciAssignment) => void;
}) {
  return (
    <Dialog open={Boolean(stage && assignment)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{stage} workflow ownership</DialogTitle>
          <DialogDescription>
            This default is applied to active content and future items at this
            stage.
          </DialogDescription>
        </DialogHeader>
        {stage && assignment && (
          <RaciEditor
            key={stage}
            assignment={assignment}
            people={people}
            onCancel={() => onOpenChange(false)}
            onSave={(nextAssignment) => onSave(stage, nextAssignment)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RaciEditor({
  assignment,
  people,
  onCancel,
  onSave,
}: {
  assignment: RaciAssignment;
  people: Person[];
  onCancel: () => void;
  onSave: (assignment: RaciAssignment) => void;
}) {
  const [values, setValues] = useState(assignment);
  const roles: Array<[keyof RaciAssignment, string, string]> = [
    ['responsible', 'Responsible', 'Does the work and submits the handoff.'],
    [
      'accountable',
      'Accountable',
      'Owns the decision and approves the handoff.',
    ],
    [
      'consulted',
      'Consulted',
      'Gives subject-matter input before the decision.',
    ],
    ['informed', 'Informed', 'Receives updates without approval authority.'],
  ];
  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (values.responsible.length && values.accountable.length)
          onSave(values);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {roles.map(([role, label, description]) => (
          <div key={role} className="rounded-xl border border-border p-4">
            <p className="text-sm font-semibold">{label}</p>
            <p className="mb-3 mt-1 text-sm text-muted-foreground">
              {description}
            </p>
            <div className="space-y-2">
              {people
                .filter(
                  (person) =>
                    isListed(person) ||
                    values[role].some((entry) => entry.id === person.id),
                )
                .map((person) => (
                  <label
                    key={person.id}
                    className="flex cursor-pointer items-center gap-2 text-sm"
                  >
                    <Checkbox
                      checked={values[role].some(
                        (entry) => entry.id === person.id,
                      )}
                      onCheckedChange={(checked) =>
                        setValues((current) => ({
                          ...current,
                          [role]: checked
                            ? [
                                ...current[role].filter(
                                  (entry) => entry.id !== person.id,
                                ),
                                person,
                              ]
                            : current[role].filter(
                                (entry) => entry.id !== person.id,
                              ),
                        }))
                      }
                    />
                    {person.name}
                  </label>
                ))}
            </div>
          </div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Every stage needs at least one Responsible and Accountable person.
        Leaving Consulted or Informed blank is shown as a gap in the comparison.
      </p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={!values.responsible.length || !values.accountable.length}
        >
          Save RACI
        </Button>
      </DialogFooter>
    </form>
  );
}

function CadenceDialog({
  cadence,
  people,
  onOpenChange,
  onSave,
}: {
  cadence?: OperatingCadence | 'new';
  people: Person[];
  onOpenChange: (open: boolean) => void;
  onSave: (draft: CadenceDraft) => void;
}) {
  return (
    <Dialog open={Boolean(cadence)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {cadence === 'new'
              ? 'Add recurring cadence'
              : 'Edit recurring cadence'}
          </DialogTitle>
          <DialogDescription>
            Set the team rhythm, expected output and people involved. All times
            use Asia/Kolkata.
          </DialogDescription>
        </DialogHeader>
        {cadence && (
          <CadenceEditor
            key={cadence === 'new' ? 'new' : cadence.id}
            cadence={cadence === 'new' ? undefined : cadence}
            people={people}
            onCancel={() => onOpenChange(false)}
            onSave={onSave}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CadenceEditor({
  cadence,
  people,
  onCancel,
  onSave,
}: {
  cadence?: OperatingCadence;
  people: Person[];
  onCancel: () => void;
  onSave: (draft: CadenceDraft) => void;
}) {
  const [draft, setDraft] = useState<CadenceDraft>({
    id: cadence?.id,
    name: cadence?.name ?? '',
    purpose: cadence?.purpose ?? '',
    frequency: cadence?.frequency ?? 'Weekly',
    weekday: cadence?.weekday ?? 1,
    dayOfMonth: cadence?.dayOfMonth ?? 1,
    time: cadence?.time ?? '10:30',
    ownerId: cadence?.owner.id ?? people[0]?.id ?? '',
    participantIds: cadence?.participants.map((person) => person.id) ?? [],
    stage: cadence?.stage,
    deliverable: cadence?.deliverable ?? '',
    reminderHours: cadence?.reminderHours ?? 24,
    active: cadence?.active ?? true,
  });
  const weekdays = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          ...draft,
          name: draft.name.trim(),
          purpose: draft.purpose.trim(),
          deliverable: draft.deliverable.trim(),
        });
      }}
    >
      <div>
        <Label className="mb-1.5">Cadence name</Label>
        <Input
          required
          minLength={3}
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          placeholder="e.g. Weekly content planning"
        />
      </div>
      <div>
        <Label className="mb-1.5">Purpose</Label>
        <Textarea
          required
          minLength={3}
          value={draft.purpose}
          onChange={(event) =>
            setDraft({ ...draft, purpose: event.target.value })
          }
          placeholder="What decision or review should happen?"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label className="mb-1.5">Repeat</Label>
          <NativeSelect
            className="w-full"
            value={draft.frequency}
            onChange={(event) =>
              setDraft({
                ...draft,
                frequency: event.target.value as CadenceFrequency,
              })
            }
          >
            <NativeSelectOption>Weekly</NativeSelectOption>
            <NativeSelectOption>Monthly</NativeSelectOption>
          </NativeSelect>
        </div>
        <div>
          <Label className="mb-1.5">
            {draft.frequency === 'Weekly' ? 'Day of week' : 'Day of month'}
          </Label>
          {draft.frequency === 'Weekly' ? (
            <NativeSelect
              className="w-full"
              value={draft.weekday}
              onChange={(event) =>
                setDraft({ ...draft, weekday: Number(event.target.value) })
              }
            >
              {weekdays.map((day, index) => (
                <NativeSelectOption key={day} value={index}>
                  {day}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <Input
              type="number"
              min={1}
              max={28}
              required
              value={draft.dayOfMonth}
              onChange={(event) =>
                setDraft({ ...draft, dayOfMonth: Number(event.target.value) })
              }
            />
          )}
        </div>
        <div>
          <Label className="mb-1.5">Time · IST</Label>
          <Input
            type="time"
            required
            value={draft.time}
            onChange={(event) =>
              setDraft({ ...draft, time: event.target.value })
            }
          />
        </div>
      </div>
      {draft.frequency === 'Monthly' && (
        <p className="text-sm text-muted-foreground">
          Choose days 1–28 so every month has the same recurring date.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label className="mb-1.5">Owner</Label>
          <NativeSelect
            className="w-full"
            value={draft.ownerId}
            onChange={(event) =>
              setDraft({ ...draft, ownerId: event.target.value })
            }
          >
            {people
              .filter(
                (person) => isListed(person) || person.id === draft.ownerId,
              )
              .map((person) => (
                <NativeSelectOption key={person.id} value={person.id}>
                  {person.name}
                </NativeSelectOption>
              ))}
          </NativeSelect>
        </div>
        <div>
          <Label className="mb-1.5">Linked stage</Label>
          <NativeSelect
            className="w-full"
            value={draft.stage ?? ''}
            onChange={(event) =>
              setDraft({
                ...draft,
                stage: event.target.value
                  ? (event.target.value as Stage)
                  : undefined,
              })
            }
          >
            <NativeSelectOption value="">Cross-stage</NativeSelectOption>
            {PIPELINE.map((stage) => (
              <NativeSelectOption key={stage}>{stage}</NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label className="mb-1.5">Reminder · hours before</Label>
          <Input
            type="number"
            min={0}
            max={720}
            required
            value={draft.reminderHours}
            onChange={(event) =>
              setDraft({ ...draft, reminderHours: Number(event.target.value) })
            }
          />
        </div>
      </div>
      <div>
        <Label className="mb-1.5">Expected deliverable</Label>
        <Textarea
          required
          minLength={3}
          value={draft.deliverable}
          onChange={(event) =>
            setDraft({ ...draft, deliverable: event.target.value })
          }
          placeholder="What should be ready when this checkpoint is complete?"
        />
      </div>
      <div>
        <Label className="mb-2">Participants</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {people
            .filter(
              (person) =>
                isListed(person) || draft.participantIds.includes(person.id),
            )
            .map((person) => (
              <label
                key={person.id}
                className="flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm"
              >
                <Checkbox
                  checked={draft.participantIds.includes(person.id)}
                  onCheckedChange={(checked) =>
                    setDraft({
                      ...draft,
                      participantIds: checked
                        ? [
                            ...draft.participantIds.filter(
                              (id) => id !== person.id,
                            ),
                            person.id,
                          ]
                        : draft.participantIds.filter((id) => id !== person.id),
                    })
                  }
                />
                {person.name}
              </label>
            ))}
        </div>
      </div>
      <label
        htmlFor="cadence-active"
        className="flex cursor-pointer items-center gap-2 text-sm"
      >
        <Checkbox
          id="cadence-active"
          checked={draft.active}
          onCheckedChange={(checked) =>
            setDraft({ ...draft, active: Boolean(checked) })
          }
        />
        Active recurrence
      </label>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={
            !draft.name.trim() ||
            !draft.ownerId ||
            !draft.deliverable.trim() ||
            !draft.purpose.trim()
          }
        >
          Save cadence
        </Button>
      </DialogFooter>
    </form>
  );
}

function InviteUserDialog({
  open,
  onOpenChange,
  person,
  onInvite,
  busy,
  canAssignAccess: canAssign,
  canGrantAdmin,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person?: Person;
  onInvite: (draft: InviteDraft) => Promise<string | undefined>;
  busy: boolean;
  canAssignAccess: boolean;
  canGrantAdmin: boolean;
}) {
  // A saved Admin profile keeps its roles; Aditi approves it once.
  const canAssignAccess =
    canAssign && (canGrantAdmin || !person?.roles.includes('Admin'));
  const [fullName, setFullName] = useState(person?.name ?? '');
  const [email, setEmail] = useState(person?.email ?? '');
  const [error, setError] = useState('');
  const resend = Boolean(person?.hasLogin);
  const [roles, setRoles] = useState<Exclude<AppRole, 'Owner'>[]>([
    ...(person?.roles.filter(
      (role): role is Exclude<AppRole, 'Owner'> => role !== 'Owner',
    ) ?? ['Content Producer']),
  ]);
  const assignable: Exclude<AppRole, 'Owner'>[] = [
    ...(canGrantAdmin ? (['Admin'] as const) : []),
    'Content Producer',
    'Content Approver',
    'Monitoring',
    'Read-only Stakeholder',
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {resend ? 'Resend invitation' : 'Invite a teammate'}
          </DialogTitle>
          <DialogDescription>
            They receive a secure email invitation and must sign in before
            accessing the tracker.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || (canAssignAccess && !roles.length)) return;
            setError('');
            const failure = await onInvite({
              profileId: person?.id,
              email: email.trim().toLowerCase(),
              fullName: fullName.trim(),
              roles: canAssignAccess ? roles : [],
            });
            if (failure) setError(failure);
          }}
        >
          <div>
            <Label className="mb-1.5">Name</Label>
            <Input
              required
              value={fullName}
              readOnly={Boolean(person)}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Full name"
            />
          </div>
          <div>
            <Label className="mb-1.5">Work email</Label>
            <Input
              required
              type="email"
              value={email}
              readOnly={resend}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@aafmindia.com"
            />
          </div>
          {canAssignAccess ? (
            <div>
              <Label className="mb-2">Starting access</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {assignable.map((role) => (
                  <label
                    key={role}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-2.5 text-sm"
                  >
                    <Checkbox
                      checked={roles.includes(role)}
                      onCheckedChange={(checked) =>
                        setRoles(
                          checked
                            ? [...roles, role]
                            : roles.filter((entry) => entry !== role),
                        )
                      }
                    />
                    {role}
                  </label>
                ))}
              </div>
            </div>
          ) : (
            <Alert className="border-border bg-muted/45">
              <ShieldCheck />
              <AlertTitle>Pre-set responsibilities stay unchanged</AlertTitle>
              <AlertDescription>
                This invitation activates the responsibilities already saved for
                this team member. If the saved role is Admin, Aditi must approve
                it once.
              </AlertDescription>
            </Alert>
          )}
          <p className="text-sm text-muted-foreground">
            Invitations will be sent from the verified updates.buildablelabs.com
            email domain after Resend is connected.
          </p>
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertTitle>Invitation not sent</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                busy ||
                !fullName.trim() ||
                !email.trim() ||
                (canAssignAccess && !roles.length)
              }
            >
              <Send />{' '}
              {busy
                ? 'Sending…'
                : resend
                  ? 'Resend invitation'
                  : 'Send invitation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CalendarImportDialog({
  rows,
  onOpenChange,
  onImport,
  busy,
}: {
  rows?: CalendarImportRow[];
  onOpenChange: (open: boolean) => void;
  onImport: () => void;
  busy: boolean;
}) {
  const platformCounts = (rows ?? []).reduce<Record<string, number>>(
    (counts, row) => ({
      ...counts,
      [row.platform]: (counts[row.platform] ?? 0) + 1,
    }),
    {},
  );
  return (
    <Dialog open={Boolean(rows)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Review calendar import
          </DialogTitle>
          <DialogDescription>
            {rows?.[0]?.importSource ?? 'Calendar file'} · active and future
            rows plus the prior 30 days will be added as separate content items.
            Matching rows already imported are skipped.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Badge className="bg-[#1f2342] text-white">
            {(rows ?? []).length} items
          </Badge>
          {Object.entries(platformCounts).map(([platform, count]) => (
            <Badge key={platform} variant="outline">
              {platform}: {count}
            </Badge>
          ))}
        </div>
        <div className="overflow-hidden rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Content</TableHead>
                <TableHead>Platform</TableHead>
                <TableHead>Starts in</TableHead>
                <TableHead>Route</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(rows ?? []).slice(0, 20).map((row) => (
                <TableRow key={row.sourceKey}>
                  <TableCell className="whitespace-nowrap">
                    {new Date(row.dueAt).toLocaleDateString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{row.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.contentType} · {row.pillar}
                    </p>
                  </TableCell>
                  <TableCell>{row.platform}</TableCell>
                  <TableCell>{row.initialStage}</TableCell>
                  <TableCell>{row.workflowRoute}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {(rows?.length ?? 0) > 20 && (
          <p className="text-sm text-muted-foreground">
            Showing the first 20 rows. All {rows?.length} rows will be checked
            during import.
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={onImport} disabled={busy || !rows?.length}>
            <FileUp /> {busy ? 'Importing…' : 'Import calendar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const SELECTABLE_PLATFORMS = Object.keys(PLATFORM_CONTENT_TYPES).filter(
  (platform) => platform !== 'Multi-platform',
);

const MULTI_PLATFORM_PILLARS: ContentPillar[] = ['Knowledge', 'Promotional'];

function CreateDialog({
  open,
  onOpenChange,
  people,
  raci,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  people: Person[];
  raci: Record<Stage, RaciAssignment>;
  onCreate: (draft: {
    title: string;
    contentType: string;
    platform: string;
    platformTargets?: PlatformTarget[];
    pillar: ContentPillar;
    dueAt: string;
    workflowRoute: WorkflowRoute;
    accountableIds: string[];
  }) => void;
}) {
  const [title, setTitle] = useState('');
  const [targets, setTargets] = useState<PlatformTarget[]>([
    {
      platform: 'Instagram',
      contentType: PLATFORM_CONTENT_TYPES.Instagram[0],
    },
  ]);
  const [pillar, setPillar] = useState<ContentPillar>('Knowledge');
  const [dueAt, setDueAt] = useState('');
  const [workflowRoute, setWorkflowRoute] =
    useState<WorkflowRoute>('Full production');
  // Until someone changes the ticks, follow the agreed owner of the first stage.
  const [chosenAccountableIds, setAccountableIds] = useState<string[]>();
  const firstStage: Stage =
    workflowRoute === 'Ad hoc fast track' ? 'Production' : 'Idea';
  const accountableIds =
    chosenAccountableIds ??
    raci[firstStage].accountable.map((person) => person.id);
  const multiPlatform = MULTI_PLATFORM_PILLARS.includes(pillar);
  const changeTargets = (next: PlatformTarget[]) => {
    setTargets(next);
    setWorkflowRoute(
      next.some((target) =>
        ['Reel', 'Short', 'Video'].includes(target.contentType),
      )
        ? 'Full production'
        : 'Design route',
    );
  };
  const setTargetType = (platform: string, contentType: string) =>
    changeTargets(
      targets.map((target) =>
        target.platform === platform ? { platform, contentType } : target,
      ),
    );
  const ready = Boolean(
    title.trim() && accountableIds.length && targets.length,
  );
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!ready) return;
    onCreate({
      title: title.trim(),
      ...targets[0],
      platformTargets: targets.length > 1 ? targets : undefined,
      pillar,
      dueAt,
      workflowRoute,
      accountableIds,
    });
    setTitle('');
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Create content item
          </DialogTitle>
          <DialogDescription>
            Choose the route. The team’s agreed RACI is applied automatically at
            every stage; Admin can still adjust a stage later.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label className="mb-1.5">Title</Label>
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Five habits of confident wealth advisors"
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="create-pillar" className="mb-1.5">
                Content mix
              </Label>
              <NativeSelect
                id="create-pillar"
                className="w-full"
                value={pillar}
                onChange={(event) => {
                  const next = event.target.value as ContentPillar;
                  setPillar(next);
                  if (
                    !MULTI_PLATFORM_PILLARS.includes(next) &&
                    targets.length !== 1
                  )
                    changeTargets(
                      targets.length
                        ? targets.slice(0, 1)
                        : [{ platform: 'Instagram', contentType: 'Post' }],
                    );
                }}
              >
                <NativeSelectOption>Knowledge</NativeSelectOption>
                <NativeSelectOption>Promotional</NativeSelectOption>
                <NativeSelectOption>AAFM India Insider</NativeSelectOption>
              </NativeSelect>
            </div>
            {!multiPlatform && (
              <>
                <div>
                  <Label htmlFor="create-platform" className="mb-1.5">
                    Platform
                  </Label>
                  <NativeSelect
                    id="create-platform"
                    className="w-full"
                    value={targets[0].platform}
                    onChange={(event) =>
                      changeTargets([
                        {
                          platform: event.target.value,
                          contentType:
                            PLATFORM_CONTENT_TYPES[event.target.value][0],
                        },
                      ])
                    }
                  >
                    {SELECTABLE_PLATFORMS.map((value) => (
                      <NativeSelectOption key={value}>
                        {value}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
                <div>
                  <Label htmlFor="create-type" className="mb-1.5">
                    Content type
                  </Label>
                  <NativeSelect
                    id="create-type"
                    className="w-full"
                    value={targets[0].contentType}
                    onChange={(event) =>
                      setTargetType(targets[0].platform, event.target.value)
                    }
                  >
                    {PLATFORM_CONTENT_TYPES[targets[0].platform].map(
                      (value) => (
                        <NativeSelectOption key={value}>
                          {value}
                        </NativeSelectOption>
                      ),
                    )}
                  </NativeSelect>
                </div>
              </>
            )}
          </div>
          {multiPlatform && (
            <fieldset>
              <legend className="text-sm font-medium">Platforms</legend>
              <p className="mb-2 mt-1 text-xs text-muted-foreground">
                Tick every platform this post goes to and choose its content
                type. They are published together from this one card.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {SELECTABLE_PLATFORMS.map((platform) => {
                  const target = targets.find(
                    (entry) => entry.platform === platform,
                  );
                  return (
                    <div
                      key={platform}
                      className="flex min-h-[62px] items-center justify-between gap-2 rounded-lg border p-2.5 text-sm"
                    >
                      <label className="flex cursor-pointer items-center gap-2">
                        <Checkbox
                          checked={Boolean(target)}
                          onCheckedChange={(checked) =>
                            changeTargets(
                              checked
                                ? SELECTABLE_PLATFORMS.flatMap((value) =>
                                    value === platform
                                      ? [
                                          {
                                            platform,
                                            contentType:
                                              PLATFORM_CONTENT_TYPES[
                                                platform
                                              ].find(
                                                (type) =>
                                                  type ===
                                                  targets[0]?.contentType,
                                              ) ??
                                              PLATFORM_CONTENT_TYPES[
                                                platform
                                              ][0],
                                          },
                                        ]
                                      : targets.filter(
                                          (entry) => entry.platform === value,
                                        ),
                                  )
                                : targets.filter(
                                    (entry) => entry.platform !== platform,
                                  ),
                            )
                          }
                        />
                        {platform}
                      </label>
                      {target && (
                        <NativeSelect
                          aria-label={`${platform} content type`}
                          value={target.contentType}
                          onChange={(event) =>
                            setTargetType(platform, event.target.value)
                          }
                        >
                          {PLATFORM_CONTENT_TYPES[platform].map((value) => (
                            <NativeSelectOption key={value}>
                              {value}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                      )}
                    </div>
                  );
                })}
              </div>
            </fieldset>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5">Due date</Label>
              <Input
                type="datetime-local"
                value={dueAt}
                onChange={(event) => setDueAt(event.target.value)}
              />
            </div>
            <div>
              <Label className="mb-1.5">Workflow route</Label>
              <NativeSelect
                className="w-full"
                value={workflowRoute}
                onChange={(event) =>
                  setWorkflowRoute(event.target.value as WorkflowRoute)
                }
              >
                <NativeSelectOption>Full production</NativeSelectOption>
                <NativeSelectOption>Design route</NativeSelectOption>
                <NativeSelectOption>Ad hoc fast track</NativeSelectOption>
              </NativeSelect>
            </div>
          </div>
          <Alert
            className={
              workflowRoute === 'Ad hoc fast track'
                ? 'border-[#dfa126]/45 bg-[var(--warning-subtle)]'
                : 'border-border bg-muted/40'
            }
          >
            {workflowRoute === 'Ad hoc fast track' ? <Zap /> : <ShieldCheck />}
            <AlertTitle>{workflowRoute}</AlertTitle>
            <AlertDescription>
              {workflowRoute === 'Full production'
                ? 'Idea → Script → Shoot → Production → Upload → Post-Upload'
                : workflowRoute === 'Design route'
                  ? 'Idea → Production → Upload → Post-Upload'
                  : 'Ad hoc checkpoint → Upload → Post-Upload. Use only for same-day work.'}
            </AlertDescription>
          </Alert>
          <div>
            <Label>Accountable owners</Label>
            <p className="mb-2 mt-1 text-xs text-muted-foreground">
              Choose one or more people. Any accountable owner can approve the
              transition.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {people
                .filter(
                  (person) =>
                    isListed(person) || accountableIds.includes(person.id),
                )
                .map((person) => (
                  <label
                    key={person.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm"
                  >
                    <Checkbox
                      checked={accountableIds.includes(person.id)}
                      onCheckedChange={(checked) =>
                        setAccountableIds(
                          checked
                            ? [...accountableIds, person.id]
                            : accountableIds.filter((id) => id !== person.id),
                        )
                      }
                    />
                    {person.name}
                  </label>
                ))}
            </div>
          </div>
          <DialogFooter className="mx-0 mb-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!ready}>
              Create item
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OverrideDialog({
  item,
  onOpenChange,
  onConfirm,
}: {
  item?: ContentItem;
  onOpenChange: (open: boolean) => void;
  onConfirm: (item: ContentItem, reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <Dialog open={Boolean(item)} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Use a protected Owner override?</DialogTitle>
          <DialogDescription>
            Use this only when nobody who can approve this stage is available in
            time. The reason is recorded permanently, and admins and approvers
            are notified.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Why must this item advance now?"
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!item || reason.trim().length < 6}
            onClick={() => item && onConfirm(item, reason.trim())}
          >
            Record override & advance
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MoveDialog({
  intent,
  onOpenChange,
  onConfirm,
}: {
  intent?: MoveIntent;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const approving = intent?.item.status === 'Pending approval';
  const posting = !approving && intent?.item.stage === 'Upload';
  return (
    <Dialog open={Boolean(intent)} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {approving
              ? `Approve the move to ${intent?.toStage}?`
              : posting
                ? 'Mark this as posted?'
                : `Submit ${intent?.item.stage} for approval?`}
          </DialogTitle>
          <DialogDescription>
            {approving
              ? 'This records your approval and moves the card forward.'
              : posting
                ? 'The card moves to Post-Upload. Final approval was already given in Production.'
                : `The card will stay in ${intent?.item.stage} until someone approves it.`}
          </DialogDescription>
        </DialogHeader>
        {intent && (
          <div className="rounded-xl bg-background p-4">
            <p className="font-medium text-card-foreground">
              {intent.item.title}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {intent.item.stage} <ArrowRight className="mx-1 inline size-4" />{' '}
              {intent.toStage}
            </p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={onConfirm}>
            {approving
              ? 'Approve & move'
              : posting
                ? 'Mark as posted'
                : 'Submit for approval'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SetPasswordScreen({
  client,
  email,
  onComplete,
  signOut,
}: {
  client: SupabaseClient;
  email: string;
  onComplete: () => void;
  signOut: () => void;
}) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < 10) {
      setMessage('Use at least 10 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setMessage('The passwords do not match.');
      return;
    }
    setBusy(true);
    const { error } = await client.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    onComplete();
  };

  return (
    <div className="grid min-h-svh place-items-center bg-background p-4">
      <Card className="w-full max-w-md bg-card shadow-xl">
        <CardHeader>
          <CardTitle className="font-display text-2xl">
            Create your password
          </CardTitle>
          <CardDescription>{email}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label htmlFor="new-password" className="mb-1.5">
                New password
              </Label>
              <Input
                id="new-password"
                type="password"
                minLength={10}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="confirm-password" className="mb-1.5">
                Confirm password
              </Label>
              <Input
                id="confirm-password"
                type="password"
                minLength={10}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </div>
            {message && (
              <p className="text-sm text-[var(--danger-foreground)]">
                {message}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? 'Saving…' : 'Save password'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={signOut}
            >
              Sign out
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function authActionFromLocation() {
  if (typeof window === 'undefined') return null;
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return search.get('auth_action') ?? search.get('type') ?? hash.get('type');
}

function LoadingScreen() {
  return (
    <div className="grid min-h-svh place-items-center bg-background">
      <div className="text-center">
        <div className="mx-auto mb-4 size-9 animate-spin rounded-full border-2 border-[#dfa126] border-t-transparent" />
        <p className="text-sm text-muted-foreground">
          Opening content operations…
        </p>
      </div>
    </div>
  );
}
function PendingAccess({
  access,
  signOut,
}: {
  access?: AccessState;
  signOut: () => void;
}) {
  const rejected = access?.status === 'rejected';
  const paused = access?.status === 'paused';
  return (
    <div className="grid min-h-svh place-items-center bg-background p-4">
      <Card className="max-w-md bg-card">
        <CardHeader>
          <CardTitle>
            {rejected
              ? 'Access was not approved'
              : paused
                ? 'Access is paused'
                : 'Approval pending'}
          </CardTitle>
          <CardDescription>{access?.email ?? ''}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            {rejected
              ? 'Contact Aditi if this request should be reviewed again.'
              : paused
                ? 'An Owner has paused this account. Contact Aditi if you need access restored.'
                : 'Your login is valid, but the tracker stays locked until your saved team responsibilities are approved.'}
          </p>
          <Button variant="outline" className="mt-4" onClick={signOut}>
            Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
