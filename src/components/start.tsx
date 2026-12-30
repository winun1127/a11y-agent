"use client";

import { useState } from "react";
import type { Quota } from "@/lib/types";
import type { Target } from "./demo";

export function Start({ quota, onStart, onSaved }: { quota: Quota | null; onStart: (t: Target) => void; onSaved: () => void }) {
  const [url, setUrl] = useState("");
  const [bad, setBad] = useState(false);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = /^(https?:\/\/)?[^\s/]+\.[^\s]{2,}$/i.test(url.trim());
    setBad(!ok);
    if (ok) onStart({ url: url.trim() });
    else document.getElementById("url")?.focus();
  };
  return (
    <>
      <section className="wrap intro">
        <h1>화면을 보고, 키보드를 눌러 보며 접근성을 진단합니다</h1>
        <form className="ask" onSubmit={submit} noValidate>
          <label htmlFor="url">진단할 웹 페이지 주소</label>
          <div className="ask-row">
            <input id="url" name="url" inputMode="url" autoComplete="url" spellCheck={false} placeholder="https://" value={url} onChange={(e) => { setUrl(e.target.value); setBad(false); }} aria-invalid={bad || undefined} aria-describedby={bad ? "url-error" : "url-help"} />
            <button className="cta" type="submit">진단하기</button>
          </div>
          {bad ? <p className="error" id="url-error">example.com처럼 주소를 입력해 주세요.</p>
            : <p className="help" id="url-help">로그인 없이 열리는 페이지 한 장을 진단합니다. 1분에서 4분쯤 걸립니다.{quota?.agent ? ` 오늘 ${quota.mineLeft}번 더 쓸 수 있습니다.` : ""}</p>}
          {quota && !quota.agent && <p className="notice">지금은 Agent를 쓸 수 없어 코드 검사만 합니다. 그림의 뜻이나 메뉴 조작처럼 판단이 필요한 것은 ‘확인 필요’로 남습니다. 아래에서 저장된 결과를 볼 수 있습니다.</p>}
        </form>
      </section>

      <section className="stage" aria-labelledby="try">
        <div className="stage-text">
          <h2 id="try">주소가 없다면 이 쇼핑몰로 해 보세요</h2>
          <p>ACME 마켓에는 문제를 일부러 심어 두었습니다. 할인율이 그림에만 있는 배너, 마우스로만 열리는 선택 상자, 키보드로 닫을 수 없는 쿠폰 창을 Agent가 찾아냅니다.</p>
          <div className="acts">
            <button className="cta light" type="button" onClick={() => onStart({ sample: "acme-shop" })}>ACME 마켓 진단하기</button>
            <button className="plain" type="button" onClick={onSaved}>저장된 결과 바로 보기</button>
            <a className="plain" href="/samples/acme-shop/" target="_blank">쇼핑몰 열어 보기<span className="sr"> (새 창)</span></a>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="stage-shot" src="/acme-shop.jpg" width={1280} height={800} alt="ACME 마켓 첫 화면. 겨울 세일 배너와 머그, 스탠드, 의자, 담요 상품이 있다." />
      </section>

      <section className="wrap how" aria-labelledby="how">
        <h2 id="how">같은 페이지는 다시 진단해도 결과가 같아야 합니다</h2>
        <p className="lede">모델에게 전부 맡기면 할 때마다 찾는 요소와 판정이 달라집니다. 그래서 무엇을 볼지는 코드가 정하고, 모델은 코드가 풀지 못한 질문에만 답합니다.</p>
        <dl>
          <div><dt>코드가 정하는 것</dt><dd>검사할 요소를 모두 고르고, 명도 대비와 초점 표시처럼 재면 알 수 있는 것을 판정합니다.</dd></div>
          <div><dt>Agent가 정하는 것</dt><dd>대체 텍스트가 그림과 맞는지, 링크가 어디로 가는지 정해진 선택지에서 고릅니다. 메뉴와 대화상자는 직접 조작해 봅니다. 실험 기록이 없는 결론은 돌려보냅니다.</dd></div>
          <div><dt>다시 검사하는 것</dt><dd>수정 코드를 실제 페이지에 적용하고 같은 규칙으로 또 검사합니다. 통과하지 못하면 고쳐 쓰고, 그래도 안 되면 안 된다고 적습니다.</dd></div>
        </dl>
      </section>
    </>
  );
}
