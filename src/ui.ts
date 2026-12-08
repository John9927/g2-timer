import { withBridgeDeadline } from './bridgeDeadline';
import { TimerState } from './constants';
import {
  StartUpPageCreateResult,
  CreateStartUpPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
  ImageRawDataUpdate,
  ImageContainerProperty,
  ImageRawDataUpdateResult,
  MenuContainerProperty,
  MenuItemProperty,
  RebuildPageContainer,
  type EvenAppBridge,
} from '@evenrealities/even_hub_sdk';
import {
  DEFAULT_TIMER_LAYOUT_SETTINGS,
  formatTimerLayoutValue,
  type TimerLayoutSettings,
} from './layoutSettings';
import {
  DIGIT_HEIGHT,
  DISPLAY_HEIGHT,
  DISPLAY_WIDTH,
  LARGE_DIGIT_STEP,
  SS_WIDTH,
  TIMER_SS_GAP,
  getCompactTimerLayout,
  getLargeMinuteDigitCount,
  getLargeMinuteGroupWidth,
  getLargeTimerLayout,
  normalizeLargeMinuteText,
} from './timerLayoutGeometry';

export type UiDebugLogFn = (line: string) => void;

interface RenderUiOptions {
  layoutSettings?: TimerLayoutSettings;
  navigation?: GlassesNavigationState;
  presetMinutes?: number[];
}

export type GlassesPanel = 'home' | 'timer';
export type TimerActionSelection = 'primary' | 'reset';
export type IdleTimerActionSelection = 'start' | 'layout';
export type GlassesLayoutField = 'format' | 'vertical' | 'horizontal' | 'doneBlinkCount';

export interface GlassesNavigationState {
  panel: GlassesPanel;
  runningActionPromptVisible: boolean;
  timerActionSelection: TimerActionSelection;
  resetConfirmationVisible: boolean;
  idleActionPromptVisible: boolean;
  idleTimerActionSelection: IdleTimerActionSelection;
  layoutEditorVisible: boolean;
  layoutEditorField: GlassesLayoutField;
}

type UiScreenMode =
  | 'home'
  | 'preset'
  | 'timer-idle-action'
  | 'timer-layout-editor'
  | 'timer-large'
  | 'timer-compact'
  | 'timer-action'
  | 'timer-reset-confirm';
type PixelPattern = number[][];

export const TIMER_MENU = { toggle: 1, reset: 2 } as const;
const timerMenu = new MenuContainerProperty({ menuItems: [
  new MenuItemProperty({ itemID: TIMER_MENU.toggle, itemName: 'Start / Pause' }),
  new MenuItemProperty({ itemID: TIMER_MENU.reset, itemName: 'Reset timer' }),
] });

const DISPLAY_CONTAINER_ID = 1;
const MP_CONTAINER_ID = 2;
const MSS_CONTAINER_ID = 3;

const DISPLAY_CONTAINER_NAME = 'display';
const MP_CONTAINER_NAME = 'timer-mm';
const MSS_CONTAINER_NAME = 'timer-ss';

const DIGIT_SCALE = 10;
const DIGIT_BASE_WIDTH = 5;
const COLON_BASE_WIDTH = 3;
const CACHE_WARM_MINUTES = 180;

const SECOND_DIGIT_GAP = 1;

