import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "웹 접근성 진단 Agent",
  description: "주소를 넣으면 코드가 먼저 검사하고, 눈으로 봐야 아는 것은 Agent가 판단합니다. 수정 코드는 실제 페이지에 적용해 다시 검사합니다.",
  icons: { icon: "/icon.svg" },
};
export const viewport: Viewport = { themeColor: "#ffffff" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <a className="skip" href="#main">본문으로 바로가기</a>
        {children}
      </body>
    </html>
  );
}
