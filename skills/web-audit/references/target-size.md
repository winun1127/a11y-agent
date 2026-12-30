---
id: target-size
title: 누르는 영역의 크기
wcag: 2.5.8
level: AA
principle: 조작
kwcag: 6.1.3 조작 가능
severity: moderate
affects: 손떨림,터치
understanding: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
act: 
---

## 누가 왜 불편한가

손이 떨리거나 손가락으로 누르는 사람은 작고 붙어 있는 버튼을 자주 잘못 누릅니다.

## 무엇을 보나

화면에 보이는 버튼, 링크, 입력 요소. 문장 속 링크와 브라우저 기본 모양의 컨트롤은 뺍니다.

## 코드가 정하는 것

가로나 세로가 24px보다 작고, 중심에 그린 지름 24px 원이 이웃 요소나 이웃의 원과 겹치면 실패입니다.

## Agent가 정하는 것

없음.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| small | fail | 코드 | 24px보다 작고 이웃과의 간격도 부족하다 | 누르는 영역이 너무 작고 붙어 있습니다 | 영역을 가로세로 24px 이상으로 키우거나 간격을 벌리세요. |

## 덧붙임

KWCAG의 크기 기준은 이와 다릅니다. 여기서는 WCAG 2.2의 값을 씁니다.