const DIGIT_PATTERNS: Record<string, PixelPattern> = {
  ' ': [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]],
  '0': [[1, 1, 1, 1, 1], [1, 0, 0, 0, 1], [1, 0, 0, 0, 1], [1, 0, 0, 0, 1], [1, 0, 0, 0, 1], [1, 0, 0, 0, 1], [1, 1, 1, 1, 1]],
  '1': [[0, 0, 1, 0, 0], [0, 1, 1, 0, 0], [0, 0, 1, 0, 0], [0, 0, 1, 0, 0], [0, 0, 1, 0, 0], [0, 0, 1, 0, 0], [0, 1, 1, 1, 0]],
  '2': [[1, 1, 1, 1, 1], [0, 0, 0, 0, 1], [0, 0, 0, 0, 1], [1, 1, 1, 1, 1], [1, 0, 0, 0, 0], [1, 0, 0, 0, 0], [1, 1, 1, 1, 1]],
  '3': [[1, 1, 1, 1, 1], [0, 0, 0, 0, 1], [0, 0, 0, 0, 1], [1, 1, 1, 1, 1], [0, 0, 0, 0, 1], [0, 0, 0, 0, 1], [1, 1, 1, 1, 1]],
  '4': [[1, 0, 0, 0, 1], [1, 0, 0, 0, 1], [1, 0, 0, 0, 1], [1, 1, 1, 1, 1], [0, 0, 0, 0, 1], [0, 0, 0, 0, 1], [0, 0, 0, 0, 1]],
  '5': [[1, 1, 1, 1, 1], [1, 0, 0, 0, 0], [1, 0, 0, 0, 0], [1, 1, 1, 1, 1], [0, 0, 0, 0, 1], [0, 0, 0, 0, 1], [1, 1, 1, 1, 1]],
  '6': [[1, 1, 1, 1, 1], [1, 0, 0, 0, 0], [1, 0, 0, 0, 0], [1, 1, 1, 1, 1], [1, 0, 0, 0, 1], [1, 0, 0, 0, 1], [1, 1, 1, 1, 1]],
  '7': [[1, 1, 1, 1, 1], [0, 0, 0, 0, 1], [0, 0, 0, 0, 1], [0, 0, 0, 1, 0], [0, 0, 1, 0, 0], [0, 1, 0, 0, 0], [1, 0, 0, 0, 0]],
  '8': [[1, 1, 1, 1, 1], [1, 0, 0, 0, 1], [1, 0, 0, 0, 1], [1, 1, 1, 1, 1], [1, 0, 0, 0, 1], [1, 0, 0, 0, 1], [1, 1, 1, 1, 1]],
  '9': [[1, 1, 1, 1, 1], [1, 0, 0, 0, 1], [1, 0, 0, 0, 1], [1, 1, 1, 1, 1], [0, 0, 0, 0, 1], [0, 0, 0, 0, 1], [1, 1, 1, 1, 1]],
};

const COLON_PATTERN: PixelPattern = [
  [0, 0, 0],
  [0, 1, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 1, 0],
  [0, 0, 0],
];

let lastDisplayedTime = '';
let lastTextContent = '';
let areTimerImagesVisible = false;
let cacheWarmPromise: Promise<void> | null = null;
let uiDebugLog: UiDebugLogFn | null = null;
let startupCreated = false;
let currentLayoutSignature = '';

const imageCache = new Map<string, number[]>();

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;

function debug(line: string): void {
  if (uiDebugLog) {
    uiDebugLog(`[UI] ${line}`);
  }
}

export function setUiDebugLogger(logger: UiDebugLogFn | null): void {
  uiDebugLog = logger;
  debug(`debug logger ${logger ? 'attached' : 'detached'}`);
}

function getContext(): CanvasRenderingContext2D | null {
  if (!canvas) {
    canvas = document.createElement('canvas');
    ctx = canvas.getContext('2d');
    debug(`canvas context created available=${Boolean(ctx)}`);
  }
  return ctx;
}

