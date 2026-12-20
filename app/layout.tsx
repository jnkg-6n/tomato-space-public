import { StudyProvider } from "./study";
import { CompanionProvider } from "./xiaoyu";
import "./style.css";
import "@fontsource/roboto/latin-100.css";
export const metadata = { title: "番茄空间 · 听雨湖居", description: "在湖畔雨声中专注学习。" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <StudyProvider>
          <CompanionProvider>{children}</CompanionProvider>
        </StudyProvider>
      </body>
    </html>
  );
}
