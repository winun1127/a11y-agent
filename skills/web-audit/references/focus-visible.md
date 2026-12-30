---
id: focus-visible
title: 초점 표시
wcag: 2.4.7
level: AA
principle: 조작
kwcag: 6.1.2 초점 이동과 표시
severity: serious
affects: 키보드,저시력
understanding: https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html
act: oj04fd
---

## 누가 왜 불편한가

키보드 사용자에게 초점 표시는 마우스 커서와 같습니다. 보이지 않으면 지금 어디에 있는지 알 수 없습니다.

## 무엇을 보나

Tab으로 옮겨 다니며 만나는 요소. 처음 40개까지 봅니다.

## 코드가 정하는 것

초점이 있을 때와 없을 때 같은 자리를 찍어 한 픽셀도 다르지 않으면 실패입니다. 글자를 입력하는 칸은 커서가 보이므로 통과입니다.

## Agent가 정하는 것

없음.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| invisible | fail | 코드 | 초점을 받아도 화면이 전혀 바뀌지 않는다 | 초점이 어디 있는지 보이지 않습니다 | :focus-visible에 눈에 띄는 외곽선을 넣으세요. outline: none만 쓰지 마세요. |
