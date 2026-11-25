/** Tailwind class maps for legacy ops sheet / drawer chrome (branch & catalog editors). */
export const sheet = {
  dialog: 'flex max-h-[min(740px,calc(100dvh-44px))] w-full max-w-[1000px] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xl outline-none',
  dialogHeader:
    'flex min-h-[93px] items-center gap-4 border-b border-border bg-surface-raised px-6 py-4',
  dialogGlyph:
    'grid size-[46px] shrink-0 place-items-center rounded-xl bg-warning/10 text-primary [&_.material-symbols-outlined]:text-[23px]',
  dialogTabs:
    'flex shrink-0 gap-0.5 overflow-x-auto border-b border-border bg-surface px-[18px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
  dialogTab:
    'inline-flex min-h-[49px] shrink-0 items-center gap-2 whitespace-nowrap border-0 border-b-2 border-transparent bg-transparent px-[15px] text-xs font-semibold text-foreground-muted hover:bg-surface-raised hover:text-foreground [&_.material-symbols-outlined]:text-lg',
  dialogTabActive:
    'inline-flex min-h-[49px] shrink-0 items-center gap-2 whitespace-nowrap border-0 border-b-2 border-primary bg-warning/10 px-[15px] text-xs font-semibold text-primary [&_.material-symbols-outlined]:text-lg',
  dialogBody: 'min-h-0 flex-1 overflow-auto p-6 [scrollbar-width:thin]',
  closeButton:
    'grid size-9 shrink-0 place-items-center self-start rounded-xl border border-border bg-surface-raised text-xl text-foreground hover:text-foreground',
  eyebrow: 'text-[10px] font-bold uppercase tracking-widest text-warning',
  formSection: 'grid gap-3 rounded-xl border border-border bg-surface-sunken p-4 [&_.statusControl]:mt-0',
  formSectionHead: 'flex items-center gap-2.5',
  formSectionIcon:
    'grid size-[30px] shrink-0 place-items-center rounded-xl bg-surface-raised text-primary [&_.material-symbols-outlined]:text-[17px]',
  formGrid: 'grid grid-cols-2 gap-4',
  field: 'grid min-w-0 content-start gap-1.5 text-xs font-semibold text-foreground [&_input]:min-h-10 [&_input]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:border-border [&_input]:bg-surface-sunken [&_input]:px-3 [&_input]:text-[13px] [&_select]:min-h-10 [&_select]:w-full [&_select]:rounded-lg [&_select]:border [&_select]:border-border [&_select]:bg-surface-sunken [&_select]:px-3 [&_textarea]:min-h-[84px] [&_textarea]:w-full [&_textarea]:resize-y [&_textarea]:rounded-lg [&_textarea]:border [&_textarea]:border-border [&_textarea]:bg-surface-sunken [&_textarea]:p-3',
  fieldWide: 'col-span-full',
  fieldCounter: 'font-mono',
  fieldError: 'flex items-center gap-1 text-[11px] font-medium text-danger',
  coordinatePair: 'grid grid-cols-2 gap-2.5',
  coordinateSlot:
    'grid min-w-0 gap-1 text-[10px] font-medium uppercase tracking-wide text-foreground-subtle',
  coordinateOk: 'flex items-center gap-1 text-[11px] font-medium text-success',
  toolButton:
    'inline-flex min-h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-border bg-surface px-2.5 text-[11px] font-bold text-foreground hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 [&_.material-symbols-outlined]:text-[17px]',
  primaryButton:
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 [&_.material-symbols-outlined]:text-[19px]',
  profileLayout: 'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_262px]',
  profileSections: 'grid min-w-0 gap-4',
  summaryRail: 'grid gap-3 rounded-xl border border-border bg-surface-sunken p-3.5',
  summaryTitle: 'text-[10px] font-medium uppercase tracking-widest text-foreground-subtle',
  summaryList: 'm-0 grid gap-2.5',
  summaryRow: 'grid min-w-0 gap-0.5',
  summaryMissing: 'text-foreground-subtle',
  summaryCode: 'font-mono text-primary',
  summaryReady:
    'm-0 flex items-center gap-1.5 border-t border-border pt-2.5 text-[11px] font-medium text-success [&_.material-symbols-outlined]:text-[15px]',
  summaryBlocked:
    'm-0 flex items-center gap-1.5 border-t border-border pt-2.5 text-[11px] font-medium text-warning [&_.material-symbols-outlined]:text-[15px]',
  summaryNote: 'm-0 text-[11px] leading-snug text-foreground-subtle',
  confirmBox:
    'mt-4 flex items-start gap-2.5 rounded-lg bg-danger/10 p-3 text-xs text-danger [&_.material-symbols-outlined]:text-xl',
  inlineWarning: 'bg-danger/10 px-3 py-2.5 text-[11px] text-danger',
  statusControl: 'mt-4 flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface p-3',
  statusControlIcon: 'grid size-[33px] place-items-center bg-success/10 text-success',
  sectionHeading: 'mb-4',
  hoursList: 'border border-border bg-surface',
  hourRow:
    'grid min-h-[61px] grid-cols-[minmax(110px,1fr)_85px_145px_145px] items-center gap-3 border-b border-border px-4 py-2 last:border-0 max-[700px]:grid-cols-[1fr_80px]',
  closedSwitch: '[&_input]:accent-primary',
  readonlyGrid: 'mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4 [&>div]:grid [&>div]:gap-1 [&>div]:border [&>div]:border-border [&>div]:bg-surface [&>div]:p-3 [&_span]:text-[10px] [&_span]:text-foreground-muted [&_strong]:text-xs [&_strong]:text-info',
  relationHeader: 'mb-2 flex items-center justify-between gap-3',
  relationEmpty: 'm-0 p-4 text-xs text-foreground-muted',
  relationLinks:
    'mt-4 flex flex-wrap gap-2 [&_a]:inline-flex [&_a]:items-center [&_a]:gap-1.5 [&_a]:border [&_a]:border-border [&_a]:px-2.5 [&_a]:py-2 [&_a]:text-[11px] [&_a]:text-foreground [&_a]:no-underline hover:[&_a]:text-primary',
  areaForm: 'mb-3 grid grid-cols-1 gap-3 border border-border bg-surface p-3 sm:grid-cols-[1fr_130px]',
  areaList:
    'border border-border bg-surface [&>div:not(.relationEmpty)]:flex [&>div:not(.relationEmpty)]:min-h-[51px] [&>div:not(.relationEmpty)]:items-center [&>div:not(.relationEmpty)]:gap-2.5 [&>div:not(.relationEmpty)]:border-b [&>div:not(.relationEmpty)]:border-border [&>div:not(.relationEmpty)]:px-3 [&>div:not(.relationEmpty)]:py-2',
  areaMark: 'text-info',
} as const;