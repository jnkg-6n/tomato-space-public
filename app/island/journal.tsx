import { BookOpen, Check, LockKeyhole, Mail, NotebookPen, Sparkles, Trash2, X } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { shift } from "../footprint-state";
import type { IslandPost, Profile } from "../profile-state";
import { newId } from "../study-state";
import { holiday, rewards } from "./calendar";
import type { createIsland } from "./scene";

export function Journal({
  today,
  count,
  profile,
  save,
  ready,
  scene,
  party,
  celebrate,
  navigate,
}: {
  today: string;
  count: number;
  profile: Profile;
  save: (p: Profile) => void;
  ready: boolean;
  scene: RefObject<ReturnType<typeof createIsland> | null>;
  party: boolean;
  celebrate: () => void;
  navigate: (name: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, select] = useState("灯屿成长");
  const [draft, write] = useState("");
  const [error, warn] = useState("");
  const post = profile.island;
  const letters = post?.letters ?? [];
  const unread = !post?.welcomed || letters.some((l) => l.due <= today && !l.read);
  const earned = rewards(count);
  const next = [7, 30, 100, 365].find((n) => n > count);
  useEffect(() => {
    if (ready) scene.current?.arrange(count, today, post ?? {});
  }, [ready, scene, count, today, post]);
  function patch(change: IslandPost) {
    try {
      save({ ...profile, island: { ...post, ...change } });
      warn("");
      return true;
    } catch {
      warn("未能保存，请检查个人资料或存储空间。");
      return false;
    }
  }
  function switchTab(name: string) {
    select(name);
    if (name === "岛上信箱" && !post?.welcomed) patch({ welcomed: true });
  }
  function open() {
    switchTab(unread ? "岛上信箱" : "灯屿成长");
    dialog.current?.showModal();
  }
  const spots = (key: "flowerSpot" | "statueSpot", options: string[]) => (
    <div className="spotChoices">
      {options.map((label, i) => (
        <button
          type="button"
          key={label}
          aria-pressed={(post?.[key] ?? 0) === i}
          onClick={() => patch({ [key]: i })}
        >
          {label}
        </button>
      ))}
    </div>
  );
  return (
    <>
      <button
        type="button"
        className="postButton"
        disabled={!today}
        onClick={open}
        data-new={unread}
        aria-label="灯屿成长与信箱"
      >
        <Mail /> {unread ? "有新来信" : "成长与信箱"}
      </button>
      <dialog
        className="islandJournal"
        ref={dialog}
        onPointerDown={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <article>
          <h2>
            灯屿手记
            <button type="button" aria-label="关闭手记" onClick={() => dialog.current?.close()}>
              <X />
            </button>
          </h2>
          <div className="journalTabs">
            {["灯屿成长", "岛上信箱", "写信"].map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={tab === name}
                onClick={() => switchTab(name)}
              >
                {name}
              </button>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          {tab === "灯屿成长" && (
            <>
              <div className="islandCount">
                累计点灯 <b>{count}</b> 天
                <small>
                  {next ? `再点亮 ${next - count} 天，迎接下一次变化` : "四季走过，灯火长明"}
                </small>
                <progress
                  value={count}
                  max={next ?? Math.max(365, count)}
                  aria-label="下一次成长进度"
                />
              </div>
              {holiday(today) && <p>今日限定 · {holiday(today)}</p>}
              {[
                [7, "书屋花盆", earned.flowers],
                [30, "碧波渡船", earned.boat],
                [100, "拾光雕塑", earned.statue],
                [365, "周年庆典", earned.anniversary],
              ].map(([days, title, on]) => (
                <section className="islandReward" key={String(days)}>
                  <div>
                    {on ? <Check /> : <LockKeyhole />}
                    {title}
                    <small>{days} 天</small>
                  </div>
                  {on && days === 7 && spots("flowerSpot", ["右廊", "左廊", "书市"])}
                  {on && days === 100 && spots("statueSpot", ["湖畔", "屋前", "西岸"])}
                  {on && days === 30 && (
                    <div className="spotChoices">
                      {["碧波", "原木"].map((name, i) => (
                        <button
                          type="button"
                          key={name}
                          aria-pressed={!!post?.classic === !!i}
                          onClick={() => patch({ classic: !!i })}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                  {on && days === 365 && (
                    <button
                      className="sign"
                      type="button"
                      disabled={!ready || party}
                      onClick={() => {
                        dialog.current?.close();
                        celebrate();
                      }}
                    >
                      <Sparkles />
                      开启周年之夜
                    </button>
                  )}
                </section>
              ))}
              <p>点灯天数可以累积，中途休息也不会失去摆件。点击栈桥上的灯，回看那一天的足迹。</p>
              <footer>
                {["阅读", "计划"].map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      dialog.current?.close();
                      navigate(name);
                    }}
                  >
                    {name === "阅读" ? (
                      <>
                        <BookOpen />
                        书屋 · 阅读
                      </>
                    ) : (
                      <>
                        <NotebookPen />
                        书桌 · 计划
                      </>
                    )}
                  </button>
                ))}
              </footer>
            </>
          )}
          {tab === "岛上信箱" && (
            <>
              {letters.map((l) => (
                <section className="futureLetter" key={l.id}>
                  <div>
                    <strong>
                      {l.due} · {l.due > today ? "等待投递" : l.read ? "已拆阅" : "新来信"}
                    </strong>
                    <button
                      type="button"
                      aria-label={`删除信件 ${l.due}`}
                      onClick={() => {
                        if (confirm("删除这封信？删除后无法找回。"))
                          patch({ letters: letters.filter((v) => v.id !== l.id) });
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                  {l.due <= today &&
                    (l.read ? (
                      <p>{l.text}</p>
                    ) : (
                      <button
                        type="button"
                        className="sign"
                        onClick={() =>
                          patch({
                            letters: letters.map((v) => (v.id === l.id ? { ...v, read: true } : v)),
                          })
                        }
                      >
                        拆开信件
                      </button>
                    ))}
                  <small>写于 {l.written}</small>
                </section>
              ))}
              <div className="islandWelcome">
                <Mail />
                <h3>给初次靠岸的你</h3>
                <p>欢迎来到灯屿。</p>
                <p>傍晚的渡船靠岸时，书屋会先亮起一盏灯。往后，栈桥上的灯就留给你了。</p>
                <p>
                  想读书，就推开书屋的门。想安排明天，就去屋前的书桌。哪天想起从前的自己，点一点那天的灯。
                </p>
                <p>偶尔错过几天也没关系。你点过的灯，岛都记得。</p>
                <p>灯屿守信人</p>
              </div>
              <button type="button" className="sign" onClick={() => select("写信")}>
                写给未来的自己
              </button>
            </>
          )}
          <form
            hidden={tab !== "写信"}
            onSubmit={(e) => {
              e.preventDefault();
              const due = String(new FormData(e.currentTarget).get("due"));
              if (!draft.trim() || due <= today) return;
              if (
                patch({
                  letters: [
                    { id: newId(), text: draft.trim(), written: today, due, read: false },
                    ...letters,
                  ],
                })
              ) {
                write("");
                select("岛上信箱");
              }
            }}
          >
            <label>
              送达日期
              <input
                type="date"
                name="due"
                required
                min={today ? shift(today, 1) : ""}
                defaultValue={today ? shift(today, 30) : ""}
              />
            </label>
            <textarea
              aria-label="写给未来的自己"
              placeholder="那时的你，还记得今天的愿望吗？"
              value={draft}
              onChange={(e) => write(e.target.value)}
              maxLength={1000}
              required
              rows={6}
            />
            <p>
              按设备本地日期在岛上投递。信件随个人资料备份，登录后同步到云端。内容未单独加密，请勿写入敏感信息。
            </p>
            <footer>
              <small>{draft.length} / 1000</small>
              <button type="submit" className="sign" disabled={!draft.trim()}>
                封存信件
              </button>
            </footer>
          </form>
        </article>
      </dialog>
    </>
  );
}
