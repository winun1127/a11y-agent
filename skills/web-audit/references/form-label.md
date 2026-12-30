---
id: form-label
title: 입력 칸의 이름
wcag: 3.3.2
level: A
principle: 이해
kwcag: 7.3.2 레이블 제공
severity: serious
affects: 화면낭독기,인지
understanding: https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html
act: e086e5
---

## 누가 왜 불편한가

이름이 없으면 무엇을 입력할지 알 수 없습니다. placeholder는 입력을 시작하면 사라져 기억에 기대게 합니다.

## 무엇을 보나

화면에 보이는 입력 칸, 선택 상자, 여러 줄 입력 칸.

## 코드가 정하는 것

이름이 전혀 없으면 실패입니다. 보이는 label이 연결되어 있으면 통과입니다. placeholder나 숨긴 이름만 있으면 Agent에게 넘깁니다.

## Agent가 정하는 것

입력 칸 주변을 찍은 그림과 이웃 글자를 보고, 입력을 시작한 뒤에도 무엇을 적는 칸인지 화면에 남는지 고릅니다. 검색 칸 옆의 ‘검색’ 버튼은 이름 역할을 합니다.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| no-name | fail | 코드 | label도 다른 이름도 없다 | 입력 칸에 이름이 없습니다 | <label for>로 보이는 이름을 연결하세요. |
| labelled | pass | 코드 | 보이는 label이 연결되어 있다 |  |  |
| placeholder-only | fail | Agent | placeholder가 사라지면 무엇을 적는 칸인지 알 수 없다 | 입력을 시작하면 안내가 사라집니다 | placeholder와 별도로 늘 보이는 <label>을 두세요. |
| adjacent | pass | Agent | 옆의 버튼이나 글자가 늘 보이면서 이름 역할을 한다 |  |  |
