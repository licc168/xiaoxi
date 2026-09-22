import type { FrameMetrics, Point, Verdict } from "./types";

const COLOR_OK = "#1e8a70";
const COLOR_BAD = "#c45c26";

export class Overlay {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context unavailable");
    this.ctx = ctx;
  }

  resize(width: number, height: number): void {
    this.canvas.width = width;
    this.canvas.height = height;
  }

  draw(metrics: FrameMetrics | null, verdict: Verdict | null): void {
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!metrics) return;

    const raw = metrics.points;
    const leftIris = raw.leftIris;
    const rightIris = raw.rightIris;
    const forehead = raw.forehead;
    const chin = raw.chin;
    const ears = raw.ears;
    const shoulders = raw.shoulders;
    const issues = verdict?.issues;
    const eyeColor = issues?.tooClose.active || issues?.headTilt.active || issues?.blink.active ? COLOR_BAD : COLOR_OK;
    const headColor = issues?.headDown.active ? COLOR_BAD : COLOR_OK;
    const shoulderColor =
      issues?.slouch.active || issues?.shrug.active || issues?.sideLean.active || issues?.headForward.active
        ? COLOR_BAD
        : COLOR_OK;

    ctx.lineWidth = 3;
    this.line(leftIris, rightIris, eyeColor);
    this.dot(leftIris, eyeColor);
    this.dot(rightIris, eyeColor);
    this.line(forehead, chin, headColor);
    this.dot(forehead, headColor);
    this.dot(chin, headColor);
    if (shoulders) {
      const [left, right] = shoulders;
      this.line(left, right, shoulderColor);
      this.dot(left, shoulderColor);
      this.dot(right, shoulderColor);
      if (ears) {
        this.dot(ears[0], shoulderColor);
        this.dot(ears[1], shoulderColor);
      }
    }
  }

  private dot(p: Point, color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    this.ctx.fill();
  }

  private line(a: Point, b: Point, color: string): void {
    this.ctx.strokeStyle = color;
    this.ctx.beginPath();
    this.ctx.moveTo(a.x, a.y);
    this.ctx.lineTo(b.x, b.y);
    this.ctx.stroke();
  }
}
