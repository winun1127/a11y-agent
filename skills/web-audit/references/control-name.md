---
id: control-name
title: 버튼과 링크의 이름
wcag: 4.1.2
level: A
principle: 견고함
kwcag: 8.2.1 웹 애플리케이션 접근성 준수
severity: critical
affects: 화면낭독기,음성 명령
understanding: https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html
act: 97a4e1 c487ae cae760
---

## 누가 왜 불편한가

이름 없는 버튼은 화면낭독기에서 ‘버튼’이라고만 들립니다. 무엇을 하는 버튼인지 눌러 보기 전에는 모릅니다.

## 무엇을 보나

버튼, 링크, `<iframe>`, 그리고 `role`로 만든 컨트롤.

## 코드가 정하는 것

접근 가능한 이름을 계산해 비어 있으면 실패입니다. 안에 대체 텍스트 없는 그림만 있는 경우도 여기에서 한 번만 보고합니다.

## Agent가 정하는 것

없음. 고칠 이름은 보고서를 쓰는 단계에서 아이콘을 보고 제안합니다.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| empty | fail | 코드 | 이름이 비어 있다 | 버튼이나 링크에 이름이 없습니다 | aria-label이나 보이는 글자로 하는 일을 적으세요. |
