const KEY = "xiaoxi.legCare.v1";

export interface CareSettings {
  stockings: boolean;
  lastCheck: string;
  months: number;
  confirmed?: string;
}

export function localDay(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Calendar months, clamping e.g. August 31 to the last day of February.
export function reviewDate(lastCheck: string, months: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lastCheck) || (months !== 6 && months !== 12)) return "";
  const date = new Date(lastCheck);
  if (!Number.isFinite(date.getTime()) || !date.toISOString().startsWith(lastCheck)) return "";
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
  date.setUTCDate(Math.min(day, date.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

export function careMessages(settings: CareSettings, today: string): string[] {
  if (settings.confirmed === today) return [];
  const messages: string[] = [];
  const due = reviewDate(settings.lastCheck, settings.months);
  if (due && due <= today) messages.push("已到复查时间，请联系医生安排复查");
  if (settings.stockings) messages.push("记得按医嘱穿戴医用弹力袜");
  return messages;
}

function read(): CareSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return {
      stockings: saved?.stockings === true,
      lastCheck: typeof saved?.lastCheck === "string" ? saved.lastCheck : "",
      months: saved?.months === 6 || saved?.months === 12 ? saved.months : 0,
      confirmed: saved?.confirmed,
    };
  } catch {
    return { stockings: false, lastCheck: "", months: 0 };
  }
}

export function mountCareReminders() {
  const notice = document.querySelector(".care-notice") as HTMLElement;
  const text = document.createElement("span");
  text.setAttribute("role", "status");
  const confirm = document.createElement("button");
  confirm.type = "button";
  confirm.textContent = "今天不再提醒";
  notice.append(text, confirm);

  // The main window owns the settings. The break window only shows reminders.
  const stockings = document.querySelector<HTMLInputElement>("#stockings");
  const check = document.querySelector<HTMLInputElement>("#checkDate");
  const interval = document.querySelector<HTMLSelectElement>("#checkInterval");
  const status = document.querySelector<HTMLElement>("#checkStatus");

  function refresh() {
    const today = localDay();
    const settings = read();
    const message = careMessages(settings, today).join("\n");
    if (text.textContent !== message) text.textContent = message;
    notice.hidden = !message;
    if (check && status) {
      check.max = today;
      const due = reviewDate(settings.lastCheck, settings.months);
      status.textContent = due ? `下次复查　${due}` : settings.months ? "请先填写上次检查日期。" : "";
    }
  }

  function save(settings: CareSettings) {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
      refresh();
    } catch {
      (status ?? text).textContent = "无法在本机保存提醒，请检查存储设置。";
    }
  }

  confirm.addEventListener("click", () => save({ ...read(), confirmed: localDay() }));
  if (stockings && check && interval) {
    const settings = read();
    stockings.checked = settings.stockings;
    check.value = settings.lastCheck;
    interval.value = String(settings.months);
    stockings.addEventListener("change", () => save({ ...read(), stockings: stockings.checked }));
    check.addEventListener("change", () => {
      if (!check.reportValidity()) {
        check.value = read().lastCheck;
        return;
      }
      save({ ...read(), lastCheck: check.value });
    });
    interval.addEventListener("change", () => save({ ...read(), months: Number(interval.value) }));
    window.setInterval(refresh, 60_000);
  }
  window.addEventListener("storage", (event) => {
    if (event.key === KEY) refresh();
  });
  window.addEventListener("focus", refresh);
  refresh();
  return refresh;
}
