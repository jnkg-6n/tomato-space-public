import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Lightbulb,
  NotebookPen,
  Footprints as Steps,
  Timer,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { storage } from "./cloud";
import {
  blank,
  duration,
  type History,
  localDay,
  overall,
  readHistory,
  saveReview,
  shift,
  summary,
} from "./footprint-state";
import { useStudy } from "./study";
import "./footprints.css";

const icons = { book: BookOpen, task: Check, focus: Timer, light: Lightbulb };

function load() {
  try {
    return readHistory(storage());
  } catch {
    return { history: {} as History, damaged: true };
  }
}
function describe(day: string, history: History) {
  const stats = summary(history[day]);
  return (
    day +
    " · " +
    (history[day]
      ? `专注 ${duration(stats.minutes)}，完成 ${stats.tasks} 项任务，阅读 ${stats.books} 本`
      : "暂无记录")
  );
}
function heat(history: History, date: string) {
  const { minutes, active } = summary(history[date]);
  return minutes >= 120 ? 4 : minutes >= 60 ? 3 : minutes >= 25 ? 2 : active ? 1 : 0;
}
const prompts = ["有哪些收获？", "遇到了什么困难？", "明天打算做什么？"];
function Review({
  date,
  review,
  refresh,
}: {
  date: string;
  review: string[];
  refresh: () => void;
}) {
  const [values, set] = useState(review);
  const [failed, fail] = useState(false);
  return (
    <div className="fpReview">
      {prompts.map((prompt, index) => (
        <label key={prompt}>
          {prompt}
          <textarea
            rows={2}
            maxLength={1500}
            value={values[index]}
            onChange={(e) => {
              const next = values.slice();
              next[index] = e.target.value;
              set(next);
              try {
                saveReview(storage(), date, next);
                fail(false);
              } catch {
                fail(true);
              }
            }}
            onBlur={refresh}
          />
        </label>
      ))}
      {failed ? (
        <span role="alert">保存失败，请先复制文字并检查本地存储。</span>
      ) : (
        <small>自动保存到当前浏览器</small>
      )}
    </div>
  );
}
export function Footprints({ initialDate = "" }: { initialDate?: string }) {
  const { s, warning } = useStudy();
  const today = s.date || localDay(Date.now());
  const [selected, select] = useState(initialDate);
  const date = selected || today;
  const [{ history, damaged }, set] = useState(load);
  const [period, range] = useState(7);
  const [review, write] = useState(false);
  const detail = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!initialDate) return;
    const id = requestAnimationFrame(() => detail.current?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(id);
  }, [initialDate]);
  function refresh() {
    set(load());
  }
  useEffect(() => {
    const sync = () => set(load());
    window.addEventListener("footprints-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("footprints-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const totals = overall(history, today);
  const day = history[date] ?? blank();
  const stats = summary(day);
  const weekday = (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
  const weeks = Array.from({ length: 26 }, (_, i) => shift(today, (i - 25) * 7 - weekday));
  const trend = Array.from({ length: period }, (_, i) => {
    const key = shift(today, i - period + 1);
    return { key, ...summary(history[key]) };
  });
  const peak = Math.max(1, ...trend.map((t) => t.minutes));
  function choose(key: string) {
    select(key === today ? "" : key);
  }
  function showDay(key: string) {
    choose(key);
    if (matchMedia("(max-width:950px)").matches) detail.current?.scrollIntoView({ block: "start" });
  }
  return (
    <div className="footprints">
      <div className="fpHeading">
        <div>
          <Steps /> 学习足迹
        </div>
      </div>
      {(damaged || warning) && (
        <p role="alert">{warning || "部分足迹无法读取，原始记录已保留。"}</p>
      )}
      <div className="fpStats">
        {(
          [
            [Timer, "累计专注", duration(totals.minutes)],
            [Check, "完成番茄", `${totals.rounds} 轮`],
            [BookOpen, "学习天数", `${totals.days} 天`],
            [Flame, "连续学习", `${totals.streak} 天`],
          ] as const
        ).map(([Icon, label, value]) => (
          <div key={String(label)}>
            <span>
              <Icon />
              {label}
            </span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="fpBody">
        <div className="fpCharts">
          <section>
            <h2>
              学习日历
              <span className="fpLegend">
                少
                {[0, 1, 2, 3, 4].map((n) => (
                  <b key={n} data-heat={n} />
                ))}
                多
              </span>
            </h2>
            <div className="fpCalendar">
              <div>
                <span />
                {["一", "", "三", "", "五", "", "日"].map((name, i) => (
                  <span key={weeks[i]}>{name}</span>
                ))}
              </div>
              {weeks.map((start) => (
                <div key={start}>
                  <span>{Number(start.slice(-2)) <= 7 && `${Number(start.slice(5, 7))}月`}</span>
                  {Array.from({ length: 7 }, (_, j) => {
                    const key = shift(start, j);
                    return key > today ? null : (
                      <button
                        type="button"
                        key={key}
                        data-heat={heat(history, key)}
                        data-review={history[key]?.review.some(Boolean) || undefined}
                        aria-label={describe(key, history)}
                        aria-pressed={key === date}
                        title={describe(key, history)}
                        onClick={() => showDay(key)}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
            <small>点击日期查看足迹。颜色越深，专注时间越长。</small>
          </section>
          <section>
            <h2>
              专注趋势
              <span className="fpToggle">
                {[7, 30].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={period === n}
                    onClick={() => range(n)}
                  >
                    近 {n} 天
                  </button>
                ))}
              </span>
            </h2>
            <p>
              近 {period} 天累计专注 {duration(trend.reduce((sum, t) => sum + t.minutes, 0))}
            </p>
            <div className="fpTrend">
              {trend.map(({ key, minutes }, i) => (
                <button
                  type="button"
                  key={key}
                  aria-label={`${key} 专注 ${duration(minutes)}`}
                  title={`${key} · ${duration(minutes)}`}
                  onClick={() => showDay(key)}
                  aria-pressed={key === date}
                >
                  <b style={{ height: minutes ? `${Math.max(4, (minutes / peak) * 75)}%` : "3px" }}>
                    {period === 7 && minutes > 0 && (
                      <span>{minutes < 1 ? "<1" : Math.floor(minutes)}</span>
                    )}
                  </b>
                  <small>{period === 7 || i % 7 === 0 ? key.slice(5).replace("-", "/") : ""}</small>
                </button>
              ))}
            </div>
            <small>单位为分钟，含提前结束时保存的专注时间</small>
          </section>
        </div>
        <section className="fpDetail" ref={detail}>
          <div className="fpDate">
            <button type="button" aria-label="前一天" onClick={() => choose(shift(date, -1))}>
              <ChevronLeft />
            </button>
            <input
              type="date"
              aria-label="查看日期"
              value={date}
              max={today}
              onChange={(e) => {
                const key = e.target.value;
                if (key && key <= today && key >= "1000-01-01") choose(key);
              }}
            />
            <button
              type="button"
              aria-label="后一天"
              disabled={date >= today}
              onClick={() => choose(shift(date, 1))}
            >
              <ChevronRight />
            </button>
            <button type="button" onClick={() => choose(today)}>
              今天
            </button>
          </div>
          <p>
            专注 {duration(stats.minutes)}　·　完成 {stats.tasks} 项任务
            <br />
            {stats.rounds} 轮完整专注 · 提前结束 {day.entries.filter((e) => e.early).length} 次 ·
            关联 {new Set(day.entries.map((e) => e.taskId).filter(Boolean)).size} 项任务
          </p>
          <div className="fpTabs">
            <button type="button" aria-pressed={!review} onClick={() => write(false)}>
              时间轴
            </button>
            <button type="button" aria-pressed={review} onClick={() => write(true)}>
              <NotebookPen />
              每日复盘{day.review.some(Boolean) && " ✓"}
            </button>
          </div>
          {review ? (
            <Review key={date} date={date} review={day.review} refresh={refresh} />
          ) : day.entries.length ? (
            <ol>
              {day.entries
                .slice()
                .sort((a, b) => a.at - b.at)
                .map((e) => {
                  const Icon = icons[e.kind];
                  return (
                    <li key={e.id}>
                      <Icon />
                      <time>{e.at ? new Date(e.at).toTimeString().slice(0, 5) : "汇总"}</time>
                      <span>
                        {e.label}
                        {e.started !== undefined && (
                          <small className="fpRange">
                            {localDay(e.started) !== date && `${localDay(e.started)} `}
                            {new Date(e.started).toTimeString().slice(0, 8)} –{" "}
                            {new Date(e.at).toTimeString().slice(0, 8)}
                          </small>
                        )}
                      </span>
                    </li>
                  );
                })}
            </ol>
          ) : (
            <div className="fpEmpty">
              <Steps />
              <strong>{date === today ? "今天还没有学习记录" : "这一天暂无记录"}</strong>
              <p>
                {date === today
                  ? "完成一次专注、勾选任务或打开书籍，都会在这里留下足迹。"
                  : "你可以补写这一天的复盘。"}
              </p>
              <button type="button" onClick={() => write(true)}>
                <NotebookPen />
                {day.review.some(Boolean) ? "查看复盘" : "写复盘"}
              </button>
            </div>
          )}
        </section>
      </div>
      <p className="fpNote">
        足迹保存在当前浏览器。保存专注时间、完成任务或阅读都计入学习天数，签到单独记录。
      </p>
    </div>
  );
}
