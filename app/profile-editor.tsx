import { Camera, Upload, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { account } from "./cloud";
import { Portrait } from "./portrait";
import { type Profile, portraits } from "./profile-state";

export function ProfileDialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="profileDialog"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.stopPropagation();
        e.preventDefault();
        close();
      }}
    >
      <h2>
        {title}
        <button type="button" aria-label="关闭" onClick={close}>
          <X />
        </button>
      </h2>
      {children}
    </dialog>
  );
}

const names = [
  "听雨湖居",
  "暮雪山居",
  "竹隐溪亭",
  "落日海湾",
  "小猫",
  "兔子",
  "小狗",
  "小鸟",
  "帆船",
  "月亮",
  "森林",
  "山峰",
  "咖啡",
  "书本",
  "花朵",
  "星星",
];
const neutral = { x: 0, y: 0, scale: 1 };
function Crop({
  image,
  apply,
  cancel,
}: {
  image: HTMLImageElement;
  apply: (avatar: string) => void;
  cancel: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [pos, move] = useState(neutral);
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  function adjust(x: number, y: number, scale: number) {
    const limit = (length: number) => Math.max(0, ((length * scale) / side - 1) / 2);
    const clamp = (value: number, bound: number) => Math.min(bound, Math.max(-bound, value));
    move({
      x: clamp(x, limit(image.naturalWidth)),
      y: clamp(y, limit(image.naturalHeight)),
      scale,
    });
  }
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const size = side / pos.scale;
    ctx.fillStyle = "#182e42";
    ctx.fillRect(0, 0, 512, 512);
    ctx.drawImage(
      image,
      (image.naturalWidth - size) / 2 - pos.x * size,
      (image.naturalHeight - size) / 2 - pos.y * size,
      size,
      size,
      0,
      0,
      512,
      512,
    );
  }, [pos, side, image]);
  return (
    <>
      <canvas
        ref={ref}
        width={512}
        height={512}
        aria-label="拖动照片调整头像"
        className="portraitCrop"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const width = e.currentTarget.clientWidth;
          adjust(
            pos.x + (e.clientX - drag.current.x) / width,
            pos.y + (e.clientY - drag.current.y) / width,
            pos.scale,
          );
          drag.current = { x: e.clientX, y: e.clientY };
        }}
      />
      <label>
        缩放
        <input
          type="range"
          min="1"
          max="4"
          step="0.01"
          value={pos.scale}
          onChange={(e) => {
            const scale = Number(e.target.value);
            adjust((pos.x * scale) / pos.scale, (pos.y * scale) / pos.scale, scale);
          }}
        />
      </label>
      <p>拖动调整位置，头像将裁为 512 × 512 像素。</p>
      <footer>
        <button type="button" onClick={cancel}>
          取消裁剪
        </button>
        <button
          className="save"
          type="button"
          onClick={() => {
            const canvas = ref.current;
            if (!canvas) return;
            const value = canvas.toDataURL("image/webp", 0.87);
            apply(
              value.startsWith("data:image/webp;") ? value : canvas.toDataURL("image/jpeg", 0.87),
            );
          }}
        >
          使用头像
        </button>
      </footer>
    </>
  );
}

export function ProfileEditor({
  profile,
  close,
  save,
  choose,
}: {
  profile: Profile;
  close: () => void;
  save: (data: Profile) => void;
  choose: boolean;
}) {
  const [draft, set] = useState(profile);
  const [picker, show] = useState(choose);
  const [image, setImage] = useState<HTMLImageElement>();
  const file = useRef<HTMLInputElement>(null);
  const [error, warn] = useState("");
  const [loading, wait] = useState(false);
  async function upload(input: File) {
    warn("");
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(input.type) ||
      input.size > 10 * 1024 * 1024
    ) {
      warn("请选择 10 MB 以内的 JPG、PNG 或 WebP 图片。");
      return;
    }
    const url = URL.createObjectURL(input);
    wait(true);
    try {
      const next = new Image();
      next.src = url;
      await next.decode();
      if (next.naturalWidth * next.naturalHeight > 48000000) throw Error();
      setImage(next);
    } catch {
      warn("图片过大或无法读取，请换一张。");
    } finally {
      URL.revokeObjectURL(url);
      wait(false);
    }
  }
  function apply(avatar: string) {
    set({ ...draft, avatar });
    setImage(undefined);
    show(false);
    warn("");
  }
  return (
    <ProfileDialog
      title={image ? "裁剪头像" : picker ? "更换头像" : "编辑资料"}
      close={() => {
        if (image) setImage(undefined);
        else if (picker && !choose) show(false);
        else if (draft === profile || confirm("放弃未保存的个人资料？")) close();
      }}
    >
      {image ? (
        <Crop image={image} apply={apply} cancel={() => setImage(undefined)} />
      ) : picker ? (
        <>
          <div className="portraitGrid">
            {portraits.map((avatar, i) => (
              <button
                key={avatar}
                aria-label={names[i]}
                type="button"
                aria-pressed={draft.avatar === avatar}
                onClick={() => apply(avatar)}
              >
                <Portrait avatar={avatar} />
              </button>
            ))}
          </div>
          <input
            hidden
            ref={file}
            type="file"
            accept="image/jpeg,image/webp,image/png"
            onChange={(e) => {
              const item = e.target.files?.[0];
              e.target.value = "";
              if (item) void upload(item);
            }}
          />
          <button
            type="button"
            className="profilePill uploadPhoto"
            disabled={loading}
            onClick={() => file.current?.click()}
          >
            <Upload />
            {loading ? "正在读取…" : "上传本地图片"}
          </button>
          <p>支持 JPG、PNG、WebP，最大 10 MB。</p>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.name.trim()) {
              warn("请填写昵称。");
              return;
            }
            try {
              save({
                ...profile,
                name: draft.name.trim(),
                bio: draft.bio.trim(),
                goal: draft.goal.trim(),
                avatar: draft.avatar,
              });
              close();
            } catch {
              warn("保存失败，请检查浏览器存储空间。");
            }
          }}
        >
          <button type="button" className="portraitEdit" onClick={() => show(true)}>
            <Portrait avatar={draft.avatar} />
            <Camera />
            更换头像
          </button>
          <label>
            昵称
            <input
              required
              maxLength={24}
              value={draft.name}
              onChange={(e) => set({ ...draft, name: e.target.value })}
            />
          </label>
          <label>
            个性签名
            <input
              maxLength={100}
              value={draft.bio}
              placeholder="写一句喜欢的话"
              onChange={(e) => set({ ...draft, bio: e.target.value })}
            />
          </label>
          <label>
            当前目标
            <input
              maxLength={60}
              value={draft.goal}
              placeholder="最近想完成什么？"
              onChange={(e) => set({ ...draft, goal: e.target.value })}
            />
          </label>
          <footer>
            <span>{account ? "同步至当前账号" : "仅保存在本机"}</span>
            <button type="submit" className="save">
              保存资料
            </button>
          </footer>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </ProfileDialog>
  );
}
