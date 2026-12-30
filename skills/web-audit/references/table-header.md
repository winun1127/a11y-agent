---
id: table-header
title: 표의 제목 칸
wcag: 1.3.1
level: A
principle: 인식
kwcag: 5.3.1 표의 구성
severity: serious
affects: 화면낭독기
understanding: https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html
act: d0f69e
---

## 누가 왜 불편한가

화면낭독기는 칸을 옮길 때마다 제목 칸을 함께 읽습니다. 제목 칸이 없으면 숫자만 들려서 무엇의 값인지 알 수 없습니다.

## 무엇을 보나

행과 열이 2개 이상인 `<table>`. `role="presentation"`은 뺍니다.

## 코드가 정하는 것

`<th>`나 `role="columnheader"`, `role="rowheader"`가 있으면 통과입니다. 없으면 데이터 표인지 배치용 표인지 Agent에게 묻습니다.

## Agent가 정하는 것

제목 칸을 표시하지 않았다는 것은 코드가 이미 확인했습니다. 정할 것은 이 표가 데이터 표인지 배치용 표인지뿐입니다. 첫 줄이나 첫 칸이 나머지 칸의 이름 역할을 하면 데이터 표이고, 그러면 답은 data-without-headers입니다. 글이나 그림을 나란히 놓으려고만 쓴 표면 layout입니다.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| has-headers | pass | 코드 | 제목 칸이 표시되어 있다 |  |  |
| data-without-headers | fail | Agent | 데이터 표인데 제목 칸을 표시하지 않았다 | 표의 제목 칸이 표시되어 있지 않습니다 | 제목 칸을 <th>로 바꾸고 scope를 지정하세요. |
| layout | pass | Agent | 데이터가 아니라 글이나 그림을 배치하는 데만 쓴 표다 |  |  |