export function getTextMetrics(text: string) {
  return { contentLength: new TextEncoder().encode(text).length, contentOffset: 0 };
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  return `${String(minutes).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

function buildPresetRows(presetMinutes: number[], selectedPreset: number): string[] {
  const rows: string[] = [];
  const columns = presetMinutes.some((preset) => preset >= 100) ? 3 : 4;

  for (let index = 0; index < presetMinutes.length; index += columns) {
    const row = presetMinutes
      .slice(index, index + columns)
      .map((preset) => (preset === selectedPreset ? `[${preset}]` : `${preset}`))
      .join('  ');

    rows.push(row);
  }

  return rows;
}

function buildPresetContent(
  selectedPreset: number,
  presetMinutes: number[],
  layoutSettings: TimerLayoutSettings,
): string {
  const rows = buildPresetRows(presetMinutes, selectedPreset);
  const layoutRow = layoutSettings.showLayoutSummaryOnGlasses
    ? [`Layout ${formatLayoutSummary(layoutSettings)}`]
    : [];
  const tapHint = layoutSettings.showLayoutSummaryOnGlasses ? 'Tap: start/layout' : 'Tap: start';

  return [
    'TIMER  /  PRESETS',
    '',
    `${selectedPreset} min ready`,
    ...(rows.length ? rows : ['No shortcuts']),
    ...layoutRow,
    '',
    `Swipe: shortcuts  •  ${tapHint}`,
  ].join('\n');
}

function formatLayoutSummary(settings: TimerLayoutSettings): string {
  const size = formatTimerLayoutValue('format', settings);
  const vertical = formatTimerLayoutValue('vertical', settings);
  const horizontal = formatTimerLayoutValue('horizontal', settings);
  return `${size} / ${vertical} / ${horizontal}`;
}

function buildHomeContent(
  selectedPreset: number,
  layoutSettings: TimerLayoutSettings,
  state: TimerState,
  remainingSeconds: number,
): string {
  const timerLabel = state === TimerState.RUNNING || state === TimerState.PAUSED
    ? formatTime(remainingSeconds)
    : `${selectedPreset} min`;
  const layoutRow = layoutSettings.showLayoutSummaryOnGlasses
    ? [`  ${formatLayoutSummary(layoutSettings)}`]
    : [];

  return [
    'G2 TIMER',
    '',
    `>  Timer  /  ${timerLabel}`,
    ...layoutRow,
    '',
    'Tap: open  •  Double tap: exit',
  ].join('\n');
}

function buildIdleTimerActionContent(
  selectedPreset: number,
  layoutSettings: TimerLayoutSettings,
  selection: IdleTimerActionSelection,
): string {
  const layoutRow = layoutSettings.showLayoutSummaryOnGlasses
    ? [`Layout ${formatLayoutSummary(layoutSettings)}`]
    : [];
  const actionRows = layoutSettings.showLayoutSummaryOnGlasses
    ? [
      `${selection === 'start' ? '>' : ' '} start`,
      `${selection === 'layout' ? '>' : ' '} layout`,
      '',
      'Swipe: choose',
      'Tap: confirm',
      '2Tap: close',
    ]
    : [
      '> start',
      '',
      'Tap: confirm',
      '2Tap: close',
    ];

  return [
    'Timer',
    `${selectedPreset} min ready`,
    ...layoutRow,
    ...actionRows,
  ].join('\n');
}

function buildTimerOverlayText(state: TimerState, blinkVisible: boolean): string {
  if (state === TimerState.DONE) {
    return blinkVisible ? '00:00' : ' ';
  }

  return ' ';
}

function buildCompactTimerContent(state: TimerState, remainingSeconds: number, blinkVisible: boolean): string {
  if (state === TimerState.DONE) {
    return blinkVisible ? '00:00' : ' ';
  }

  const time = formatTime(remainingSeconds);

  return time;
}

function buildRunningActionContent(
  state: TimerState,
  remainingSeconds: number,
  selection: TimerActionSelection,
): string {
  const actionLabel = state === TimerState.PAUSED ? 'resume' : 'pause';
  const title = state === TimerState.PAUSED ? 'Timer paused' : 'Timer running';
  return [
    title,
    formatTime(remainingSeconds),
    `${selection === 'primary' ? '>' : ' '} ${actionLabel}`,
    `${selection === 'reset' ? '>' : ' '} reset timer`,
    '',
    'Swipe: choose',
    'Tap: confirm',
    '2Tap: close',
  ].join('\n');
}

function buildResetConfirmationContent(selectedPreset: number): string {
  return [
    'Reset timer?',
    `Back to ${formatTime(selectedPreset * 60)}`,
    '',
    'Tap: confirm',
    '2Tap: cancel',
  ].join('\n');
}

function buildLayoutEditorContent(
  settingsField: GlassesLayoutField,
  layoutSettings: TimerLayoutSettings,
): string {
  return [
    'Layout',
    `${settingsField === 'format' ? '>' : ' '} Size ${formatTimerLayoutValue('format', layoutSettings)}`,
    `${settingsField === 'vertical' ? '>' : ' '} Vert ${formatTimerLayoutValue('vertical', layoutSettings)}`,
    `${settingsField === 'horizontal' ? '>' : ' '} Horz ${formatTimerLayoutValue('horizontal', layoutSettings)}`,
    `${settingsField === 'doneBlinkCount' ? '>' : ' '} Blink ${formatTimerLayoutValue('doneBlinkCount', layoutSettings)}`,
    '',
    'Swipe: field',
    'Tap: change',
    '2Tap: timer',
  ].join('\n');
}

function drawPattern(c: CanvasRenderingContext2D, pattern: PixelPattern, x: number, y: number, scale: number) {
  for (let py = 0; py < pattern.length; py += 1) {
    for (let px = 0; px < pattern[py].length; px += 1) {
      if (pattern[py][px]) {
        c.fillRect(x + px * scale, y + py * scale, scale, scale);
      }
    }
  }
}

async function renderPng(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void): Promise<number[]> {
  const context = getContext();
  if (!context || !canvas) {
    debug(`renderPng skipped no canvas context (${width}x${height})`);
    return [];
  }

  canvas.width = width;
  canvas.height = height;
  context.fillStyle = '#000';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#FFF';
  draw(context);

  try {
    const blob: Blob = await new Promise((resolve, reject) =>
      canvas!.toBlob((candidate) => (candidate ? resolve(candidate) : reject(new Error('toBlob'))), 'image/png'));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  } catch {
    return [];
  }
}

async function cachedPng(
  key: string,
  width: number,
  height: number,
  draw: (c: CanvasRenderingContext2D) => void,
): Promise<number[]> {
  const cached = imageCache.get(key);
  if (cached) return cached;
  debug(`cache miss key=${key}`);
  const bytes = await renderPng(width, height, draw);
  if (bytes.length) imageCache.set(key, bytes);
  else debug(`cache fill empty key=${key}`);
  return bytes;
}

function getMinuteGroupBytes(minutes: string): Promise<number[]> {
  const minuteDigits = normalizeLargeMinuteText(minutes).split('');
  const minuteGroupWidth = getLargeMinuteGroupWidth(minutes);

  return cachedPng(`mm:${minuteDigits.join('')}`, minuteGroupWidth, DIGIT_HEIGHT, (c) => {
    minuteDigits.forEach((digit, index) => {
      const pattern = DIGIT_PATTERNS[digit];
      if (!pattern) return;
      drawPattern(c, pattern, index * LARGE_DIGIT_STEP, 0, DIGIT_SCALE);
    });

    drawPattern(
      c,
      COLON_PATTERN,
      minuteGroupWidth - COLON_BASE_WIDTH * DIGIT_SCALE,
      0,
      DIGIT_SCALE,
    );
  });
}

function getSsBytes(seconds: string): Promise<number[]> {
  return cachedPng(`ss:${seconds}`, SS_WIDTH, DIGIT_HEIGHT, (c) => {
    const secondTensPattern = DIGIT_PATTERNS[seconds[0]];
    const secondOnesPattern = DIGIT_PATTERNS[seconds[1]];
    if (!secondTensPattern || !secondOnesPattern) return;

    drawPattern(c, secondTensPattern, 0, 0, DIGIT_SCALE);
    drawPattern(c, secondOnesPattern, (DIGIT_BASE_WIDTH + SECOND_DIGIT_GAP) * DIGIT_SCALE, 0, DIGIT_SCALE);
  });
}

function prefetchSecond(seconds: number): void {
  const time = formatTime(seconds);
  const [minuteGroup, secondPair = '00'] = time.split(':');
  debug(`prefetchSecond ${time}`);
  void getMinuteGroupBytes(minuteGroup);
  void getSsBytes(secondPair);
}

async function warmBaseCache(): Promise<void> {
  if (cacheWarmPromise) {
    debug('warmBaseCache already in progress/completed');
    return cacheWarmPromise;
  }

  debug('warmBaseCache start');
  cacheWarmPromise = (async () => {
    for (let minute = 0; minute <= CACHE_WARM_MINUTES; minute += 1) {
      await getMinuteGroupBytes(String(minute));
    }
    for (let second = 0; second < 60; second += 1) {
      const ss = String(second).padStart(2, '0');
      await getSsBytes(ss);
    }
    debug('warmBaseCache completed');
  })().catch((error) => {
    debug(`warmBaseCache failed ${String(error)}`);
    console.warn('[UI] warmBaseCache failed:', error);
  });

  return cacheWarmPromise;
}

function buildDisplayContainer(
  screen: UiScreenMode,
  layoutSettings: TimerLayoutSettings,
  content: string,
): TextContainerProperty {
  if (screen === 'timer-compact') {
    const compactLayout = getCompactTimerLayout(layoutSettings, content);

    return new TextContainerProperty({
      containerID: DISPLAY_CONTAINER_ID,
      containerName: DISPLAY_CONTAINER_NAME,
      xPosition: compactLayout.x,
      yPosition: compactLayout.y,
      width: compactLayout.width,
      height: compactLayout.height,
      borderWidth: 0,
      borderColor: 0,
      paddingLength: 8,
      content,
      isEventCapture: 1,
    });
  }

  return new TextContainerProperty({
    containerID: DISPLAY_CONTAINER_ID,
    containerName: DISPLAY_CONTAINER_NAME,
    xPosition: 0,
    yPosition: 0,
    width: DISPLAY_WIDTH,
    height: DISPLAY_HEIGHT,
    borderWidth: 0,
    borderColor: 0,
    paddingLength: 20,
    content,
    isEventCapture: 1,
  });
}

function buildLargeImageContainers(layoutSettings: TimerLayoutSettings, remainingSeconds: number): ImageContainerProperty[] {
  const [minutesText = '00'] = formatTime(remainingSeconds).split(':');
  const layout = getLargeTimerLayout(layoutSettings, minutesText);

  return [
    new ImageContainerProperty({
      containerID: MP_CONTAINER_ID,
      containerName: MP_CONTAINER_NAME,
      xPosition: layout.x,
      yPosition: layout.y,
      width: layout.minuteGroupWidth,
      height: DIGIT_HEIGHT,
    }),
    new ImageContainerProperty({
      containerID: MSS_CONTAINER_ID,
      containerName: MSS_CONTAINER_NAME,
      xPosition: layout.x + layout.minuteGroupWidth + TIMER_SS_GAP,
      yPosition: layout.y,
      width: SS_WIDTH,
      height: DIGIT_HEIGHT,
    }),
  ];
}

function desiredScreenMode(
  state: TimerState,
  navigation: GlassesNavigationState,
  layoutSettings: TimerLayoutSettings,
): UiScreenMode {
  if (navigation.panel === 'home') return 'home';
  if (navigation.layoutEditorVisible) return 'timer-layout-editor';
  if (navigation.resetConfirmationVisible) return 'timer-reset-confirm';
  if ((state === TimerState.RUNNING || state === TimerState.PAUSED) && navigation.runningActionPromptVisible) return 'timer-action';
  if (state === TimerState.IDLE && navigation.idleActionPromptVisible) return 'timer-idle-action';
  if (state === TimerState.IDLE) return 'preset';
  return layoutSettings.format === 'large' ? 'timer-large' : 'timer-compact';
}

function buildInitialDisplayContent(
  screen: UiScreenMode,
  state: TimerState,
  selectedPreset: number,
  presetMinutes: number[],
  remainingSeconds: number,
  blinkVisible: boolean,
  navigation: GlassesNavigationState,
  layoutSettings: TimerLayoutSettings,
): string {
  if (screen === 'home') {
    return buildHomeContent(selectedPreset, layoutSettings, state, remainingSeconds);
  }

  if (screen === 'preset') {
    return buildPresetContent(selectedPreset, presetMinutes, layoutSettings);
  }

  if (screen === 'timer-idle-action') {
    return buildIdleTimerActionContent(selectedPreset, layoutSettings, navigation.idleTimerActionSelection);
  }

  if (screen === 'timer-layout-editor') {
    return buildLayoutEditorContent(navigation.layoutEditorField, layoutSettings);
  }

  if (screen === 'timer-reset-confirm') {
    return buildResetConfirmationContent(selectedPreset);
  }

  if (screen === 'timer-action') {
    return buildRunningActionContent(state, remainingSeconds, navigation.timerActionSelection);
  }

  if (screen === 'timer-compact') {
    return buildCompactTimerContent(state, remainingSeconds, blinkVisible);
  }

  return buildTimerOverlayText(state, blinkVisible);
}

function buildLayoutSignature(screen: UiScreenMode, layoutSettings: TimerLayoutSettings, remainingSeconds: number): string {
  if (screen === 'timer-large' || screen === 'timer-compact') {
    const largeDigitCount = screen === 'timer-large'
      ? getLargeMinuteDigitCount(formatTime(remainingSeconds).split(':')[0] || '00')
      : 0;
    return `${screen}:${layoutSettings.format}:${layoutSettings.vertical}:${layoutSettings.horizontal}:${largeDigitCount}`;
  }

  return screen;
}

function buildContainerPayload(
  screen: UiScreenMode,
  layoutSettings: TimerLayoutSettings,
  initialContent: string,
  remainingSeconds: number,
) {
  const textObject = [
    buildDisplayContainer(screen, layoutSettings, initialContent),
  ];

  const imageObject = screen === 'timer-large' ? buildLargeImageContainers(layoutSettings, remainingSeconds) : undefined;

  return {
    containerTotalNum: textObject.length + (imageObject?.length || 0),
    textObject,
    imageObject,
    menuObject: timerMenu,
  };
}

async function ensurePageLayout(
  bridge: EvenAppBridge,
  screen: UiScreenMode,
  layoutSettings: TimerLayoutSettings,
  initialContent: string,
  remainingSeconds: number,
): Promise<void> {
  const nextSignature = buildLayoutSignature(screen, layoutSettings, remainingSeconds);
  if (currentLayoutSignature === nextSignature) return;

  const payload = buildContainerPayload(screen, layoutSettings, initialContent, remainingSeconds);
  let created = false;
  if (!startupCreated) {
    const result = await withBridgeDeadline(bridge.createStartUpPageContainer(new CreateStartUpPageContainer(payload)));
    created = result === StartUpPageCreateResult.success;
    if (!created && result !== StartUpPageCreateResult.invalid) {
      throw new Error(`Even Hub rejected the initial display (${result})`);
    }
  }
  if (!created) {
    // The host can keep the page across WebView reloads. Try rebuilding the existing page.
    const rebuilt = await withBridgeDeadline(bridge.rebuildPageContainer(new RebuildPageContainer(payload)));
    if (!rebuilt) {
      startupCreated = false;
      throw new Error('Even Hub could not rebuild the display');
    }
  }

  startupCreated = true;
  currentLayoutSignature = nextSignature;
  lastTextContent = initialContent;
  lastDisplayedTime = '';
  areTimerImagesVisible = false;
  debug(`layout ready signature=${nextSignature}`);
  if (screen === 'timer-large') void warmBaseCache();
}

async function pushImage(bridge: EvenAppBridge, id: number, name: string, data: number[]): Promise<void> {
  if (!data.length) throw new Error(`No image data for ${name}`);
  const result = await withBridgeDeadline(bridge.updateImageRawData(new ImageRawDataUpdate({
    containerID: id,
    containerName: name,
    imageData: data,
  })));
  if (!ImageRawDataUpdateResult.isSuccess(result)) {
    throw new Error(`Even Hub rejected ${name} (${result})`);
  }
}

async function pushText(bridge: EvenAppBridge, content: string): Promise<void> {
  if (content === lastTextContent) return;

  const metrics = getTextMetrics(content);
  const updated = await withBridgeDeadline(bridge.textContainerUpgrade(new TextContainerUpgrade({
    containerID: DISPLAY_CONTAINER_ID,
    containerName: DISPLAY_CONTAINER_NAME,
    content,
    contentLength: metrics.contentLength,
    contentOffset: metrics.contentOffset,
  })));
  if (!updated) throw new Error('Even Hub rejected the timer text update');
  lastTextContent = content;
}

async function applyTimerImages(bridge: EvenAppBridge, seconds: number): Promise<void> {
  const time = formatTime(seconds);
  const [minutes, secondPair] = time.split(':');
  const [previousMinutes, previousSeconds] = lastDisplayedTime.split(':');

  if (!areTimerImagesVisible || secondPair !== previousSeconds) {
    await pushImage(bridge, MSS_CONTAINER_ID, MSS_CONTAINER_NAME, await getSsBytes(secondPair));
  }
  if (!areTimerImagesVisible || minutes !== previousMinutes) {
    await pushImage(bridge, MP_CONTAINER_ID, MP_CONTAINER_NAME, await getMinuteGroupBytes(minutes));
  }

  lastDisplayedTime = time;
  areTimerImagesVisible = true;
  if (seconds > 0) prefetchSecond(seconds - 1);
}

export async function renderUI(
  bridge: EvenAppBridge,
  state: TimerState,
  selectedPreset: number,
  remainingSeconds: number,
  blinkVisible: boolean,
  options: RenderUiOptions,
): Promise<void> {
  const layoutSettings = options.layoutSettings ?? DEFAULT_TIMER_LAYOUT_SETTINGS;
  const navigation = options.navigation ?? {
    panel: 'home',
    runningActionPromptVisible: false,
    timerActionSelection: 'primary',
    resetConfirmationVisible: false,
    idleActionPromptVisible: false,
    idleTimerActionSelection: 'start',
    layoutEditorVisible: false,
    layoutEditorField: 'format',
  };
  const screen = desiredScreenMode(state, navigation, layoutSettings);
  const displayContent = buildInitialDisplayContent(
    screen,
    state,
    selectedPreset,
    options.presetMinutes ?? [],
    remainingSeconds,
    blinkVisible,
    navigation,
    layoutSettings,
  );
  await ensurePageLayout(bridge, screen, layoutSettings, displayContent, remainingSeconds);
  await pushText(bridge, displayContent);
  if (screen === 'timer-large') await applyTimerImages(bridge, remainingSeconds);
}

export function invalidateGlassesLayout(): void {
  currentLayoutSignature = '';
}
