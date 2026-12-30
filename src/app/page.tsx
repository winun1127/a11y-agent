import { Demo } from "@/components/demo";

export default function Page() {
  return (
    <>
      <header className="top">
        <div className="wrap">
          <a className="name" href="/">웹 접근성 진단 Agent</a>
          <nav aria-label="관련 링크">
            <a href="https://winun1127.github.io">포트폴리오</a>
            <a href="https://github.com/winun1127/a11y-agent">코드</a>
          </nav>
        </div>
      </header>
      <main id="main"><Demo /></main>
      <footer className="foot">
        <div className="wrap">
          <p>진단 기준은 W3C가 공개한 WCAG 2.2와 ACT 규칙을 근거로 새로 썼습니다. ACME 마켓은 가상의 쇼핑몰입니다.</p>
          <p>넣은 주소의 화면과 HTML 일부는 판단을 위해 AI 모델에 전달되고, 이 서버에는 저장되지 않습니다.</p>
        </div>
      </footer>
    </>
  );
}
