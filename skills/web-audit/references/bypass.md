---
id: bypass
title: 반복 영역 건너뛰기
wcag: 2.4.1
level: A
principle: 조작
kwcag: 6.4.1 반복 영역 건너뛰기
severity: moderate
affects: 키보드,화면낭독기
understanding: https://www.w3.org/WAI/WCAG22/Understanding/bypass-blocks.html
act: cf77f2
---

## 누가 왜 불편한가

건너뛸 방법이 없으면 키보드 사용자는 페이지마다 메뉴를 처음부터 끝까지 지나야 본문에 닿습니다.

## 무엇을 보나

페이지 전체.

## 코드가 정하는 것

본문으로 가는 건너뛰기 링크, `<main>` 랜드마크, 제목 요소 중 하나라도 있으면 통과입니다. 셋 다 없으면 실패입니다.

## Agent가 정하는 것

없음.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| none | fail | 코드 | 건너뛰기 링크, 본문 랜드마크, 제목 요소가 모두 없다 | 본문으로 건너뛸 방법이 없습니다 | 맨 앞에 본문 바로가기 링크를 넣고 본문을 <main>으로 감싸세요. |
| available | pass | 코드 | 셋 중 하나 이상 있다 |  |  |

## 덧붙임

KWCAG 심사에서는 건너뛰기 링크 자체를 요구하는 경우가 많습니다. 여기서는 WCAG의 기준을 따릅니다.
