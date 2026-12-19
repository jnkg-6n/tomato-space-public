import {
  ArrowUpRight,
  BookOpen,
  Camera,
  Check,
  ChevronRight,
  Flame,
  Leaf,
  Lightbulb,
  NotebookPen,
  Pencil,
  Pin,
  Plus,
  Sun,
  Timer,
  Trash2,
  Trophy,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { type Book, library } from "./books";
import { account, storage } from "./cloud";
import { type History, localDay, overall, readHistory } from "./footprint-state";
import { Portrait } from "./portrait";
import { ProfileDialog, ProfileEditor } from "./profile-editor";
import { journey, type Memory, type Profile } from "./profile-state";
import { useAttendance, useStudy } from "./study";
import { newId } from "./study-state";
import "./profile.css";

const icons = {
  task: Check,
  book: BookOpen,
  light: Lightbulb,
  focus: Timer,
  review: NotebookPen,
  memory: Leaf,
};
function load() {
  try {
    return readHistory(storage());
  } catch {
    return { history: {} as History, damaged: true };
  }
}
const tabs = ["我的经历", "我的成就", "收藏与笔记", "个人设置"];
type Props = {
  profile: Profile;
  save: (data: Profile) => void;
  error: string;
  navigate: (label: string) => void;
  manage: () => void;
  accounts: () => void;
};

export default function PersonalPage({ profile, save, error, navigate, manage, accounts }: Props) {
  const { s } = useStudy();
  const today = s.date || localDay(Date.now());
  const attendance = useAttendance();
  const [history, setHistory] = useState(load);
  const [books, setBooks] = useState<Book[]>([]);
  const [failed, fail] = useState(false);
  const [tab, select] = useState(tabs[0]);
  const [editor, edit] = useState("");
  const [memory, write] = useState<Memory>();
  const [issue, warn] = useState("");
  const [limit, more] = useState(12);
  useEffect(() => {
    const refresh = () => setHistory(load());
    window.addEventListener("footprints-change", refresh);
    window.addEventListener("storage", refresh);
    library()
      .then((db) => db.getAll("books"))
      .then((rows) => setBooks(rows.sort((a, b) => b.recent - a.recent)))
      .catch(() => fail(true));
    return () => {
      window.removeEventListener("footprints-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  const stats = useMemo(() => overall(history.history, today), [history, today]);
  const activity = useMemo(() => journey(history.history, today), [history, today]);
  const timeline = useMemo(() => {
    const personal = profile.memories.map((m) => ({
      ...m,
      kind: "memory" as const,
      date: localDay(m.at),
    }));
    const entries = [...personal, ...activity.events];
    const priority = (row: (typeof entries)[number]) => Number(row.kind === "memory" && row.pinned);
    return entries.sort(
      (a, b) => priority(b) - priority(a) || b.date.localeCompare(a.date) || b.at - a.at,
    );
  }, [profile.memories, activity]);
  const since = [profile.since || today, activity.firstDay].sort()[0];
  const age = Math.max(1, 1 + (Date.parse(today) - Date.parse(since)) / 86400000);
  const favorites = books.filter((b) => b.favorite || b.marks?.length);
  const recent = books.find((b) => b.recent);
  const achievements = [
    ["第一颗番茄", "完成一次专注", stats.rounds, 1, Timer],
    ["渐入佳境", "累计专注 10 小时", stats.minutes, 600, Flame],
    ["日积月累", "累计专注 100 小时", stats.minutes, 6000, Trophy],
    ["书香初遇", "阅读第一本书", activity.read, 1, BookOpen],
    ["灯火初明", "第一次手动点灯", activity.lights, 1, Lightbulb],
    ["晨昏相伴", "累计学习 30 天", stats.days, 30, Sun],
  ] as const;
  function change(memories: Memory[]) {
    try {
      save({ ...profile, memories });
      write(undefined);
      warn("");
    } catch {
      warn("保存失败，请检查本机存储空间。");
    }
  }
  return (
    <div className="myProfile">
      <section className="profileHero">
        <button
          type="button"
          aria-label="更换个人头像"
          className="heroPhoto"
          onClick={() => edit("头像")}
        >
          <Portrait avatar={profile.avatar} />
          <Camera />
        </button>
        <div className="profileIdentity">
          <div className="profileSince">
            <Leaf />
            相伴第 {age} 天
          </div>
          <h2>{profile.name}</h2>
          <div>{profile.bio || "在自己的节奏里，慢慢积累。"}</div>
          {profile.goal && <div className="profileGoal">当前目标 · {profile.goal}</div>}
        </div>
        <button type="button" className="profilePill" onClick={() => edit("资料")}>
          <Pencil />
          编辑资料
        </button>
      </section>
      <div className="profileNumbers">
        {[
          [
            stats.minutes >= 60
              ? Math.floor(stats.minutes / 60)
              : stats.minutes >= 1
                ? Math.floor(stats.minutes)
                : Math.round(stats.minutes * 60),
            stats.minutes >= 60 ? "小时" : stats.minutes > 0 && stats.minutes < 1 ? "秒" : "分钟",
            "累计专注",
          ],
          [stats.days, "天", "学习天数"],
          [activity.completed, "项", "完成任务"],
          [activity.read, "本", "阅读书籍"],
        ].map(([n, unit, label]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{n}</strong>
            {unit}
            {label === "累计专注" && stats.minutes >= 60 && Math.floor(stats.minutes) % 60 > 0 && (
              <span> {Math.floor(stats.minutes) % 60} 分</span>
            )}
          </div>
        ))}
      </div>
      {(error || history.damaged || failed) && (
        <p role="alert">{error || "部分本机记录无法读取，统计可能不完整。"}</p>
      )}
      <div className="profileColumns">
        <div className="profileJournal">
          <div className="profileTabs">
            {tabs.map((label) => (
              <button
                key={label}
                type="button"
                aria-pressed={tab === label}
                onClick={() => select(label)}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === tabs[0] && (
            <>
              <div className="journalTop">
                <span>成长时间轴</span>
                <button
                  type="button"
                  className="profilePill"
                  onClick={() => write({ id: newId(), at: Date.now(), text: "", pinned: false })}
                >
                  <Plus />
                  写经历
                </button>
              </div>
              {!timeline.length && (
                <div className="profileEmpty">
                  <NotebookPen />
                  <strong>从今天开始记录</strong>写下第一条经历，或完成一次专注。
                  <br />
                  学习和点灯记录会出现在这里。
                </div>
              )}
              {timeline.slice(0, limit).map((row) => {
                const Icon = icons[row.kind];
                return (
                  <div key={row.id} className="journeyLine">
                    <span>
                      <Icon />
                    </span>
                    <div>
                      <time>
                        {row.kind === "memory" && row.pinned && "置顶 · "}
                        {row.date.replaceAll("-", ".")}{" "}
                        {row.at
                          ? new Date(row.at).toLocaleTimeString("zh-CN", {
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: false,
                            })
                          : ""}
                      </time>
                      <div>
                        {row.kind === "review" && "今日收获 · "}
                        {row.text}
                      </div>
                    </div>
                    {row.kind === "memory" && (
                      <>
                        <button
                          type="button"
                          aria-label={row.pinned ? "取消置顶" : "置顶经历"}
                          aria-pressed={row.pinned}
                          onClick={() =>
                            change(
                              profile.memories.map((m) =>
                                m.id === row.id ? { ...m, pinned: !m.pinned } : m,
                              ),
                            )
                          }
                        >
                          <Pin />
                        </button>
                        <button type="button" aria-label="编辑经历" onClick={() => write(row)}>
                          <Pencil />
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
              {timeline.length > limit && (
                <button type="button" className="profilePill" onClick={() => more(limit + 12)}>
                  查看更多
                </button>
              )}
            </>
          )}
          {tab === tabs[1] && (
            <div className="badges">
              {achievements.map(([title, desc, n, total, Icon]) => (
                <div key={title} data-earned={n >= total}>
                  <Icon />
                  <div>
                    <strong>{title}</strong>
                    <div>{desc}</div>
                    <progress aria-label={title} value={Math.min(n, total)} max={total} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {tab === tabs[2] && (
            <>
              {!favorites.length && (
                <div className="profileEmpty">
                  <BookOpen />
                  收藏的书籍和阅读批注会出现在这里。
                </div>
              )}
              {favorites.map((book) => (
                <details key={book.id}>
                  <summary>
                    {book.favorite ? "★ " : ""}
                    {book.title} · {book.marks?.length ?? 0} 条批注
                  </summary>
                  {book.marks?.map((mark) => (
                    <p key={mark.id}>
                      {mark.quote || `书签 · 第 ${mark.page + 1} 页`}
                      {mark.note && ` · ${mark.note}`}
                    </p>
                  ))}
                  <button type="button" onClick={() => navigate("阅读")}>
                    前往书架
                    <ChevronRight />
                  </button>
                </details>
              ))}
            </>
          )}
          {tab === tabs[3] && (
            <>
              <button className="choice" type="button" onClick={() => edit("资料")}>
                个人资料 <span>昵称、头像与目标 ›</span>
              </button>
              <button className="choice" type="button" onClick={manage}>
                数据管理 <span>备份与恢复 ›</span>
              </button>
              <button className="choice" type="button" onClick={accounts}>
                账号与同步<span>{account ? `@${account.name}` : "登录 / 注册"} ›</span>
              </button>
              <p>
                {account
                  ? "书籍文件与批注仅保存在当前设备。"
                  : "游客数据保存在当前浏览器。切换账号前，请先导出备份。"}
              </p>
            </>
          )}
          {issue && !memory && <p role="alert">{issue}</p>}
        </div>
        <div className="profileSide">
          <button className="profileIsland" type="button" onClick={() => navigate("小岛")}>
            <span>
              我的灯屿 <ArrowUpRight />
            </span>
            <span>
              累计点灯 {activity.lights} 天 · {attendance?.signed ? "今日已点亮" : "去点灯"}
            </span>
          </button>
          <button className="profileReading" type="button" onClick={() => navigate("阅读")}>
            <span>
              最近阅读 <ChevronRight />
            </span>
            <strong>{recent ? recent.title : "听雨书斋"}</strong>
            <span>{recent ? `已读 ${recent.progress}%` : "去书架挑一本书"}</span>
            {recent && <progress max={100} value={recent.progress} aria-label="阅读进度" />}
          </button>
        </div>
      </div>
      {editor && (
        <ProfileEditor
          profile={profile}
          choose={editor === "头像"}
          save={save}
          close={() => edit("")}
        />
      )}
      {memory && (
        <ProfileDialog
          title="记录经历"
          close={() => {
            if (
              memory.text === (profile.memories.find((m) => m.id === memory.id)?.text ?? "") ||
              confirm("放弃未保存的经历？")
            )
              write(undefined);
          }}
        >
          <textarea
            aria-label="经历内容"
            maxLength={500}
            placeholder="今天发生了什么值得记住的事？"
            value={memory.text}
            onChange={(e) => write({ ...memory, text: e.target.value })}
          />
          <footer>
            {profile.memories.some((m) => m.id === memory.id) && (
              <button
                type="button"
                onClick={() => {
                  if (confirm("删除这条经历？"))
                    change(profile.memories.filter((m) => m.id !== memory.id));
                }}
              >
                <Trash2 />
                删除
              </button>
            )}
            <button
              type="button"
              disabled={!memory.text.trim()}
              className="save"
              onClick={() =>
                change([
                  { id: memory.id, at: memory.at, text: memory.text.trim(), pinned: memory.pinned },
                  ...profile.memories.filter((m) => m.id !== memory.id),
                ])
              }
            >
              保存经历
            </button>
          </footer>
          {issue && <p role="alert">{issue}</p>}
        </ProfileDialog>
      )}
    </div>
  );
}
