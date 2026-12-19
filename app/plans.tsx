import {
  ChartNoAxesCombined,
  Check,
  Circle,
  CircleCheck,
  ListChecks,
  Pencil,
  Plus,
  Target,
} from "lucide-react";
import { useState } from "react";
import { duration } from "./footprint-state";
import { PlanEditor } from "./plan-editor";
import { useInvestments, useStudy } from "./study";
import { changeTask, newId, type Plan, schedule } from "./study-state";

export function Plans() {
  const { s, update } = useStudy();
  const spent = useInvestments();
  const [draft, setDraft] = useState<Plan | null>(null);
  const [selected, select] = useState("");
  if (draft)
    return (
      <PlanEditor
        initial={draft}
        back={(id) => {
          if (id) select(id);
          setDraft(null);
        }}
      />
    );
  const cards = s.plans.map((plan) => {
    const total = plan.steps.length;
    const done = plan.steps.filter((t) => t.done).length;
    return { plan, done, total, ratio: total ? done / total : 0 };
  });
  const average = cards.length
    ? Math.round((cards.reduce((sum, c) => sum + c.ratio, 0) * 100) / cards.length)
    : 0;
  const count = cards.reduce((sum, c) => sum + c.total, 0);
  const completed = cards.reduce((sum, c) => sum + c.done, 0);
  return (
    <div className="planMap">
      <div className="mapTop">
        <span>LEARNING MAP</span>
      </div>
      <div className="mapTitle">
        <div>
          <h2>计划</h2>
          <p>把长期目标拆成今天能完成的小任务。</p>
        </div>
        <button
          type="button"
          className="newPlan"
          onClick={() => setDraft({ id: newId(), name: "", goal: "", steps: [] })}
        >
          <Plus />
          新建计划
        </button>
      </div>
      <div className="planMetrics">
        <div>
          <ListChecks />
          <div>
            全部计划
            <strong>
              {cards.length}
              <span>项</span>
            </strong>
          </div>
        </div>
        <div>
          <ChartNoAxesCombined />
          <div>
            平均进度
            <strong>
              {average}
              <span>%</span>
            </strong>
          </div>
        </div>
        <div>
          <CircleCheck />
          <div>
            已完成任务
            <strong>
              {completed}
              <span>/ {count}</span>
            </strong>
          </div>
        </div>
      </div>
      <h3 className="mapHeading">
        全部计划 <span>{cards.length} 项</span>
      </h3>
      {!cards.length && (
        <div className="emptyPlans">
          <ListChecks />
          <strong>还没有计划</strong>
          <p>点击「新建计划」，写下第一个学习目标。</p>
        </div>
      )}
      <div className="planGrid">
        {cards.map(({ plan, done, total, ratio }, i) => (
          <div className="planCard" key={plan.id}>
            <div className="cardTop">
              <span>{ratio === 1 ? "已完成" : total ? "进行中" : "待安排"}</span>
              <button type="button" onClick={() => setDraft(plan)}>
                <Pencil />
                编辑计划
              </button>
            </div>
            <button type="button" className="openPlan" onClick={() => setDraft(plan)}>
              {plan.name}
            </button>
            <div className="cardGoal">
              <Target />
              {plan.goal || "尚未填写目标"}
            </div>
            <div className="cardProgress">
              <progress aria-label="计划进度" value={ratio} max={1} />
              {Math.round(ratio * 100)}%
            </div>
            {spent.plans.has(plan.id) && (
              <p>累计专注 {duration((spent.plans.get(plan.id) ?? 0) / 60)}</p>
            )}
            {total > 0 ? (
              <details open={selected ? selected === plan.id : i === 0}>
                <summary>
                  任务安排　{done} / {total}
                </summary>
                {plan.steps.map((t) => {
                  const today = s.tasks.some((v) => v.id === t.id);
                  return (
                    <div key={t.id} className="step planRow">
                      <button
                        className="stepName"
                        type="button"
                        aria-pressed={t.done}
                        onClick={() => update(changeTask(s, { ...t, done: !t.done }))}
                      >
                        {t.done ? <Check /> : <Circle />}
                        <span>
                          {t.name}
                          {spent.tasks.has(t.id) && (
                            <small> · {duration((spent.tasks.get(t.id) ?? 0) / 60)}</small>
                          )}
                        </span>
                      </button>
                      {today ? (
                        <button
                          type="button"
                          onClick={() => update({ tasks: s.tasks.filter((v) => v.id !== t.id) })}
                        >
                          移出今日
                        </button>
                      ) : (
                        !t.done && (
                          <button
                            className="accent"
                            type="button"
                            onClick={() => update({ tasks: schedule(s.tasks, t) })}
                          >
                            加入今日
                          </button>
                        )
                      )}
                    </div>
                  );
                })}
              </details>
            ) : (
              <p>打开计划，添加第一项任务。</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
