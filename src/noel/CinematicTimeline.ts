export const NOEL_INTRO_DURATION = 14.0;

export interface NoelCodeLine {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
  kind: 'comment' | 'code' | 'blank';
}

export interface VisibleCodeLine {
  lineNumber: number;
  text: string;
  typedChars: number;
  active: boolean;
}

export interface TimelineSnapshot {
  elapsed: number;
  completed: boolean;
  visibleLines: VisibleCodeLine[];
  giftOpen: number;
  spiralProgress: number;
  scatterProgress: number;
  gatherProgress: number;
  treeForm: number;
  ribbonProgress: number;
  heartForm: number;
  greetingOpacity: number;
  recipientOpacity: number;
}

export interface CinematicTimelineOptions {
  to: string;
  msg: string;
  onComplete?: () => void;
}

function escapeJsString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function channel(elapsed: number, startSec: number, endSec: number): number {
  if (endSec <= startSec) return elapsed >= endSec ? 1 : 0;
  return easeInOutCubic((elapsed - startSec) / (endSec - startSec));
}

export function buildNoelCodeLines(msg: string, to: string): NoelCodeLine[] {
  const safeMsg = escapeJsString(msg || 'Merry Christmas');
  const safeTo = escapeJsString(to || 'My Love');

  const raw: Array<Omit<NoelCodeLine, 'index'>> = [
    { startSec: 0.0, endSec: 0.55, text: '// Christmas Eve', kind: 'comment' },
    { startSec: 0.55, endSec: 1.2, text: 'const tree = new Pine();', kind: 'code' },
    { startSec: 1.2, endSec: 1.28, text: '', kind: 'blank' },
    { startSec: 1.28, endSec: 2.0, text: 'const light = gift.open();', kind: 'code' },
    { startSec: 2.0, endSec: 3.1, text: 'await light.spiral();', kind: 'code' },
    { startSec: 3.1, endSec: 4.15, text: 'const dust = light.scatter();', kind: 'code' },
    { startSec: 4.15, endSec: 5.2, text: 'await dust.gather();', kind: 'code' },
    { startSec: 5.2, endSec: 5.28, text: '', kind: 'blank' },
    { startSec: 5.28, endSec: 6.7, text: 'tree.formFrom(dust);', kind: 'code' },
    { startSec: 6.7, endSec: 6.78, text: '', kind: 'blank' },
    { startSec: 6.78, endSec: 9.0, text: 'await dust.trace(ribbon);', kind: 'code' },
    { startSec: 9.0, endSec: 11.4, text: 'tree.tip = heart(dust);', kind: 'code' },
    { startSec: 11.4, endSec: 12.75, text: `write("${safeMsg}");`, kind: 'code' },
    { startSec: 12.75, endSec: 14.0, text: `send("${safeTo}");`, kind: 'code' },
  ];

  return raw.map((entry, index) => ({ index, ...entry }));
}

export class CinematicTimeline {
  private readonly lines: NoelCodeLine[];
  private readonly onComplete?: () => void;
  private elapsed = 0;
  private running = false;
  private completed = false;
  private completeFired = false;

  constructor(options: CinematicTimelineOptions) {
    this.lines = buildNoelCodeLines(options.msg, options.to);
    this.onComplete = options.onComplete;
  }

  public start(): TimelineSnapshot {
    this.running = true;
    return this.getSnapshot();
  }

  public update(dtSec: number): TimelineSnapshot {
    if (this.running && !this.completed) {
      const safeDt = Math.max(0, Math.min(dtSec, 0.1));
      this.elapsed = Math.min(NOEL_INTRO_DURATION, this.elapsed + safeDt);
      if (this.elapsed >= NOEL_INTRO_DURATION) {
        this.completed = true;
        this.running = false;
        this.fireCompleteOnce();
      }
    }
    return this.getSnapshot();
  }

  public skip(): TimelineSnapshot {
    this.elapsed = NOEL_INTRO_DURATION;
    this.completed = true;
    this.running = false;
    this.fireCompleteOnce();
    return this.getSnapshot();
  }

  public replay(): TimelineSnapshot {
    this.elapsed = 0;
    this.completed = false;
    this.completeFired = false;
    this.running = true;
    return this.getSnapshot();
  }

  public isCompleted(): boolean {
    return this.completed;
  }

  public getSnapshot(): TimelineSnapshot {
    const t = this.elapsed;

    let activeIndex = -1;
    for (let i = 0; i < this.lines.length; i += 1) {
      const line = this.lines[i];
      if (t >= line.startSec && line.kind !== 'blank') {
        activeIndex = i;
      }
    }

    const visibleLines: VisibleCodeLine[] = this.lines.map((line, i) => {
      if (t < line.startSec) {
        return {
          lineNumber: line.index + 1,
          text: line.text,
          typedChars: 0,
          active: false,
        };
      }
      if (line.kind === 'blank' || t >= line.endSec) {
        return {
          lineNumber: line.index + 1,
          text: line.text,
          typedChars: line.text.length,
          active: !this.completed && i === activeIndex,
        };
      }
      // Finish typing text in the first ~65% of the line window so the viewer can read while 3D finishes
      const typeSpan = Math.max(0.25, (line.endSec - line.startSec) * 0.68);
      const frac = clamp01((t - line.startSec) / typeSpan);
      return {
        lineNumber: line.index + 1,
        text: line.text,
        typedChars: Math.max(1, Math.round(frac * line.text.length)),
        active: !this.completed && i === activeIndex,
      };
    });

    return {
      elapsed: t,
      completed: this.completed,
      visibleLines,
      giftOpen: channel(t, 0.0, 2.0),
      spiralProgress: channel(t, 2.0, 3.2),
      scatterProgress: channel(t, 3.0, 4.2),
      gatherProgress: channel(t, 4.2, 5.3),
      treeForm: channel(t, 5.2, 6.7),
      ribbonProgress: channel(t, 6.7, 9.1),
      heartForm: channel(t, 9.1, 11.5),
      greetingOpacity: channel(t, 11.5, 12.8),
      recipientOpacity: channel(t, 12.8, 14.0),
    };
  }

  private fireCompleteOnce(): void {
    if (this.completeFired) return;
    this.completeFired = true;
    this.onComplete?.();
  }
}
